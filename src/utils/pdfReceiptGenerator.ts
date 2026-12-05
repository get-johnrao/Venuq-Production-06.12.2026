import { jsPDF } from 'jspdf';
import { Enquiry, PaymentReceipt, HotelUnit } from '../types';
import {
  createPdfCursor,
  drawDynamicTable,
  drawInfoBox,
  drawPropertyBannerHeader,
  drawTotalsSummary,
  drawTwoColumnCard,
  ensurePdfSpace,
  formatPdfINR,
  resolvePropertyHeader,
  sanitizePdfText,
  stampPageFooters,
  triggerPdfDownload,
} from './pdfLayoutCore';

export interface GenerateReceiptPdfOptions {
  download?: boolean;
}

/**
 * Generates an official zero-overlap Advance / Cashier Payment Receipt PDF.
 * Always displays the active property's name, address, and GSTIN (never hardcoded hotel names).
 */
export function generatePaymentReceiptPdf(
  receipt: PaymentReceipt,
  enquiry: Enquiry,
  unit?: HotelUnit,
  options: GenerateReceiptPdfOptions = { download: true }
): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const ctx = createPdfCursor(doc, 14, 14, 18);
  const header = resolvePropertyHeader(unit);

  const dateFormatted = new Date(receipt.timestamp || receipt.date || new Date().toISOString()).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  drawPropertyBannerHeader(
    doc,
    ctx,
    header,
    'OFFICIAL PAYMENT RECEIPT',
    [
      `Receipt No: ${receipt.receiptNo}`,
      `Enquiry Ref: #${receipt.enquiryRefNo || enquiry.refNo}`,
      `Date: ${dateFormatted}`,
      `Status: ${receipt.verificationStatus || enquiry.advanceVerificationStatus || 'Recorded'}`,
    ],
    [5, 150, 105] // Emerald-600
  );

  drawTwoColumnCard(
    doc,
    ctx,
    'Received From (Client)',
    [
      { label: 'Client Name:', value: receipt.guestName || enquiry.guestName || '-' },
      { label: 'Company:', value: receipt.companyName || enquiry.companyName || 'Individual / Private Patron' },
      { label: 'Mobile:', value: enquiry.guestMobileMain || '-' },
      { label: 'Email:', value: enquiry.email || '-' },
    ],
    'Booking & Settlement Info',
    [
      { label: 'Venue / Hall:', value: enquiry.hallName || '-' },
      { label: 'Event Date:', value: `${enquiry.eventDate || '-'} (${enquiry.session || '-'})` },
      { label: 'Event Type:', value: enquiry.eventType || '-' },
      { label: 'Payment Mode:', value: receipt.settlementMode || 'Bank Transfer' },
      { label: 'UTR / Ref:', value: receipt.transactionRef || 'Cash / Direct' },
    ]
  );

  const description =
    receipt.paymentType === 'Advance'
      ? `Banquet Advance Token Deposit (${receipt.settlementMode}${receipt.transactionRef ? ` - Ref: ${receipt.transactionRef}` : ''})`
      : `Banquet ${receipt.paymentType || 'Payment Settlement'} (${receipt.settlementMode}${receipt.transactionRef ? ` - Ref: ${receipt.transactionRef}` : ''})`;

  drawDynamicTable(
    doc,
    ctx,
    [
      { header: 'Payment Particulars', widthRatio: 0.62, align: 'left' },
      { header: 'Settlement Mode', widthRatio: 0.18, align: 'center' },
      { header: 'Amount (INR)', widthRatio: 0.2, align: 'right' },
    ],
    [[description, receipt.settlementMode || '-', formatPdfINR(receipt.amount)]]
  );

  const estimatedBill = Number(enquiry.finalBillValue || 0);
  const totalAdvancePaid = Number(enquiry.advancePaidAmount || receipt.amount || 0);
  const balanceDue = Math.max(0, estimatedBill - totalAdvancePaid);

  drawTotalsSummary(doc, ctx, [
    { label: 'Amount Received (This Receipt)', value: formatPdfINR(receipt.amount), highlight: true },
    ...(estimatedBill > 0
      ? [
          { label: 'Estimated Event Total', value: formatPdfINR(estimatedBill) },
          { label: 'Cumulative Advance Paid', value: formatPdfINR(totalAdvancePaid) },
          { label: 'Estimated Balance Due', value: formatPdfINR(balanceDue) },
        ]
      : []),
  ]);

  const auditNotes: string[] = [
    `Posted By: ${receipt.receivedBy || 'Banquet Operations'} (${dateFormatted})`,
  ];
  if (receipt.verifiedBy || enquiry.advanceVerifiedBy) {
    auditNotes.push(`Verified By Accounts: ${receipt.verifiedBy || enquiry.advanceVerifiedBy}`);
  } else {
    auditNotes.push('Accounts Verification Status: Pending Accounts Manager receipt confirmation.');
  }
  if (receipt.notes) {
    auditNotes.push(`Remarks: ${receipt.notes}`);
  }
  auditNotes.push('Subject to realization of bank transfer / cheque / UPI settlement.');

  drawInfoBox(doc, ctx, 'Verification & Cashier Notes', auditNotes, {
    fillRgb: [236, 253, 245],
    borderRgb: [167, 243, 208],
    titleRgb: [4, 120, 87],
  });

  ensurePdfSpace(doc, ctx, 18);
  ctx.y += 4;
  doc.setDrawColor(148, 163, 184);
  doc.line(ctx.marginX, ctx.y + 8, ctx.marginX + 52, ctx.y + 8);
  doc.line(ctx.pageWidth - ctx.marginX - 52, ctx.y + 8, ctx.pageWidth - ctx.marginX, ctx.y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Depositor / Guest Signature', ctx.marginX, ctx.y + 12);
  doc.text(
    sanitizePdfText(`Authorised Signatory (${header.propertyName})`),
    ctx.pageWidth - ctx.marginX,
    ctx.y + 12,
    { align: 'right' }
  );

  stampPageFooters(doc, header, `Payment Receipt ${receipt.receiptNo}`);

  const safeRef = (receipt.receiptNo || enquiry.refNo || 'RCPT').replace(/[^a-zA-Z0-9-_]/g, '_');
  const filename = `Receipt_${safeRef}.pdf`;

  if (options.download !== false) {
    triggerPdfDownload(doc, filename);
  }

  return { doc, filename };
}
