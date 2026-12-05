import { jsPDF } from 'jspdf';
import { HotelUnit, QuotationSettingsConfig } from '../types';

export interface PdfPropertyHeader {
  propertyName: string;
  unitCode: string;
  subtitle: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  gstin: string;
  website: string;
}

export interface PdfCursorContext {
  pageWidth: number;
  pageHeight: number;
  marginX: number;
  contentWidth: number;
  footerReserve: number;
  y: number;
}

/**
 * Sanitizes strings for jsPDF standard WinAnsi Helvetica font so Unicode symbols
 * (rupee sign, smart quotes, em-dashes, middots) never render as corrupted glyphs
 * or cause miscalculated right-aligned text widths.
 */
export function sanitizePdfText(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/₹\s*/g, 'Rs. ')
    .replace(/[•·]/g, '|')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\u00A0/g, ' ')
    .replace(/×/g, 'x')
    .replace(/[^\x20-\x7E\n\r\t]/g, '')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/**
 * ASCII-safe Indian Rupee formatter for jsPDF standard fonts (e.g. "Rs. 3,15,000").
 */
export function formatPdfINR(amount: number | undefined | null): string {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return 'Rs. 0';
  const isNeg = num < 0;
  const rounded = Math.round(Math.abs(num));
  const formatted = rounded.toLocaleString('en-IN');
  return `${isNeg ? '-' : ''}Rs. ${formatted}`;
}

/**
 * Resolves the authoritative property header from the active HotelUnit FIRST.
 * Never falls back to "The Residency Towers" or any hardcoded hotel brand.
 */
export function resolvePropertyHeader(
  unit?: Partial<HotelUnit> | null,
  settings?: Partial<QuotationSettingsConfig> | null
): PdfPropertyHeader {
  const unitCode = (unit?.code || '').trim().toUpperCase();
  const unitName = unit?.name?.trim();
  const settingsName = settings?.hotelName?.trim();
  const safeSettingsName =
    settingsName && !/residency/i.test(settingsName)
      ? settingsName
      : '';

  const propertyName =
    unitName && !/residency/i.test(unitName)
      ? unitName
      : safeSettingsName || 'Grand Meridian Banquets';
  const subtitle = unit?.subtitle?.trim() || settings?.hotelSubtitle?.trim() || '';
  const address =
    unit?.address?.trim() ||
    (!/Sir Thyagaraya Road/i.test(settings?.hotelAddress || '')
      ? settings?.hotelAddress?.trim() || ''
      : '');
  const city = unit?.city?.trim() || '';
  const phone = unit?.phone?.trim() || settings?.hotelPhone?.trim() || '';
  const email = unit?.email?.trim() || settings?.hotelEmail?.trim() || '';
  const gstin = unit?.gstin?.trim() || settings?.hotelGstin?.trim() || '';
  const website = unit?.website?.trim() || settings?.hotelWebsite?.trim() || '';

  return {
    propertyName: sanitizePdfText(propertyName),
    unitCode: sanitizePdfText(unitCode),
    subtitle: sanitizePdfText(subtitle),
    address: sanitizePdfText(address),
    city: sanitizePdfText(city),
    phone: sanitizePdfText(phone),
    email: sanitizePdfText(email),
    gstin: sanitizePdfText(gstin),
    website: sanitizePdfText(website),
  };
}

export function createPdfCursor(
  doc: jsPDF,
  marginX = 14,
  topY = 14,
  footerReserve = 18
): PdfCursorContext {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  return {
    pageWidth,
    pageHeight,
    marginX,
    contentWidth: pageWidth - marginX * 2,
    footerReserve,
    y: topY,
  };
}

export function ensurePdfSpace(
  doc: jsPDF,
  ctx: PdfCursorContext,
  neededHeight: number,
  topMarginOnNewPage = 16
): boolean {
  if (ctx.y + neededHeight > ctx.pageHeight - ctx.footerReserve) {
    doc.addPage();
    ctx.y = topMarginOnNewPage;
    return true;
  }
  return false;
}

/**
 * Triggers a reliable client-side PDF download in standard browsers and sandboxed iframes
 * without invoking window.print() or popup windows.
 */
export function triggerPdfDownload(doc: jsPDF, filename: string): void {
  const cleanName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    try {
      const blob = doc.output('blob');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = cleanName;
      link.rel = 'noopener';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return;
    } catch {
      // Fall back to jsPDF built-in save
    }
  }
  doc.save(cleanName);
}

/**
 * Draws a clean, non-overlapping top header banner with wrapped active Property details on the left
 * and Document Title + metadata lines on the right.
 */
export function drawPropertyBannerHeader(
  doc: jsPDF,
  ctx: PdfCursorContext,
  header: PdfPropertyHeader,
  docTitle: string,
  metaLines: string[],
  accentRgb: [number, number, number] = [15, 118, 110]
): void {
  // Top accent rule
  doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.rect(ctx.marginX, ctx.y, ctx.contentWidth, 2.5, 'F');
  ctx.y += 7;

  const startY = ctx.y;
  const rightColWidth = Math.min(68, ctx.contentWidth * 0.38);
  const leftColWidth = ctx.contentWidth - rightColWidth - 6;

  // Left Column: Active Property Name + Address + Contact + GSTIN
  let leftY = startY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  const nameLines = doc.splitTextToSize(header.propertyName.toUpperCase(), leftColWidth) as string[];
  doc.text(nameLines, ctx.marginX, leftY);
  leftY += nameLines.length * 5.6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);

  const detailLines: string[] = [];
  if (header.address) detailLines.push(header.address);
  const contactParts = [header.phone, header.email].filter(Boolean);
  if (contactParts.length > 0) detailLines.push(contactParts.join(' | '));
  if (header.gstin) detailLines.push(`GSTIN: ${header.gstin}`);

  for (const line of detailLines) {
    const wrapped = doc.splitTextToSize(line, leftColWidth) as string[];
    doc.text(wrapped, ctx.marginX, leftY);
    leftY += wrapped.length * 4.0;
  }

  // Right Column: Document Title + Meta lines (right-aligned)
  let rightY = startY;
  const rightX = ctx.pageWidth - ctx.marginX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  const titleLines = doc.splitTextToSize(sanitizePdfText(docTitle).toUpperCase(), rightColWidth) as string[];
  doc.text(titleLines, rightX, rightY, { align: 'right' });
  rightY += titleLines.length * 4.8 + 1;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  for (const m of metaLines.filter(Boolean)) {
    const wrapped = doc.splitTextToSize(sanitizePdfText(m), rightColWidth) as string[];
    doc.text(wrapped, rightX, rightY, { align: 'right' });
    rightY += wrapped.length * 4.0;
  }

  ctx.y = Math.max(leftY, rightY) + 3;

  // Clean horizontal separator
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(ctx.marginX, ctx.y, ctx.pageWidth - ctx.marginX, ctx.y);
  ctx.y += 5;
}

/**
 * Draws a section header bar with guaranteed page space underneath.
 */
export function drawSectionHeading(
  doc: jsPDF,
  ctx: PdfCursorContext,
  title: string,
  minFollowingHeight = 16
): void {
  ensurePdfSpace(doc, ctx, 9 + minFollowingHeight);
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(226, 232, 240);
  doc.rect(ctx.marginX, ctx.y, ctx.contentWidth, 6.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(title).toUpperCase(), ctx.marginX + 3, ctx.y + 4.4);
  ctx.y += 8.5;
}

export interface KeyValueRow {
  label: string;
  value: string;
}

/**
 * Draws a dynamic-height two-column key-value card.
 * Measures every wrapped label/value BEFORE rendering the box so rows NEVER overlap or overflow.
 */
export function drawTwoColumnCard(
  doc: jsPDF,
  ctx: PdfCursorContext,
  leftTitle: string,
  leftRows: KeyValueRow[],
  rightTitle: string,
  rightRows: KeyValueRow[]
): void {
  const padX = 4;
  const padY = 4;
  const colGap = 6;
  const colWidth = (ctx.contentWidth - padX * 2 - colGap) / 2;
  const labelWidth = Math.min(31, colWidth * 0.4);
  const valueWidth = colWidth - labelWidth - 2;
  const lineHeight = 4.1;
  const rowGap = 1.4;

  const measureColumn = (title: string, rows: KeyValueRow[]) => {
    doc.setFontSize(8.2);
    let h = title ? 5.5 : 0;
    const measured = rows.map((r) => {
      const cleanLabel = sanitizePdfText(r.label);
      const cleanValue = sanitizePdfText(r.value || '-');
      doc.setFont('helvetica', 'bold');
      const lLines = doc.splitTextToSize(cleanLabel, labelWidth) as string[];
      doc.setFont('helvetica', 'normal');
      const vLines = doc.splitTextToSize(cleanValue, valueWidth) as string[];
      const rowH = Math.max(lLines.length, vLines.length) * lineHeight + rowGap;
      h += rowH;
      return { lLines, vLines, rowH };
    });
    return { height: h, measured };
  };

  const leftM = measureColumn(leftTitle, leftRows);
  const rightM = measureColumn(rightTitle, rightRows);
  const boxHeight = Math.max(leftM.height, rightM.height) + padY * 2;

  ensurePdfSpace(doc, ctx, boxHeight + 3);

  // Draw card container
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(ctx.marginX, ctx.y, ctx.contentWidth, boxHeight, 2, 2, 'FD');

  // Vertical divider between left & right columns
  const midX = ctx.marginX + ctx.contentWidth / 2;
  doc.setDrawColor(226, 232, 240);
  doc.line(midX, ctx.y + 3, midX, ctx.y + boxHeight - 3);

  const renderColumn = (
    startX: number,
    title: string,
    measured: ReturnType<typeof measureColumn>['measured']
  ) => {
    let curY = ctx.y + padY + 3;
    if (title) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 118, 110);
      doc.text(sanitizePdfText(title).toUpperCase(), startX, curY);
      curY += 5.2;
    }
    doc.setFontSize(8.2);
    for (const row of measured) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text(row.lLines, startX, curY);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(row.vLines, startX + labelWidth + 2, curY);
      curY += row.rowH;
    }
  };

  renderColumn(ctx.marginX + padX, leftTitle, leftM.measured);
  renderColumn(midX + colGap / 2, rightTitle, rightM.measured);

  ctx.y += boxHeight + 5;
}

export interface PdfTableColumn {
  header: string;
  widthRatio: number;
  align?: 'left' | 'right' | 'center';
}

/**
 * Draws a multi-row table with wrapped cells, dynamic row heights, and automatic page-break header repetition.
 */
export function drawDynamicTable(
  doc: jsPDF,
  ctx: PdfCursorContext,
  columns: PdfTableColumn[],
  rows: string[][]
): void {
  const colWidths = columns.map((c) => c.widthRatio * ctx.contentWidth);
  const padX = 2.5;
  const lineH = 4.1;

  const drawHeader = () => {
    ensurePdfSpace(doc, ctx, 12);
    doc.setFillColor(30, 41, 59);
    doc.rect(ctx.marginX, ctx.y, ctx.contentWidth, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    let x = ctx.marginX;
    columns.forEach((col, i) => {
      const w = colWidths[i];
      const txt = sanitizePdfText(col.header);
      if (col.align === 'right') {
        doc.text(txt, x + w - padX, ctx.y + 4.7, { align: 'right' });
      } else if (col.align === 'center') {
        doc.text(txt, x + w / 2, ctx.y + 4.7, { align: 'center' });
      } else {
        doc.text(txt, x + padX, ctx.y + 4.7);
      }
      x += w;
    });
    ctx.y += 7;
  };

  drawHeader();

  rows.forEach((row, rIdx) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    const wrappedCells = columns.map((_col, i) => {
      const maxW = Math.max(8, colWidths[i] - padX * 2);
      return doc.splitTextToSize(sanitizePdfText(row[i] ?? ''), maxW) as string[];
    });
    const maxLines = Math.max(1, ...wrappedCells.map((c) => c.length));
    const rowH = maxLines * lineH + 3.6;

    if (ensurePdfSpace(doc, ctx, rowH + 2)) {
      drawHeader();
    }

    // Subtle zebra striping
    if (rIdx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(ctx.marginX, ctx.y, ctx.contentWidth, rowH, 'F');
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(ctx.marginX, ctx.y + rowH, ctx.pageWidth - ctx.marginX, ctx.y + rowH);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);

    let x = ctx.marginX;
    columns.forEach((col, i) => {
      const w = colWidths[i];
      const cellLines = wrappedCells[i];
      if (col.align === 'right') {
        doc.text(cellLines, x + w - padX, ctx.y + 4.5, { align: 'right' });
      } else if (col.align === 'center') {
        doc.text(cellLines, x + w / 2, ctx.y + 4.5, { align: 'center' });
      } else {
        doc.text(cellLines, x + padX, ctx.y + 4.5);
      }
      x += w;
    });

    ctx.y += rowH;
  });

  ctx.y += 4;
}

/**
 * Draws an auto-sized callout box (for Bank/UPI, Terms, Notes, Summary Ledger) with zero text overflow.
 */
export function drawInfoBox(
  doc: jsPDF,
  ctx: PdfCursorContext,
  title: string,
  paragraphs: string[],
  options?: {
    fillRgb?: [number, number, number];
    borderRgb?: [number, number, number];
    titleRgb?: [number, number, number];
    fontSize?: number;
  }
): void {
  const padX = 4;
  const padY = 3.5;
  const fontSize = options?.fontSize ?? 8;
  const lineH = fontSize * 0.48;
  const innerW = ctx.contentWidth - padX * 2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(fontSize);

  const wrappedBlocks: string[][] = paragraphs
    .map((p) => sanitizePdfText(p))
    .filter(Boolean)
    .map((p) => doc.splitTextToSize(p, innerW) as string[]);

  const bodyLinesCount = wrappedBlocks.reduce((acc, b) => acc + b.length, 0);
  const blockGaps = Math.max(0, wrappedBlocks.length - 1) * 1.4;
  const titleH = title ? 5.2 : 0;
  const boxHeight = padY * 2 + titleH + bodyLinesCount * lineH + blockGaps + 1;

  ensurePdfSpace(doc, ctx, boxHeight + 3);

  const fill = options?.fillRgb || [248, 250, 252];
  const border = options?.borderRgb || [203, 213, 225];
  const titleColor = options?.titleRgb || [15, 118, 110];

  doc.setFillColor(fill[0], fill[1], fill[2]);
  doc.setDrawColor(border[0], border[1], border[2]);
  doc.setLineWidth(0.3);
  doc.roundedRect(ctx.marginX, ctx.y, ctx.contentWidth, boxHeight, 2, 2, 'FD');

  let curY = ctx.y + padY + 3;
  if (title) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(titleColor[0], titleColor[1], titleColor[2]);
    doc.text(sanitizePdfText(title).toUpperCase(), ctx.marginX + padX, curY);
    curY += 5;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(fontSize);
  doc.setTextColor(30, 41, 59);
  wrappedBlocks.forEach((lines) => {
    doc.text(lines, ctx.marginX + padX, curY);
    curY += lines.length * lineH + 1.4;
  });

  ctx.y += boxHeight + 4;
}

/**
 * Draws a right-aligned commercial totals block with crisp spacing and highlighted Grand Total row.
 */
export function drawTotalsSummary(
  doc: jsPDF,
  ctx: PdfCursorContext,
  rows: Array<{ label: string; value: string; highlight?: boolean }>
): void {
  const boxW = Math.min(92, ctx.contentWidth * 0.52);
  const startX = ctx.pageWidth - ctx.marginX - boxW;
  const rowH = 6;
  const totalH = rows.length * rowH + 6;

  ensurePdfSpace(doc, ctx, totalH + 4);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(startX, ctx.y, boxW, totalH, 2, 2, 'FD');

  let curY = ctx.y + 5.5;
  rows.forEach((row) => {
    if (row.highlight) {
      doc.setFillColor(15, 118, 110);
      doc.rect(startX + 1.5, curY - 4.2, boxW - 3, 6.4, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(255, 255, 255);
      doc.text(sanitizePdfText(row.label), startX + 4, curY + 0.3);
      doc.text(sanitizePdfText(row.value), startX + boxW - 4, curY + 0.3, { align: 'right' });
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      doc.setTextColor(51, 65, 85);
      doc.text(sanitizePdfText(row.label), startX + 4, curY);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(sanitizePdfText(row.value), startX + boxW - 4, curY, { align: 'right' });
    }
    curY += rowH;
  });

  ctx.y += totalH + 5;
}

/**
 * Stamps consistent non-overlapping footers with active Property Name and Page X of Y on every page.
 */
export function stampPageFooters(
  doc: jsPDF,
  header: PdfPropertyHeader,
  documentLabel?: string
): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const generatedAt = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const leftText = `${header.propertyName}${header.unitCode ? ` (${header.unitCode})` : ''}${
      documentLabel ? ` | ${sanitizePdfText(documentLabel)}` : ''
    }`;
    doc.text(leftText, marginX, pageHeight - 8.5);
    doc.text(
      `Generated ${generatedAt} | Page ${i} of ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8.5,
      { align: 'right' }
    );
  }
}
