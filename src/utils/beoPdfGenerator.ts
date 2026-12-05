import { jsPDF } from 'jspdf';
import {
  Enquiry,
  VenueHall,
  QuotationSettingsConfig,
  BeoPresetsMasterConfig,
  HotelUnit,
} from '../types';
import { countBanquetMenuDishes, isHallRentalBillingMode } from './banquetMenuBuilder';
import { REDACTED_TEXT } from './rbacPolicy';
import {
  createPdfCursor,
  drawDynamicTable,
  drawInfoBox,
  drawPropertyBannerHeader,
  drawSectionHeading,
  drawTwoColumnCard,
  ensurePdfSpace,
  formatPdfINR,
  resolvePropertyHeader,
  sanitizePdfText,
  stampPageFooters,
  triggerPdfDownload,
} from './pdfLayoutCore';

export interface GenerateBEOOptions {
  download?: boolean;
  beoPresets?: BeoPresetsMasterConfig;
  activeUnit?: HotelUnit;
  canViewConfidential?: boolean;
}

/**
 * Generates an official zero-overlap Banquet Function Prospectus (FP / BEO) PDF.
 * Always prioritizes activeUnit property branding and enforces REDACTED masking when restricted.
 */
export const generateBEOPdf = (
  enquiry: Enquiry,
  venue: VenueHall | undefined,
  settings?: QuotationSettingsConfig,
  options: GenerateBEOOptions = { download: true }
): { doc: jsPDF; filename: string } => {
  const beoPresets = options.beoPresets;
  const activeUnit = options.activeUnit;
  const canViewConfidential = options.canViewConfidential === true;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const ctx = createPdfCursor(doc, 14, 14, 18);
  const header = resolvePropertyHeader(activeUnit, settings);

  const beo = enquiry.fpDetails || enquiry.beoDetails || {};
  const menuSpec =
    enquiry.fpDetails?.banquetMenuSpec ||
    enquiry.beoDetails?.banquetMenuSpec ||
    enquiry.banquetMenuSpec;
  const isHallRental = isHallRentalBillingMode(enquiry.rateBillingType);
  const totalMenuDishes = countBanquetMenuDishes(menuSpec);

  drawPropertyBannerHeader(
    doc,
    ctx,
    header,
    'FUNCTION PROSPECTUS (FP / BEO)',
    [
      `FP Ref: #${enquiry.refNo}`,
      `Event Date: ${enquiry.eventDate || 'TBD'}`,
      `Status: ${enquiry.isFpPublished || enquiry.fpReleased ? 'Published & Locked' : enquiry.status}`,
      `Billing Mode: ${isHallRental ? 'Hall Rental' : 'F&B Fullstack'}`,
    ],
    [15, 118, 110]
  );

  // SECTION 1: BOOKING & EVENT SPECIFICATIONS
  drawSectionHeading(doc, ctx, '1. Booking & Event Specifications');
  drawTwoColumnCard(
    doc,
    ctx,
    'Client / Host Details',
    [
      { label: 'Guest / Host:', value: enquiry.guestName || 'Valued Patron' },
      { label: 'Company / Group:', value: enquiry.companyName || 'Private Function' },
      {
        label: 'Contact Mobile:',
        value: canViewConfidential ? enquiry.guestMobileMain || 'N/A' : REDACTED_TEXT,
      },
      {
        label: 'Contact Email:',
        value: canViewConfidential ? enquiry.email || 'N/A' : REDACTED_TEXT,
      },
      { label: 'Event Type:', value: enquiry.eventType || 'Banquet Event' },
      {
        label: 'Welcome Board:',
        value: enquiry.boardToRead || enquiry.functionBanner || enquiry.guestName || '-',
      },
    ],
    'Venue & Schedule',
    [
      {
        label: 'Booking Owner:',
        value: enquiry.accountHandler || enquiry.firstContactPerson || 'Banquet Sales',
      },
      { label: 'Event Date:', value: enquiry.eventDate || 'TBD' },
      { label: 'Session Slot:', value: enquiry.session || 'Full Day' },
      { label: 'Primary Hall:', value: enquiry.hallName || venue?.name || '-' },
      {
        label: 'Pax Count:',
        value: `G.Pax ${enquiry.gPax || 0}${enquiry.expPax ? ` (Expected ${enquiry.expPax})` : ''}`,
      },
      { label: 'Seating Style:', value: enquiry.seatingArrangement || 'Cluster' },
    ]
  );

  if (enquiry.secondaryHalls && enquiry.secondaryHalls.length > 0) {
    drawInfoBox(
      doc,
      ctx,
      'Additional / Auxiliary Halls Allocated (Hall #1)',
      enquiry.secondaryHalls.map(
        (sh, idx) =>
          `${idx + 1}. ${sh.hallName} | Session: ${sh.timingType === 'custom' ? sh.customTiming : sh.session || enquiry.session} | Purpose: ${sh.purpose || 'Auxiliary Hall'}`
      )
    );
  }

  const extraBookedHalls = (enquiry.hallBookings || []).slice(1);
  if (extraBookedHalls.length > 0) {
    drawSectionHeading(
      doc,
      ctx,
      `Multi-Hall Operational Schedule (${extraBookedHalls.length + 1} Halls Total)`
    );
    extraBookedHalls.forEach((hb, idx) => {
      const lines: string[] = [
        `Schedule: ${hb.eventDate || enquiry.eventDate} | Slot: ${hb.session} | Seating: ${hb.seatingArrangement || 'Theatre'} | Pax: ${hb.gPax || 0}`,
        `Mode: ${hb.rateBillingType}${!isHallRentalBillingMode(hb.rateBillingType) ? ` | Culinary Plan: ${hb.menu || 'Veg'}` : ''}`,
      ];
      if (hb.secondaryHalls && hb.secondaryHalls.length > 0) {
        lines.push(
          `Auxiliary Spaces: ${hb.secondaryHalls.map((sh) => `${sh.hallName} (${sh.purpose || 'Breakout'})`).join(', ')}`
        );
      }
      if (hb.inclusions && hb.inclusions.length > 0) {
        lines.push(`AV & Inclusions: ${hb.inclusions.join(', ')}`);
      }
      if (!isHallRentalBillingMode(hb.rateBillingType) && hb.banquetMenuSpec?.categories?.length) {
        const courseSummary = hb.banquetMenuSpec.categories
          .map((c) => {
            const items = (c.items || []).filter((it) => it.name && it.name.trim());
            if (!items.length) return '';
            return `${c.categoryName}: ${items.map((it) => it.name.trim()).join(', ')}`;
          })
          .filter(Boolean)
          .join(' | ');
        if (courseSummary) {
          lines.push(`Menu Courses: ${courseSummary}`);
        }
      }
      if (hb.additionalSessions && hb.additionalSessions.length > 0) {
        lines.push(
          `Extra Meal Sessions: ${hb.additionalSessions
            .map((ms) => `${ms.sessionName} (${ms.startTime}-${ms.endTime}, ${ms.paxCount} Pax)`)
            .join('; ')}`
        );
      }
      drawInfoBox(doc, ctx, `Hall #${idx + 2}: ${hb.hallName}`, lines);
    });
  }

  // SECTION 2: CULINARY PRODUCTION (KITCHEN) & BANQUET F&B SERVICE
  drawSectionHeading(
    doc,
    ctx,
    '2. Culinary Production (Kitchen) & Banquet F&B Service - Menu Specifications'
  );

  if (isHallRental) {
    drawInfoBox(doc, ctx, 'Hall Rental Only', [
      'Venue rental booking - no banquet food package scheduled for Kitchen production.',
    ]);
  } else if (menuSpec && menuSpec.categories && menuSpec.categories.length > 0 && totalMenuDishes.totalDishes > 0) {
    const menuRows: string[][] = [];
    menuSpec.categories.forEach((cat) => {
      const validItems = (cat.items || []).filter((it) => it.name && it.name.trim().length > 0);
      if (validItems.length === 0) return;
      const dishSummary = validItems
        .map((it) => `${it.name.trim()} [${it.dietary === 'Non-Veg' ? 'NV' : 'Veg'}]`)
        .join(', ');
      menuRows.push([cat.categoryName || 'Course', dishSummary]);
    });
    drawDynamicTable(
      doc,
      ctx,
      [
        { header: 'Course Category', widthRatio: 0.28, align: 'left' },
        { header: 'Approved Dish Specification (No Prices)', widthRatio: 0.72, align: 'left' },
      ],
      menuRows
    );
  } else {
    const legacyMenuLines: string[] = [];
    if (enquiry.menu) legacyMenuLines.push(`Selected Package: ${enquiry.menu}`);
    if (beo.welcomeDrinks && beo.welcomeDrinks.length > 0) {
      legacyMenuLines.push(`Welcome Drinks: ${beo.welcomeDrinks.join(', ')}`);
    }
    if (beo.menuItemsSelected && beo.menuItemsSelected.length > 0) {
      legacyMenuLines.push(`Selected Dishes: ${beo.menuItemsSelected.join(', ')}`);
    }
    if (beo.liveCounters && beo.liveCounters.length > 0) {
      legacyMenuLines.push(`Live Counters: ${beo.liveCounters.join(', ')}`);
    }
    if (beo.dessertsSpecial && beo.dessertsSpecial.length > 0) {
      legacyMenuLines.push(`Special Desserts: ${beo.dessertsSpecial.join(', ')}`);
    }
    drawInfoBox(
      doc,
      ctx,
      'Culinary Specification',
      legacyMenuLines.length > 0 ? legacyMenuLines : ['Standard Banquet Menu as per Sales Agreement.']
    );
  }

  if (enquiry.additionalSessions && enquiry.additionalSessions.length > 0) {
    drawSectionHeading(
      doc,
      ctx,
      '2B. Additional Meal Sessions — Multi-Day Venue & Culinary Schedule (No Prices)'
    );
    const msRows: string[][] = enquiry.additionalSessions.map((ms) => {
      const courseParts: string[] = [];
      (ms.menuSpec?.categories || []).forEach((cat) => {
        const valid = (cat.items || []).filter((it) => it.name && it.name.trim());
        if (valid.length > 0) {
          courseParts.push(
            `${cat.categoryName}: ${valid
              .map((it) => `${it.name.trim()} [${it.dietary === 'Non-Veg' ? 'NV' : 'Veg'}]`)
              .join(', ')}`
          );
        }
      });
      if (ms.serviceNotes) {
        courseParts.push(`Notes: ${ms.serviceNotes}`);
      }
      return [
        `${ms.sessionName}\n${ms.eventDate} | ${ms.startTime}-${ms.endTime}`,
        `${ms.hallName}\n${ms.paxCount} Pax`,
        courseParts.length > 0 ? courseParts.join(' | ') : `${ms.menuCategory} Menu`,
      ];
    });
    drawDynamicTable(
      doc,
      ctx,
      [
        { header: 'Session & Timing', widthRatio: 0.26, align: 'left' },
        { header: 'Food-Service Hall & Pax', widthRatio: 0.22, align: 'left' },
        { header: 'Approved Dish Specification & Service Notes', widthRatio: 0.52, align: 'left' },
      ],
      msRows
    );
  }

  if (beo.chefNotes || beo.specialDietary || beo.spicinessLevel) {
    const culinaryOps: string[] = [];
    if (beo.spicinessLevel) culinaryOps.push(`Spice Profile: ${beo.spicinessLevel}`);
    if (beo.specialDietary) culinaryOps.push(`Special Dietary Instructions: ${beo.specialDietary}`);
    if (beo.chefNotes) culinaryOps.push(`Chef / Kitchen Notes: ${beo.chefNotes}`);
    drawInfoBox(doc, ctx, 'Culinary & Service Execution Notes', culinaryOps);
  }

  // SECTION 3: AUDIO VISUAL, DECOR, ENGINEERING & HOUSEKEEPING
  drawSectionHeading(doc, ctx, '3. Audio-Visual, Engineering, Decor & Housekeeping Brief');
  const avSummaryParts: string[] = [];
  if (beo.cordlessMicsCount) avSummaryParts.push(`${beo.cordlessMicsCount} Cordless Mics`);
  if (beo.collarMicsCount) avSummaryParts.push(`${beo.collarMicsCount} Collar Mics`);
  if (beo.projectorScreensCount) avSummaryParts.push(`${beo.projectorScreensCount} Projector Screen(s)`);
  if (beo.laptopAudioPatch) avSummaryParts.push('Laptop Audio Patch');
  if (beo.djMusicArrangement && beo.djMusicArrangement !== 'None') {
    avSummaryParts.push(`Music: ${beo.djMusicArrangement}`);
  }

  const opsRows: string[][] = [
    [
      'Audio-Visual & Sound',
      avSummaryParts.length > 0 ? avSummaryParts.join(', ') : 'Standard PA & Lighting Setup',
    ],
    [
      'Stage & Podium Setup',
      [
        beo.stageDimensions ? `Stage: ${beo.stageDimensions}` : 'Standard Stage',
        beo.podiumRequired ? 'Podium Required' : '',
        beo.registrationDesk ? 'Registration Desk' : '',
      ]
        .filter(Boolean)
        .join(' | '),
    ],
    [
      'Lighting, AC & Power',
      [
        beo.airConditionPreCoolTime ? `AC Pre-Cool: ${beo.airConditionPreCoolTime}` : '',
        beo.specialLightingNotes || 'Standard Banquet AC & Illumination',
      ]
        .filter(Boolean)
        .join(' | '),
    ],
    [
      'Housekeeping & Linen',
      beo.tableClothColor
        ? `Table Linen: ${beo.tableClothColor} | Pre-Event Hall Sanitation`
        : 'Standard Banquet Linen & Pre-Event Sanitation',
    ],
    [
      'Service Timelines',
      [
        beo.hallAccessTime ? `Hall Access: ${beo.hallAccessTime}` : '',
        beo.guestArrivalTime ? `Guest Arrival: ${beo.guestArrivalTime}` : '',
        beo.buffetOpeningTime ? `Buffet Open: ${beo.buffetOpeningTime}` : '',
      ]
        .filter(Boolean)
        .join(' | ') || `Session Slot: ${enquiry.session}`,
    ],
  ];

  if (beoPresets?.beoFooterDisclaimer) {
    opsRows.push(['Standard Ops Policy', beoPresets.beoFooterDisclaimer]);
  }

  drawDynamicTable(
    doc,
    ctx,
    [
      { header: 'Department / Area', widthRatio: 0.3, align: 'left' },
      { header: 'Operational Specification', widthRatio: 0.7, align: 'left' },
    ],
    opsRows
  );

  // SECTION 4: COMMERCIAL SUMMARY (STRICTLY REDACTED FOR RESTRICTED ROLES)
  drawSectionHeading(doc, ctx, '4. Commercial & Billing Instructions');
  if (!canViewConfidential) {
    drawInfoBox(
      doc,
      ctx,
      'Restricted Commercial View',
      [
        `Commercial tariffs, billing totals, and client contact numbers are masked as ${REDACTED_TEXT} under Operational Confidentiality Governance.`,
      ],
      {
        fillRgb: [255, 251, 235],
        borderRgb: [253, 230, 138],
        titleRgb: [180, 83, 9],
      }
    );
  } else {
    const totalEst = Number(enquiry.finalBillValue || 0);
    const advPaid = Number(enquiry.advancePaidAmount || enquiry.advanceAmount || 0);
    const balance = Math.max(0, totalEst - advPaid);
    drawTwoColumnCard(
      doc,
      ctx,
      'Commercial Structure',
      [
        { label: 'Billing Type:', value: isHallRental ? 'Hall Rental' : 'F&B Fullstack' },
        {
          label: 'Negotiated Rate:',
          value: enquiry.quotedBaseRate ? formatPdfINR(enquiry.quotedBaseRate) : 'As per Contract',
        },
        {
          label: 'GST Rate:',
          value: enquiry.taxRatePercent !== undefined ? `${enquiry.taxRatePercent}% GST` : 'Standard GST',
        },
      ],
      'Payment Status',
      [
        { label: 'Estimated Total:', value: totalEst ? formatPdfINR(totalEst) : 'Pending' },
        { label: 'Advance Paid:', value: formatPdfINR(advPaid) },
        { label: 'Balance Payable:', value: formatPdfINR(balance) },
      ]
    );
  }

  stampPageFooters(doc, header, `Function Prospectus #${enquiry.refNo}`);

  const safeUnit = (header.unitCode || 'UNIT').replace(/[^A-Z0-9]/gi, '');
  const safeRef = (enquiry.refNo || 'FP').replace(/[^A-Z0-9-]/gi, '');
  const filename = `FunctionProspectus_${safeUnit}_${safeRef}.pdf`;

  if (options.download !== false) {
    triggerPdfDownload(doc, filename);
  }

  return { doc, filename };
};
