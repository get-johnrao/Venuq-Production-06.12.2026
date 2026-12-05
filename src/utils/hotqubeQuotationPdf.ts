import jsPDF from 'jspdf';
import type { HotQubeQuotation, HotQubeWorkspaceConfig } from '../types/hotqubeCrm';
import { DEFAULT_HOTQUBE_WORKSPACE_CONFIG } from './hotqubeCrmEngine';

function formatPdfCurrency(amount: number): string {
  const rounded = Math.round(Number(amount) || 0);
  return `Rs. ${rounded.toLocaleString('en-IN')}`;
}

export function generateHotQubeQuotationPdf(
  quotation: HotQubeQuotation,
  config: HotQubeWorkspaceConfig = DEFAULT_HOTQUBE_WORKSPACE_CONFIG
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Brand header band
  doc.setFillColor(15, 23, 42); // Slate-900
  doc.rect(0, 0, pageWidth, 34, 'F');

  // Dual Logo Mark: VQ monogram badge
  doc.setFillColor(13, 148, 136); // Teal-600
  doc.roundedRect(margin, 8, 16, 16, 2.5, 2.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('VQ', margin + 8, 18, { align: 'center' });

  // Product + Company Titles
  doc.setFontSize(15);
  doc.text(config.productName || 'VenuQ Smart Venue Management', margin + 21, 14.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(`${config.companyName}  |  ${config.companyTagline || 'SaaS Operations'}`, margin + 21, 20.5);

  // Right-aligned contact metadata
  doc.setFontSize(8);
  const contactLines = [
    config.companyPhone,
    config.companyEmail,
    config.companyWebsite,
    config.companyGstin ? `GSTIN: ${config.companyGstin}` : '',
  ].filter(Boolean);
  let cy = 10.5;
  for (const line of contactLines) {
    doc.text(line, pageWidth - margin, cy, { align: 'right' });
    cy += 4.3;
  }

  // Quotation Metadata Strip
  let y = 42;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 18, 2, 2, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('COMMERCIAL QUOTATION', margin + 4, y + 7.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Ref: ${quotation.refNo}   |   Revision: Rev ${quotation.revision}   |   Status: ${quotation.status}`,
    margin + 4,
    y + 13.5
  );

  const issueDate = (quotation.updatedAt || quotation.createdAt || '').slice(0, 10);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(`Date: ${issueDate}`, pageWidth - margin - 4, y + 7.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`Valid Until: ${quotation.validUntil || '15 Days'}`, pageWidth - margin - 4, y + 13.5, {
    align: 'right',
  });

  // Two-column Customer & Licence Entitlements Section
  y += 24;
  const colW = (contentWidth - 6) / 2;

  // Left card: Customer Details
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin, y, colW, 38, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(13, 148, 136);
  doc.text('PREPARED FOR', margin + 4, y + 6);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10.5);
  doc.text(quotation.customerName || 'Prospective Venue', margin + 4, y + 12.5, {
    maxWidth: colW - 8,
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const custLines = [
    quotation.organisationName,
    quotation.contactPerson ? `Attn: ${quotation.contactPerson}` : '',
    [quotation.contactPhone, quotation.contactEmail].filter(Boolean).join('  |  '),
    quotation.city,
    quotation.enquiryRefNo ? `Enquiry Ref: ${quotation.enquiryRefNo}` : '',
  ].filter(Boolean);
  let ly = y + 18;
  for (const line of custLines.slice(0, 4)) {
    doc.text(line, margin + 4, ly, { maxWidth: colW - 8 });
    ly += 4.6;
  }

  // Right card: Licence Details
  const rightX = margin + colW + 6;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(rightX, y, colW, 38, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(13, 148, 136);
  doc.text('LICENCE ENTITLEMENTS', rightX + 4, y + 6);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10.5);
  doc.text(`${quotation.tier} Subscription Plan`, rightX + 4, y + 12.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const totalUsers = quotation.summary.includedUsernames + quotation.additionalUsernames;
  const licLines = [
    `Properties: ${quotation.propertyCount}   |   Bookable Halls: ${quotation.hallCount}`,
    `Departments: ${quotation.departments}   |   Total Usernames: ${totalUsers}`,
    `(${quotation.summary.includedUsernames} included + ${quotation.additionalUsernames} additional)`,
    `Complimentary Free Trial: ${quotation.summary.freeTrialDays} days`,
  ];
  let ry = y + 18;
  for (const line of licLines) {
    doc.text(line, rightX + 4, ry, { maxWidth: colW - 8 });
    ry += 4.6;
  }

  // Commercial Breakdown Table
  y += 45;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('COMMERCIAL SUMMARY', margin, y);
  y += 3.5;

  // Table header
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, contentWidth, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8.5);
  doc.text('Commercial Line Item', margin + 4, y + 5.3);
  doc.text('Details', margin + 96, y + 5.3);
  doc.text('Amount (INR)', pageWidth - margin - 4, y + 5.3, { align: 'right' });
  y += 8;

  const s = quotation.summary;
  const tableRows: { label: string; detail: string; amount: string; highlight?: boolean }[] = [
    {
      label: 'Property Licence / Month',
      detail:
        quotation.pricingMode === 'flat_base'
          ? `Base up to ${quotation.maxBaseHalls} halls (${formatPdfCurrency(quotation.baseMonthlyRate)})`
          : `${quotation.hallCount} halls x ${formatPdfCurrency(quotation.perHallMonthlyRate)}/hall`,
      amount: formatPdfCurrency(s.propertyLicenceMonthly),
    },
    {
      label: 'Additional User Fees / Month',
      detail: `${quotation.additionalUsernames} extra usernames x ${formatPdfCurrency(
        quotation.additionalUserMonthlyRate
      )}`,
      amount: formatPdfCurrency(s.additionalUserFeesMonthly),
    },
    {
      label: 'Monthly Recurring Discount',
      detail: `${quotation.discountPercent}% property licence discount`,
      amount: s.monthlyRecurringDiscount > 0 ? `-${formatPdfCurrency(s.monthlyRecurringDiscount)}` : 'Rs. 0',
    },
    {
      label: 'Effective Monthly Subscription',
      detail: `Includes ${s.includedUsernames} base usernames & ${s.freeTrialDays}-day trial`,
      amount: formatPdfCurrency(s.effectiveMonthlySubscription),
      highlight: true,
    },
    {
      label: `Subscription Period (${quotation.billingPeriodMonths} Month${quotation.billingPeriodMonths > 1 ? 's' : ''})`,
      detail: `${formatPdfCurrency(s.effectiveMonthlySubscription)} x ${quotation.billingPeriodMonths} months`,
      amount: formatPdfCurrency(s.periodSubscriptionSubtotal),
    },
    {
      label: 'One-Time Implementation & Onboarding',
      detail: 'Master setup, hall configuration & staff training',
      amount: formatPdfCurrency(s.implementationCharge),
    },
    {
      label: quotation.includeGst ? `GST (${quotation.gstPercent}%)` : 'GST (Not Applicable / Excluded)',
      detail: quotation.includeGst ? `Applied on ${formatPdfCurrency(s.taxableAmount)}` : 'Illustrative tax excluded',
      amount: formatPdfCurrency(s.gstAmount),
    },
  ];

  tableRows.forEach((row, idx) => {
    if (row.highlight) {
      doc.setFillColor(240, 253, 250);
    } else if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
    } else {
      doc.setFillColor(255, 255, 255);
    }
    doc.rect(margin, y, contentWidth, 8, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 8, margin + contentWidth, y + 8);

    doc.setFont('helvetica', row.highlight ? 'bold' : 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(row.label, margin + 4, y + 5.3);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(row.detail, margin + 96, y + 5.3, { maxWidth: 52 });
    doc.setFont('helvetica', row.highlight ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(row.amount, pageWidth - margin - 4, y + 5.3, { align: 'right' });
    y += 8;
  });

  // Grand Total Banner
  doc.setFillColor(13, 148, 136);
  doc.rect(margin, y, contentWidth, 11, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('TOTAL QUOTATION VALUE', margin + 4, y + 7);
  doc.setFontSize(12);
  doc.text(formatPdfCurrency(s.totalQuotationValue), pageWidth - margin - 4, y + 7.2, {
    align: 'right',
  });
  y += 18;

  // Enabled Modules Section
  if (quotation.enabledModules && quotation.enabledModules.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('INCLUDED VENUQ MODULES', margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(51, 65, 85);

    const half = Math.ceil(quotation.enabledModules.length / 2);
    const leftMods = quotation.enabledModules.slice(0, half);
    const rightMods = quotation.enabledModules.slice(half);
    const maxRows = Math.max(leftMods.length, rightMods.length);
    for (let i = 0; i < maxRows; i += 1) {
      if (leftMods[i]) doc.text(`•  ${leftMods[i]}`, margin + 2, y);
      if (rightMods[i]) doc.text(`•  ${rightMods[i]}`, margin + contentWidth / 2 + 2, y);
      y += 4.6;
    }
    y += 4;
  }

  // Commercial Notes & Terms
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('COMMERCIAL TERMS & ONBOARDING NOTES', margin, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);

  const terms = [
    quotation.commercialNotes ||
      'Includes guided onboarding, property & hall master setup, and banquet team training.',
    `1. Free Trial: ${s.freeTrialDays} days full-feature evaluation with zero obligation before paid conversion.`,
    '2. Data Ownership: Your venue bookings, customer ledger, and documents remain exclusively isolated to your property.',
    '3. Activation & Billing: Subscription activates upon confirmation and payment receipt; renewals receive automated reminders.',
  ];
  for (const term of terms) {
    const wrapped = doc.splitTextToSize(term, contentWidth);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4 + 1.5;
  }

  // Footer
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, pageHeight - 18, pageWidth - margin, pageHeight - 18);
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${config.companyName}  ·  ${config.productName}  ·  Generated from HotQube Business Console`,
    margin,
    pageHeight - 12
  );
  doc.text(
    `Ref: ${quotation.refNo} (Rev ${quotation.revision})`,
    pageWidth - margin,
    pageHeight - 12,
    { align: 'right' }
  );

  const safeRef = (quotation.refNo || 'Quotation').replace(/[^a-zA-Z0-9_-]/g, '-');
  doc.save(`HotQube_Quotation_${safeRef}_Rev${quotation.revision}.pdf`);
}
