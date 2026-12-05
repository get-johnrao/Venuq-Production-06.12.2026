import React, { useState, useEffect } from 'react';
import { Enquiry, PaymentReceipt, SettlementMode } from '../types';
import { useBEMS } from '../context/BEMSContext';
import { formatINR } from '../utils/formatters';
import { generatePaymentReceiptPdf } from '../utils/pdfReceiptGenerator';
import { ReceiptSendHubModal } from './ReceiptSendHubModal';
import { canViewConfidentialData } from '../utils/rbacPolicy';
import {
  buildAvailablePaymentModes,
  getPaymentCollectionContext,
  modeRequiresTransactionRef,
} from '../utils/billingSettlement';
import {
  X,
  CreditCard,
  CheckCircle,
  Receipt,
  Printer,
  ShieldCheck,
  AlertCircle,
  FileCheck,
  Building2,
  Calendar,
  User,
  Share2,
  FileDown,
} from 'lucide-react';

interface AdvancePaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  enquiry: Enquiry | null;
  onSuccess?: () => void;
}

export const AdvancePaymentModal: React.FC<AdvancePaymentModalProps> = ({
  isOpen,
  onClose,
  enquiry,
  onSuccess,
}) => {
  const {
    recordPaymentReceipt,
    settlementModesMaster,
    taxInvoices,
    activeUnit,
    currentUser,
    billingTariffRules,
  } = useBEMS();

  const paymentContext = getPaymentCollectionContext(enquiry, taxInvoices);
  const availablePaymentModes = buildAvailablePaymentModes(settlementModesMaster);

  const [amount, setAmount] = useState<number>(0);
  const [paymentType, setPaymentType] = useState<PaymentReceipt['paymentType']>(
    paymentContext.defaultPaymentType
  );
  const [settlementMode, setSettlementMode] = useState<SettlementMode>('UPI' as SettlementMode);
  const [transactionRef, setTransactionRef] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdReceipt, setCreatedReceipt] = useState<PaymentReceipt | null>(null);
  const [showSendHub, setShowSendHub] = useState<boolean>(false);

  const depositPresets = billingTariffRules.depositPresetsPercent?.length
    ? billingTariffRules.depositPresetsPercent
    : [30, 50];

  // Initialize form when enquiry opens
  useEffect(() => {
    if (enquiry && isOpen) {
      const ctx = getPaymentCollectionContext(enquiry, taxInvoices);
      setCreatedReceipt(null);
      setShowSendHub(false);
      setErrorMsg(null);
      const totalEstimated =
        ctx.latestTaxInvoice?.totalAmount ||
        enquiry.finalBillValue ||
        (enquiry.quotedBaseRate || 1000) * (enquiry.gPax || 50);
      const alreadyPaid = enquiry.advancePaidAmount || enquiry.advanceAmount || 0;
      const remaining = ctx.latestTaxInvoice
        ? Math.max(0, ctx.latestTaxInvoice.netPayable)
        : Math.max(0, totalEstimated - alreadyPaid);

      const defaultPct = (depositPresets[0] ?? 30) / 100;
      const standardDeposit = Math.round(totalEstimated * defaultPct);
      setAmount(ctx.isPostInvoiceSettlement ? remaining : alreadyPaid > 0 ? remaining : standardDeposit);

      setSettlementMode((availablePaymentModes[1] || 'UPI') as SettlementMode);
      setPaymentType(ctx.defaultPaymentType);
      setTransactionRef('');
      setNotes(
        ctx.isPostInvoiceSettlement && ctx.latestTaxInvoice
          ? `Final Settlement against Tax Invoice #${ctx.latestTaxInvoice.invoiceNo}`
          : ''
      );
    }
  }, [enquiry?.id, isOpen]);

  if (!isOpen || !enquiry || !canViewConfidentialData(currentUser)) return null;

  const totalBill = paymentContext.totalBilled;
  const totalPaid = paymentContext.totalPaid;
  const balanceDue = paymentContext.balanceDue;
  const excessCredit = paymentContext.excessCredit;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) {
      setErrorMsg('Please enter a valid payment amount greater than ₹0.');
      return;
    }

    if (modeRequiresTransactionRef(settlementMode) && !transactionRef.trim()) {
      setErrorMsg(`Transaction Reference / UTR No is required for ${settlementMode}.`);
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const effectiveType: PaymentReceipt['paymentType'] = paymentContext.isPostInvoiceSettlement
        ? 'Final Settlement'
        : paymentType;
      const sessionAuthTag = `[Authorized via Session: ${currentUser?.name || 'Authorized Staff'} (${currentUser?.role || 'Staff'})]`;
      const finalNotes = notes.trim()
        ? `${notes.trim()} • ${sessionAuthTag}`
        : `${paymentContext.isPostInvoiceSettlement ? 'Recorded via Final Settlement Desk' : 'Recorded via Advance Payment Studio'} • ${sessionAuthTag}`;

      const res = recordPaymentReceipt({
        enquiryId: enquiry.id,
        enquiryRefNo: enquiry.refNo,
        guestName: enquiry.guestName,
        companyName: enquiry.companyName,
        paymentType: effectiveType,
        amount: Number(amount),
        settlementMode,
        transactionRef: transactionRef.trim() || undefined,
        notes: finalNotes,
      });

      if (res.success && res.receipt) {
        setCreatedReceipt(res.receipt);
        if (onSuccess) onSuccess();
      } else {
        setErrorMsg(res.error || 'Failed to record payment receipt.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error executing payment receipt.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className={`px-6 py-4 text-white flex items-center justify-between shrink-0 ${
          paymentContext.isPostInvoiceSettlement
            ? 'bg-gradient-to-r from-teal-700 via-cyan-800 to-slate-900'
            : 'bg-gradient-to-r from-emerald-600 to-teal-700'
        }`}>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-white/15 border border-white/20">
              <Receipt className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-bold text-base tracking-wide flex items-center gap-2">
                <span>{paymentContext.modalTitle}</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/20 font-mono">
                  {enquiry.refNo}
                </span>
              </h3>
              <p className="text-xs text-emerald-100">
                {paymentContext.isPostInvoiceSettlement
                  ? `Post-Invoice Settlement • Linked to Cashier & Shift Desk (${activeUnit.code})`
                  : `Official Cashier Desk • ${activeUnit.name} (${activeUnit.code})`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-emerald-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-700">
          {/* Success Receipt View */}
          {createdReceipt ? (
            <div className="space-y-4 animate-in zoom-in-95 duration-150">
              <div className={`p-4 border rounded-xl text-center space-y-1.5 ${
                createdReceipt.paymentType === 'Final Settlement' || createdReceipt.verificationStatus === 'Verified'
                  ? 'bg-emerald-50 border-emerald-200'
                  : 'bg-amber-50 border-amber-200'
              }`}>
                <CheckCircle className={`w-7 h-7 mx-auto ${
                  createdReceipt.paymentType === 'Final Settlement' || createdReceipt.verificationStatus === 'Verified'
                    ? 'text-emerald-600'
                    : 'text-amber-600'
                }`} />
                <h4 className={`text-sm font-bold ${
                  createdReceipt.paymentType === 'Final Settlement' || createdReceipt.verificationStatus === 'Verified'
                    ? 'text-emerald-950'
                    : 'text-amber-950'
                }`}>
                  {createdReceipt.paymentType === 'Final Settlement'
                    ? 'Final Settlement Receipt Issued & Linked to Cashier Desk'
                    : createdReceipt.verificationStatus === 'Verified'
                    ? 'Advance Receipt Issued & Synced to Cashier Desk'
                    : 'Advance Receipt Issued — Pending Accounts Verification'}
                </h4>
                <p className={`text-xs ${
                  createdReceipt.paymentType === 'Final Settlement' || createdReceipt.verificationStatus === 'Verified'
                    ? 'text-emerald-900'
                    : 'text-amber-900'
                }`}>
                  {createdReceipt.paymentType === 'Final Settlement' ? (
                    <>
                      Settlement Receipt <strong className="font-mono">{createdReceipt.receiptNo}</strong> via <strong>{createdReceipt.settlementMode}</strong> has been logged to <strong>Cashier &amp; Shift Desk</strong> and applied to the Final Tax Invoice.
                    </>
                  ) : createdReceipt.verificationStatus === 'Verified' ? (
                    <>
                      Receipt <strong className="font-mono">{createdReceipt.receiptNo}</strong> via <strong>{createdReceipt.settlementMode}</strong> is recorded in <strong>Cashier &amp; Shift Desk</strong>.
                    </>
                  ) : (
                    <>
                      Receipt <strong className="font-mono">{createdReceipt.receiptNo}</strong> is logged. Booking remains <strong>Tentative</strong> until the <strong>Accounts Manager</strong> verifies physical/bank receipt.
                    </>
                  )}
                </p>
              </div>

              {/* Printable Receipt Card */}
              <div id="banquet-official-receipt" className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 font-mono text-[11px]">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div>
                    <span className="font-bold text-slate-800 block">{activeUnit.name}</span>
                    <span className="text-slate-500 text-[10px]">Banquet Cashier Receipt</span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-emerald-700">{createdReceipt.receiptNo}</span>
                    <span className="text-slate-400 block text-[10px]">{createdReceipt.timestamp}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-slate-600">
                  <div>
                    <span className="text-slate-400 block">Guest / Host:</span>
                    <span className="font-bold text-slate-800">{enquiry.guestName}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Enquiry Ref:</span>
                    <span className="font-bold text-slate-800">{enquiry.refNo}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Event Date:</span>
                    <span>{enquiry.eventDate} ({enquiry.hallName})</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Payment Mode:</span>
                    <span className="font-bold text-slate-800">{createdReceipt.settlementMode}</span>
                  </div>
                  {createdReceipt.transactionRef && (
                    <div className="col-span-2">
                      <span className="text-slate-400 block">Transaction Reference / UTR:</span>
                      <span className="font-bold text-slate-800">{createdReceipt.transactionRef}</span>
                    </div>
                  )}
                </div>

                <div className="border-t border-slate-200 pt-2 flex items-center justify-between font-bold text-sm text-slate-900">
                  <span>Amount Received:</span>
                  <span className="text-emerald-700 text-base">{formatINR(createdReceipt.amount)}</span>
                </div>

                <div className="text-[10px] text-slate-400 border-t border-slate-200 pt-1.5 flex justify-between">
                  <span>Received By: {createdReceipt.receivedBy}</span>
                  <span>Computer Generated</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 flex-wrap">
                <button
                  type="button"
                  onClick={handlePrintReceipt}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={() => generatePaymentReceiptPdf(createdReceipt, enquiry, activeUnit, { download: true })}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Download PDF Receipt"
                >
                  <FileDown className="w-4 h-4 text-slate-600" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-md"
                >
                  Done
                </button>
              </div>
            </div>
          ) : balanceDue <= 0 ? (
            <div className="space-y-4">
              {/* Financial Snapshot Card */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
                <div>
                  <span className="text-[10px] font-sans text-slate-400 uppercase font-semibold block">Total Billed</span>
                  <span className="font-bold text-slate-800 text-xs sm:text-sm">{formatINR(totalBill)}</span>
                </div>
                <div className="border-x border-slate-200">
                  <span className="text-[10px] font-sans text-emerald-600 uppercase font-semibold block">Amount Paid</span>
                  <span className="font-bold text-emerald-700 text-xs sm:text-sm">{formatINR(totalPaid)}</span>
                </div>
                <div>
                  <span className="text-[10px] font-sans text-emerald-600 uppercase font-semibold block">Balance Due</span>
                  <span className="font-bold text-emerald-700 text-xs sm:text-sm">{formatINR(0)}</span>
                </div>
              </div>

              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-center space-y-1.5">
                <CheckCircle className="w-7 h-7 text-emerald-600 mx-auto" />
                <h4 className="text-sm font-bold text-emerald-950">
                  Paid in Full — No Outstanding Balance
                </h4>
                <p className="text-xs text-emerald-800 leading-relaxed">
                  The entire billed value for Ref <span className="font-mono font-bold">#{enquiry.refNo}</span> has been received. Final settlement collection is not required.
                </p>
              </div>

              {excessCredit > 0 && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-950 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block">Excess Credit on Account: <span className="font-mono tabular-nums">{formatINR(excessCredit)}</span></span>
                    <span className="text-amber-800">
                      Total receipts exceed the current billed value by <span className="font-mono font-semibold">{formatINR(excessCredit)}</span>. Accounts may adjust this against post-event extras or process a credit refund.
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Financial Snapshot Card */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
                <div>
                  <span className="text-[10px] font-sans text-slate-400 uppercase font-semibold block">Total Estimated</span>
                  <span className="font-bold text-slate-800 text-xs sm:text-sm">{formatINR(totalBill)}</span>
                </div>
                <div className="border-x border-slate-200">
                  <span className="text-[10px] font-sans text-emerald-600 uppercase font-semibold block">Advance Paid</span>
                  <span className="font-bold text-emerald-700 text-xs sm:text-sm">{formatINR(totalPaid)}</span>
                </div>
                <div>
                  <span className="text-[10px] font-sans text-amber-600 uppercase font-semibold block">Balance Due</span>
                  <span className="font-bold text-amber-700 text-xs sm:text-sm">{formatINR(balanceDue)}</span>
                </div>
              </div>

              {/* Error Alert */}
              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Context Info Banner */}
              {paymentContext.isPostInvoiceSettlement && (
                <div className="p-3 bg-teal-50 border border-teal-200 text-teal-950 rounded-xl text-[11px] leading-relaxed">
                  <strong>Post-Invoice Settlement:</strong> Final GST Tax Invoice{' '}
                  {paymentContext.latestTaxInvoice ? (
                    <span className="font-mono font-bold">#{paymentContext.latestTaxInvoice.invoiceNo}</span>
                  ) : null}{' '}
                  has an outstanding balance of <strong className="font-mono tabular-nums">{formatINR(balanceDue)}</strong>. Payment recorded here links directly to <strong>Cashier &amp; Shift Desk</strong>.
                </div>
              )}

              {/* Quick Amount Suggestion Buttons */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 block">
                  {paymentContext.isPostInvoiceSettlement ? 'Settlement Amount (₹)' : 'Advance Amount (₹)'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-1.5">
                  {!paymentContext.isPostInvoiceSettlement &&
                    depositPresets.map((pct) => {
                      const presetAmt = Math.round(totalBill * (pct / 100));
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setAmount(presetAmt)}
                          className="w-full px-2.5 py-2 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer font-mono tabular-nums whitespace-nowrap text-center"
                        >
                          {pct}% Deposit ({formatINR(presetAmt)})
                        </button>
                      );
                    })}
                  {balanceDue > 0 && (
                    <button
                      type="button"
                      onClick={() => setAmount(balanceDue)}
                      className="w-full px-2.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer font-mono tabular-nums whitespace-nowrap text-center"
                    >
                      {paymentContext.isPostInvoiceSettlement ? 'Full Invoice Balance' : 'Full Balance'} ({formatINR(balanceDue)})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={amount || ''}
                  onChange={e => setAmount(Number(e.target.value))}
                  placeholder="Enter amount in ₹"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                />
              </div>

              {/* Payment Type & Settlement Mode in 2 columns */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 block">Payment Category</label>
                  <select
                    value={paymentContext.isPostInvoiceSettlement ? 'Final Settlement' : paymentType}
                    disabled={paymentContext.isPostInvoiceSettlement}
                    onChange={e => setPaymentType(e.target.value as PaymentReceipt['paymentType'])}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium disabled:bg-slate-100 disabled:text-teal-900 disabled:font-bold"
                  >
                    {paymentContext.isPostInvoiceSettlement ? (
                      <option value="Final Settlement">Final Settlement (Post-Invoice)</option>
                    ) : (
                      <>
                        <option value="Advance">Advance (Booking Confirmation)</option>
                        <option value="Part Payment">Part Payment / Interim Advance</option>
                        <option value="Security Deposit">Security Deposit</option>
                      </>
                    )}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 block">
                    Mode of Payment <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={settlementMode}
                    onChange={e => setSettlementMode(e.target.value as SettlementMode)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                  >
                    {availablePaymentModes.map((modeName) => (
                      <option key={modeName} value={modeName}>
                        {modeName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Cash Receipt / UTR Reference */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 flex items-center justify-between">
                  <span>
                    Cash Receipt / UTR Reference{' '}
                    {modeRequiresTransactionRef(settlementMode) && <span className="text-rose-500">*</span>}
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">
                    {!modeRequiresTransactionRef(settlementMode)
                      ? 'Cash receipt / voucher no.'
                      : 'Mandatory for UPI / bank / card / cheque reconciliation'}
                  </span>
                </label>
                <input
                  type="text"
                  required={modeRequiresTransactionRef(settlementMode)}
                  value={transactionRef}
                  onChange={e => setTransactionRef(e.target.value)}
                  placeholder={
                    settlementMode === 'UPI'
                      ? 'e.g. UPI Ref / GPay Ref (4309823901)'
                      : settlementMode === 'NEFT / RTGS'
                      ? 'e.g. UTR / NEFT Ref (HDFCR520261104...)'
                      : settlementMode === 'Card'
                      ? 'e.g. Card Approval / Authorization Code'
                      : settlementMode === 'Cheque'
                      ? 'e.g. Cheque No. & Bank Name'
                      : 'Cash Receipt / Voucher No.'
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white font-mono"
                />
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 block">Cashier Remarks / Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="e.g. Received token advance via Google Pay from Host Mr. Thomas"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                />
              </div>

              {/* Active Session Audit Attribution */}
              <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl flex items-center justify-between text-[11px] text-emerald-900">
                <span className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Session Authorized: {currentUser?.name || 'Authorized Staff'}</span>
                </span>
                <span className="font-mono text-[10px] text-emerald-700">
                  @{currentUser?.username || 'user'} · {currentUser?.role === 'SuperAdmin' ? 'Unit Admin' : currentUser?.role}
                </span>
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-100 font-semibold text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-bold rounded-xl text-xs transition-all shadow-md shadow-emerald-700/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FileCheck className="w-4 h-4" />
                  <span>{isSubmitting ? 'Recording & Generating PDF...' : 'Save & Issue Receipt'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Instant Multi-Channel Dispatch Hub Popup */}
      {showSendHub && createdReceipt && (
        <ReceiptSendHubModal
          receipt={createdReceipt}
          enquiry={enquiry}
          onClose={() => {
            setShowSendHub(false);
            onClose();
          }}
        />
      )}
    </div>
  );
};
