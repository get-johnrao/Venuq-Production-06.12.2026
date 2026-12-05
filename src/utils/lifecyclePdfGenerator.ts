import { jsPDF } from 'jspdf';
import {
  Enquiry,
  HotelUnit,
  InclusionMaster,
  ProformaInvoiceSettings,
  ProformaRevisionSnapshot,
  SiteVisitContactPerson,
  TaxInvoice,
} from '../types';
import {
  formatSiteVisitContactLine,
  formatSiteVisitScheduleLabel,
  type EffectiveVenueBrochure,
} from './salesWorkflowEngine';
import { calculateBookingLedger } from './bookingMath';
import {
  countBanquetMenuDishes,
  isHallRentalBillingMode,
  normalizeRateBillingType,
} from './banquetMenuBuilder';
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

export interface LifecyclePdfOptions {
  download?: boolean;
  inclusionsMaster?: InclusionMaster[];
  brochure?: EffectiveVenueBrochure;
  includeIndicativeBallpark?: boolean;
  siteVisitScheduledAt?: string;
  siteVisitDate?: string;
  siteVisitTime?: string;
  siteVisitContact?: SiteVisitContactPerson;
  revisionSnapshot?: ProformaRevisionSnapshot;
}

const computeLedgerForDoc = (enquiry: Enquiry, inclusionsMaster?: InclusionMaster[]) => {
  const isHallRental = isHallRentalBillingMode(enquiry.rateBillingType);
  const netRate = isHallRental
    ? Number(enquiry.hallRent || enquiry.quotedBaseRate || 0)
    : Number(enquiry.quotedBaseRate || 0);
  const taxPct = Number(enquiry.taxRatePercent ?? 18);
  const ledger = calculateBookingLedger({
    guaranteedPax: enquiry.gPax || 0,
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
  return { isHallRental, netRate, taxPct, ledger };
};

const drawBanquetMenuSection = (
  doc: jsPDF,
  ctx: ReturnType<typeof createPdfCursor>,
  enquiry: Enquiry,
  isHallRental: boolean
) => {
  if (isHallRental) return;
  const menuSpec =
    enquiry.banquetMenuSpec ||
    enquiry.fpDetails?.banquetMenuSpec ||
    enquiry.beoDetails?.banquetMenuSpec;

  const menuCounts = countBanquetMenuDishes(menuSpec);
  if (!menuSpec || !menuSpec.categories || menuSpec.categories.length === 0 || menuCounts.totalDishes === 0) {
    if (enquiry.menu) {
      drawSectionHeading(doc, ctx, 'Banquet Menu Package Summary');
      drawInfoBox(doc, ctx, 'Selected Culinary Plan', [
        `Menu Category / Plan: ${enquiry.menu}`,
        'Detailed course selections will be finalized prior to Function Prospectus publication.',
      ]);
    }
    return;
  }

  drawSectionHeading(
    doc,
    ctx,
    `Banquet Menu Specification (${menuSpec.presetName || enquiry.menu || 'Custom Menu'})`
  );

  const rows: string[][] = [];
  menuSpec.categories.forEach((cat) => {
    const validItems = (cat.items || []).filter((it) => it.name && it.name.trim().length > 0);
    if (validItems.length === 0) return;
    const dishText = validItems
      .map((it) => `${it.name.trim()} [${it.dietary === 'Non-Veg' ? 'NV' : 'Veg'}]`)
      .join(', ');
    rows.push([cat.categoryName || 'Course', dishText]);
  });

  if (rows.length > 0) {
    drawDynamicTable(
      doc,
      ctx,
      [
        { header: 'Course Category', widthRatio: 0.28, align: 'left' },
        { header: 'Selected Dishes (Veg / Non-Veg)', widthRatio: 0.72, align: 'left' },
      ],
      rows
    );
  }

  // Additional Meal Sessions Dish Schedules (if any)
  if (enquiry.additionalSessions && enquiry.additionalSessions.length > 0) {
    drawSectionHeading(doc, ctx, 'Additional Meal Sessions — Venue & Menu Schedule');
    const sessionRows: string[][] = enquiry.additionalSessions.map((ms) => {
      const dishes: string[] = [];
      (ms.menuSpec?.categories || []).forEach((cat) => {
        const items = (cat.items || []).filter((it) => it.name && it.name.trim());
        if (items.length > 0) {
          dishes.push(
            `${cat.categoryName}: ${items.map((it) => `${it.name.trim()} [${it.dietary === 'Non-Veg' ? 'NV' : 'Veg'}]`).join(', ')}`
          );
        }
      });
      return [
        `${ms.sessionName}\n${ms.eventDate} | ${ms.startTime}-${ms.endTime}`,
        `${ms.hallName} (${ms.paxCount} Pax)`,
        dishes.length > 0 ? dishes.join(' | ') : `${ms.menuCategory}${ms.serviceNotes ? ` - ${ms.serviceNotes}` : ''}`,
      ];
    });
    drawDynamicTable(
      doc,
      ctx,
      [
        { header: 'Session & Timing', widthRatio: 0.27, align: 'left' },
        { header: 'Food-Service Hall', widthRatio: 0.23, align: 'left' },
        { header: 'Menu Specification', widthRatio: 0.50, align: 'left' },
      ],
      sessionRows
    );
  }

  // Stacked Hall #2+ Menu Specifications (if multi-hall)
  const extraHalls = (enquiry.hallBookings || []).slice(1);
  if (extraHalls.length > 0) {
    extraHalls.forEach((hb, idx) => {
      if (isHallRentalBillingMode(hb.rateBillingType)) return;
      const hbDishes: string[][] = [];
      (hb.banquetMenuSpec?.categories || []).forEach((cat) => {
        const items = (cat.items || []).filter((it) => it.name && it.name.trim());
        if (items.length > 0) {
          hbDishes.push([
            cat.categoryName || 'Course',
            items.map((it) => `${it.name.trim()} [${it.dietary === 'Non-Veg' ? 'NV' : 'Veg'}]`).join(', '),
          ]);
        }
      });
      drawSectionHeading(
        doc,
        ctx,
        `Hall #${idx + 2} Menu: ${hb.hallName} (${hb.eventDate || enquiry.eventDate} · ${hb.session})`
      );
      if (hbDishes.length > 0) {
        drawDynamicTable(
          doc,
          ctx,
          [
            { header: 'Course Category', widthRatio: 0.28, align: 'left' },
            { header: 'Selected Dishes (Veg / Non-Veg)', widthRatio: 0.72, align: 'left' },
          ],
          hbDishes
        );
      } else {
        drawInfoBox(doc, ctx, `Culinary Plan — ${hb.hallName}`, [
          `Menu Category: ${hb.menu || 'Veg'} (${hb.gPax || 0} Guaranteed Pax)`,
        ]);
      }
    });
  }
};

/**
 * Generates a full zero-overlap A4 Proforma Invoice PDF featuring:
 * - Active Property Name, Address, Phone/Email & GSTIN
 * - Proforma Series No & Offer Validity
 * - Client & Venue Schedule Card
 * - Itemized Tariff, Additional Halls & GST Ledger
 * - Structured Banquet Menu Specification (F&B Fullstack only; omitted for Hall Rental)
 * - Bank & UPI Remittance Details, Payment Terms & Legal Clauses from Proforma Master
 */
export function generateProformaInvoicePdf(
  enquiry: Enquiry,
  activeUnit: HotelUnit,
  proformaSettings: ProformaInvoiceSettings,
  options: LifecyclePdfOptions = { download: true }
): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const ctx = createPdfCursor(doc, 14, 14, 18);
  const header = resolvePropertyHeader(activeUnit);
  const { isHallRental, netRate, taxPct, ledger } = computeLedgerForDoc(
    enquiry,
    options.inclusionsMaster
  );

  const activeRevision = options.revisionSnapshot;
  const revVersion = activeRevision?.version || (enquiry.proformaRevisions?.length || 1);
  const proformaNo =
    activeRevision?.proformaNo ||
    `${proformaSettings.seriesPrefix || 'PI-'}${enquiry.refNo}${revVersion > 1 ? `-R${revVersion}` : ''}`;
  const issueDate = (activeRevision?.issuedAt ? new Date(activeRevision.issuedAt) : new Date()).toLocaleDateString(
    'en-IN',
    {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }
  );
  const validityDays = proformaSettings.validityDays || 7;

  drawPropertyBannerHeader(
    doc,
    ctx,
    header,
    revVersion > 1 ? `REVISED PROFORMA INVOICE (v${revVersion})` : 'PROFORMA INVOICE',
    [
      `Proforma No: ${proformaNo}`,
      `Version: v${revVersion}  |  Ref: #${enquiry.refNo}`,
      `Issue Date: ${issueDate}`,
      `Valid For: ${validityDays} Days`,
    ],
    [67, 56, 202] // Indigo-700
  );

  if (activeRevision?.revisionReason) {
    drawInfoBox(
      doc,
      ctx,
      `Revision Note (v${revVersion})`,
      [
        activeRevision.revisionReason,
        ...(typeof activeRevision.deltaFromPrevious === 'number' && activeRevision.deltaFromPrevious !== 0
          ? [
              `Revision Change vs v${revVersion - 1}: ${
                activeRevision.deltaFromPrevious > 0 ? '+' : '-'
              }${formatPdfINR(Math.abs(activeRevision.deltaFromPrevious))}`,
            ]
          : []),
      ],
      {
        fillRgb: [255, 251, 235],
        borderRgb: [253, 230, 138],
        titleRgb: [146, 64, 14],
        fontSize: 8.2,
      }
    );
  }

  drawTwoColumnCard(
    doc,
    ctx,
    'Client / Host Details',
    [
      { label: 'Client Name:', value: enquiry.guestName || 'Valued Patron' },
      { label: 'Company:', value: enquiry.companyName || 'Individual / Private Patron' },
      { label: 'Mobile:', value: enquiry.guestMobileMain || '-' },
      { label: 'Email:', value: enquiry.email || '-' },
      ...(enquiry.gstin ? [{ label: 'Client GSTIN:', value: enquiry.gstin }] : []),
    ],
    'Venue & Event Schedule',
    [
      { label: 'Primary Hall:', value: enquiry.hallName || '-' },
      { label: 'Event Date:', value: enquiry.eventDate || 'TBD' },
      { label: 'Session Slot:', value: enquiry.session || '-' },
      { label: 'Event Type:', value: `${enquiry.eventType || '-'} (${enquiry.seatingArrangement || 'Standard'})` },
      {
        label: 'Guest Count:',
        value: `Guaranteed ${enquiry.gPax || 0} Pax${enquiry.expPax ? ` | Expected ${enquiry.expPax} Pax` : ''}`,
      },
      { label: 'Account Owner:', value: enquiry.accountHandler || 'Banquet Sales' },
    ]
  );

  drawSectionHeading(
    doc,
    ctx,
    `Commercial Tariff Breakdown (${normalizeRateBillingType(enquiry.rateBillingType)})`
  );

  const lineRows: string[][] = [
    [
      isHallRental
        ? `Primary Hall Rental - ${enquiry.hallName}`
        : `F&B Fullstack Package (${enquiry.menu || 'Banquet Catering'}) - ${enquiry.hallName}`,
      isHallRental ? '1 Hall' : `${enquiry.gPax || 0} Pax`,
      formatPdfINR(isHallRental ? ledger.baseSubtotal : netRate),
      formatPdfINR(ledger.baseSubtotal),
    ],
  ];

  if (enquiry.secondaryHalls && enquiry.secondaryHalls.length > 0) {
    enquiry.secondaryHalls.forEach((sh) => {
      const isAuxPerPlate = sh.billingType === 'Per Plate';
      const shPax = sh.paxCount || sh.allocatedPax || enquiry.gPax || 0;
      const unitRate = Number(sh.rate || 0);
      const shTotal = isAuxPerPlate ? Math.round(shPax * unitRate) : unitRate;
      lineRows.push([
        `Additional Hall - ${sh.hallName} (${sh.purpose || 'Auxiliary'} | ${sh.session || enquiry.session})`,
        isAuxPerPlate ? `${shPax} Pax` : '1 Hall',
        formatPdfINR(unitRate),
        formatPdfINR(shTotal),
      ]);
    });
  } else if (ledger.additionalHallsSubtotal > 0) {
    lineRows.push([
      'Additional / Auxiliary Halls',
      '1',
      formatPdfINR(ledger.additionalHallsSubtotal),
      formatPdfINR(ledger.additionalHallsSubtotal),
    ]);
  }

  // Itemized Additional Meal Sessions (Multi-Day, Hall, Pax & Independent Discounts — zero duplication)
  ledger.resolvedAdditionalSessions.forEach((ms) => {
    const discNote =
      ms.discountAmount > 0 ? ` (Disc ${ms.discountPercent}%: -${formatPdfINR(ms.discountAmount)})` : '';
    lineRows.push([
      `Meal Session: ${ms.sessionName} - ${ms.hallName} [${ms.eventDate} ${ms.startTime}-${ms.endTime}]${discNote}`,
      ms.billingMode === 'Flat' ? '1 Session' : `${ms.paxCount} Pax`,
      formatPdfINR(ms.negotiatedRate),
      formatPdfINR(ms.netSubtotal),
    ]);
  });

  // Tag Chargeable & Complimentary Package Inclusions / Privileges directly in Proforma line items
  ledger.resolvedInclusions.forEach((inc) => {
    if (inc.isChargeable) {
      const discText =
        inc.discountAmount > 0
          ? ` (Disc ${inc.discountPercent}%: -${formatPdfINR(inc.discountAmount)})`
          : '';
      lineRows.push([
        `Service Add-On: ${inc.name}${discText}`,
        String(inc.quantity),
        formatPdfINR(inc.standardRate),
        formatPdfINR(inc.netAmount),
      ]);
    } else {
      lineRows.push([
        `Privilege (Complimentary / FOC): ${inc.name}`,
        String(inc.quantity),
        inc.standardRate > 0 ? `${formatPdfINR(inc.standardRate)} (FOC)` : 'Included',
        'INR 0',
      ]);
    }
  });

  // Grouped line items for Stacked Hall Cards (Hall #2+)
  (enquiry.hallBookings || []).slice(1).forEach((hb, hbIdx) => {
    const hl = ledger.extraHallLedgers[hbIdx];
    const hbIsRent = isHallRentalBillingMode(hb.rateBillingType);
    const prefix = `[Hall #${hbIdx + 2}: ${hb.hallName}] `;
    lineRows.push([
      hbIsRent
        ? `${prefix}Hall Rental (${hb.eventDate || enquiry.eventDate} | ${hb.session})`
        : `${prefix}F&B Fullstack (${hb.menu || 'Veg'}) [${hb.eventDate || enquiry.eventDate} | ${hb.session}]`,
      hbIsRent ? '1 Hall' : `${hb.gPax || 0} Pax`,
      formatPdfINR(hbIsRent ? (hl?.baseSubtotal ?? hb.quotedBaseRate) : hb.quotedBaseRate),
      formatPdfINR(hl?.baseSubtotal ?? 0),
    ]);
    (hb.secondaryHalls || []).forEach((sh) => {
      const isAuxPerPlate = sh.billingType === 'Per Plate';
      const shPax = sh.paxCount || sh.allocatedPax || hb.gPax || 0;
      const unitRate = Number(sh.rate || 0);
      const shTotal = isAuxPerPlate ? Math.round(shPax * unitRate) : unitRate;
      lineRows.push([
        `${prefix}Auxiliary Space: ${sh.hallName} (${sh.purpose || 'Auxiliary'})`,
        isAuxPerPlate ? `${shPax} Pax` : '1 Hall',
        formatPdfINR(unitRate),
        formatPdfINR(shTotal),
      ]);
    });
    (hl?.resolvedAdditionalSessions || []).forEach((ms) => {
      lineRows.push([
        `${prefix}Meal Session: ${ms.sessionName} [${ms.eventDate} ${ms.startTime}-${ms.endTime}]`,
        ms.billingMode === 'Flat' ? '1 Session' : `${ms.paxCount} Pax`,
        formatPdfINR(ms.negotiatedRate),
        formatPdfINR(ms.netSubtotal),
      ]);
    });
    (hl?.resolvedInclusions || []).forEach((inc) => {
      lineRows.push([
        inc.isChargeable
          ? `${prefix}Service Add-On: ${inc.name}`
          : `${prefix}Privilege (Complimentary / FOC): ${inc.name}`,
        String(inc.quantity),
        inc.isChargeable ? formatPdfINR(inc.standardRate) : 'Included',
        inc.isChargeable ? formatPdfINR(inc.netAmount) : 'INR 0',
      ]);
    });
  });

  drawDynamicTable(
    doc,
    ctx,
    [
      { header: 'Description', widthRatio: 0.48, align: 'left' },
      { header: 'Qty / Pax', widthRatio: 0.14, align: 'right' },
      { header: 'Unit Rate', widthRatio: 0.19, align: 'right' },
      { header: 'Amount', widthRatio: 0.19, align: 'right' },
    ],
    lineRows
  );

  const halfTaxPct = taxPct / 2;
  const cgstAmt = Math.round(ledger.totalApplicableGst / 2);
  const sgstAmt = ledger.totalApplicableGst - cgstAmt;

  drawTotalsSummary(doc, ctx, [
    { label: ledger.extraHallLedgers.length > 0 ? 'Hall #1 Base Subtotal' : 'Base Subtotal', value: formatPdfINR(ledger.baseSubtotal) },
    ...(ledger.extraHallsPreTaxSubtotal > 0
      ? [{ label: `Additional Stacked Halls (${ledger.extraHallLedgers.length})`, value: formatPdfINR(ledger.extraHallsPreTaxSubtotal) }]
      : []),
    ...(ledger.additionalHallsSubtotal > 0
      ? [{ label: 'Auxiliary / Breakout Spaces', value: formatPdfINR(ledger.additionalHallsSubtotal) }]
      : []),
    ...(ledger.additionalSessionsSubtotal > 0
      ? [{ label: 'Additional Meal Sessions (Net)', value: formatPdfINR(ledger.additionalSessionsSubtotal) }]
      : []),
    ...(ledger.inclusionsSubtotal > 0
      ? [{ label: 'Package Services / Add-Ons (Net)', value: formatPdfINR(ledger.inclusionsSubtotal) }]
      : []),
    ...(ledger.inclusionsDiscountTotal > 0
      ? [{ label: 'Service Discounts Applied', value: `-${formatPdfINR(ledger.inclusionsDiscountTotal)}` }]
      : []),
    { label: ledger.extraHallLedgers.length > 0 ? 'CGST (Combined)' : `CGST (${halfTaxPct}%)`, value: formatPdfINR(cgstAmt) },
    { label: ledger.extraHallLedgers.length > 0 ? 'SGST (Combined)' : `SGST (${halfTaxPct}%)`, value: formatPdfINR(sgstAmt) },
    {
      label: 'PROFORMA ESTIMATED TOTAL',
      value: formatPdfINR(ledger.computedFinalBillValue),
      highlight: true,
    },
  ]);

  // Banquet Menu Specification (F&B Fullstack only)
  drawBanquetMenuSection(doc, ctx, enquiry, isHallRental);

  // Bank & UPI Remittance Details from Proforma Invoice Master
  const bankLines = [
    `Beneficiary: ${header.propertyName}`,
    `Bank Name: ${proformaSettings.bankName || '-'}   |   Branch: ${proformaSettings.branch || '-'}`,
    `Account Number: ${proformaSettings.accountNumber || '-'}   |   IFSC / NEFT: ${proformaSettings.ifscCode || '-'}`,
    `Official UPI VPA: ${proformaSettings.upiVpa || '-'}`,
  ];
  drawInfoBox(doc, ctx, 'Bank & UPI Remittance Details', bankLines, {
    fillRgb: [238, 242, 255],
    borderRgb: [199, 210, 254],
    titleRgb: [67, 56, 202],
    fontSize: 8.2,
  });

  // Payment Terms & Legal Clauses
  const termsLines: string[] = [];
  if (proformaSettings.defaultPaymentTerms) {
    termsLines.push(`Payment Schedule: ${proformaSettings.defaultPaymentTerms}`);
  }
  if (proformaSettings.legalClauses) {
    proformaSettings.legalClauses
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((l) => termsLines.push(l));
  }
  if (termsLines.length > 0) {
    drawInfoBox(doc, ctx, 'Payment Terms & Commercial Clauses', termsLines, {
      fillRgb: [248, 250, 252],
      borderRgb: [226, 232, 240],
      titleRgb: [51, 65, 85],
      fontSize: 7.8,
    });
  }

  stampPageFooters(doc, header, `Proforma Invoice ${proformaNo} (v${revVersion})`);

  const safeUnit = (header.unitCode || 'UNIT').replace(/[^A-Z0-9]/gi, '');
  const safeRef = (enquiry.refNo || 'ENQ').replace(/[^A-Z0-9-]/gi, '');
  const filename =
    revVersion > 1
      ? `Proforma_${safeUnit}_${safeRef}_v${revVersion}.pdf`
      : `Proforma_${safeUnit}_${safeRef}.pdf`;

  if (options.download !== false) {
    triggerPdfDownload(doc, filename);
  }
  return { doc, filename };
}

/**
 * Generates a Stage 1 Venue Showcase Kit & Digital Brochure PDF.
 * Focuses on hospitality storytelling, ordered venue brochure sections, highlights,
 * clickable location/tour links, site visit invitation, and an optional ballpark range
 * (strictly omitting formal GST tax ledgers and bank remittance tables).
 */
export function generateEnquirySummaryPdf(
  enquiry: Enquiry,
  activeUnit: HotelUnit,
  options: LifecyclePdfOptions = { download: true }
): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const ctx = createPdfCursor(doc, 14, 14, 18);
  const header = resolvePropertyHeader(activeUnit);
  const { ledger } = computeLedgerForDoc(enquiry, options.inclusionsMaster);

  drawPropertyBannerHeader(
    doc,
    ctx,
    header,
    'VENUE SHOWCASE KIT & BROCHURE',
    [
      `Enquiry Ref: #${enquiry.refNo}`,
      `Venue: ${enquiry.hallName || 'Banquet Venue'}`,
      `Date Prepared: ${enquiry.enquiryDate || new Date().toISOString().split('T')[0]}`,
    ],
    [15, 118, 110]
  );

  drawTwoColumnCard(
    doc,
    ctx,
    'Prepared Exclusively For',
    [
      { label: 'Guest / Host:', value: enquiry.guestName || '-' },
      { label: 'Company:', value: enquiry.companyName || 'Private Celebration / Event' },
      { label: 'Contact:', value: enquiry.guestMobileMain || '-' },
      { label: 'Email:', value: enquiry.email || '-' },
    ],
    'Proposed Event Snapshot',
    [
      { label: 'Preferred Venue:', value: enquiry.hallName || '-' },
      { label: 'Preferred Date:', value: enquiry.eventDate || 'Flexible / TBD' },
      { label: 'Session Window:', value: enquiry.session || '-' },
      { label: 'Occasion:', value: `${enquiry.eventType || '-'} (${enquiry.seatingArrangement || 'Custom'})` },
      {
        label: 'Guest Estimate:',
        value: `${enquiry.gPax || 0} Guests${enquiry.expPax ? ` (Up to ${enquiry.expPax})` : ''}`,
      },
      { label: 'Sales Coordinator:', value: enquiry.accountHandler || 'Banquet Sales Desk' },
    ]
  );

  // Ordered Brochure Sections from Venue Brochure & Showcase Kit Master
  const sections = options.brochure?.sections || [];
  if (sections.length > 0) {
    sections.forEach((sec) => {
      const sectionTitle = sec.header
        ? `${sec.header.toUpperCase()} — ${sec.heading}`
        : sec.heading;
      drawSectionHeading(doc, ctx, sectionTitle);

      const lines: string[] = [];
      if (sec.bodyText && sec.bodyText.trim()) {
        lines.push(sec.bodyText.trim());
      }
      if (sec.highlights && sec.highlights.length > 0) {
        sec.highlights.forEach((h) => {
          if (h.trim()) lines.push(`• ${h.trim()}`);
        });
      }
      if (sec.images && sec.images.length > 0) {
        lines.push(
          `Gallery Photos Included (${sec.images.length}): ${sec.images
            .map((img) => img.caption || 'Venue Photo')
            .join(' · ')}`
        );
      }
      if (sec.links && sec.links.length > 0) {
        sec.links.forEach((link) => {
          lines.push(`${link.label}: ${link.url}`);
        });
      }

      if (lines.length > 0) {
        drawInfoBox(doc, ctx, sec.heading, lines, {
          fillRgb: [248, 250, 252],
          borderRgb: [226, 232, 240],
          titleRgb: [15, 118, 110],
          fontSize: 8.3,
        });
      }
    });
  } else {
    drawSectionHeading(doc, ctx, 'Venue Overview & Hospitality Experience');
    drawInfoBox(doc, ctx, enquiry.hallName || 'Banquet Venue', [
      `Thank you for considering ${header.propertyName} for your upcoming ${enquiry.eventType || 'event'}.`,
      `Our Banquet Sales desk will be delighted to curate bespoke culinary menus, floor plans, and decor options during your personal venue walkthrough.`,
    ]);
  }

  // Optional Indicative Ballpark Estimate (ONLY when toggled ON — never formal GST/bank tables)
  if (options.includeIndicativeBallpark && ledger.computedFinalBillValue > 0) {
    const low = Math.round((ledger.computedFinalBillValue * 0.95) / 1000) * 1000;
    const high = Math.round((ledger.computedFinalBillValue * 1.05) / 1000) * 1000;
    drawInfoBox(
      doc,
      ctx,
      'Indicative Ballpark Budget Range (Non-Binding)',
      [
        `Estimated Range for ${enquiry.gPax || 0} Guests: ${formatPdfINR(low)} – ${formatPdfINR(high)} (inclusive of estimated taxes).`,
        'Note: This is an indicative planning range only. A formal itemized Proforma Invoice with finalized menu selections, discounts, and GST breakdown will be issued following your venue visit.',
      ],
      {
        fillRgb: [240, 253, 250],
        borderRgb: [153, 246, 228],
        titleRgb: [17, 94, 89],
        fontSize: 8.2,
      }
    );
  }

  // Site Visit Invitation Box
  const formattedSchedule = formatSiteVisitScheduleLabel(
    options.siteVisitDate,
    options.siteVisitTime,
    options.siteVisitScheduledAt
  );
  const formattedContact = formatSiteVisitContactLine(options.siteVisitContact);
  const fallbackDirectContact = [
    enquiry.accountHandler || 'Banquet Sales',
    activeUnit.phone || '',
    activeUnit.email || '',
  ]
    .filter(Boolean)
    .join(' · ');

  const visitLines: string[] = [
    options.brochure?.siteVisitInvite ||
      'We warmly invite you for a personalized site visit and venue walkthrough with our Banquet Sales team.',
    ...(formattedSchedule ? [`Scheduled Site Visit / Walkthrough: ${formattedSchedule}`] : []),
    formattedContact
      ? `Walkthrough Contact Person: ${formattedContact}`
      : `Direct Contact: ${fallbackDirectContact}`,
  ];
  drawInfoBox(doc, ctx, 'Personal Venue Walkthrough & Site Visit Invitation', visitLines, {
    fillRgb: [238, 242, 255],
    borderRgb: [199, 210, 254],
    titleRgb: [55, 48, 163],
    fontSize: 8.3,
  });

  if (enquiry.remarks && enquiry.remarks.trim()) {
    drawInfoBox(doc, ctx, 'Host Preferences & Notes', [enquiry.remarks.trim()]);
  }

  stampPageFooters(doc, header, `Venue Showcase Kit #${enquiry.refNo}`);

  const safeUnit = (header.unitCode || 'UNIT').replace(/[^A-Z0-9]/gi, '');
  const safeRef = (enquiry.refNo || 'ENQ').replace(/[^A-Z0-9-]/gi, '');
  const filename = `VenueShowcaseKit_${safeUnit}_${safeRef}.pdf`;

  if (options.download !== false) {
    triggerPdfDownload(doc, filename);
  }
  return { doc, filename };
}

/**
 * Generates a zero-overlap A4 Final GST Tax Invoice PDF with active Property Header & GSTIN.
 */
export function generateFinalTaxInvoicePdf(
  enquiry: Enquiry,
  invoice: TaxInvoice | undefined,
  activeUnit: HotelUnit,
  proformaSettings?: ProformaInvoiceSettings,
  options: LifecyclePdfOptions = { download: true }
): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const ctx = createPdfCursor(doc, 14, 14, 18);
  const header = resolvePropertyHeader(activeUnit);
  const { isHallRental, netRate, taxPct, ledger } = computeLedgerForDoc(
    enquiry,
    options.inclusionsMaster
  );

  const invoiceNo = invoice?.invoiceNo || `INV-${header.unitCode || 'HQ'}-${enquiry.refNo}`;
  const invoiceDate = invoice?.invoiceDate
    ? new Date(invoice.invoiceDate).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  drawPropertyBannerHeader(
    doc,
    ctx,
    header,
    'TAX INVOICE (GST)',
    [
      `Invoice No: ${invoiceNo}`,
      `Invoice Date: ${invoiceDate}`,
      `Booking Ref: #${enquiry.refNo}`,
      `Status: ${invoice?.status || enquiry.finalStatus || 'Settled'}`,
    ],
    [15, 23, 42]
  );

  drawTwoColumnCard(
    doc,
    ctx,
    'Billed To (Client)',
    [
      { label: 'Client Name:', value: invoice?.guestName || enquiry.guestName || '-' },
      { label: 'Company:', value: invoice?.companyName || enquiry.companyName || 'Individual / Private Patron' },
      { label: 'Mobile:', value: enquiry.guestMobileMain || '-' },
      { label: 'Email:', value: enquiry.email || '-' },
      ...(invoice?.gstin || enquiry.gstin
        ? [{ label: 'Client GSTIN:', value: invoice?.gstin || enquiry.gstin || '' }]
        : []),
    ],
    'Function & Settlement Info',
    [
      { label: 'Venue / Hall:', value: enquiry.hallName || '-' },
      { label: 'Event Date:', value: `${enquiry.eventDate || '-'} (${enquiry.session || '-'})` },
      { label: 'Event Type:', value: enquiry.eventType || '-' },
      { label: 'Final Pax:', value: `${enquiry.gPax || 0} Guaranteed Pax` },
      { label: 'Issued By:', value: invoice?.generatedBy || enquiry.accountHandler || 'Banquet Operations' },
    ]
  );

  drawSectionHeading(doc, ctx, 'Itemized Tax Invoice Particulars');

  const rows: string[][] =
    invoice && invoice.lineItems && invoice.lineItems.length > 0
      ? invoice.lineItems.map((li) => [
          li.description,
          String(li.quantity),
          formatPdfINR(li.rate),
          formatPdfINR(li.amount),
        ])
      : [
          [
            isHallRental
              ? `Hall Rental - ${enquiry.hallName}`
              : `F&B Fullstack Package (${enquiry.menu || 'Banquet Catering'})`,
            isHallRental ? '1' : String(enquiry.gPax || 0),
            formatPdfINR(isHallRental ? ledger.baseSubtotal : netRate),
            formatPdfINR(ledger.baseSubtotal),
          ],
          ...(ledger.additionalHallsSubtotal > 0
            ? [
                [
                  'Additional / Auxiliary Halls',
                  String((enquiry.secondaryHalls || []).length || 1),
                  formatPdfINR(ledger.additionalHallsSubtotal),
                  formatPdfINR(ledger.additionalHallsSubtotal),
                ],
              ]
            : []),
          ...ledger.resolvedAdditionalSessions.map((ms) => [
            `Meal Session: ${ms.sessionName} - ${ms.hallName} (${ms.eventDate} ${ms.startTime}-${ms.endTime})${
              ms.discountAmount > 0 ? ` [Disc ${ms.discountPercent}%]` : ''
            }`,
            ms.billingMode === 'Flat' ? '1' : String(ms.paxCount),
            formatPdfINR(ms.negotiatedRate),
            formatPdfINR(ms.netSubtotal),
          ]),
          ...ledger.resolvedInclusions.map((inc) =>
            inc.isChargeable
              ? [
                  `Package Service: ${inc.name}${inc.discountAmount > 0 ? ` (Disc ${inc.discountPercent}%: -${formatPdfINR(inc.discountAmount)})` : ''}`,
                  String(inc.quantity),
                  formatPdfINR(inc.standardRate),
                  formatPdfINR(inc.netAmount),
                ]
              : [
                  `Package Privilege (Complimentary / FOC): ${inc.name}`,
                  String(inc.quantity),
                  'Included',
                  'INR 0',
                ]
          ),
        ];

  drawDynamicTable(
    doc,
    ctx,
    [
      { header: 'Line Item Description', widthRatio: 0.5, align: 'left' },
      { header: 'Qty', widthRatio: 0.12, align: 'right' },
      { header: 'Rate', widthRatio: 0.19, align: 'right' },
      { header: 'Amount', widthRatio: 0.19, align: 'right' },
    ],
    rows
  );

  const subtotal =
    invoice?.subtotal ??
    ledger.baseSubtotal +
      ledger.additionalHallsSubtotal +
      ledger.additionalSessionsSubtotal +
      ledger.inclusionsSubtotal;
  const cgst = invoice?.cgstAmount ?? Math.round(ledger.totalApplicableGst / 2);
  const sgst = invoice?.sgstAmount ?? ledger.totalApplicableGst - cgst;
  const totalAmt = invoice?.totalAmount ?? ledger.computedFinalBillValue;
  const advanceAdj = invoice?.advanceAdjusted ?? (enquiry.advancePaidAmount || enquiry.advanceAmount || 0);
  const balanceDue = invoice?.netPayable ?? Math.max(0, totalAmt - advanceAdj);

  drawTotalsSummary(doc, ctx, [
    { label: 'Taxable Subtotal', value: formatPdfINR(subtotal) },
    { label: `CGST (${(invoice?.cgstRate ?? taxPct / 2)}%)`, value: formatPdfINR(cgst) },
    { label: `SGST (${(invoice?.sgstRate ?? taxPct / 2)}%)`, value: formatPdfINR(sgst) },
    { label: 'GRAND TOTAL (INCL. GST)', value: formatPdfINR(totalAmt), highlight: true },
    { label: 'Less: Advances & Settlements Paid', value: formatPdfINR(advanceAdj) },
    { label: 'Net Balance Payable', value: formatPdfINR(balanceDue) },
  ]);

  const invoiceReceipts = enquiry.paymentReceipts || [];
  if (invoiceReceipts.length > 0) {
    drawInfoBox(
      doc,
      ctx,
      'Payment & Settlement Mode Breakdown',
      invoiceReceipts.slice(0, 8).map((r) => {
        const refText = r.transactionRef ? ` | Ref: ${r.transactionRef}` : '';
        return `${r.receiptNo} (${r.paymentType}) - ${r.settlementMode}${refText}: ${formatPdfINR(r.amount)}`;
      })
    );
  }

  if (proformaSettings) {
    drawInfoBox(doc, ctx, 'Remittance & Declaration', [
      `Bank: ${proformaSettings.bankName} | A/C: ${proformaSettings.accountNumber} | IFSC: ${proformaSettings.ifscCode} | UPI: ${proformaSettings.upiVpa}`,
      `This is a computer-generated GST Tax Invoice issued by ${header.propertyName}.`,
    ]);
  }

  ensurePdfSpace(doc, ctx, 16);
  ctx.y += 4;
  doc.setDrawColor(148, 163, 184);
  doc.line(ctx.marginX, ctx.y + 8, ctx.marginX + 52, ctx.y + 8);
  doc.line(ctx.pageWidth - ctx.marginX - 52, ctx.y + 8, ctx.pageWidth - ctx.marginX, ctx.y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text('Guest / Client Signature', ctx.marginX, ctx.y + 12);
  doc.text(
    sanitizePdfText(`For ${header.propertyName}`),
    ctx.pageWidth - ctx.marginX,
    ctx.y + 12,
    { align: 'right' }
  );

  stampPageFooters(doc, header, `GST Tax Invoice ${invoiceNo}`);

  const safeInv = invoiceNo.replace(/[^A-Z0-9-]/gi, '');
  const filename = `TaxInvoice_${safeInv}.pdf`;

  if (options.download !== false) {
    triggerPdfDownload(doc, filename);
  }
  return { doc, filename };
}
