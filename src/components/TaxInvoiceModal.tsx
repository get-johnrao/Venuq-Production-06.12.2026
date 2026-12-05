import React, { useState, useEffect } from 'react';
import { Enquiry, TaxInvoice, TaxInvoiceLineItem, PaymentReceipt, SettlementMode } from '../types';
import { useBEMS } from '../context/BEMSContext';
import { formatINR } from '../utils/formatters';
import { canUserVoidTaxInvoice, canViewConfidentialData } from '../utils/rbacPolicy';
import { evaluateFinalInvoiceEligibility } from '../utils/lifecycleGovernance';
import { buildGroupedInvoiceLineItems } from '../utils/bookingMath';
import { generateFinalTaxInvoicePdf } from '../utils/lifecyclePdfGenerator';
import {
  buildAvailablePaymentModes,
  getLatestFinalTaxInvoice,
  modeRequiresTransactionRef,
} from '../utils/billingSettlement';
import { formatLocalDateStr } from '../utils/nightAuditEngine';
import {
  X,
  FileText,
  Printer,
  CheckCircle,
  Plus,
  Trash2,
  Receipt,
  Building2,
  Calendar,
  Lock,
  Download,
  AlertCircle,
  Save,
  MessageCircle,
  Mail,
  Send,
  CheckCircle2,
  Wallet,
  CreditCard,
  Share2,
  ShieldCheck,
  Ban,
} from 'lucide-react';

interface TaxInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  enquiry: Enquiry | null;
  onSuccess?: () => void;
}

export const TaxInvoiceModal: React.FC<TaxInvoiceModalProps> = ({
  isOpen,
  onClose,
  enquiry,
  onSuccess,
}) => {
  const {
    generateTaxInvoice,
    voidTaxInvoice,
    activeUnit,
    currentUser,
    quotationSettings,
    proformaSettings,
    billingTariffRules,
    inclusionsMaster,
    recordPaymentReceipt,
    settlementModesMaster,
    recordInvoicePrint,
    taxInvoices,
    slaClockNow,
  } = useBEMS();

  const availablePaymentModes = buildAvailablePaymentModes(settlementModesMaster);
  const defaultTaxPercent = billingTariffRules.defaultTaxPercent ?? 18;
  const cateringSac = billingTariffRules.defaultCateringSacCode || '996331';
  const unitLocationFallback = activeUnit.city || activeUnit.address || activeUnit.name;

  const [invoiceType, setInvoiceType] = useState<'Tax Invoice' | 'Proforma'>('Tax Invoice');
  const [billingAddress, setBillingAddress] = useState<string>('');
  const [gstin, setGstin] = useState<string>('');
  const [extraItems, setExtraItems] = useState<TaxInvoiceLineItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [createdInvoice, setCreatedInvoice] = useState<TaxInvoice | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [earlyOverrideConfirmed, setEarlyOverrideConfirmed] = useState<boolean>(false);
  const [earlyOverrideReason, setEarlyOverrideReason] = useState<string>('');

  // Optional Immediate Final Settlement at Invoice Generation
  const [collectSettlementAtIssue, setCollectSettlementAtIssue] = useState<boolean>(false);
  const [issueSettleAmount, setIssueSettleAmount] = useState<number>(0);
  const [issueSettleMode, setIssueSettleMode] = useState<string>(() => availablePaymentModes[1] || 'UPI');
  const [issueSettleTxRef, setIssueSettleTxRef] = useState<string>('');

  // Post-Issue Balance Settlement Form State
  const [showSettleModal, setShowSettleModal] = useState<boolean>(false);
  const [settleAmount, setSettleAmount] = useState<number>(0);
  const [settleMode, setSettleMode] = useState<string>(() => availablePaymentModes[1] || 'UPI');
  const [settleTxRef, setSettleTxRef] = useState<string>('');
  const [settleNotes, setSettleNotes] = useState<string>('Final Function Settlement against Tax Invoice');
  const [settleErrorMsg, setSettleErrorMsg] = useState<string | null>(null);
  const [settleSuccessMsg, setSettleSuccessMsg] = useState<string | null>(null);
  const [dispatchToast, setDispatchToast] = useState<string | null>(null);

  // Void Tax Invoice inline confirmation state
  const [showVoidPanel, setShowVoidPanel] = useState<boolean>(false);
  const [voidReason, setVoidReason] = useState<string>('');
  const [voidErrorMsg, setVoidErrorMsg] = useState<string | null>(null);
  const [voidSuccessMsg, setVoidSuccessMsg] = useState<string | null>(null);

  const canVoidBill = canUserVoidTaxInvoice(currentUser);

  // Operational Lifecycle Gate: Published FP + Function Started (with Tier 1 SuperAdmin early-start override)
  const finalInvoiceEligibility = enquiry
    ? evaluateFinalInvoiceEligibility(enquiry, currentUser, slaClockNow)
    : {
        eligible: false,
        fpPublished: false,
        functionStarted: false,
        requiresEarlyOverride: false,
        reason: 'Select a booking first.',
      };
  const canRaiseFinalTaxInvoice = finalInvoiceEligibility.eligible;

  useEffect(() => {
    if (enquiry && isOpen) {
      const existingFinalInv = getLatestFinalTaxInvoice(enquiry, taxInvoices);
      setCreatedInvoice(existingFinalInv || null);
      setErrorMsg(null);
      setSettleErrorMsg(null);
      setEarlyOverrideConfirmed(false);
      setEarlyOverrideReason('');
      setShowSettleModal(false);
      setSettleSuccessMsg(null);
      setDispatchToast(null);
      setShowVoidPanel(false);
      setVoidReason('');
      setVoidErrorMsg(null);
      setVoidSuccessMsg(null);
      setCollectSettlementAtIssue(false);
      setIssueSettleAmount(0);
      setIssueSettleTxRef('');
      setSettleAmount(existingFinalInv?.netPayable || 0);
      setBillingAddress(
        enquiry.billingAddress ||
          (enquiry.companyName
            ? `${enquiry.companyName}, ${unitLocationFallback}`
            : `${enquiry.guestName}, ${unitLocationFallback}`)
      );
      setGstin(enquiry.gstin || '');
      setExtraItems([]);
      const initEligibility = evaluateFinalInvoiceEligibility(enquiry, currentUser);
      setInvoiceType(initEligibility.eligible ? 'Tax Invoice' : 'Proforma');
    }
  }, [enquiry?.id, isOpen, unitLocationFallback, currentUser]);

  if (!isOpen || !enquiry || !canViewConfidentialData(currentUser)) return null;

  const effectiveTaxPercent = enquiry.taxRatePercent ?? defaultTaxPercent;
  const effectiveHalfGst = Number((effectiveTaxPercent / 2).toFixed(2));

  // Unified Hall-Grouped Line Items (Hall #1 + Stacked Hall Cards #2+, Meals, Aux Spaces & Inclusions)
  const groupedSummary = buildGroupedInvoiceLineItems(enquiry, {
    defaultTaxRate: effectiveTaxPercent,
    inclusionsMaster,
    hallSacCode: billingTariffRules.defaultHallSacCode || '997212',
    cateringSacCode: cateringSac,
  });

  const standardLineItems: TaxInvoiceLineItem[] = [
    ...groupedSummary.lineItems,
    ...extraItems,
  ];

  const extraItemsSubtotal = extraItems.reduce((sum, item) => sum + (item.amount || 0), 0);
  const subtotal = groupedSummary.subtotal + extraItemsSubtotal;
  const totalTaxAmount =
    groupedSummary.totalTaxAmount + Math.round(extraItemsSubtotal * (effectiveTaxPercent / 100));
  const cgstAmount = Math.round(totalTaxAmount / 2);
  const sgstAmount = totalTaxAmount - cgstAmount;
  const totalAmount = subtotal + totalTaxAmount;

  // Advance receipts
  const receipts: PaymentReceipt[] = enquiry.paymentReceipts || [];
  const advanceAdjusted = receipts.reduce((sum, r) => sum + r.amount, 0) || (enquiry.advancePaidAmount || 0);
  const netPayable = Math.max(0, totalAmount - advanceAdjusted);

  const handleAddExtraItem = () => {
    setExtraItems(prev => [
      ...prev,
      {
        id: 'extra-' + Date.now(),
        description: 'Additional Covers / Incidental Banquet Charges',
        sacCode: cateringSac,
        quantity: 1,
        rate: billingTariffRules.defaultIncidentalRate || 5000,
        amount: billingTariffRules.defaultIncidentalRate || 5000,
      },
    ]);
  };

  const handleRemoveExtraItem = (id: string) => {
    setExtraItems(prev => prev.filter(item => item.id !== id));
  };

  const handleUpdateExtraItem = (id: string, field: 'description' | 'quantity' | 'rate', value: string | number) => {
    setExtraItems(prev =>
      prev.map(item => {
        if (item.id === id) {
          const updated = { ...item, [field]: value };
          if (field === 'quantity' || field === 'rate') {
            updated.amount = Number(updated.quantity) * Number(updated.rate);
          }
          return updated;
        }
        return item;
      })
    );
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    if (invoiceType === 'Tax Invoice' && !canRaiseFinalTaxInvoice) {
      setErrorMsg(
        finalInvoiceEligibility.reason ||
          'Final Tax Invoices can only be raised after the Function Prospectus (FP) is published and the scheduled function has started. You may generate a Proforma Invoice in the interim.'
      );
      return;
    }
    if (
      invoiceType === 'Tax Invoice' &&
      finalInvoiceEligibility.requiresEarlyOverride &&
      (!earlyOverrideConfirmed || !earlyOverrideReason.trim())
    ) {
      setErrorMsg('Tier 1 SuperAdmin early-invoice override requires ticking confirmation and providing an explicit audit reason.');
      return;
    }

    if (
      invoiceType === 'Tax Invoice' &&
      collectSettlementAtIssue &&
      issueSettleAmount > 0 &&
      modeRequiresTransactionRef(issueSettleMode) &&
      !issueSettleTxRef.trim()
    ) {
      setErrorMsg(`Transaction Ref / UTR / Cheque No. is required for Final Settlement via ${issueSettleMode}.`);
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const todayLocal = formatLocalDateStr(new Date());
      const res = generateTaxInvoice(
        {
          invoiceType,
          enquiryId: enquiry.id,
          enquiryRefNo: enquiry.refNo,
          guestName: enquiry.guestName,
          companyName: enquiry.companyName,
          billingAddress: billingAddress || `${enquiry.guestName}, ${unitLocationFallback}`,
          gstin: gstin.trim() || undefined,
          invoiceDate: todayLocal,
          dueDate: todayLocal,
          lineItems: standardLineItems,
          subtotal,
          cgstRate: effectiveHalfGst,
          cgstAmount,
          sgstRate: effectiveHalfGst,
          sgstAmount,
          totalAmount,
          advanceAdjusted,
          netPayable,
          status: netPayable <= 0 ? 'Settled' : 'Issued',
        },
        {
          ...(invoiceType === 'Tax Invoice' && finalInvoiceEligibility.requiresEarlyOverride
            ? {
                superAdminEarlyOverrideConfirmed: earlyOverrideConfirmed,
                superAdminOverrideReason: earlyOverrideReason.trim(),
              }
            : {}),
          ...(invoiceType === 'Tax Invoice' && collectSettlementAtIssue && issueSettleAmount > 0
            ? {
                initialSettlement: {
                  amount: Number(issueSettleAmount),
                  settlementMode: issueSettleMode as SettlementMode,
                  transactionRef: issueSettleTxRef.trim() || undefined,
                  notes: `Final Settlement collected at Tax Invoice generation`,
                },
              }
            : {}),
        }
      );

      if (res.success && res.invoice) {
        setCreatedInvoice(res.invoice);
        setSettleAmount(res.invoice.netPayable);
        if (res.settlementReceipt) {
          setSettleSuccessMsg(
            `Final Settlement Receipt #${res.settlementReceipt.receiptNo} (${formatINR(res.settlementReceipt.amount)} via ${res.settlementReceipt.settlementMode}) recorded & linked to Cashier & Shift Desk.`
          );
        }
        if (onSuccess) onSuccess();
      } else {
        setErrorMsg(res.error || 'Failed to generate tax invoice.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error executing tax invoice generation.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!createdInvoice) return;
    const { filename } = generateFinalTaxInvoicePdf(
      enquiry,
      createdInvoice,
      activeUnit,
      proformaSettings,
      { download: true, inclusionsMaster }
    );
    const res = recordInvoicePrint(createdInvoice.id, currentUser?.name || 'Cashier Desk');
    setCreatedInvoice(prev => prev ? {
      ...prev,
      printCount: res.printCount,
      lastPrintedAt: new Date().toISOString(),
      lastPrintedBy: currentUser?.name || 'Cashier Desk',
    } : null);
    setDispatchToast(`Downloaded ${filename}`);
    setTimeout(() => setDispatchToast(null), 3500);
  };

  const handlePrint = () => {
    if (createdInvoice) {
      const res = recordInvoicePrint(createdInvoice.id, currentUser?.name || 'Cashier Desk');
      setCreatedInvoice(prev => prev ? {
        ...prev,
        printCount: res.printCount,
        lastPrintedAt: new Date().toISOString(),
        lastPrintedBy: currentUser?.name || 'Cashier Desk',
      } : null);
    }
    window.print();
  };

  // Generate WhatsApp Message
  const getInvoiceWhatsAppText = (inv: TaxInvoice) => {
    let msg = `*TAX INVOICE — ${activeUnit.name.toUpperCase()}*\n`;
    msg += `*Invoice No:* ${inv.invoiceNo} | *Date:* ${inv.invoiceDate}\n`;
    msg += `*GSTIN:* ${inv.gstin || quotationSettings.hotelGstin || '—'} | *SAC:* ${cateringSac}\n`;
    msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
    msg += `Dear *${enquiry.guestName}*,\n`;
    msg += `Thank you for choosing ${activeUnit.name} for your *${enquiry.eventType}*.\n\n`;
    msg += `*FUNCTION DETAILS:*\n`;
    msg += `• Hall: ${enquiry.hallName} (${enquiry.session})\n`;
    msg += `• Event Date: ${enquiry.eventDate}\n`;
    msg += `• Guaranteed Pax: ${enquiry.gPax} Pax\n\n`;
    msg += `*BILLING STATEMENT:*\n`;
    msg += `• Total Tax-Inclusive Bill: *₹${inv.totalAmount.toLocaleString('en-IN')}*\n`;
    msg += `• Less Advance Receipts Deducted: ₹${inv.advanceAdjusted.toLocaleString('en-IN')}\n`;
    msg += `• *NET BALANCE PAYABLE:* *₹${inv.netPayable.toLocaleString('en-IN')}*\n`;
    msg += `• Account Status: *${inv.netPayable <= 0 ? '100% FULLY SETTLED & PAID' : 'BALANCE DUE FOR PAYMENT'}*\n\n`;
    if (inv.netPayable > 0 && (proformaSettings.bankName || proformaSettings.accountNumber)) {
      msg += `*BANK REMITTANCE & UPI:*\n`;
      msg += `• Bank: ${proformaSettings.bankName}\n`;
      msg += `• A/C No: ${proformaSettings.accountNumber}\n`;
      msg += `• IFSC: ${proformaSettings.ifscCode}\n`;
      msg += `• UPI VPA: ${proformaSettings.upiVpa}\n\n`;
    }
    msg += `Authorized Signatory: *${inv.generatedBy}*\n`;
    msg += `_${activeUnit.name}, ${quotationSettings.hotelAddress || activeUnit.address}_`;
    return msg;
  };

  const handleSendWhatsApp = () => {
    if (!createdInvoice) return;
    const text = getInvoiceWhatsAppText(createdInvoice);
    const cleanPhone = (enquiry.mobile || enquiry.phone || '').replace(/[^0-9]/g, '');
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
    setDispatchToast('Tax Invoice dispatched via WhatsApp.');
    setTimeout(() => setDispatchToast(null), 3000);
  };

  const handleSendGmail = () => {
    if (!createdInvoice) return;
    const text = getInvoiceWhatsAppText(createdInvoice);
    const subject = `Tax Invoice #${createdInvoice.invoiceNo} - ${enquiry.eventType} on ${enquiry.eventDate} - ${activeUnit.name} (Ref: ${enquiry.refNo})`;
    const emailTo = enquiry.email || '';
    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(emailTo)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
    setDispatchToast('Tax Invoice draft opened in Gmail.');
    setTimeout(() => setDispatchToast(null), 3000);
  };

  const handleSendTelegram = () => {
    if (!createdInvoice) return;
    const text = getInvoiceWhatsAppText(createdInvoice);
    const url = `https://t.me/share/url?url=${encodeURIComponent(window.location.origin)}&text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
    setDispatchToast('Tax Invoice shared via Telegram.');
    setTimeout(() => setDispatchToast(null), 3000);
  };

  const handleExecuteSettlement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdInvoice) return;
    setSettleErrorMsg(null);
    const amountToSettle = Number(settleAmount);
    if (isNaN(amountToSettle) || amountToSettle <= 0) {
      setSettleErrorMsg('Enter a valid settlement amount greater than ₹0.');
      return;
    }
    if (modeRequiresTransactionRef(settleMode) && !settleTxRef.trim()) {
      setSettleErrorMsg(`Transaction Ref / UTR / Cheque No. is required for ${settleMode}.`);
      return;
    }

    const sessionStamp = `[Authorized via Session: ${currentUser?.name || 'Staff'} (${currentUser?.role || 'Staff'})]`;
    const finalSettleNotes = settleNotes 
      ? `${settleNotes} • ${sessionStamp}`
      : `Final function settlement against Tax Invoice #${createdInvoice.invoiceNo} • ${sessionStamp}`;

    const res = recordPaymentReceipt({
      enquiryId: enquiry.id,
      enquiryRefNo: enquiry.refNo,
      guestName: enquiry.guestName,
      companyName: enquiry.companyName,
      paymentType: 'Final Settlement',
      amount: amountToSettle,
      settlementMode: settleMode as any,
      transactionRef: settleTxRef.trim() || undefined,
      notes: finalSettleNotes,
    });

    if (res.success && res.receipt) {
      const remainingDue = Math.max(0, createdInvoice.netPayable - amountToSettle);
      setCreatedInvoice(prev => prev ? {
        ...prev,
        advanceAdjusted: prev.advanceAdjusted + amountToSettle,
        netPayable: remainingDue,
        status: remainingDue <= 0 ? 'Settled' : 'Issued',
      } : null);

      setSettleSuccessMsg(
        `Final Settlement Receipt #${res.receipt.receiptNo} recorded for ₹${amountToSettle.toLocaleString('en-IN')} via ${settleMode} & synced to Cashier & Shift Desk.`
      );
      setShowSettleModal(false);
      setSettleAmount(remainingDue);
      setSettleTxRef('');
      if (onSuccess) onSuccess();
      setTimeout(() => setSettleSuccessMsg(null), 6000);
    } else if (res.error) {
      setSettleErrorMsg(res.error);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-teal-700 via-cyan-800 to-teal-800 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-white/15 border border-white/20">
              <FileText className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-bold text-base tracking-wide flex items-center gap-2">
                <span>Final Banquet Tax Invoice &amp; Settlement</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/20 font-mono">
                  {enquiry.refNo}
                </span>
              </h3>
              <p className="text-xs text-teal-100">
                GST Statutory Settlement • {activeUnit.name}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-teal-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-700">
          {createdInvoice ? (
            <div className="space-y-4 animate-in zoom-in-95 duration-150">
              <div className={`p-4 border rounded-xl text-center space-y-2 ${
                createdInvoice.status === 'Void'
                  ? 'bg-rose-50 border-rose-300'
                  : 'bg-teal-50 border-teal-200'
              }`}>
                {createdInvoice.status === 'Void' ? (
                  <Ban className="w-8 h-8 text-rose-600 mx-auto" />
                ) : (
                  <CheckCircle className="w-8 h-8 text-teal-600 mx-auto" />
                )}
                <h4 className={`text-sm font-bold ${createdInvoice.status === 'Void' ? 'text-rose-950' : 'text-teal-950'}`}>
                  {createdInvoice.status === 'Void'
                    ? `Tax Invoice ${createdInvoice.invoiceNo} — VOIDED`
                    : `Tax Invoice ${createdInvoice.invoiceNo} Generated!`}
                </h4>
                <p className={`text-xs ${createdInvoice.status === 'Void' ? 'text-rose-800' : 'text-teal-800'}`}>
                  Total Billed: <strong className="font-mono tabular-nums">{formatINR(createdInvoice.totalAmount)}</strong> | Paid / Adjusted: <strong className="font-mono tabular-nums text-emerald-700">{formatINR(createdInvoice.advanceAdjusted)}</strong> | Net Due: <strong className="font-mono tabular-nums text-amber-700">{formatINR(createdInvoice.netPayable)}</strong>
                </p>
                {createdInvoice.status === 'Void' && createdInvoice.voidReason && (
                  <p className="text-[11px] text-rose-900 bg-white/80 border border-rose-200 rounded-lg px-3 py-1.5 inline-block">
                    <strong>Void Reason:</strong> {createdInvoice.voidReason}
                    {createdInvoice.voidedBy ? ` · By ${createdInvoice.voidedBy}` : ''}
                  </p>
                )}
              </div>

              {/* Printable Invoice View */}
              <div id="banquet-official-tax-invoice" className="relative overflow-hidden p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-4 font-mono text-[11px]">
                {/* Diagonal VOIDED or Duplicate Watermark */}
                {createdInvoice.status === 'Void' ? (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-10">
                    <div className="text-center transform -rotate-25 border-4 border-rose-600/35 bg-rose-50/35 px-8 py-4 rounded-3xl">
                      <span className="text-4xl sm:text-6xl font-black text-rose-600/35 tracking-widest block">
                        VOIDED
                      </span>
                      <span className="text-[10px] text-rose-800/70 font-mono block mt-1">
                        Voided by {createdInvoice.voidedBy || 'Authorized Manager'}
                      </span>
                    </div>
                  </div>
                ) : createdInvoice.printCount && createdInvoice.printCount > 1 ? (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-10">
                    <div className="text-center transform -rotate-25 border-4 border-rose-500/20 bg-rose-50/15 px-8 py-4 rounded-3xl">
                      <span className="text-4xl sm:text-6xl font-black text-rose-500/25 tracking-widest block">
                        DUPLICATE COPY
                      </span>
                      <span className="text-[10px] text-rose-700/50 font-mono block mt-1">
                        Reprint #{createdInvoice.printCount} on {new Date(createdInvoice.lastPrintedAt || Date.now()).toLocaleDateString('en-GB')} by {createdInvoice.lastPrintedBy || 'Cashier Desk'}
                      </span>
                    </div>
                  </div>
                ) : null}

                <div className="flex items-start justify-between border-b border-slate-200 pb-3 relative z-20">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">{activeUnit.name}</h3>
                    <p className="text-slate-500 text-[10px]">GSTIN: {quotationSettings.hotelGstin || '—'} | SAC: {cateringSac}</p>
                    <p className="text-slate-500 text-[10px]">{quotationSettings.hotelAddress || activeUnit.address}</p>
                  </div>
                  <div className="text-right">
                    <div className="flex items-center justify-end gap-1.5 mb-1">
                      <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-900 font-bold text-xs">
                        {createdInvoice.invoiceType.toUpperCase()}
                      </span>
                      {createdInvoice.status === 'Void' ? (
                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300 font-bold text-[10px] flex items-center gap-1">
                          <Ban className="w-3 h-3 text-rose-700" />
                          VOIDED
                        </span>
                      ) : createdInvoice.printCount && createdInvoice.printCount > 1 ? (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[10px] flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 text-amber-700" />
                          DUPLICATE ({createdInvoice.printCount}x)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-[10px] flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3 text-emerald-700" />
                          ORIGINAL FOR RECIPIENT
                        </span>
                      )}
                    </div>
                    <span className="font-bold text-slate-800">{createdInvoice.invoiceNo}</span>
                    <span className="text-slate-400 block text-[10px]">Date: {createdInvoice.invoiceDate}</span>
                  </div>
                </div>

                {/* Billed To */}
                <div className="grid grid-cols-2 gap-3 text-slate-600 border-b border-slate-200 pb-3">
                  <div>
                    <span className="text-slate-400 block text-[10px]">BILLED TO:</span>
                    <span className="font-bold text-slate-800 block">{enquiry.guestName}</span>
                    {enquiry.companyName && <span className="block">{enquiry.companyName}</span>}
                    <span className="text-[10px] text-slate-500">{createdInvoice.billingAddress}</span>
                    {createdInvoice.gstin && <span className="text-[10px] block font-bold text-slate-700">GSTIN: {createdInvoice.gstin}</span>}
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 block text-[10px]">FUNCTION DETAILS:</span>
                    <span className="font-bold text-slate-800 block">{enquiry.hallName}</span>
                    <span>Date: {enquiry.eventDate} ({enquiry.session})</span>
                    <span className="block">Guaranteed Pax: {enquiry.gPax}</span>
                  </div>
                </div>

                {/* Line Items Table */}
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-500 text-[10px]">
                      <th className="py-1">Description</th>
                      <th className="py-1 text-center">SAC</th>
                      <th className="py-1 text-center">Qty</th>
                      <th className="py-1 text-right">Rate</th>
                      <th className="py-1 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {createdInvoice.lineItems.map(item => (
                      <tr key={item.id} className="text-slate-700">
                        <td className="py-1.5">{item.description}</td>
                        <td className="py-1.5 text-center text-slate-400">{item.sacCode}</td>
                        <td className="py-1.5 text-center">{item.quantity}</td>
                        <td className="py-1.5 text-right">{formatINR(item.rate)}</td>
                        <td className="py-1.5 text-right font-bold">{formatINR(item.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Totals Breakdown */}
                <div className="border-t border-slate-300 pt-2 space-y-1.5 text-right text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Taxable Subtotal:</span>
                    <span>{formatINR(createdInvoice.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>CGST ({createdInvoice.cgstRate}%):</span>
                    <span>{formatINR(createdInvoice.cgstAmount)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>SGST ({createdInvoice.sgstRate}%):</span>
                    <span>{formatINR(createdInvoice.sgstAmount)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-1 text-sm">
                    <span>Total Tax-Inclusive Bill:</span>
                    <span>{formatINR(createdInvoice.totalAmount)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-emerald-700">
                    <span>Less Advance Receipts Deducted:</span>
                    <span>- {formatINR(createdInvoice.advanceAdjusted)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-amber-900 bg-amber-50 px-2.5 py-1.5 rounded-lg text-sm border border-amber-200">
                    <span>NET BALANCE PAYABLE:</span>
                    <span>{formatINR(createdInvoice.netPayable)}</span>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-2 flex items-center justify-between text-[10px] text-slate-400">
                  <span>Authorized Signatory: {createdInvoice.generatedBy}</span>
                  <span>Computer Generated Tax Invoice</span>
                </div>
              </div>

              {/* Dispatch Toast */}
              {dispatchToast && (
                <div className="p-3 bg-teal-50 border border-teal-300 rounded-xl text-xs text-teal-900 font-semibold flex items-center gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                  <span>{dispatchToast}</span>
                </div>
              )}

              {/* Settlement Success Message */}
              {settleSuccessMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-900 font-semibold flex items-center gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{settleSuccessMsg}</span>
                </div>
              )}

              {/* Multi-Channel Customer Dispatch & Download PDF Options */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block flex items-center gap-1.5">
                  <Share2 className="w-3.5 h-3.5 text-teal-700" />
                  <span>Download PDF &amp; Send Tax Invoice to Guest</span>
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                    title="Download official A4 Final GST Tax Invoice PDF"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePrint}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                    title="Print physical A4 tax invoice"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSendWhatsApp}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                    title="Send official tax invoice copy via WhatsApp"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSendGmail}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 bg-sky-700 hover:bg-sky-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                    title="Send official tax invoice via Gmail"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Gmail</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSendTelegram}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                    title="Share tax invoice via Telegram"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Telegram</span>
                  </button>
                </div>
              </div>

              {/* Balance Settlement Option (strictly hidden if Void or Zero Balance) */}
              {createdInvoice.status === 'Void' ? null : createdInvoice.netPayable > 0 ? (
                <div className="p-4 bg-amber-50/70 border border-amber-300 rounded-xl space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                        <Wallet className="w-4 h-4 text-amber-700" />
                        <span>Outstanding Balance Remaining: {formatINR(createdInvoice.netPayable)}</span>
                      </span>
                      <p className="text-[11px] text-amber-800">
                        Settle remaining balance now to reconcile cashier register and close the event account.
                      </p>
                    </div>

                    {!showSettleModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettleAmount(createdInvoice.netPayable);
                          setShowSettleModal(true);
                        }}
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-sm shrink-0"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Settle Balance Amount</span>
                      </button>
                    )}
                  </div>

                  {/* Expandable Balance Settlement Form */}
                  {showSettleModal && (
                    <form onSubmit={handleExecuteSettlement} className="bg-white p-4 rounded-xl border border-amber-200 space-y-3 animate-in slide-in-from-top-2 duration-150">
                      <div className="font-bold text-xs text-slate-800 border-b border-slate-100 pb-1.5 flex items-center justify-between">
                        <span>Record Final Balance Settlement Receipt</span>
                        <span className="text-[10px] font-semibold text-teal-700">Synced to Cashier &amp; Shift Desk</span>
                      </div>

                      {settleErrorMsg && (
                        <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-[11px] flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          <span>{settleErrorMsg}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Settlement Amount (₹)
                          </label>
                          <input
                            type="number"
                            required
                            min={1}
                            value={settleAmount}
                            onChange={e => setSettleAmount(Number(e.target.value))}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono font-bold bg-white focus:ring-1 focus:ring-amber-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Mode of Payment <span className="text-rose-500">*</span>
                          </label>
                          <select
                            value={settleMode}
                            onChange={e => setSettleMode(e.target.value)}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white focus:ring-1 focus:ring-amber-500 cursor-pointer"
                          >
                            {availablePaymentModes.map(modeName => (
                              <option key={modeName} value={modeName}>
                                {modeName}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Transaction Ref / Cheque No / UTR {modeRequiresTransactionRef(settleMode) ? <span className="text-rose-500">*</span> : '(Optional)'}
                          </label>
                          <input
                            type="text"
                            required={modeRequiresTransactionRef(settleMode)}
                            value={settleTxRef}
                            onChange={e => setSettleTxRef(e.target.value)}
                            placeholder="e.g. UTR-98401235 / CHQ-00421"
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-1 focus:ring-amber-500 font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Settlement Notes
                          </label>
                          <input
                            type="text"
                            value={settleNotes}
                            onChange={e => setSettleNotes(e.target.value)}
                            placeholder="e.g. Final banquet bill cleared at checkout"
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-1 focus:ring-amber-500"
                          />
                        </div>
                      </div>

                      <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between text-[11px] text-emerald-900">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Settling as {currentUser?.name || 'Authorized Staff'}</span>
                        </span>
                        <span className="font-mono text-[10px] text-emerald-700">{currentUser?.role}</span>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => setShowSettleModal(false)}
                          className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Confirm Settlement &amp; Issue Receipt</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Account 100% Fully Settled • Zero Outstanding Balance Due</span>
                </div>
              )}

              {/* Void Tax Invoice Confirmation Panel (Management-Authorized) */}
              {voidSuccessMsg && (
                <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-900 font-semibold flex items-center gap-2">
                  <Ban className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{voidSuccessMsg}</span>
                </div>
              )}

              {showVoidPanel && createdInvoice.status !== 'Void' && (
                <div className="p-4 bg-rose-50/90 border border-rose-300 rounded-xl space-y-3">
                  <div className="flex items-start gap-2">
                    <Ban className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                    <div>
                      <h5 className="text-xs font-bold text-rose-950">
                        Void Final Tax Invoice #{createdInvoice.invoiceNo}
                      </h5>
                      <p className="text-[11px] text-rose-800 leading-relaxed">
                        The invoice remains permanently archived as <strong>VOID</strong> for GST audit compliance, and Booking #{enquiry.refNo} will be unlocked so a corrected Final GST Tax Invoice can be issued.
                      </p>
                    </div>
                  </div>

                  {voidErrorMsg && (
                    <div className="p-2.5 bg-white border border-rose-300 rounded-lg text-[11px] text-rose-800 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>{voidErrorMsg}</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-bold text-rose-950 mb-1">
                      Mandatory Void Reason <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={voidReason}
                      onChange={(e) => {
                        setVoidReason(e.target.value);
                        setVoidErrorMsg(null);
                      }}
                      placeholder="e.g. Incorrect GSTIN / wrong extra plate count — re-issuing corrected invoice"
                      className="w-full px-3 py-2 border border-rose-300 rounded-lg bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowVoidPanel(false);
                        setVoidReason('');
                        setVoidErrorMsg(null);
                      }}
                      className="px-3 py-1.5 border border-slate-300 bg-white rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const res = voidTaxInvoice(createdInvoice.id, voidReason);
                        if (!res.success) {
                          setVoidErrorMsg(res.message);
                          return;
                        }
                        if (res.invoice) {
                          setCreatedInvoice(res.invoice);
                        }
                        setShowVoidPanel(false);
                        setVoidReason('');
                        setVoidErrorMsg(null);
                        setVoidSuccessMsg(res.message);
                      }}
                      className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Confirm Void Invoice</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Modal Footer Actions */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                <div>
                  {createdInvoice.invoiceType === 'Tax Invoice' &&
                    createdInvoice.status !== 'Void' &&
                    canVoidBill &&
                    !showVoidPanel && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowVoidPanel(true);
                          setVoidErrorMsg(null);
                        }}
                        className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                        title="Void this Final Tax Invoice with a mandatory audit reason"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Void Tax Invoice</span>
                      </button>
                    )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-md"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleGenerate} className="space-y-4">
              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Document Type Header (hide redundant Pre-Event Proforma toggle when FP is already published) */}
              <div className="space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-bold text-slate-800 text-xs">Document Type</label>
                  {enquiry.isFpPublished || enquiry.fpReleased ? (
                    <span className="px-3 py-1 rounded-lg bg-teal-700 text-white font-bold text-xs">
                      Final GST Tax Invoice
                    </span>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setInvoiceType('Proforma');
                          setErrorMsg(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                          invoiceType === 'Proforma'
                            ? 'bg-sky-600 text-white shadow-2xs'
                            : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Proforma Invoice (Pre-Event)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!canRaiseFinalTaxInvoice) {
                            setErrorMsg(
                              finalInvoiceEligibility.reason ||
                                'Final Tax Invoices can only be issued after the Function Prospectus (FP) is published and the function has started.'
                            );
                          } else {
                            setErrorMsg(null);
                          }
                          setInvoiceType('Tax Invoice');
                        }}
                        className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                          invoiceType === 'Tax Invoice'
                            ? 'bg-teal-700 text-white shadow-2xs'
                            : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Tax Invoice (Final)
                      </button>
                    </div>
                  )}
                </div>

                {!canRaiseFinalTaxInvoice && invoiceType === 'Tax Invoice' && (
                  <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-lg text-xs text-rose-900 space-y-1.5 mt-2">
                    <div className="flex items-center gap-1.5 font-bold">
                      <Lock className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Final Tax Invoice Locked Until Function Starts</span>
                    </div>
                    <p className="text-[11px] text-rose-800 leading-relaxed">
                      {finalInvoiceEligibility.reason}
                    </p>
                    <div className="pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setInvoiceType('Proforma');
                          setErrorMsg(null);
                        }}
                        className="px-2.5 py-1 bg-sky-600 text-white rounded text-[11px] font-bold hover:bg-sky-700 cursor-pointer"
                      >
                        Switch to Proforma Invoice
                      </button>
                    </div>
                  </div>
                )}

                {invoiceType === 'Tax Invoice' && finalInvoiceEligibility.requiresEarlyOverride && (
                  <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg text-xs text-amber-950 space-y-2 mt-2">
                    <div className="flex items-start gap-1.5 font-bold">
                      <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>Tier 1 SuperAdmin Early-Start Override Required</span>
                    </div>
                    <p className="text-[11px] text-amber-900 leading-relaxed">
                      {finalInvoiceEligibility.reason}
                    </p>
                    <label className="flex items-start gap-2 cursor-pointer text-[11px] font-semibold">
                      <input
                        type="checkbox"
                        checked={earlyOverrideConfirmed}
                        onChange={(e) => setEarlyOverrideConfirmed(e.target.checked)}
                        className="mt-0.5 accent-amber-600"
                      />
                      <span>
                        Confirm raising Final GST Tax Invoice prior to scheduled start time (permanently recorded in Audit Logs).
                      </span>
                    </label>
                    <input
                      type="text"
                      required
                      value={earlyOverrideReason}
                      onChange={(e) => setEarlyOverrideReason(e.target.value)}
                      placeholder="Mandatory override reason (e.g. Early corporate billing approved by GM)"
                      className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg bg-white text-xs text-slate-900"
                    />
                  </div>
                )}
              </div>

              {/* Billing Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Billing Entity / Name</label>
                  <input
                    type="text"
                    required
                    value={billingAddress}
                    onChange={e => setBillingAddress(e.target.value)}
                    placeholder="Guest or Company Billing Name"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Client GSTIN (Optional)</label>
                  <input
                    type="text"
                    value={gstin}
                    onChange={e => setGstin(e.target.value)}
                    placeholder="e.g. 33AAAAA0000A1Z5"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white font-mono focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              {/* Line Items Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                    Invoice Line Items (SAC {cateringSac})
                  </span>
                  <button
                    type="button"
                    onClick={handleAddExtraItem}
                    className="px-2.5 py-1 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Extra Item / Incidental</span>
                  </button>
                </div>

                <div className="space-y-2 border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                  {/* Grouped Hall & Package Line Items */}
                  {groupedSummary.lineItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 p-2 bg-white rounded-lg border border-slate-200 text-xs"
                    >
                      <div className="flex-1 min-w-0">
                        <span className="font-bold text-slate-800 block truncate" title={item.description}>
                          {item.description}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono tabular-nums">
                          Qty: {item.quantity} × {formatINR(item.rate)} · SAC {item.sacCode}
                        </span>
                      </div>
                      <span className="font-bold text-slate-900 font-mono text-xs shrink-0">
                        {formatINR(item.amount)}
                      </span>
                    </div>
                  ))}

                  {/* Dynamic Extra Items */}
                  {extraItems.map(item => (
                    <div key={item.id} className="flex items-center gap-2 p-2 bg-white rounded-lg border border-slate-200">
                      <input
                        type="text"
                        value={item.description}
                        onChange={e => handleUpdateExtraItem(item.id, 'description', e.target.value)}
                        placeholder="Description"
                        className="flex-1 px-2 py-1 border border-slate-200 rounded text-xs"
                      />
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={e => handleUpdateExtraItem(item.id, 'quantity', Number(e.target.value))}
                        className="w-16 px-2 py-1 border border-slate-200 rounded text-xs text-center"
                      />
                      <input
                        type="number"
                        min="0"
                        value={item.rate}
                        onChange={e => handleUpdateExtraItem(item.id, 'rate', Number(e.target.value))}
                        className="w-24 px-2 py-1 border border-slate-200 rounded text-xs text-right font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveExtraItem(item.id)}
                        className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Advance Deductions Ledger */}
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between text-emerald-950 font-bold">
                  <span className="flex items-center gap-1.5">
                    <Receipt className="w-4 h-4 text-emerald-700" />
                    <span>Advance Receipts to Deduct:</span>
                  </span>
                  <span className="text-sm font-mono text-emerald-800">
                    - {formatINR(advanceAdjusted)}
                  </span>
                </div>
                {receipts.length > 0 ? (
                  <div className="space-y-1 pt-1 border-t border-emerald-200/80">
                    {receipts.map(r => (
                      <div key={r.id} className="flex justify-between text-[11px] text-emerald-900 font-mono">
                        <span>{r.receiptNo} ({r.settlementMode})</span>
                        <span>{formatINR(r.amount)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[10px] text-emerald-700">
                    No individual advance receipts recorded yet. Total advance recorded in profile: {formatINR(advanceAdjusted)}.
                  </p>
                )}
              </div>

              {/* Financial Summary */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Taxable Subtotal:</span>
                  <span className="font-mono">{formatINR(subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>CGST ({effectiveHalfGst}%) + SGST ({effectiveHalfGst}%):</span>
                  <span className="font-mono">{formatINR(cgstAmount + sgstAmount)}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-200">
                  <span>Gross Invoice Total:</span>
                  <span className="font-mono text-sm">{formatINR(totalAmount)}</span>
                </div>
                <div className="flex justify-between font-bold text-amber-900 bg-amber-100/70 p-2 rounded-lg text-sm border border-amber-200 mt-1">
                  <span>NET BALANCE PAYABLE:</span>
                  <span className="font-mono">{formatINR(netPayable)}</span>
                </div>
              </div>

              {/* Optional Immediate Final Settlement (Shown strictly when Net Balance > 0) */}
              {invoiceType === 'Tax Invoice' && netPayable <= 0 ? (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 font-semibold flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Paid in Full — No Final Settlement Required</span>
                  </span>
                  {advanceAdjusted > totalAmount && (
                    <span className="font-mono tabular-nums text-[11px] text-amber-800 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded">
                      Excess Credit: {formatINR(advanceAdjusted - totalAmount)}
                    </span>
                  )}
                </div>
              ) : invoiceType === 'Tax Invoice' && netPayable > 0 ? (
                <div className="p-3.5 bg-teal-50/70 border border-teal-200 rounded-xl space-y-3">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="flex items-center gap-2 font-bold text-teal-950 text-xs">
                      <input
                        type="checkbox"
                        checked={collectSettlementAtIssue}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setCollectSettlementAtIssue(checked);
                          if (checked && issueSettleAmount <= 0) {
                            setIssueSettleAmount(netPayable);
                          }
                        }}
                        className="accent-teal-700"
                      />
                      <span>Collect Final Settlement Now (Links to Cashier &amp; Shift Desk)</span>
                    </span>
                    <span className="text-[10px] font-semibold text-teal-700">Optional</span>
                  </label>
                  {collectSettlementAtIssue && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                          Settlement Amount (₹)
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={issueSettleAmount || ''}
                          onChange={(e) => setIssueSettleAmount(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 border border-teal-300 rounded-lg bg-white text-xs font-mono font-bold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                          Mode of Payment *
                        </label>
                        <select
                          value={issueSettleMode}
                          onChange={(e) => setIssueSettleMode(e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-teal-300 rounded-lg bg-white text-xs font-semibold text-slate-900"
                        >
                          {availablePaymentModes.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                          UTR / Ref {modeRequiresTransactionRef(issueSettleMode) ? '*' : '(Opt.)'}
                        </label>
                        <input
                          type="text"
                          required={collectSettlementAtIssue && modeRequiresTransactionRef(issueSettleMode)}
                          value={issueSettleTxRef}
                          onChange={(e) => setIssueSettleTxRef(e.target.value)}
                          placeholder={issueSettleMode === 'Cash' ? 'Voucher #' : 'UTR / Card / Chq Ref'}
                          className="w-full px-2.5 py-1.5 border border-teal-300 rounded-lg bg-white text-xs font-mono text-slate-900"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : null}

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
                  disabled={
                    isSubmitting ||
                    (invoiceType === 'Tax Invoice' &&
                      (!canRaiseFinalTaxInvoice ||
                        (finalInvoiceEligibility.requiresEarlyOverride &&
                          (!earlyOverrideConfirmed || !earlyOverrideReason.trim()))))
                  }
                  className="px-5 py-2 bg-gradient-to-r from-teal-700 to-cyan-800 hover:from-teal-800 hover:to-cyan-900 text-white font-bold rounded-xl text-xs transition-all shadow-md shadow-teal-700/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {isSubmitting
                      ? 'Generating...'
                      : invoiceType === 'Proforma'
                      ? 'Finalize & Issue Proforma Invoice'
                      : finalInvoiceEligibility.requiresEarlyOverride
                      ? 'Override & Issue Tax Invoice'
                      : 'Finalize & Issue Tax Invoice'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
