import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Printer,
  FileDown,
  ShieldAlert,
  Lock,
  UtensilsCrossed,
  CheckCircle2,
  Share2,
  ChevronDown,
  MessageCircle,
  Mail,
  Copy,
  MapPin,
  ExternalLink,
  CalendarDays,
  Image as ImageIcon,
  ArrowRight,
  History,
  ChevronLeft,
  ChevronRight,
  Clock,
  User,
  Phone,
} from 'lucide-react';
import {
  BrochureImageItem,
  Enquiry,
  HotelUnit,
  PaymentReceipt,
  SiteVisitContactPerson,
  TaxInvoice,
  UserAccount,
} from '../types';
import { useBEMS } from '../context/BEMSContext';
import { formatINR } from '../utils/formatters';
import {
  ReprintDocumentType,
  canDownloadCommercialPdf,
  isStrictViewOnlyShiftPlanner,
} from '../utils/lifecycleGovernance';
import { REDACTED_TEXT } from '../utils/rbacPolicy';
import { calculateBookingLedger } from '../utils/bookingMath';
import { countBanquetMenuDishes, normalizeRateBillingType } from '../utils/banquetMenuBuilder';
import { generatePaymentReceiptPdf } from '../utils/pdfReceiptGenerator';
import { generateBEOPdf } from '../utils/beoPdfGenerator';
import {
  generateEnquirySummaryPdf,
  generateFinalTaxInvoicePdf,
  generateProformaInvoicePdf,
} from '../utils/lifecyclePdfGenerator';
import {
  buildVenueShowcaseShareText,
  formatSiteVisitContactLine,
  formatSiteVisitScheduleLabel,
  resolveEffectiveBrochureSections,
} from '../utils/salesWorkflowEngine';
import { getLatestFinalTaxInvoice } from '../utils/billingSettlement';

interface LifecyclePrintPreviewModalProps {
  isOpen: boolean;
  documentType: ReprintDocumentType | null;
  enquiry: Enquiry;
  activeUnit: HotelUnit;
  currentUser: UserAccount | null;
  receipts: PaymentReceipt[];
  invoices: TaxInvoice[];
  initialProformaVersion?: number;
  onDirectSendProforma?: () => void;
  onClose: () => void;
}

const DOC_TITLES: Record<ReprintDocumentType, string> = {
  ENQUIRY_SUMMARY: 'Venue Showcase Kit & Digital Brochure',
  PROFORMA_INVOICE: 'Proforma Invoice',
  ADVANCE_RECEIPT: 'Advance Payment Receipt',
  PUBLISHED_FP: 'Published Function Prospectus',
  FINAL_TAX_INVOICE: 'Final GST Tax Invoice',
};

export const LifecyclePrintPreviewModal: React.FC<LifecyclePrintPreviewModalProps> = ({
  isOpen,
  documentType,
  enquiry,
  activeUnit,
  currentUser,
  receipts,
  invoices,
  initialProformaVersion,
  onDirectSendProforma,
  onClose,
}) => {
  const {
    proformaSettings,
    quotationSettings,
    inclusionsMaster,
    venueBrochureMaster,
    logShowcaseKitShare,
    users,
  } = useBEMS();

  const effectiveBrochure = useMemo(
    () => resolveEffectiveBrochureSections(venueBrochureMaster, enquiry.hallId),
    [venueBrochureMaster, enquiry.hallId]
  );

  const proformaRevisions = useMemo(
    () =>
      [...(enquiry.proformaRevisions || [])].sort((a, b) => b.version - a.version),
    [enquiry.proformaRevisions]
  );

  const unitStaffContacts = useMemo(() => {
    const unitCode = (activeUnit.code || '').toUpperCase();
    return (users || []).filter((u) => {
      if (u.status === 'Suspended' || u.status === 'Inactive') return false;
      if (u.role === 'SuperAdmin') return true;
      const assigned = (u.assignedUnitCode || '').toUpperCase();
      return !unitCode || assigned === unitCode || assigned === 'ALL';
    });
  }, [users, activeUnit.code]);

  const buildDefaultContact = (): SiteVisitContactPerson => {
    const saved = enquiry.showcaseOptions?.siteVisitContact;
    if (saved && saved.name) {
      return {
        userId: saved.userId,
        name: saved.name,
        designation: saved.designation || '',
        phone: saved.phone || activeUnit.phone || '',
        email: saved.email || activeUnit.email || '',
      };
    }

    const matchedHandler =
      unitStaffContacts.find(
        (u) =>
          (enquiry.accountHandlerId && u.id === enquiry.accountHandlerId) ||
          (enquiry.accountHandler &&
            u.name.trim().toLowerCase() === enquiry.accountHandler.trim().toLowerCase())
      ) ||
      (currentUser
        ? unitStaffContacts.find((u) => u.id === currentUser.id) || currentUser
        : unitStaffContacts[0]);

    if (matchedHandler) {
      return {
        userId: matchedHandler.id,
        name: matchedHandler.name,
        designation: matchedHandler.designation || matchedHandler.roleTemplateName || 'Banquet Sales',
        phone: matchedHandler.phone || activeUnit.phone || '',
        email: matchedHandler.email || activeUnit.email || '',
      };
    }

    return {
      userId: 'custom',
      name: enquiry.accountHandler || 'Banquet Sales Team',
      designation: 'Banquet Sales',
      phone: activeUnit.phone || '',
      email: activeUnit.email || '',
    };
  };

  const [downloadToast, setDownloadToast] = useState<string | null>(null);
  const [includeBallpark, setIncludeBallpark] = useState<boolean>(
    enquiry.showcaseOptions?.includeIndicativeBallpark ??
      effectiveBrochure.defaultIncludeIndicativeBallpark
  );
  const [siteVisitDate, setSiteVisitDate] = useState<string>(
    enquiry.showcaseOptions?.siteVisitDate || ''
  );
  const [siteVisitTime, setSiteVisitTime] = useState<string>(
    enquiry.showcaseOptions?.siteVisitTime || ''
  );
  const [siteVisitContact, setSiteVisitContact] = useState<SiteVisitContactPerson>(() =>
    buildDefaultContact()
  );
  const [shareDropdownOpen, setShareDropdownOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [selectedProformaVersion, setSelectedProformaVersion] = useState<number | null>(
    initialProformaVersion ?? proformaRevisions[0]?.version ?? null
  );

  useEffect(() => {
    if (!isOpen) return;
    setIncludeBallpark(
      enquiry.showcaseOptions?.includeIndicativeBallpark ??
        effectiveBrochure.defaultIncludeIndicativeBallpark
    );
    setSiteVisitDate(enquiry.showcaseOptions?.siteVisitDate || '');
    setSiteVisitTime(enquiry.showcaseOptions?.siteVisitTime || '');
    setSiteVisitContact(buildDefaultContact());
    setShareDropdownOpen(false);
    setLightboxIndex(null);
    setSelectedProformaVersion(initialProformaVersion ?? proformaRevisions[0]?.version ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isOpen,
    enquiry.id,
    enquiry.showcaseOptions?.includeIndicativeBallpark,
    enquiry.showcaseOptions?.siteVisitDate,
    enquiry.showcaseOptions?.siteVisitTime,
    enquiry.showcaseOptions?.siteVisitContact,
    effectiveBrochure.defaultIncludeIndicativeBallpark,
    initialProformaVersion,
    proformaRevisions,
  ]);

  if (!isOpen || !documentType) return null;

  const isViewOnlyShiftPlanner = isStrictViewOnlyShiftPlanner(currentUser);
  const allowDownloadPdf = canDownloadCommercialPdf(currentUser) && !isViewOnlyShiftPlanner;

  if (isViewOnlyShiftPlanner && documentType !== 'PUBLISHED_FP') {
    return null;
  }

  const bookingReceipts = receipts.filter((r) => r.enquiryId === enquiry.id);
  const effectiveReceipts =
    bookingReceipts.length > 0 ? bookingReceipts : enquiry.paymentReceipts || [];
  const latestReceipt = effectiveReceipts[0];
  const bookingInvoices = invoices.filter((i) => i.enquiryId === enquiry.id);
  const latestInvoice =
    documentType === 'FINAL_TAX_INVOICE'
      ? getLatestFinalTaxInvoice(enquiry, invoices) || bookingInvoices[0] || enquiry.invoices?.[0]
      : bookingInvoices[0] || enquiry.invoices?.[0];

  const activeRevision =
    documentType === 'PROFORMA_INVOICE' && selectedProformaVersion != null
      ? proformaRevisions.find((r) => r.version === selectedProformaVersion) || proformaRevisions[0]
      : proformaRevisions[0];

  const isHallRental = normalizeRateBillingType(enquiry.rateBillingType) === 'Hall Rental';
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
    defaultTaxRate: 18,
    detailedInclusions: enquiry.detailedInclusions,
    inclusions: enquiry.inclusions,
    inclusionsMaster,
    extraHallBookings: (enquiry.hallBookings || []).slice(1),
  });

  const maskMoney = (amount: number) => (isViewOnlyShiftPlanner ? REDACTED_TEXT : formatINR(amount));
  const maskContact = (val?: string) => (isViewOnlyShiftPlanner ? REDACTED_TEXT : val || '—');

  const menuSpec =
    enquiry.banquetMenuSpec ||
    enquiry.fpDetails?.banquetMenuSpec ||
    enquiry.beoDetails?.banquetMenuSpec;
  const totalMenuDishes = countBanquetMenuDishes(menuSpec);

  const formattedSiteVisitLabel = formatSiteVisitScheduleLabel(
    siteVisitDate,
    siteVisitTime,
    !siteVisitDate && !siteVisitTime ? enquiry.showcaseOptions?.siteVisitScheduledAt : undefined
  );
  const cleanSiteVisitContact: SiteVisitContactPerson | undefined = siteVisitContact.name.trim()
    ? {
        userId: siteVisitContact.userId,
        name: siteVisitContact.name.trim(),
        designation: siteVisitContact.designation?.trim() || undefined,
        phone: siteVisitContact.phone?.trim() || undefined,
        email: siteVisitContact.email?.trim() || undefined,
      }
    : undefined;
  const formattedContactSummary = formatSiteVisitContactLine(cleanSiteVisitContact);

  const sharePayload = buildVenueShowcaseShareText({
    enquiry,
    activeUnit,
    brochure: effectiveBrochure,
    includeBallpark,
    estimatedTotal: ledger.computedFinalBillValue,
    siteVisitScheduledAt: formattedSiteVisitLabel || undefined,
    siteVisitDate: siteVisitDate || undefined,
    siteVisitTime: siteVisitTime || undefined,
    siteVisitContact: cleanSiteVisitContact,
  });

  const cleanPhone = (enquiry.guestMobileMain || '').replace(/[^\d]/g, '');
  const whatsappPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
  const whatsappHref = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(sharePayload.body)}`;
  const emailHref = `mailto:${encodeURIComponent(enquiry.email || '')}?subject=${encodeURIComponent(
    sharePayload.subject
  )}&body=${encodeURIComponent(sharePayload.body)}`;

  const showToast = (msg: string) => {
    setDownloadToast(msg);
    setTimeout(() => setDownloadToast(null), 3500);
  };

  const recordShowcaseAction = (channel: 'WhatsApp' | 'Email' | 'PDF') => {
    logShowcaseKitShare(enquiry.id, {
      channel,
      includeIndicativeBallpark: includeBallpark,
      siteVisitScheduledAt: formattedSiteVisitLabel,
      siteVisitDate,
      siteVisitTime,
      siteVisitContact: cleanSiteVisitContact,
      imagesShared: effectiveBrochure.allImages,
      linksShared: effectiveBrochure.allLinks,
    });
  };

  const handleCopyShowcaseMessage = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(sharePayload.body).catch(() => undefined);
    }
    setShareDropdownOpen(false);
    showToast('Venue Showcase Kit message copied to clipboard.');
  };

  const handleDownloadPdf = () => {
    if (!allowDownloadPdf) return;
    let savedFilename = '';

    if (documentType === 'PROFORMA_INVOICE') {
      savedFilename = generateProformaInvoicePdf(enquiry, activeUnit, proformaSettings, {
        download: true,
        inclusionsMaster,
        revisionSnapshot: activeRevision,
      }).filename;
    } else if (documentType === 'ENQUIRY_SUMMARY') {
      savedFilename = generateEnquirySummaryPdf(enquiry, activeUnit, {
        download: true,
        inclusionsMaster,
        brochure: effectiveBrochure,
        includeIndicativeBallpark: includeBallpark,
        siteVisitScheduledAt: formattedSiteVisitLabel || undefined,
        siteVisitDate: siteVisitDate || undefined,
        siteVisitTime: siteVisitTime || undefined,
        siteVisitContact: cleanSiteVisitContact,
      }).filename;
      recordShowcaseAction('PDF');
      setShareDropdownOpen(false);
    } else if (documentType === 'ADVANCE_RECEIPT') {
      const receiptRecord: PaymentReceipt = latestReceipt || {
        id: `rcpt-fallback-${enquiry.id}`,
        receiptNo: `RCPT-${activeUnit.code}-${enquiry.refNo}`,
        enquiryId: enquiry.id,
        enquiryRefNo: enquiry.refNo,
        guestName: enquiry.guestName,
        companyName: enquiry.companyName,
        amount: Number(enquiry.advancePaidAmount || enquiry.advanceAmount || 0),
        settlementMode: 'Bank Transfer',
        transactionRef: 'Recorded Deposit',
        receivedAt: enquiry.advanceVerifiedAt || enquiry.updatedAt || new Date().toISOString(),
        receivedBy: enquiry.accountHandler || 'Banquet Operations',
        isAdvanceToken: true,
        verificationStatus: enquiry.advanceVerificationStatus || 'Verified',
        verifiedBy: enquiry.advanceVerifiedBy,
      };
      savedFilename = generatePaymentReceiptPdf(receiptRecord, enquiry, activeUnit, {
        download: true,
      }).filename;
    } else if (documentType === 'PUBLISHED_FP') {
      savedFilename = generateBEOPdf(enquiry, undefined, quotationSettings, {
        download: true,
        activeUnit,
        canViewConfidential: true,
      }).filename;
    } else if (documentType === 'FINAL_TAX_INVOICE') {
      savedFilename = generateFinalTaxInvoicePdf(
        enquiry,
        latestInvoice,
        activeUnit,
        proformaSettings,
        { download: true, inclusionsMaster }
      ).filename;
    }

    if (savedFilename) {
      showToast(`Downloaded ${savedFilename}`);
    }
  };

  const openLightboxForImage = (img: BrochureImageItem) => {
    const idx = effectiveBrochure.allImages.findIndex((i) => i.id === img.id);
    setLightboxIndex(idx >= 0 ? idx : 0);
  };

  const activeLightboxImage =
    lightboxIndex !== null ? effectiveBrochure.allImages[lightboxIndex] || null : null;

  const ballparkLow = Math.round((ledger.computedFinalBillValue * 0.95) / 1000) * 1000;
  const ballparkHigh = Math.round((ledger.computedFinalBillValue * 1.05) / 1000) * 1000;

  return (
    <div
      className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-label={`${DOC_TITLES[documentType]} Print Preview`}
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2 flex-wrap">
              <span>{DOC_TITLES[documentType]}</span>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white/15">
                {documentType === 'PROFORMA_INVOICE'
                  ? activeRevision?.proformaNo || `${proformaSettings.seriesPrefix}${enquiry.refNo}`
                  : documentType === 'FINAL_TAX_INVOICE' && latestInvoice?.invoiceNo
                  ? latestInvoice.invoiceNo
                  : enquiry.refNo}
              </span>
              {documentType === 'PROFORMA_INVOICE' && activeRevision && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/30 text-indigo-100 border border-indigo-400/40 font-mono">
                  v{activeRevision.version}
                </span>
              )}
              {isViewOnlyShiftPlanner && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/30 uppercase tracking-wider">
                  View-Only Shift Planning
                </span>
              )}
            </h3>
            <p className="text-[11px] text-slate-300">
              {activeUnit.name} ({activeUnit.code}) · VenuQ Smart Venue Management
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Print Preview"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Document Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-800">
          {downloadToast && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 text-[11px] font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{downloadToast}</span>
            </div>
          )}

          {isViewOnlyShiftPlanner && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2 text-[11px]">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                <strong>Shift Planning View-Only Preview:</strong> Commercial tariffs, totals,
                Client Phone, and Client Email are permanently masked as{' '}
                <strong className="font-mono">{REDACTED_TEXT}</strong>. PDF export is disabled.
              </span>
            </div>
          )}

          {/* Proforma Version Switcher when multiple revisions exist */}
          {documentType === 'PROFORMA_INVOICE' && proformaRevisions.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Proforma Version Archive ({proformaRevisions.length})</span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {proformaRevisions.map((rev) => {
                    const isSelected = activeRevision?.version === rev.version;
                    return (
                      <button
                        key={rev.version}
                        type="button"
                        onClick={() => setSelectedProformaVersion(rev.version)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                        }`}
                      >
                        v{rev.version} · {formatINR(rev.finalBillValue)}
                      </button>
                    );
                  })}
                </div>
              </div>
              {activeRevision && (
                <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>
                    Issued {new Date(activeRevision.issuedAt).toLocaleString('en-IN')} by{' '}
                    <strong className="text-slate-800">{activeRevision.issuedBy}</strong>
                  </span>
                  {activeRevision.channel && <span>· via {activeRevision.channel}</span>}
                  {typeof activeRevision.deltaFromPrevious === 'number' &&
                    activeRevision.deltaFromPrevious !== 0 && (
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          activeRevision.deltaFromPrevious > 0 ? 'text-indigo-700' : 'text-emerald-700'
                        }`}
                      >
                        · {activeRevision.deltaFromPrevious > 0 ? '+' : '-'}
                        {formatINR(Math.abs(activeRevision.deltaFromPrevious))} vs v
                        {activeRevision.version - 1}
                      </span>
                    )}
                  {activeRevision.revisionReason && (
                    <span className="block w-full text-amber-800 font-medium mt-0.5">
                      Revision Note: {activeRevision.revisionReason}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* STAGE 1: VENUE SHOWCASE KIT & DIGITAL BROCHURE (ENQUIRY_SUMMARY)  */}
          {/* ================================================================= */}
          {documentType === 'ENQUIRY_SUMMARY' ? (
            <div className="border border-slate-200 rounded-xl p-5 bg-white space-y-5">
              {/* Property Banner */}
              <div className="flex items-start justify-between border-b border-slate-200 pb-4 gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-teal-700">
                    Stage 1 · Venue Showcase Kit &amp; Digital Brochure
                  </p>
                  <p className="text-lg font-bold text-slate-950 mt-0.5">{activeUnit.name}</p>
                  <p className="text-[11px] text-slate-500">{activeUnit.address}</p>
                  {(activeUnit.phone || activeUnit.email) && (
                    <p className="text-[11px] text-slate-500">
                      {[activeUnit.phone, activeUnit.email].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-xs font-bold text-slate-900">Ref #{enquiry.refNo}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Prepared {enquiry.enquiryDate || 'Today'}
                  </p>
                  <p className="text-[11px] text-teal-700 font-semibold mt-0.5">
                    {effectiveBrochure.isHallSpecific ? 'Hall-Specific Brochure' : 'Property Brochure'}
                  </p>
                </div>
              </div>

              {/* Guest & Event Snapshot */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[11px] bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Prepared Exclusively For
                  </span>
                  <p className="font-bold text-slate-900 text-sm">{enquiry.guestName}</p>
                  {enquiry.companyName && <p className="text-slate-600">{enquiry.companyName}</p>}
                  <p className="text-slate-600">
                    {[enquiry.guestMobileMain, enquiry.email].filter(Boolean).join(' · ') || '—'}
                  </p>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Proposed Event Snapshot
                  </span>
                  <p className="font-bold text-slate-900 text-sm">{enquiry.hallName}</p>
                  <p className="text-slate-700">
                    {enquiry.eventDate} · {enquiry.session}
                  </p>
                  <p className="text-slate-700">
                    {enquiry.eventType} · {enquiry.seatingArrangement} ·{' '}
                    <strong>{enquiry.gPax} Guests</strong>
                  </p>
                  <p className="text-slate-600">
                    Coordinator: <strong>{enquiry.accountHandler || 'Banquet Sales'}</strong>
                  </p>
                </div>
              </div>

              {/* Ordered Structured Brochure Sections */}
              <div className="space-y-4">
                {effectiveBrochure.sections.map((section) => (
                  <div
                    key={section.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <div>
                      {section.header && (
                        <p className="text-[10px] font-bold uppercase tracking-wider text-teal-700">
                          {section.header}
                        </p>
                      )}
                      <h4 className="text-sm font-bold text-slate-900 mt-0.5">{section.heading}</h4>
                      {section.bodyText && (
                        <p className="text-xs text-slate-600 leading-relaxed mt-1.5 whitespace-pre-line">
                          {section.bodyText}
                        </p>
                      )}
                    </div>

                    {section.highlights && section.highlights.length > 0 && (
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-700">
                        {section.highlights.map((hl, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <span className="text-teal-600 font-bold mt-0.5">•</span>
                            <span>{hl}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Clickable Venue Photos */}
                    {section.images && section.images.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                        {section.images.map((img) => (
                          <button
                            key={img.id}
                            type="button"
                            onClick={() => openLightboxForImage(img)}
                            className="group relative rounded-lg overflow-hidden border border-slate-200 bg-slate-100 text-left cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500"
                          >
                            <img
                              src={img.url}
                              alt={img.caption || section.heading}
                              className="w-full h-28 object-cover group-hover:scale-105 transition-transform duration-200"
                            />
                            <div className="px-2 py-1.5 bg-white border-t border-slate-100 flex items-center justify-between gap-1">
                              <span className="text-[10px] font-medium text-slate-700 truncate">
                                {img.caption || 'View Photo'}
                              </span>
                              <ImageIcon className="w-3 h-3 text-slate-400 shrink-0" />
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Clickable Action Links */}
                    {section.links && section.links.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {section.links.map((link) => (
                          <a
                            key={link.id}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-300 text-[11px] font-semibold text-teal-800 transition-colors"
                          >
                            {link.kind === 'maps' ? (
                              <MapPin className="w-3.5 h-3.5 text-teal-600" />
                            ) : (
                              <ExternalLink className="w-3.5 h-3.5 text-teal-600" />
                            )}
                            <span>{link.label}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Site Visit Invitation & Structured Walkthrough Scheduling (Date Picker, Time Picker & Contact Person) */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-indigo-950 font-bold text-xs">
                    <CalendarDays className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>Personal Venue Walkthrough &amp; Site Visit Invitation</span>
                  </div>
                  {(siteVisitDate || siteVisitTime) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSiteVisitDate('');
                        setSiteVisitTime('');
                      }}
                      className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-950 underline cursor-pointer"
                    >
                      Clear Date / Time
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-slate-700 leading-relaxed">
                  {effectiveBrochure.siteVisitInvite}
                </p>

                {/* Row 1: Date Picker, Time Picker & Contact Person Selector */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <div className="space-y-1">
                    <label
                      htmlFor="site-visit-date-input"
                      className="text-[11px] font-semibold text-slate-700 flex items-center gap-1"
                    >
                      <CalendarDays className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>Site Visit Date</span>
                    </label>
                    <input
                      id="site-visit-date-input"
                      type="date"
                      value={siteVisitDate}
                      onChange={(e) => setSiteVisitDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="site-visit-time-input"
                      className="text-[11px] font-semibold text-slate-700 flex items-center gap-1"
                    >
                      <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>Site Visit Time</span>
                    </label>
                    <input
                      id="site-visit-time-input"
                      type="time"
                      value={siteVisitTime}
                      onChange={(e) => setSiteVisitTime(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="site-visit-contact-select"
                      className="text-[11px] font-semibold text-slate-700 flex items-center gap-1"
                    >
                      <User className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>Contact Person</span>
                    </label>
                    <select
                      id="site-visit-contact-select"
                      value={
                        unitStaffContacts.some((u) => u.id === siteVisitContact.userId)
                          ? siteVisitContact.userId
                          : 'custom'
                      }
                      onChange={(e) => {
                        const selectedId = e.target.value;
                        if (selectedId === 'custom') {
                          setSiteVisitContact((prev) => ({ ...prev, userId: 'custom' }));
                          return;
                        }
                        const staff = unitStaffContacts.find((u) => u.id === selectedId);
                        if (staff) {
                          setSiteVisitContact({
                            userId: staff.id,
                            name: staff.name,
                            designation:
                              staff.designation || staff.roleTemplateName || 'Banquet Sales',
                            phone: staff.phone || activeUnit.phone || '',
                            email: staff.email || activeUnit.email || '',
                          });
                        }
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {unitStaffContacts.map((staff) => (
                        <option key={staff.id} value={staff.id}>
                          {staff.name}
                          {staff.designation ? ` — ${staff.designation}` : ''}
                        </option>
                      ))}
                      <option value="custom">Custom Contact Person...</option>
                    </select>
                  </div>
                </div>

                {/* Row 2: Contact Person Details (Auto-filled from selected staff & editable inline) */}
                <div className="rounded-lg border border-indigo-200/80 bg-white/90 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-indigo-800">
                    <span>Walkthrough Host / Contact Details (Included in PDF, WhatsApp &amp; Email)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <div className="space-y-0.5">
                      <label
                        htmlFor="site-visit-contact-name"
                        className="text-[10px] font-semibold text-slate-500 block"
                      >
                        Contact Name
                      </label>
                      <input
                        id="site-visit-contact-name"
                        type="text"
                        value={siteVisitContact.name}
                        onChange={(e) =>
                          setSiteVisitContact((prev) => ({
                            ...prev,
                            userId: 'custom',
                            name: e.target.value,
                          }))
                        }
                        placeholder="e.g. Priya Nair"
                        className="w-full px-2 py-1.5 rounded-md border border-slate-200 bg-slate-50/60 focus:bg-white text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <label
                        htmlFor="site-visit-contact-designation"
                        className="text-[10px] font-semibold text-slate-500 block"
                      >
                        Designation
                      </label>
                      <input
                        id="site-visit-contact-designation"
                        type="text"
                        value={siteVisitContact.designation || ''}
                        onChange={(e) =>
                          setSiteVisitContact((prev) => ({
                            ...prev,
                            designation: e.target.value,
                          }))
                        }
                        placeholder="e.g. Banquet Sales Manager"
                        className="w-full px-2 py-1.5 rounded-md border border-slate-200 bg-slate-50/60 focus:bg-white text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <label
                        htmlFor="site-visit-contact-phone"
                        className="text-[10px] font-semibold text-slate-500 flex items-center gap-1"
                      >
                        <Phone className="w-2.5 h-2.5 text-slate-400" />
                        <span>Mobile / Direct Phone</span>
                      </label>
                      <input
                        id="site-visit-contact-phone"
                        type="tel"
                        value={siteVisitContact.phone || ''}
                        onChange={(e) =>
                          setSiteVisitContact((prev) => ({
                            ...prev,
                            phone: e.target.value,
                          }))
                        }
                        placeholder="+91 98401 23456"
                        className="w-full px-2 py-1.5 rounded-md border border-slate-200 bg-slate-50/60 focus:bg-white text-xs font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <label
                        htmlFor="site-visit-contact-email"
                        className="text-[10px] font-semibold text-slate-500 flex items-center gap-1"
                      >
                        <Mail className="w-2.5 h-2.5 text-slate-400" />
                        <span>Email Address</span>
                      </label>
                      <input
                        id="site-visit-contact-email"
                        type="email"
                        value={siteVisitContact.email || ''}
                        onChange={(e) =>
                          setSiteVisitContact((prev) => ({
                            ...prev,
                            email: e.target.value,
                          }))
                        }
                        placeholder="sales@property.com"
                        className="w-full px-2 py-1.5 rounded-md border border-slate-200 bg-slate-50/60 focus:bg-white text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Live Invitation Summary Preview */}
                {(formattedSiteVisitLabel || formattedContactSummary) && (
                  <div className="rounded-lg bg-indigo-100/70 border border-indigo-200 px-3 py-2 text-[11px] text-indigo-950 flex flex-wrap items-center gap-x-4 gap-y-1">
                    {formattedSiteVisitLabel && (
                      <span className="font-semibold">
                        Scheduled: <span className="font-mono">{formattedSiteVisitLabel}</span>
                      </span>
                    )}
                    {formattedContactSummary && (
                      <span className="text-indigo-900">
                        Host: <span className="font-medium">{formattedContactSummary}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Optional Indicative Ballpark Estimate Toggle (OFF by default — zero formal GST/bank tables) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      Include Indicative Ballpark Estimate (Optional)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Off by default. Formal itemized tariff, GST breakdown &amp; bank details are shared in the Stage 2 Proforma Invoice.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={includeBallpark}
                    onChange={(e) => setIncludeBallpark(e.target.checked)}
                    className="w-4 h-4 accent-teal-600 rounded cursor-pointer shrink-0"
                  />
                </label>

                {includeBallpark && ledger.computedFinalBillValue > 0 && (
                  <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600">
                      Non-binding indicative range for {enquiry.gPax} guests:
                    </span>
                    <span className="font-mono font-bold text-teal-800 tabular-nums">
                      {formatINR(ballparkLow)} – {formatINR(ballparkHigh)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* ================================================================= */
            /* STAGES 2–5: PROFORMA / RECEIPT / PUBLISHED FP / FINAL TAX INVOICE */
            /* ================================================================= */
            <div className="border border-slate-200 rounded-xl p-5 bg-white space-y-4">
              {/* Property & Document Header */}
              <div className="flex items-start justify-between border-b border-slate-200 pb-3 gap-3">
                <div>
                  <p className="text-base font-bold text-slate-950">{activeUnit.name}</p>
                  <p className="text-[11px] text-slate-500">{activeUnit.address}</p>
                  {(activeUnit.phone || activeUnit.email) && (
                    <p className="text-[10px] text-slate-500">
                      {[activeUnit.phone, activeUnit.email].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {activeUnit.gstin && (
                    <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                      GSTIN: {activeUnit.gstin}
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                    {DOC_TITLES[documentType]}
                    {documentType === 'PROFORMA_INVOICE' && activeRevision
                      ? ` (v${activeRevision.version})`
                      : ''}
                  </p>
                  <p className="font-mono font-bold text-slate-900">
                    {documentType === 'PROFORMA_INVOICE'
                      ? activeRevision?.proformaNo ||
                        `${proformaSettings.seriesPrefix}${enquiry.refNo}`
                      : documentType === 'FINAL_TAX_INVOICE' && latestInvoice?.invoiceNo
                      ? latestInvoice.invoiceNo
                      : enquiry.refNo}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Status: <strong>{enquiry.finalStatus || enquiry.status}</strong>
                  </p>
                  {documentType === 'PROFORMA_INVOICE' && (
                    <p className="text-[10px] text-slate-500">
                      Valid for {proformaSettings.validityDays} Days
                    </p>
                  )}
                </div>
              </div>

              {/* Client & Event Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[11px] bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Client / Host Details
                  </span>
                  <p className="font-bold text-slate-900 text-xs">{enquiry.guestName}</p>
                  {enquiry.companyName && <p className="text-slate-600">{enquiry.companyName}</p>}
                  <p>
                    <span className="text-slate-500">Phone: </span>
                    <span className="font-mono font-semibold" data-testid="preview-client-phone">
                      {maskContact(enquiry.guestMobileMain)}
                    </span>
                  </p>
                  <p>
                    <span className="text-slate-500">Email: </span>
                    <span className="font-mono font-semibold" data-testid="preview-client-email">
                      {maskContact(enquiry.email)}
                    </span>
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Venue &amp; Schedule
                  </span>
                  <p className="font-bold text-slate-900 text-xs">
                    {activeRevision && documentType === 'PROFORMA_INVOICE'
                      ? activeRevision.hallName
                      : enquiry.hallName}
                  </p>
                  <p className="text-slate-700">
                    {activeRevision && documentType === 'PROFORMA_INVOICE'
                      ? `${activeRevision.eventDate} · ${activeRevision.session}`
                      : `${enquiry.eventDate} · ${enquiry.session}`}
                  </p>
                  <p className="text-slate-700">
                    {enquiry.eventType} · Seating: {enquiry.seatingArrangement}
                  </p>
                  <p className="text-slate-700">
                    Guaranteed Pax:{' '}
                    <strong>
                      {activeRevision && documentType === 'PROFORMA_INVOICE'
                        ? activeRevision.gPax
                        : enquiry.gPax}
                    </strong>
                    {enquiry.expPax ? ` · Expected Pax: ${enquiry.expPax}` : ''}
                  </p>
                  <p className="text-slate-600">
                    Account Handler: <strong>{enquiry.accountHandler || 'Assigned Sales'}</strong>
                  </p>
                </div>
              </div>

              {/* Document-specific Content */}
              {documentType === 'ADVANCE_RECEIPT' && latestReceipt && (
                <div className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-2 text-[11px]">
                  <div className="flex justify-between font-bold text-emerald-950">
                    <span>Receipt No: {latestReceipt.receiptNo}</span>
                    <span>
                      Status:{' '}
                      {latestReceipt.verificationStatus ||
                        enquiry.advanceVerificationStatus ||
                        'Verified'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>Mode: {latestReceipt.settlementMode}</div>
                    <div>UTR / Ref: {latestReceipt.transactionRef || 'Cash'}</div>
                    <div>Posted By: {latestReceipt.receivedBy}</div>
                    <div>
                      Verified By:{' '}
                      {latestReceipt.verifiedBy || enquiry.advanceVerifiedBy || 'Pending'}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-emerald-200 flex justify-between text-sm font-bold text-emerald-900">
                    <span>Advance Amount Paid</span>
                    <span className="font-mono tabular-nums">{maskMoney(latestReceipt.amount)}</span>
                  </div>
                </div>
              )}

              {(documentType === 'PUBLISHED_FP' ||
                (documentType === 'PROFORMA_INVOICE' &&
                  !isHallRental &&
                  totalMenuDishes.totalDishes > 0)) && (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
                    <p className="font-bold text-slate-900 mb-1 flex items-center gap-1.5">
                      {documentType === 'PUBLISHED_FP' ? (
                        <>
                          <Lock className="w-3.5 h-3.5 text-emerald-600" />
                          <span>
                            Culinary Production (Kitchen) &amp; Banquet F&amp;B Service — Confirmed Menu
                          </span>
                        </>
                      ) : (
                        <>
                          <UtensilsCrossed className="w-3.5 h-3.5 text-indigo-600" />
                          <span>
                            Banquet Menu Specification ({menuSpec?.presetName || enquiry.menu || 'Custom'})
                          </span>
                        </>
                      )}
                    </p>
                    {isHallRental ? (
                      <p className="text-slate-500">
                        Hall Rental Only — No banquet food package scheduled.
                      </p>
                    ) : menuSpec && menuSpec.categories.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        {menuSpec.categories
                          .filter((cat) => cat.items.some((it) => it.name.trim()))
                          .map((cat) => (
                            <div
                              key={cat.id}
                              className="p-2 rounded bg-white border border-slate-200 space-y-1"
                            >
                              <p className="font-bold text-slate-800 flex items-center gap-1">
                                <UtensilsCrossed className="w-3 h-3 text-indigo-600" />
                                {cat.categoryName}
                              </p>
                              <ul className="space-y-0.5 text-[11px] text-slate-700">
                                {cat.items
                                  .filter((it) => it.name.trim())
                                  .map((item) => (
                                    <li
                                      key={item.id}
                                      className="flex items-center justify-between gap-2"
                                    >
                                      <span>• {item.name}</span>
                                      <span
                                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                          item.dietary === 'Non-Veg'
                                            ? 'bg-rose-100 text-rose-700'
                                            : 'bg-emerald-100 text-emerald-700'
                                        }`}
                                      >
                                        {item.dietary}
                                      </span>
                                    </li>
                                  ))}
                              </ul>
                            </div>
                          ))}
                      </div>
                    ) : (
                      <p className="text-slate-500">
                        Package: {enquiry.menu || 'Standard Banquet Menu'}
                      </p>
                    )}
                  </div>

                  {documentType === 'PUBLISHED_FP' && enquiry.fpDetails?.chefNotes && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
                      <p className="font-bold text-slate-900 mb-0.5">
                        Kitchen &amp; Operational Brief
                      </p>
                      <p className="text-slate-700">{enquiry.fpDetails.chefNotes}</p>
                    </div>
                  )}
                </div>
              )}

              {documentType === 'FINAL_TAX_INVOICE' && latestInvoice && (
                <div className="space-y-2">
                  <div className="flex justify-between text-[11px] font-bold text-slate-900">
                    <span>GST Tax Invoice No: {latestInvoice.invoiceNo}</span>
                    <span>Issued By: {latestInvoice.generatedBy}</span>
                  </div>
                  <table className="w-full text-[11px] border-t border-slate-200">
                    <thead>
                      <tr className="text-left text-slate-500 border-b border-slate-200">
                        <th className="py-1.5">Line Item</th>
                        <th className="py-1.5 text-right">Qty</th>
                        <th className="py-1.5 text-right">Rate</th>
                        <th className="py-1.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {latestInvoice.lineItems.map((li) => (
                        <tr key={li.id}>
                          <td className="py-1.5">{li.description}</td>
                          <td className="py-1.5 text-right font-mono tabular-nums">{li.quantity}</td>
                          <td className="py-1.5 text-right font-mono tabular-nums">
                            {maskMoney(li.rate)}
                          </td>
                          <td className="py-1.5 text-right font-mono font-semibold tabular-nums">
                            {maskMoney(li.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {ledger.resolvedAdditionalSessions.length > 0 &&
                documentType !== 'FINAL_TAX_INVOICE' && (
                  <div className="p-3 rounded-lg bg-sky-50/70 border border-sky-200 space-y-2 text-[11px]">
                    <p className="font-bold text-slate-900 flex items-center gap-1.5">
                      <UtensilsCrossed className="w-3.5 h-3.5 text-teal-700" />
                      <span>
                        Additional Meal Sessions ({ledger.resolvedAdditionalSessions.length})
                      </span>
                    </p>
                    <div className="divide-y divide-sky-200/70">
                      {ledger.resolvedAdditionalSessions.map((ms) => {
                        const source = enquiry.additionalSessions?.find((s) => s.id === ms.id);
                        const dishSummary = (source?.menuSpec?.categories || [])
                          .map((cat) => {
                            const valid = (cat.items || []).filter((it) => it.name.trim());
                            if (valid.length === 0) return '';
                            return `${cat.categoryName}: ${valid.map((it) => it.name.trim()).join(', ')}`;
                          })
                          .filter(Boolean)
                          .join(' · ');
                        return (
                          <div key={ms.id} className="py-1.5 flex items-start justify-between gap-3">
                            <div className="space-y-0.5 min-w-0">
                              <div className="font-bold text-slate-900">
                                {ms.sessionName}{' '}
                                <span className="font-mono text-[10px] font-semibold text-teal-800">
                                  ({ms.eventDate} · {ms.startTime}–{ms.endTime})
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-600">
                                Venue: <strong>{ms.hallName}</strong> · {ms.paxCount} Pax ·{' '}
                                {ms.menuCategory}
                                {ms.discountAmount > 0 && !isViewOnlyShiftPlanner
                                  ? ` · Disc ${ms.discountPercent}% (-${formatINR(ms.discountAmount)})`
                                  : ''}
                              </div>
                              {dishSummary && (
                                <div className="text-[10px] text-slate-700">{dishSummary}</div>
                              )}
                            </div>
                            <span className="font-mono font-bold text-slate-900 shrink-0 tabular-nums">
                              {maskMoney(ms.netSubtotal)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              {ledger.resolvedInclusions.length > 0 && documentType !== 'FINAL_TAX_INVOICE' && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-[11px]">
                  <p className="font-bold text-slate-900">
                    Tagged Package Inclusions &amp; Privileges ({ledger.resolvedInclusions.length})
                  </p>
                  <div className="divide-y divide-slate-200/70">
                    {ledger.resolvedInclusions.map((inc) => (
                      <div key={inc.id} className="py-1 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-medium text-slate-800">{inc.name}</span>
                          <span className="ml-1.5 text-[10px] text-slate-500">
                            · {inc.isChargeable ? 'Chargeable' : 'Complimentary / FOC'}
                          </span>
                          {inc.isChargeable && inc.discountAmount > 0 && !isViewOnlyShiftPlanner && (
                            <span className="ml-1.5 text-[10px] text-amber-700">
                              (Disc {inc.discountPercent}%: -{formatINR(inc.discountAmount)})
                            </span>
                          )}
                        </div>
                        <span className="font-mono font-semibold text-slate-900 shrink-0 tabular-nums">
                          {inc.isChargeable ? maskMoney(inc.netAmount) : 'FOC (₹0)'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Commercial Financial Ledger (Permanently REDACTED for Strict View-Only Shift Planners) */}
              {documentType === 'FINAL_TAX_INVOICE' && latestInvoice ? (
                <div className="space-y-3">
                  <div
                    className="border-t border-slate-200 pt-3 space-y-1 text-[11px]"
                    data-testid="preview-financial-ledger"
                  >
                    <div className="flex justify-between">
                      <span className="text-slate-500">Taxable Subtotal</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {maskMoney(latestInvoice.subtotal)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">CGST ({(taxPct / 2).toFixed(1)}%)</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {maskMoney(latestInvoice.cgstAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">SGST ({(taxPct / 2).toFixed(1)}%)</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {maskMoney(latestInvoice.sgstAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm font-bold text-slate-950 pt-1.5 border-t border-slate-200">
                      <span>Final GST Tax Invoice Total</span>
                      <span className="font-mono tabular-nums" data-testid="preview-final-total">
                        {maskMoney(latestInvoice.totalAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between text-emerald-700 font-semibold pt-1">
                      <span>Less: Advances &amp; Settlements Paid</span>
                      <span className="font-mono tabular-nums">
                        - {maskMoney(latestInvoice.advanceAdjusted || 0)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm font-extrabold text-amber-800 pt-1.5 border-t border-slate-200">
                      <span>Net Balance Payable ({latestInvoice.status})</span>
                      <span className="font-mono tabular-nums">
                        {maskMoney(latestInvoice.netPayable || 0)}
                      </span>
                    </div>
                  </div>

                  {!isViewOnlyShiftPlanner && effectiveReceipts.length > 0 && (
                    <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-1.5 text-[11px]">
                      <p className="font-bold text-emerald-950 uppercase tracking-wider text-[10px]">
                        Payment &amp; Settlement Mode Breakdown ({effectiveReceipts.length})
                      </p>
                      <div className="divide-y divide-emerald-200/70">
                        {effectiveReceipts.map((r) => (
                          <div key={r.id} className="py-1 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-mono font-bold text-slate-900">{r.receiptNo}</span>
                              <span
                                className={`ml-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                                  (r.paymentType || '').toLowerCase().includes('settlement')
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {r.paymentType || 'Advance'}
                              </span>
                              <span className="ml-1.5 text-slate-700 font-semibold">{r.settlementMode}</span>
                              {r.transactionRef && (
                                <span className="ml-1.5 text-[10px] text-slate-500 font-mono">
                                  (Ref: {r.transactionRef})
                                </span>
                              )}
                            </div>
                            <span className="font-mono font-bold text-slate-900 shrink-0 tabular-nums">
                              {maskMoney(r.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  className="border-t border-slate-200 pt-3 space-y-1 text-[11px]"
                  data-testid="preview-financial-ledger"
                >
                  <div className="flex justify-between">
                    <span className="text-slate-500">Base Subtotal</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {maskMoney(
                        documentType === 'PROFORMA_INVOICE' && activeRevision
                          ? activeRevision.baseSubtotal
                          : ledger.baseSubtotal
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Additional Halls</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {maskMoney(
                        documentType === 'PROFORMA_INVOICE' && activeRevision
                          ? activeRevision.additionalHallsSubtotal
                          : ledger.additionalHallsSubtotal
                      )}
                    </span>
                  </div>
                  {(documentType === 'PROFORMA_INVOICE' && activeRevision
                    ? activeRevision.additionalSessionsSubtotal
                    : ledger.additionalSessionsSubtotal) > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Additional Meal Sessions (Net)</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {maskMoney(
                          documentType === 'PROFORMA_INVOICE' && activeRevision
                            ? activeRevision.additionalSessionsSubtotal
                            : ledger.additionalSessionsSubtotal
                        )}
                      </span>
                    </div>
                  )}
                  {(documentType === 'PROFORMA_INVOICE' && activeRevision
                    ? activeRevision.inclusionsSubtotal
                    : ledger.inclusionsSubtotal) > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Package Services / Add-Ons</span>
                      <span className="font-mono font-semibold text-indigo-800 tabular-nums">
                        {maskMoney(
                          documentType === 'PROFORMA_INVOICE' && activeRevision
                            ? activeRevision.inclusionsSubtotal
                            : ledger.inclusionsSubtotal
                        )}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      Applicable GST (
                      {documentType === 'PROFORMA_INVOICE' && activeRevision
                        ? activeRevision.taxRatePercent
                        : taxPct}
                      %)
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      {maskMoney(
                        documentType === 'PROFORMA_INVOICE' && activeRevision
                          ? activeRevision.taxAmount
                          : ledger.totalApplicableGst
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-slate-950 pt-1.5 border-t border-slate-200">
                    <span>Final Billed Value</span>
                    <span className="font-mono tabular-nums" data-testid="preview-final-total">
                      {maskMoney(
                        documentType === 'PROFORMA_INVOICE' && activeRevision
                          ? activeRevision.finalBillValue
                          : latestInvoice?.totalAmount || ledger.computedFinalBillValue
                      )}
                    </span>
                  </div>
                </div>
              )}

              {/* Bank/UPI & Payment Terms on Proforma Invoice */}
              {documentType === 'PROFORMA_INVOICE' && !isViewOnlyShiftPlanner && (
                <div className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-200 text-[10.5px] text-slate-700 space-y-1">
                  <p className="font-bold text-indigo-900 uppercase tracking-wider text-[10px]">
                    Bank &amp; UPI Remittance Details — {activeUnit.name}
                  </p>
                  <p>
                    <strong>Bank:</strong> {proformaSettings.bankName} · <strong>Branch:</strong>{' '}
                    {proformaSettings.branch} · <strong>A/C:</strong>{' '}
                    <span className="font-mono font-semibold">{proformaSettings.accountNumber}</span>{' '}
                    · <strong>IFSC:</strong>{' '}
                    <span className="font-mono font-semibold">{proformaSettings.ifscCode}</span>
                  </p>
                  <p>
                    <strong>Official UPI VPA:</strong>{' '}
                    <span className="font-mono font-semibold text-teal-800">
                      {proformaSettings.upiVpa}
                    </span>
                  </p>
                  <p className="pt-1 border-t border-indigo-200/70">
                    <strong>Payment Terms:</strong> {proformaSettings.defaultPaymentTerms}
                  </p>
                  {proformaSettings.legalClauses && (
                    <p className="whitespace-pre-line text-[10px] text-slate-500">
                      {proformaSettings.legalClauses}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
          >
            Close
          </button>

          {documentType === 'ENQUIRY_SUMMARY' ? (
            <div className="flex items-center gap-2 flex-wrap">
              {/* Direct bypass button to Stage 2 Proforma Invoice */}
              {onDirectSendProforma && allowDownloadPdf && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDirectSendProforma();
                  }}
                  className="px-3.5 py-2 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Send Proforma Invoice</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}

              {/* ONE Unified Stage 1 Share Dropdown Button */}
              {allowDownloadPdf && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShareDropdownOpen((prev) => !prev)}
                    className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share Venue Showcase Kit</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>

                  {shareDropdownOpen && (
                    <div className="absolute right-0 bottom-full mb-2 w-60 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 z-30 text-xs">
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          recordShowcaseAction('WhatsApp');
                          setShareDropdownOpen(false);
                          showToast('Opened WhatsApp share & logged to Communications History.');
                        }}
                        className="w-full px-3.5 py-2 hover:bg-emerald-50 text-slate-800 flex items-center gap-2.5 font-medium"
                      >
                        <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Send via WhatsApp</span>
                      </a>
                      <a
                        href={emailHref}
                        onClick={() => {
                          recordShowcaseAction('Email');
                          setShareDropdownOpen(false);
                          showToast('Opened Email composer & logged to Communications History.');
                        }}
                        className="w-full px-3.5 py-2 hover:bg-sky-50 text-slate-800 flex items-center gap-2.5 font-medium"
                      >
                        <Mail className="w-4 h-4 text-sky-600 shrink-0" />
                        <span>Send via Email</span>
                      </a>
                      <button
                        type="button"
                        onClick={handleDownloadPdf}
                        className="w-full px-3.5 py-2 hover:bg-indigo-50 text-slate-800 flex items-center gap-2.5 font-medium text-left cursor-pointer"
                      >
                        <FileDown className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span>Download / Print PDF</span>
                      </button>
                      <div className="my-1 border-t border-slate-100" />
                      <button
                        type="button"
                        onClick={handleCopyShowcaseMessage}
                        className="w-full px-3.5 py-2 hover:bg-slate-50 text-slate-700 flex items-center gap-2.5 font-medium text-left cursor-pointer"
                      >
                        <Copy className="w-4 h-4 text-slate-500 shrink-0" />
                        <span>Copy Share Message</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
              {allowDownloadPdf && (
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Built-in Clickable Venue Image Lightbox */}
      {activeLightboxImage && (
        <div
          className="fixed inset-0 bg-slate-950/90 z-[85] flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="relative max-w-4xl w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label="Close photo preview"
              className="self-end p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="relative w-full flex items-center justify-center">
              {effectiveBrochure.allImages.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex(
                      ((lightboxIndex || 0) - 1 + effectiveBrochure.allImages.length) %
                        effectiveBrochure.allImages.length
                    )
                  }
                  aria-label="Previous photo"
                  className="absolute left-2 p-2 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              <img
                src={activeLightboxImage.url}
                alt={activeLightboxImage.caption || 'Banquet Hall Venue Photo'}
                className="max-h-[75vh] max-w-full rounded-xl object-contain border border-white/15 shadow-2xl"
              />
              {effectiveBrochure.allImages.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex(((lightboxIndex || 0) + 1) % effectiveBrochure.allImages.length)
                  }
                  aria-label="Next photo"
                  className="absolute right-2 p-2 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>
            <p className="text-xs font-medium text-slate-200 text-center">
              {activeLightboxImage.caption} ({(lightboxIndex || 0) + 1} /{' '}
              {effectiveBrochure.allImages.length})
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
