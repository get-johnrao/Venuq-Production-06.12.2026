import React, { useState, useMemo } from 'react';
import {
  X,
  Printer,
  Send,
  ShieldCheck,
  CheckCircle2,
  FileSpreadsheet,
  Lock,
  AlertCircle,
  KeyRound,
  Receipt,
  Clock,
  FileDown,
  UtensilsCrossed,
} from 'lucide-react';
import { Enquiry, HotelUnit, PaymentReceipt, TaxInvoice } from '../types';
import { useBEMS } from '../context/BEMSContext';
import { formatINR } from '../utils/formatters';
import {
  buildGroupedInvoiceLineItems,
  calculateBookingLedger,
  computeAdditionalSessionsSummary,
  computeInclusionBillingSummary,
} from '../utils/bookingMath';
import { countBanquetMenuDishes, isHallRentalBillingMode, normalizeRateBillingType } from '../utils/banquetMenuBuilder';
import { generateProformaInvoicePdf } from '../utils/lifecyclePdfGenerator';
import {
  evaluateFinalInvoiceEligibility,
} from '../utils/lifecycleGovernance';
import { resolveProformaActionState } from '../utils/salesWorkflowEngine';
import {
  buildAvailablePaymentModes,
  modeRequiresTransactionRef,
} from '../utils/billingSettlement';

/* -------------------------------------------------------------------------- */
/* 1. Proforma Invoice Preview Modal (Stage 1 -> Stage 2)                     */
/* -------------------------------------------------------------------------- */

interface ProformaPreviewModalProps {
  isOpen: boolean;
  enquiry: Enquiry;
  activeUnit: HotelUnit;
  onClose: () => void;
  onMarkedSent: (updatedEnquiry: Enquiry) => void;
}

export const ProformaPreviewModal: React.FC<ProformaPreviewModalProps> = ({
  isOpen,
  enquiry,
  activeUnit,
  onClose,
  onMarkedSent,
}) => {
  const { markProformaSent, proformaSettings, inclusionsMaster } = useBEMS();
  const [error, setError] = useState<string | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [revisionReason, setRevisionReason] = useState('');
  const [dispatchChannel, setDispatchChannel] = useState<'Portal' | 'WhatsApp' | 'Email' | 'PDF'>('Portal');

  if (!isOpen) return null;

  const actionState = resolveProformaActionState(enquiry, inclusionsMaster);
  const nextVersion = actionState.state === 'REPRINT_CURRENT' ? actionState.currentVersion + 1 : actionState.nextVersion;
  const isRevision = actionState.currentVersion >= 1;
  const proformaDocNo = `${proformaSettings.seriesPrefix}${enquiry.refNo}${nextVersion > 1 ? `-R${nextVersion}` : ''}`;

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
    extraHallBookings: (enquiry.hallBookings || []).slice(1),
    defaultTaxRate: 18,
    detailedInclusions: enquiry.detailedInclusions,
    inclusions: enquiry.inclusions,
    inclusionsMaster,
  });

  const chargeableInclusions = ledger.resolvedInclusions.filter((i) => i.isChargeable);
  const complimentaryInclusions = ledger.resolvedInclusions.filter((i) => !i.isChargeable);

  const menuSpec =
    enquiry.banquetMenuSpec ||
    enquiry.fpDetails?.banquetMenuSpec ||
    enquiry.beoDetails?.banquetMenuSpec;
  const totalMenuDishes = countBanquetMenuDishes(menuSpec);

  const handleDownloadPdf = () => {
    const { filename } = generateProformaInvoicePdf(enquiry, activeUnit, proformaSettings, {
      download: true,
      inclusionsMaster,
    });
    setDownloadNotice(`Downloaded ${filename}`);
    setTimeout(() => setDownloadNotice(null), 3000);
  };

  const handleMarkSent = () => {
    const res = markProformaSent(enquiry.id, {
      revisionReason: revisionReason.trim() || undefined,
      channel: dispatchChannel,
    });
    if (!res.success || !res.updatedEnquiry) {
      setError(res.message);
      return;
    }
    setRevisionReason('');
    onMarkedSent(res.updatedEnquiry);
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 z-[60]"
      role="dialog"
      aria-modal="true"
      aria-label="Proforma Invoice Preview"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-sm font-bold tracking-wide flex items-center gap-2">
              <span>
                {isRevision
                  ? `Send Revised Proforma Invoice (v${nextVersion})`
                  : `Send Proforma Invoice (v1)`}
              </span>
              <span className="font-mono text-[11px] text-slate-300">· {enquiry.refNo}</span>
            </h3>
            <p className="text-[11px] text-slate-300">
              {activeUnit.name} ({activeUnit.code}) · VenuQ Smart Venue Management
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Proforma Preview"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-800">
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {downloadNotice && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{downloadNotice}</span>
            </div>
          )}

          {isRevision && (
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-amber-950">
                  Issuing Revision v{nextVersion} (Prior version v{actionState.currentVersion} remains archived)
                </span>
                {actionState.deltaFromLatest !== 0 && (
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      actionState.deltaFromLatest > 0 ? 'text-indigo-700' : 'text-emerald-700'
                    }`}
                  >
                    {actionState.deltaFromLatest > 0 ? '+' : '-'}
                    {formatINR(Math.abs(actionState.deltaFromLatest))} vs v{actionState.currentVersion}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-amber-900 mb-1">
                    Revision Reason (Optional · Saved to Communications Log)
                  </label>
                  <input
                    type="text"
                    value={revisionReason}
                    onChange={(e) => setRevisionReason(e.target.value)}
                    placeholder="e.g. Revised plate rate after client negotiation / Added High Tea session"
                    className="w-full px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-amber-900 mb-1">
                    Dispatch Channel
                  </label>
                  <select
                    value={dispatchChannel}
                    onChange={(e) =>
                      setDispatchChannel(e.target.value as 'Portal' | 'WhatsApp' | 'Email' | 'PDF')
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs text-slate-900 font-medium"
                  >
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Email">Email</option>
                    <option value="PDF">PDF Handover</option>
                    <option value="Portal">Direct Portal</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="text-sm font-bold text-slate-900">{activeUnit.name}</p>
                <p className="text-[11px] text-slate-500">{activeUnit.address}</p>
                <p className="text-[11px] text-slate-500">
                  {activeUnit.phone} · {activeUnit.email}
                </p>
                {activeUnit.gstin && (
                  <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                    GSTIN: {activeUnit.gstin}
                  </p>
                )}
              </div>
              <div className="text-right">
                <span className="inline-block px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold text-[10px] uppercase tracking-wider">
                  {isRevision ? `Revised Proforma · v${nextVersion}` : 'Proforma Invoice · v1'}
                </span>
                <p className="font-mono font-bold text-slate-900 mt-1">{proformaDocNo}</p>
                <p className="text-[10px] text-slate-500">
                  Valid for {proformaSettings.validityDays} Days
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-[11px]">
              <div>
                <span className="text-slate-400 uppercase font-semibold block">Client / Host</span>
                <span className="font-bold text-slate-900">{enquiry.guestName}</span>
                {enquiry.companyName && (
                  <span className="block text-slate-600">{enquiry.companyName}</span>
                )}
                <span className="block text-slate-600">{enquiry.guestMobileMain || '—'}</span>
                {enquiry.email && <span className="block text-slate-600">{enquiry.email}</span>}
              </div>
              <div className="text-right">
                <span className="text-slate-400 uppercase font-semibold block">Event Schedule</span>
                <span className="font-bold text-slate-900">{enquiry.hallName}</span>
                <span className="block text-slate-600">
                  {enquiry.eventDate} · {enquiry.session}
                </span>
                <span className="block text-slate-600">
                  {enquiry.eventType} · Guaranteed Pax: {enquiry.gPax}
                </span>
              </div>
            </div>

            <table className="w-full text-[11px] border-t border-slate-200 mt-2">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="py-2 font-semibold">Description</th>
                  <th className="py-2 text-right font-semibold">Qty / Pax</th>
                  <th className="py-2 text-right font-semibold">Rate</th>
                  <th className="py-2 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2 font-medium text-slate-900">
                    {isHallRental
                      ? `Hall Rental — ${enquiry.hallName}`
                      : `F&B Fullstack (${enquiry.menu || 'Banquet Catering'})`}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {isHallRental ? '1' : enquiry.gPax}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {formatINR(isHallRental ? ledger.baseSubtotal : netRate)}
                  </td>
                  <td className="py-2 text-right font-mono font-bold tabular-nums">
                    {formatINR(ledger.baseSubtotal)}
                  </td>
                </tr>
                {ledger.additionalHallsSubtotal > 0 && (
                  <tr>
                    <td className="py-2 font-medium text-slate-900">Additional / Auxiliary Halls</td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {(enquiry.secondaryHalls || []).length}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {formatINR(ledger.additionalHallsSubtotal)}
                    </td>
                    <td className="py-2 text-right font-mono font-bold tabular-nums">
                      {formatINR(ledger.additionalHallsSubtotal)}
                    </td>
                  </tr>
                )}
                {ledger.resolvedAdditionalSessions.map((ms) => (
                  <tr key={ms.id}>
                    <td className="py-2 font-medium text-slate-900">
                      <span>{ms.sessionName}</span>
                      <span className="block text-[10px] text-slate-500 font-normal">
                        {ms.eventDate || enquiry.eventDate} · {ms.startTime}–{ms.endTime} · {ms.hallName || enquiry.hallName} · {ms.menuCategory}
                      </span>
                      {ms.discountAmount > 0 && (
                        <span className="block text-[10px] text-amber-700 font-normal">
                          Published {formatINR(ms.publishedRate)} · Less {ms.discountPercent}% Discount (-{formatINR(ms.discountAmount)})
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {ms.billingMode === 'Flat' ? '1' : ms.paxCount}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {formatINR(ms.negotiatedRate)}
                    </td>
                    <td className="py-2 text-right font-mono font-bold tabular-nums">
                      {formatINR(ms.netSubtotal)}
                    </td>
                  </tr>
                ))}
                {chargeableInclusions.map((inc) => (
                  <tr key={inc.id}>
                    <td className="py-2 font-medium text-slate-900">
                      <span>{inc.name}</span>
                      <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[9px] font-bold uppercase">
                        Service Add-On
                      </span>
                      {inc.discountAmount > 0 && (
                        <span className="block text-[10px] text-amber-700 font-normal">
                          Standard {formatINR(inc.grossAmount)} · Less {inc.discountPercent}% Discount (-{formatINR(inc.discountAmount)})
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">{inc.quantity}</td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {formatINR(inc.standardRate)}
                    </td>
                    <td className="py-2 text-right font-mono font-bold tabular-nums">
                      {formatINR(inc.netAmount)}
                    </td>
                  </tr>
                ))}
                {complimentaryInclusions.map((inc) => (
                  <tr key={`foc-${inc.id}`} className="bg-emerald-50/30">
                    <td className="py-1.5 font-medium text-slate-700">
                      <span>{inc.name}</span>
                      <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold uppercase">
                        Complimentary / FOC
                      </span>
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums text-slate-500">
                      {inc.quantity}
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums text-emerald-700">
                      {inc.standardRate > 0 ? (
                        <span className="line-through text-slate-400">{formatINR(inc.standardRate)}</span>
                      ) : (
                        'Included'
                      )}
                    </td>
                    <td className="py-1.5 text-right font-mono font-bold text-emerald-700 tabular-nums">
                      ₹0 (FOC)
                    </td>
                  </tr>
                ))}
                {(enquiry.hallBookings || []).slice(1).map((hb, hbIdx) => {
                  const hl = ledger.extraHallLedgers[hbIdx];
                  const hbIsRent = isHallRentalBillingMode(hb.rateBillingType);
                  const hbLabel = `Hall #${hbIdx + 2}: ${hb.hallName}`;
                  return (
                    <React.Fragment key={hb.id || `extra-hall-${hbIdx}`}>
                      <tr className="bg-slate-50/80">
                        <td colSpan={4} className="py-1.5 px-1 font-bold text-[10px] uppercase tracking-wider text-teal-800">
                          {hbLabel} · {hb.eventDate || enquiry.eventDate} · {hb.session} · GST {hb.taxRatePercent}%
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 font-medium text-slate-900">
                          {hbIsRent
                            ? `Hall Rental — ${hb.hallName}`
                            : `F&B Fullstack (${hb.menu || 'Banquet Catering'}) — ${hb.hallName}`}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {hbIsRent ? '1' : hb.gPax}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {formatINR(hbIsRent ? (hl?.baseSubtotal ?? hb.quotedBaseRate) : hb.quotedBaseRate)}
                        </td>
                        <td className="py-2 text-right font-mono font-bold tabular-nums">
                          {formatINR(hl?.baseSubtotal ?? 0)}
                        </td>
                      </tr>
                      {(hl?.additionalHallsSubtotal ?? 0) > 0 && (
                        <tr>
                          <td className="py-1.5 text-slate-700 pl-3">
                            Auxiliary / Breakout Spaces ({(hb.secondaryHalls || []).map(s => s.hallName).join(', ')})
                          </td>
                          <td className="py-1.5 text-right font-mono tabular-nums">
                            {(hb.secondaryHalls || []).length}
                          </td>
                          <td className="py-1.5 text-right font-mono tabular-nums">
                            {formatINR(hl?.additionalHallsSubtotal ?? 0)}
                          </td>
                          <td className="py-1.5 text-right font-mono font-bold tabular-nums">
                            {formatINR(hl?.additionalHallsSubtotal ?? 0)}
                          </td>
                        </tr>
                      )}
                      {(hl?.resolvedAdditionalSessions || []).map((ms) => (
                        <tr key={`${hb.id}-ms-${ms.id}`}>
                          <td className="py-1.5 text-slate-700 pl-3">
                            {ms.sessionName} ({ms.eventDate} · {ms.startTime}–{ms.endTime})
                          </td>
                          <td className="py-1.5 text-right font-mono tabular-nums">
                            {ms.billingMode === 'Flat' ? '1' : ms.paxCount}
                          </td>
                          <td className="py-1.5 text-right font-mono tabular-nums">
                            {formatINR(ms.negotiatedRate)}
                          </td>
                          <td className="py-1.5 text-right font-mono font-bold tabular-nums">
                            {formatINR(ms.netSubtotal)}
                          </td>
                        </tr>
                      ))}
                      {(hl?.resolvedInclusions || []).map((inc) => (
                        <tr key={`${hb.id}-inc-${inc.id}`} className={!inc.isChargeable ? 'bg-emerald-50/30' : ''}>
                          <td className="py-1.5 text-slate-700 pl-3">
                            {inc.name}{' '}
                            <span className={`ml-1 inline-block px-1 py-0.5 rounded text-[9px] font-bold uppercase ${inc.isChargeable ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-100 text-emerald-800'}`}>
                              {inc.isChargeable ? 'Add-On' : 'FOC'}
                            </span>
                          </td>
                          <td className="py-1.5 text-right font-mono tabular-nums">{inc.quantity}</td>
                          <td className="py-1.5 text-right font-mono tabular-nums">
                            {inc.isChargeable ? formatINR(inc.standardRate) : 'Included'}
                          </td>
                          <td className="py-1.5 text-right font-mono font-bold tabular-nums">
                            {inc.isChargeable ? formatINR(inc.netAmount) : '₹0 (FOC)'}
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>

            <div className="border-t border-slate-200 pt-2.5 space-y-1 text-[11px]">
              {ledger.inclusionsDiscountTotal > 0 && (
                <div className="flex justify-between text-amber-700">
                  <span>Service Discounts Applied</span>
                  <span className="font-mono font-semibold tabular-nums">
                    -{formatINR(ledger.inclusionsDiscountTotal)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Applicable GST ({taxPct}%)</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatINR(ledger.totalApplicableGst)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-slate-950 pt-1 border-t border-slate-200">
                <span>Proforma Estimated Total</span>
                <span className="font-mono text-indigo-700 tabular-nums">
                  {formatINR(ledger.computedFinalBillValue)}
                </span>
              </div>
            </div>

            {!isHallRental && menuSpec && menuSpec.categories.length > 0 && totalMenuDishes.totalDishes > 0 && (
              <div className="pt-2.5 border-t border-slate-200 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <UtensilsCrossed className="w-3.5 h-3.5 text-teal-600" />
                  <span>Banquet Menu Specification ({menuSpec.presetName || enquiry.menu || 'Custom'})</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {menuSpec.categories
                    .filter((cat) => cat.items.some((it) => it.name.trim()))
                    .map((cat) => (
                      <div key={cat.id} className="p-2 rounded-lg bg-white border border-slate-200 text-[11px]">
                        <p className="font-bold text-slate-800 mb-0.5">{cat.categoryName}</p>
                        <p className="text-slate-600 leading-snug">
                          {cat.items
                            .filter((it) => it.name.trim())
                            .map((it) => `${it.name} (${it.dietary === 'Non-Veg' ? 'NV' : 'Veg'})`)
                            .join(', ')}
                        </p>
                      </div>
                    ))}
                </div>
              </div>
            )}

            <div className="pt-2.5 border-t border-slate-200 text-[10px] text-slate-600 space-y-1">
              <p>
                <strong>Bank Details ({activeUnit.name}):</strong> {proformaSettings.bankName} · A/C{' '}
                <span className="font-mono">{proformaSettings.accountNumber}</span> · IFSC{' '}
                <span className="font-mono">{proformaSettings.ifscCode}</span> · Branch{' '}
                {proformaSettings.branch} · UPI{' '}
                <span className="font-mono font-semibold text-teal-700">{proformaSettings.upiVpa}</span>
              </p>
              <p>
                <strong>Payment Terms:</strong> {proformaSettings.defaultPaymentTerms}
              </p>
              {proformaSettings.legalClauses && (
                <p className="whitespace-pre-line text-slate-500 pt-1">
                  {proformaSettings.legalClauses}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
          >
            Close
          </button>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={handleMarkSent}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {isRevision
                  ? `Send Revised Proforma (v${nextVersion})`
                  : 'Send Proforma Invoice (v1)'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Accounts Manager Verify Advance Receipt Modal (Stage 2b -> Stage 3)     */
/* -------------------------------------------------------------------------- */

interface VerifyAdvanceModalProps {
  isOpen: boolean;
  enquiry: Enquiry;
  receipts: PaymentReceipt[];
  onClose: () => void;
  onVerified: (updatedEnquiry: Enquiry) => void;
}

export const VerifyAdvanceModal: React.FC<VerifyAdvanceModalProps> = ({
  isOpen,
  enquiry,
  receipts,
  onClose,
  onVerified,
}) => {
  const { verifyAdvanceReceipt } = useBEMS();
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const bookingReceipts = receipts.filter((r) => r.enquiryId === enquiry.id);
  const latestReceipt = bookingReceipts[0] || enquiry.paymentReceipts?.[0];
  const advanceTotal = enquiry.advancePaidAmount || enquiry.advanceAmount || latestReceipt?.amount || 0;

  const handleConfirm = () => {
    const res = verifyAdvanceReceipt(enquiry.id, notes);
    if (!res.success || !res.updatedEnquiry) {
      setError(res.message);
      return;
    }
    onVerified(res.updatedEnquiry);
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 z-[60]"
      role="dialog"
      aria-modal="true"
      aria-label="Verify Advance Receipt"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-amber-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5" />
            <div>
              <h3 className="text-sm font-bold">Verify Advance Receipt — {enquiry.refNo}</h3>
              <p className="text-[11px] text-amber-100">
                Tier 4 Financial Verification (Accounts Manager Only)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Verify Advance Modal"
            className="p-1.5 rounded-lg text-amber-100 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-slate-700">
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-amber-950 flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-amber-700" />
                Posted Advance Deposit Details
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-200/80 text-amber-950 font-bold text-[10px]">
                Pending Accounts Verification
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
              <div>
                <span className="text-slate-500 block">Client / Host</span>
                <span className="font-bold text-slate-900">{enquiry.guestName}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Advance Amount</span>
                <span className="font-mono font-bold text-emerald-700 text-sm">
                  {formatINR(advanceTotal)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Settlement Mode</span>
                <span className="font-semibold text-slate-900">
                  {latestReceipt?.settlementMode || 'Advance Deposit'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Cash Receipt / UTR Ref</span>
                <span className="font-mono font-semibold text-slate-900">
                  {latestReceipt?.transactionRef || latestReceipt?.receiptNo || 'Recorded'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Posted By (Tier 3)</span>
                <span className="font-semibold text-slate-900">
                  {latestReceipt?.receivedBy || enquiry.accountHandler || 'Banquet Sales'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Receipt No.</span>
                <span className="font-mono font-semibold text-slate-900">
                  {latestReceipt?.receiptNo || '—'}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-bold text-slate-700 block">
              Bank / Cash Reconciliation Remarks (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Verified credit in HDFC bank statement / cash register tally"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <p className="text-[11px] text-slate-500">
            Confirming funds receipt will transition booking <strong>{enquiry.refNo}</strong> from{' '}
            <strong>Tentative</strong> to <strong>Confirmed</strong> and enable the Booking Owner to
            Publish FP.
          </p>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Confirm Funds Received &amp; Verify Advance</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Post-Event Final GST Tax Invoice Modal (Stage 4 -> Stage 5, Banquet Mgr)*/
/* -------------------------------------------------------------------------- */

interface PostEventFinalInvoiceModalProps {
  isOpen: boolean;
  enquiry: Enquiry;
  onClose: () => void;
  onGenerated: (invoice: TaxInvoice, updatedEnquiry: Enquiry) => void;
}

export const PostEventFinalInvoiceModal: React.FC<PostEventFinalInvoiceModalProps> = ({
  isOpen,
  enquiry,
  onClose,
  onGenerated,
}) => {
  const {
    generateFinalConsumptionInvoice,
    inclusionsMaster,
    settlementModesMaster,
    currentUser,
    slaClockNow,
  } = useBEMS();
  const availablePaymentModes = useMemo(
    () => buildAvailablePaymentModes(settlementModesMaster),
    [settlementModesMaster]
  );
  const invoiceEligibility = useMemo(
    () => evaluateFinalInvoiceEligibility(enquiry, currentUser, slaClockNow),
    [enquiry, currentUser, slaClockNow]
  );
  const isHallRental = normalizeRateBillingType(enquiry.rateBillingType) === 'Hall Rental';
  const guaranteedPax = Math.max(0, Number(enquiry.gPax || 0));
  const defaultPlateRate = isHallRental
    ? 0
    : Math.max(0, Number(enquiry.quotedBaseRate || 0));

  const [actualPaxServed, setActualPaxServed] = useState<string>(String(guaranteedPax));
  const [extraPlatesServed, setExtraPlatesServed] = useState<string>('0');
  const [extraPlateRate, setExtraPlateRate] = useState<string>(String(defaultPlateRate));
  const [barConsumptionAmount, setBarConsumptionAmount] = useState<string>('0');
  const [notes, setNotes] = useState<string>('');
  const [earlyOverrideConfirmed, setEarlyOverrideConfirmed] = useState<boolean>(false);
  const [earlyOverrideReason, setEarlyOverrideReason] = useState<string>('');
  const [collectSettlementNow, setCollectSettlementNow] = useState<boolean>(true);
  const [customSettlementAmount, setCustomSettlementAmount] = useState<string>('');
  const [settlementMode, setSettlementMode] = useState<string>(
    () => availablePaymentModes[1] || 'UPI'
  );
  const [settlementTxRef, setSettlementTxRef] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const previewMath = useMemo(() => {
    const gstPct = Number(enquiry.taxRatePercent ?? 18);
    const grouped = buildGroupedInvoiceLineItems(enquiry, {
      defaultTaxRate: gstPct,
      inclusionsMaster,
    });
    const baseSub = isHallRental
      ? Math.round(Number(enquiry.hallRent || enquiry.quotedBaseRate || 0))
      : Math.round(guaranteedPax * defaultPlateRate);
    const auxSub = Math.round(
      (enquiry.secondaryHalls || []).reduce((s, h) => {
        const pax = h.paxCount || h.allocatedPax || guaranteedPax;
        return s + (h.billingType === 'Hall Rent Only' ? Number(h.rate || 0) : Math.round(pax * Number(h.rate || 0)));
      }, 0)
    );
    const sessionsSummary = computeAdditionalSessionsSummary(
      enquiry.additionalSessions,
      guaranteedPax,
      gstPct
    );
    const inclusionSummary = computeInclusionBillingSummary(
      enquiry.detailedInclusions,
      enquiry.inclusions,
      inclusionsMaster,
      gstPct
    );
    const extraPlates = Math.max(0, Math.round(Number(extraPlatesServed) || 0));
    const rate = Math.max(0, Math.round(Number(extraPlateRate) || 0));
    const extraAmt = extraPlates * rate;
    const barAmt = Math.max(0, Math.round(Number(barConsumptionAmount) || 0));
    const subtotal = grouped.subtotal + extraAmt + barAmt;
    const gstAmt = grouped.totalTaxAmount + Math.round((extraAmt + barAmt) * (gstPct / 100));
    const total = subtotal + gstAmt;
    const advancePaid = Math.round(enquiry.advancePaidAmount || enquiry.advanceAmount || 0);
    const netPayable = Math.max(0, total - advancePaid);
    return {
      baseSub,
      auxSub,
      sessionsSub: sessionsSummary.subtotal,
      sessionsCount: sessionsSummary.items.length,
      inclusionsSub: inclusionSummary.chargeableSubtotal,
      inclusionsDisc: inclusionSummary.inclusionsDiscountTotal,
      inclusionsCount: inclusionSummary.items.length,
      extraAmt,
      barAmt,
      subtotal,
      gstPct,
      gstAmt,
      total,
      advancePaid,
      netPayable,
    };
  }, [enquiry, inclusionsMaster, isHallRental, guaranteedPax, defaultPlateRate, extraPlatesServed, extraPlateRate, barConsumptionAmount]);

  if (!isOpen) return null;

  const canSubmitInvoice =
    invoiceEligibility.eligible &&
    (!invoiceEligibility.requiresEarlyOverride ||
      (earlyOverrideConfirmed && earlyOverrideReason.trim().length > 0));

  const handleActualPaxChange = (val: string) => {
    setActualPaxServed(val);
    const num = Math.max(0, parseInt(val, 10) || 0);
    if (!isHallRental) {
      setExtraPlatesServed(String(Math.max(0, num - guaranteedPax)));
    }
  };

  const effectiveSettlementAmount =
    collectSettlementNow && previewMath.netPayable > 0
      ? customSettlementAmount.trim() !== ''
        ? Math.max(0, Math.round(Number(customSettlementAmount) || 0))
        : previewMath.netPayable
      : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!invoiceEligibility.eligible) {
      setError(invoiceEligibility.reason || 'Final Invoice is locked until the FP is published and the function has started.');
      return;
    }
    if (invoiceEligibility.requiresEarlyOverride && (!earlyOverrideConfirmed || !earlyOverrideReason.trim())) {
      setError('Confirm the early-invoice authorization checkbox and enter an explicit audit reason.');
      return;
    }
    if (
      collectSettlementNow &&
      effectiveSettlementAmount > 0 &&
      modeRequiresTransactionRef(settlementMode) &&
      !settlementTxRef.trim()
    ) {
      setError(`Transaction Ref / UTR / Cheque No. is required for Final Settlement via ${settlementMode}.`);
      return;
    }
    const res = generateFinalConsumptionInvoice(enquiry.id, {
      actualPaxServed: Math.max(0, parseInt(actualPaxServed, 10) || guaranteedPax),
      extraPlatesServed: Math.max(0, parseInt(extraPlatesServed, 10) || 0),
      extraPlateRate: Math.max(0, parseInt(extraPlateRate, 10) || defaultPlateRate),
      barConsumptionAmount: Math.max(0, parseInt(barConsumptionAmount, 10) || 0),
      notes,
      superAdminEarlyOverrideConfirmed: invoiceEligibility.requiresEarlyOverride ? earlyOverrideConfirmed : undefined,
      superAdminOverrideReason: invoiceEligibility.requiresEarlyOverride ? earlyOverrideReason.trim() : undefined,
      ...(collectSettlementNow && effectiveSettlementAmount > 0
        ? {
            settlementAmount: effectiveSettlementAmount,
            settlementMode: settlementMode as PaymentReceipt['settlementMode'],
            settlementTransactionRef: settlementTxRef.trim() || undefined,
            settlementNotes: notes.trim() || undefined,
          }
        : {}),
    });
    if (!res.success || !res.invoice || !res.updatedEnquiry) {
      setError(res.message);
      return;
    }
    onGenerated(res.invoice, res.updatedEnquiry);
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 z-[60]"
      role="dialog"
      aria-modal="true"
      aria-label="Post-Event Consumption Settlement & Final GST Invoice"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold">
                Post-Event Final GST Tax Invoice — {enquiry.refNo}
              </h3>
              <p className="text-[11px] text-slate-300">
                Banquet Manager Settlement · Final Consumption &amp; Event Closure
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Final Invoice Modal"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs text-slate-700 max-h-[82vh] overflow-y-auto">
          {!invoiceEligibility.eligible && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold">Final Invoice Locked Until Function Starts</div>
                <p className="text-[11px] text-rose-800 leading-relaxed">{invoiceEligibility.reason}</p>
              </div>
            </div>
          )}

          {invoiceEligibility.requiresEarlyOverride && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 space-y-2.5">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-amber-950">
                    Unit Admin Early-Start Authorization Required
                  </div>
                  <p className="text-[11px] text-amber-900 leading-relaxed mt-0.5">
                    {invoiceEligibility.reason}
                  </p>
                </div>
              </div>
              <label className="flex items-start gap-2 cursor-pointer text-[11px] font-semibold text-amber-950">
                <input
                  type="checkbox"
                  checked={earlyOverrideConfirmed}
                  onChange={(e) => setEarlyOverrideConfirmed(e.target.checked)}
                  className="mt-0.5 accent-amber-600"
                />
                <span>
                  I confirm raising the Final GST Tax Invoice before the scheduled event start time and understand this authorization will be permanently logged in Audit Logs.
                </span>
              </label>
              <div>
                <label className="block text-[11px] font-bold text-amber-950 mb-1">
                  Mandatory Authorization Reason *
                </label>
                <input
                  type="text"
                  required
                  value={earlyOverrideReason}
                  onChange={(e) => setEarlyOverrideReason(e.target.value)}
                  placeholder="e.g. Corporate host requested early GST billing prior to ceremony start"
                  className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white text-xs text-slate-900"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="font-bold text-slate-700 block">Actual Pax Served</label>
              <input
                type="number"
                min="0"
                value={actualPaxServed}
                onChange={(e) => handleActualPaxChange(e.target.value)}
                className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono font-bold text-slate-900"
              />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-slate-700 block">Extra Plates</label>
              <input
                type="number"
                min="0"
                value={extraPlatesServed}
                onChange={(e) => setExtraPlatesServed(e.target.value)}
                className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono font-bold text-slate-900"
              />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-slate-700 block">Extra Plate Rate (₹)</label>
              <input
                type="number"
                min="0"
                value={extraPlateRate}
                onChange={(e) => setExtraPlateRate(e.target.value)}
                className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono font-bold text-slate-900"
              />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-slate-700 block">Bar Consumption (₹)</label>
              <input
                type="number"
                min="0"
                value={barConsumptionAmount}
                onChange={(e) => setBarConsumptionAmount(e.target.value)}
                className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono font-bold text-slate-900"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-bold text-slate-700 block">Post-Event Settlement Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Final plate count signed off with host at banquet exit"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-[11px]">
            <div className="flex justify-between">
              <span className="text-slate-500">Base Event + Auxiliary Halls</span>
              <span className="font-mono font-semibold">
                {formatINR(previewMath.baseSub + previewMath.auxSub)}
              </span>
            </div>
            {previewMath.sessionsCount > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">
                  Additional Meal Sessions ({previewMath.sessionsCount})
                </span>
                <span className="font-mono font-semibold text-teal-700">
                  {formatINR(previewMath.sessionsSub)}
                </span>
              </div>
            )}
            {previewMath.inclusionsCount > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">
                  Package Services &amp; Privileges ({previewMath.inclusionsCount} tagged
                  {previewMath.inclusionsDisc > 0 ? ` · -${formatINR(previewMath.inclusionsDisc)} disc` : ''})
                </span>
                <span className="font-mono font-semibold text-indigo-700">
                  {formatINR(previewMath.inclusionsSub)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">Extra Plates + Bar Consumption</span>
              <span className="font-mono font-semibold">
                {formatINR(previewMath.extraAmt + previewMath.barAmt)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Applicable GST ({previewMath.gstPct}%)</span>
              <span className="font-mono font-semibold">{formatINR(previewMath.gstAmt)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold text-slate-900 text-xs">
              <span>Final GST Tax Invoice Total</span>
              <span className="font-mono">{formatINR(previewMath.total)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Less: Verified Advance Paid</span>
              <span className="font-mono font-semibold">-{formatINR(previewMath.advancePaid)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold text-sm text-indigo-800">
              <span>Net Balance Payable</span>
              <span className="font-mono">{formatINR(previewMath.netPayable)}</span>
            </div>
          </div>

          {/* Final Settlement Mode of Payment — Shown strictly when Net Balance > 0 */}
          {previewMath.netPayable <= 0 ? (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950 font-semibold">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Paid in Full — No Final Settlement Required</span>
              </span>
              {previewMath.advancePaid > previewMath.total && (
                <span className="font-mono tabular-nums text-[11px] text-amber-800 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded">
                  Excess Credit: {formatINR(previewMath.advancePaid - previewMath.total)}
                </span>
              )}
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 font-bold text-emerald-950 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={collectSettlementNow}
                    onChange={(e) => setCollectSettlementNow(e.target.checked)}
                    className="accent-emerald-700"
                  />
                  <span>Record Final Settlement Payment Now</span>
                </label>
                <span className="text-[10px] font-semibold text-emerald-800">
                  Links to Cashier &amp; Shift Desk
                </span>
              </div>

              {collectSettlementNow && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">
                      Settlement Amount (₹)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={
                        customSettlementAmount !== ''
                          ? customSettlementAmount
                          : String(previewMath.netPayable)
                      }
                      onChange={(e) => setCustomSettlementAmount(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono font-bold text-slate-900 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">
                      Mode of Payment <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={settlementMode}
                      onChange={(e) => setSettlementMode(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-semibold text-slate-900 text-xs cursor-pointer"
                    >
                      {availablePaymentModes.map((mode) => (
                        <option key={mode} value={mode}>
                          {mode}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">
                      UTR / Cheque / Ref{' '}
                      {modeRequiresTransactionRef(settlementMode) ? (
                        <span className="text-rose-500">*</span>
                      ) : (
                        '(Optional)'
                      )}
                    </label>
                    <input
                      type="text"
                      required={
                        collectSettlementNow &&
                        effectiveSettlementAmount > 0 &&
                        modeRequiresTransactionRef(settlementMode)
                      }
                      value={settlementTxRef}
                      onChange={(e) => setSettlementTxRef(e.target.value)}
                      placeholder={
                        settlementMode === 'Cash'
                          ? 'Cash Voucher No.'
                          : 'UTR / UPI / Card / Chq Ref'
                      }
                      className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono text-slate-900 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 text-[11px] flex items-center gap-2">
            <Clock className="w-4 h-4 text-teal-700 shrink-0" />
            <span>
              Generating the Final GST Tax Invoice opens the official A4 invoice for print/PDF download,
              transitions this booking to <strong>Closed</strong>, and logs any Final Settlement directly
              to <strong>Cashier &amp; Shift Desk</strong>.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmitInvoice}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {invoiceEligibility.requiresEarlyOverride
                  ? 'Override & Generate Final GST Invoice'
                  : 'Generate Final GST Invoice & Close Event'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Primary Admin Login Credentials Override Modal (ZERO 4-Digit PINs)      */
/* -------------------------------------------------------------------------- */

interface AdminCredentialOverrideModalProps {
  isOpen: boolean;
  refNo: string;
  onClose: () => void;
  onAuthorized: (actorName: string) => void;
}

export const AdminCredentialOverrideModal: React.FC<AdminCredentialOverrideModalProps> = ({
  isOpen,
  refNo,
  onClose,
  onAuthorized,
}) => {
  const { verifyAdminOverrideCredentials, currentUser } = useBEMS();
  const [username, setUsername] = useState(
    currentUser?.role === 'SuperAdmin' || currentUser?.role === 'Admin'
      ? currentUser.username
      : ''
  );
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const res = await verifyAdminOverrideCredentials(username, password);
    setSubmitting(false);
    if (!res.success) {
      setError(res.message);
      return;
    }
    setPassword('');
    onAuthorized(res.actorName || username);
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Emergency Override Credentials"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold">Unit Admin Unlock — {refNo}</h3>
              <p className="text-[11px] text-slate-300">
                Unit Admin / GM Login Credentials Required
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Unit Admin Unlock Modal"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs text-slate-700">
          <p className="text-[11px] text-slate-600">
            This Function Prospectus is hard-locked after publication. Enter{' '}
            <strong>Unit Admin / GM</strong> login credentials to unlock for emergency edits.
          </p>

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1">
            <label className="font-bold text-slate-700 block">Unit Admin Username</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter Unit Admin username"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-slate-700 block">Primary Login Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter primary Admin login password"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{submitting ? 'Verifying...' : 'Unlock Published FP'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
