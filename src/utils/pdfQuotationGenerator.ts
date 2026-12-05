import { jsPDF } from 'jspdf';
import { Enquiry, VenueHall, QuotationSettingsConfig, HotelUnit, InclusionMaster } from '../types';
import { formatINR } from './formatters';
import { calculateBookingLedger } from './bookingMath';
import { isHallRentalBillingMode, normalizeRateBillingType } from './banquetMenuBuilder';
import {
  createPdfCursor,
  drawDynamicTable,
  drawInfoBox,
  drawPropertyBannerHeader,
  drawSectionHeading,
  drawTotalsSummary,
  drawTwoColumnCard,
  ensurePdfSpace,
  formatPdfINR,
  resolvePropertyHeader,
  sanitizePdfText,
  stampPageFooters,
  triggerPdfDownload,
} from './pdfLayoutCore';

// Utility to replace placeholders in text
export const interpolateQuotationText = (
  template: string,
  enquiry: Enquiry,
  hall?: VenueHall,
  settings?: QuotationSettingsConfig
): string => {
  const baseRate = enquiry.quotedBaseRate || 0;
  const pax = enquiry.gPax || 1;
  const isVenueWithMeal = !isHallRentalBillingMode(enquiry.rateBillingType);

  let subtotal = 0;
  if (enquiry.rateItems && enquiry.rateItems.length > 0) {
    subtotal = enquiry.rateItems.reduce((acc, it) => acc + (it.amount || 0), 0);
  } else if (isVenueWithMeal) {
    subtotal = baseRate * pax;
  } else {
    subtotal = baseRate;
  }

  const taxPct = enquiry.taxRatePercent ?? 18;
  const taxAmount = enquiry.taxAmount ?? Math.round(subtotal * (taxPct / 100));
  const totalAmount = enquiry.finalBillValue ?? subtotal + taxAmount;

  const replacements: Record<string, string> = {
    '{{GUEST_NAME}}': enquiry.guestName || 'Valued Guest',
    '{{COMPANY_NAME}}': enquiry.companyName || 'Private Patron',
    '{{REF_NO}}': enquiry.refNo || 'REF-PENDING',
    '{{EVENT_DATE}}': enquiry.eventDate || 'TBD',
    '{{EVENT_TYPE}}': enquiry.eventType || 'Banquet Function',
    '{{VENUE_NAME}}': enquiry.hallName || hall?.name || 'Banquet Hall',
    '{{SESSION}}': enquiry.session || 'Full Day',
    '{{G_PAX}}': String(enquiry.gPax || 0),
    '{{EXP_PAX}}': String(enquiry.expPax || enquiry.gPax || 0),
    '{{PAX}}': String(enquiry.gPax || 0),
    '{{SEATING_STYLE}}': enquiry.seatingArrangement || 'Cluster',
    '{{MENU_PLAN}}': isVenueWithMeal ? enquiry.menu || 'Veg' : 'Hall Rental (Venue Only)',
    '{{RATE_BILLING_TYPE}}': normalizeRateBillingType(enquiry.rateBillingType),
    '{{BASE_RATE}}': formatINR(baseRate),
    '{{RATE_BASIS}}': isVenueWithMeal ? 'Per Plate' : 'Hall Rental',
    '{{SUBTOTAL}}': formatINR(subtotal),
    '{{GST_AMOUNT}}': formatINR(taxAmount),
    '{{TOTAL_AMOUNT}}': formatINR(totalAmount),
    '{{FIRST_CONTACT}}': enquiry.accountHandler || enquiry.firstContactPerson || 'Banquet Sales Specialist',
    '{{ACCOUNT_HANDLER}}': enquiry.accountHandler || enquiry.firstContactPerson || 'Banquet Sales Specialist',
    '{{WELCOME_BOARD}}': enquiry.boardToRead || enquiry.functionBanner || enquiry.guestName || 'Welcome',
    '{{MOBILE}}': enquiry.guestMobileMain || 'N/A',
    '{{EMAIL}}': enquiry.email || 'N/A',
    '{{HOTEL_NAME}}': settings?.hotelName || 'Banquet Operations',
    '{{HOTEL_PHONE}}': settings?.hotelPhone || '',
  };

  let result = template;
  for (const [key, val] of Object.entries(replacements)) {
    result = result.split(key).join(val);
  }
  return result;
};

// Strips HTML tags for clean text rendering
export const stripHtml = (html: string): string => {
  if (typeof document !== 'undefined') {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || '';
  }
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
};

export interface GeneratePdfOptions {
  download?: boolean;
  activeUnit?: HotelUnit;
  inclusionsMaster?: InclusionMaster[];
}

/**
 * Generates a zero-overlap A4 Banquet Quotation / Proposal PDF using the active property's branding.
 */
export const generateBanquetQuotationPdf = (
  enquiry: Enquiry,
  venue: VenueHall | undefined,
  settings: QuotationSettingsConfig,
  options: GeneratePdfOptions = { download: true }
): { doc: jsPDF; filename: string } => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const ctx = createPdfCursor(doc, 14, 14, 18);
  const header = resolvePropertyHeader(options.activeUnit, settings);

  const issueDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  drawPropertyBannerHeader(
    doc,
    ctx,
    header,
    'BANQUET PROPOSAL & QUOTATION',
    [
      `Ref No: #${enquiry.refNo}`,
      `Date: ${issueDate}`,
      `Billing Mode: ${normalizeRateBillingType(enquiry.rateBillingType)}`,
    ],
    [15, 118, 110]
  );

  drawTwoColumnCard(
    doc,
    ctx,
    'Prepared For',
    [
      { label: 'Client Name:', value: enquiry.guestName || 'Valued Guest' },
      { label: 'Company:', value: enquiry.companyName || 'Individual / Private Patron' },
      { label: 'Mobile:', value: enquiry.guestMobileMain || '-' },
      { label: 'Email:', value: enquiry.email || '-' },
    ],
    'Proposed Event Schedule',
    [
      { label: 'Venue / Hall:', value: enquiry.hallName || venue?.name || '-' },
      { label: 'Event Date:', value: enquiry.eventDate || 'TBD' },
      { label: 'Session Slot:', value: enquiry.session || '-' },
      { label: 'Event Type:', value: enquiry.eventType || '-' },
      { label: 'Guest Count:', value: `G.Pax ${enquiry.gPax || 0}${enquiry.expPax ? ` | Exp ${enquiry.expPax}` : ''}` },
      { label: 'Seating Style:', value: enquiry.seatingArrangement || 'Cluster' },
    ]
  );

  // Commercial Ledger (Unified with Package Inclusions & Privileges + Secondary Halls)
  const isHallRental = isHallRentalBillingMode(enquiry.rateBillingType);
  const netRate = isHallRental
    ? Number(enquiry.hallRent || enquiry.quotedBaseRate || 0)
    : Number(enquiry.quotedBaseRate || 0);
  const pax = enquiry.gPax || 0;
  const taxPct = enquiry.taxRatePercent ?? 18;
  const ledger = calculateBookingLedger({
    guaranteedPax: pax,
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
    inclusionsMaster: options.inclusionsMaster,
  });

  const quotationRows: string[][] = [
    [
      isHallRental
        ? `Hall Rental - ${enquiry.hallName}`
        : `F&B Fullstack Package (${enquiry.menu || 'Banquet Catering'})`,
      isHallRental ? '1 Hall' : `${pax} Pax`,
      formatPdfINR(isHallRental ? ledger.baseSubtotal : netRate),
      formatPdfINR(ledger.baseSubtotal),
    ],
  ];

  (enquiry.secondaryHalls || []).forEach((sh) => {
    const isAuxPerPlate = sh.billingType === 'Per Plate';
    const shPax = sh.paxCount || sh.allocatedPax || pax;
    const unitRate = Number(sh.rate || 0);
    const shTotal = isAuxPerPlate ? Math.round(shPax * unitRate) : unitRate;
    quotationRows.push([
      `Additional Hall - ${sh.hallName} (${sh.purpose || 'Auxiliary'})`,
      isAuxPerPlate ? `${shPax} Pax` : '1 Hall',
      formatPdfINR(unitRate),
      formatPdfINR(shTotal),
    ]);
  });

  ledger.resolvedAdditionalSessions.forEach((ms) => {
    quotationRows.push([
      `Meal Session: ${ms.sessionName} - ${ms.hallName} [${ms.eventDate} ${ms.startTime}-${ms.endTime}]`,
      ms.billingMode === 'Flat' ? '1 Session' : `${ms.paxCount} Pax`,
      formatPdfINR(ms.negotiatedRate),
      formatPdfINR(ms.netSubtotal),
    ]);
  });

  ledger.resolvedInclusions.forEach((inc) => {
    if (inc.isChargeable) {
      const discText =
        inc.discountAmount > 0
          ? ` (Disc ${inc.discountPercent}%: -${formatPdfINR(inc.discountAmount)})`
          : '';
      quotationRows.push([
        `Service Add-On: ${inc.name}${discText}`,
        String(inc.quantity),
        formatPdfINR(inc.standardRate),
        formatPdfINR(inc.netAmount),
      ]);
    } else {
      quotationRows.push([
        `Privilege (Complimentary / FOC): ${inc.name}`,
        String(inc.quantity),
        inc.standardRate > 0 ? `${formatPdfINR(inc.standardRate)} (FOC)` : 'Included',
        'INR 0',
      ]);
    }
  });

  (enquiry.hallBookings || []).slice(1).forEach((hb, hbIdx) => {
    const hl = ledger.extraHallLedgers[hbIdx];
    const hbIsRent = isHallRentalBillingMode(hb.rateBillingType);
    const prefix = `[Hall #${hbIdx + 2}: ${hb.hallName}] `;
    quotationRows.push([
      hbIsRent
        ? `${prefix}Hall Rental (${hb.eventDate || enquiry.eventDate} | ${hb.session})`
        : `${prefix}F&B Fullstack (${hb.menu || 'Veg'}) [${hb.eventDate || enquiry.eventDate} | ${hb.session}]`,
      hbIsRent ? '1 Hall' : `${hb.gPax || 0} Pax`,
      formatPdfINR(hbIsRent ? (hl?.baseSubtotal ?? hb.quotedBaseRate) : hb.quotedBaseRate),
      formatPdfINR(hl?.baseSubtotal ?? 0),
    ]);
    (hl?.resolvedAdditionalSessions || []).forEach((ms) => {
      quotationRows.push([
        `${prefix}Meal Session: ${ms.sessionName}`,
        ms.billingMode === 'Flat' ? '1 Session' : `${ms.paxCount} Pax`,
        formatPdfINR(ms.negotiatedRate),
        formatPdfINR(ms.netSubtotal),
      ]);
    });
    (hl?.resolvedInclusions || []).forEach((inc) => {
      quotationRows.push([
        inc.isChargeable
          ? `${prefix}Service Add-On: ${inc.name}`
          : `${prefix}Privilege (FOC): ${inc.name}`,
        String(inc.quantity),
        inc.isChargeable ? formatPdfINR(inc.standardRate) : 'Included',
        inc.isChargeable ? formatPdfINR(inc.netAmount) : 'INR 0',
      ]);
    });
  });

  drawSectionHeading(doc, ctx, 'Commercial Tariff Estimate');
  drawDynamicTable(
    doc,
    ctx,
    [
      { header: 'Particulars', widthRatio: 0.5, align: 'left' },
      { header: 'Qty / Pax', widthRatio: 0.14, align: 'right' },
      { header: 'Rate', widthRatio: 0.18, align: 'right' },
      { header: 'Amount', widthRatio: 0.18, align: 'right' },
    ],
    quotationRows
  );

  drawTotalsSummary(doc, ctx, [
    { label: ledger.extraHallLedgers.length > 0 ? 'Hall #1 Base Subtotal' : 'Base Subtotal', value: formatPdfINR(ledger.baseSubtotal) },
    ...(ledger.extraHallsPreTaxSubtotal > 0
      ? [{ label: `Additional Stacked Halls (${ledger.extraHallLedgers.length})`, value: formatPdfINR(ledger.extraHallsPreTaxSubtotal) }]
      : []),
    ...(ledger.additionalHallsSubtotal > 0
      ? [{ label: 'Additional Halls', value: formatPdfINR(ledger.additionalHallsSubtotal) }]
      : []),
    ...(ledger.additionalSessionsSubtotal > 0
      ? [{ label: 'Additional Meal Sessions', value: formatPdfINR(ledger.additionalSessionsSubtotal) }]
      : []),
    ...(ledger.inclusionsSubtotal > 0
      ? [{ label: 'Package Services / Add-Ons (Net)', value: formatPdfINR(ledger.inclusionsSubtotal) }]
      : []),
    ...(ledger.inclusionsDiscountTotal > 0
      ? [{ label: 'Service Discounts Applied', value: `-${formatPdfINR(ledger.inclusionsDiscountTotal)}` }]
      : []),
    { label: ledger.extraHallLedgers.length > 0 ? 'Combined Applicable GST' : `Applicable GST (${taxPct}%)`, value: formatPdfINR(ledger.totalApplicableGst) },
    { label: 'TOTAL ESTIMATED VALUE', value: formatPdfINR(ledger.computedFinalBillValue), highlight: true },
  ]);

  // Dynamic Enabled Quotation Sections
  const enabledSections = [...(settings.sections || [])]
    .filter((s) => s.isEnabled)
    .sort((a, b) => a.order - b.order);

  enabledSections.forEach((sec) => {
    const interpolated = interpolateQuotationText(sec.contentHtml || '', enquiry, venue, {
      ...settings,
      hotelName: header.propertyName,
      hotelPhone: header.phone,
    });
    const plain = stripHtml(interpolated).trim();
    if (!plain) return;
    const paragraphs = plain
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    drawInfoBox(doc, ctx, sec.title, paragraphs);
  });

  ensurePdfSpace(doc, ctx, 18);
  ctx.y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    sanitizePdfText(`Warm Regards, ${enquiry.accountHandler || 'Banquet Sales Team'}`),
    ctx.marginX,
    ctx.y
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(sanitizePdfText(header.propertyName), ctx.marginX, ctx.y + 4.5);

  stampPageFooters(doc, header, `Quotation #${enquiry.refNo}`);

  const safeRef = (enquiry.refNo || 'QUO').replace(/[^a-zA-Z0-9-]/g, '');
  const filename = `Quotation_${safeRef}.pdf`;

  if (options.download !== false) {
    triggerPdfDownload(doc, filename);
  }

  return { doc, filename };
};
