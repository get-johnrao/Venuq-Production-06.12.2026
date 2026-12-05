import React, { useState } from 'react';
import { Enquiry, PaymentReceipt } from '../types';
import { useBEMS } from '../context/BEMSContext';
import { generatePaymentReceiptPdf } from '../utils/pdfReceiptGenerator';
import { formatINR } from '../utils/formatters';
import { canViewConfidentialData } from '../utils/rbacPolicy';
import {
  X,
  Send,
  Mail,
  MessageSquare,
  Share2,
  FileDown,
  CheckCircle,
  Copy,
  ExternalLink,
  Receipt,
  Check,
} from 'lucide-react';

interface ReceiptSendHubModalProps {
  receipt: PaymentReceipt;
  enquiry: Enquiry;
  onClose: () => void;
}

export const ReceiptSendHubModal: React.FC<ReceiptSendHubModalProps> = ({
  receipt,
  enquiry,
  onClose,
}) => {
  const { activeUnit, currentUser } = useBEMS();
  const [copied, setCopied] = useState(false);

  if (!canViewConfidentialData(currentUser)) return null;

  const hotelName = activeUnit.name || 'VenuQ Smart Venue Management';

  const receiptMessage = `*OFFICIAL PAYMENT RECEIPT — ${hotelName.toUpperCase()}*
━━━━━━━━━━━━━━━━━━━━━
Receipt No: *${receipt.receiptNo}*
Enquiry Ref: *#${receipt.enquiryRefNo}*
━━━━━━━━━━━━━━━━━━━━━
Dear *${receipt.guestName || 'Valued Guest'}*,

We gratefully acknowledge receipt of your banquet payment:

• *Amount Received*: *${formatINR(receipt.amount)}*
• *Payment Type*: ${receipt.paymentType}
• *Payment Mode*: ${receipt.settlementMode}${receipt.transactionRef ? `\n• *Ref / UTR*: ${receipt.transactionRef}` : ''}
• *Event*: ${enquiry.eventType} • ${enquiry.hallName}
• *Event Date*: ${enquiry.eventDate} (${enquiry.session})
• *Payment Date*: ${receipt.timestamp || new Date().toLocaleString('en-IN')}
• *Received By*: ${receipt.receivedBy}

The official PDF receipt voucher has been generated and logged into the hotel registry.

Warm regards,
*Banquet & Accounts Desk*
${hotelName}`;

  const cleanPhone = (enquiry.guestMobileMain || '').replace(/[^0-9]/g, '');
  const formattedPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

  // 1-Click WhatsApp Send
  const handleSendWhatsApp = () => {
    const waUrl = cleanPhone
      ? `https://wa.me/${formattedPhone}?text=${encodeURIComponent(receiptMessage)}`
      : `https://wa.me/?text=${encodeURIComponent(receiptMessage)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  // 1-Click Email Send
  const handleSendEmail = () => {
    const subject = encodeURIComponent(`Payment Receipt ${receipt.receiptNo} - ${enquiry.eventType} Ref #${enquiry.refNo} - ${hotelName}`);
    const body = encodeURIComponent(receiptMessage);
    const emailTo = enquiry.email ? enquiry.email.trim() : '';
    window.open(`mailto:${emailTo}?subject=${subject}&body=${body}`, '_self');
  };

  // 1-Click Telegram Send
  const handleSendTelegram = () => {
    const shareUrl = typeof window !== 'undefined' ? window.location.origin : 'https://venuq.in';
    const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(receiptMessage)}`;
    window.open(tgUrl, '_blank', 'noopener,noreferrer');
  };

  // Re-download PDF Receipt
  const handleDownloadPdf = () => {
    generatePaymentReceiptPdf(receipt, enquiry, activeUnit, { download: true });
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(receiptMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-60 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-white border border-emerald-200 rounded-3xl max-w-2xl w-full shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header Bar */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-600 via-teal-700 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center text-emerald-200">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold tracking-tight">Receipt Issued &amp; Dispatch Hub</h3>
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-100 border border-emerald-400/30">
                  {receipt.receiptNo}
                </span>
              </div>
              <p className="text-xs text-emerald-100">
                Receipt PDF downloaded automatically • Dispatch acknowledgement via WhatsApp or Email
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success Banner */}
        <div className="p-4 bg-emerald-50/80 border-b border-emerald-200/80 flex items-center justify-between gap-3 text-xs text-emerald-950">
          <div className="flex items-center gap-2.5">
            <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <span className="font-bold">Payment Recorded &amp; PDF Downloaded: </span>
              <span>Amount of <strong>{formatINR(receipt.amount)}</strong> credited via {receipt.settlementMode}.</span>
            </div>
          </div>
          <button
            onClick={handleDownloadPdf}
            className="px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-xl font-bold flex items-center gap-1.5 shrink-0 shadow-2xs transition-colors cursor-pointer"
            title="Download another copy of the PDF receipt"
          >
            <FileDown className="w-3.5 h-3.5 text-emerald-600" />
            <span>Download PDF Again</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-700 flex-1">
          {/* Dispatch Channel Buttons */}
          <div>
            <h4 className="font-bold text-slate-800 uppercase tracking-wider text-xs mb-3 flex items-center gap-1.5">
              <Share2 className="w-4 h-4 text-teal-600" />
              <span>Instant Multi-Channel Dispatch</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* WhatsApp Button */}
              <button
                type="button"
                onClick={handleSendWhatsApp}
                className="p-4 rounded-2xl border-2 border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100/70 hover:border-emerald-400 text-left transition-all group shadow-xs cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs">
                    <MessageSquare className="w-4 h-4" />
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-emerald-600 group-hover:translate-x-0.5 transition-transform" />
                </div>
                <strong className="block text-slate-900 font-bold text-xs">WhatsApp</strong>
                <span className="text-[11px] text-slate-500 block mt-0.5 truncate">
                  {cleanPhone ? `+${formattedPhone}` : 'Direct Chat Window'}
                </span>
                <span className="inline-block mt-2 text-[10px] font-bold text-emerald-800 bg-white px-2 py-0.5 rounded-full border border-emerald-200">
                  Instant 1-Click Send
                </span>
              </button>

              {/* Email / Gmail Button */}
              <button
                type="button"
                onClick={handleSendEmail}
                className="p-4 rounded-2xl border-2 border-sky-200 bg-sky-50/60 hover:bg-sky-100/70 hover:border-sky-400 text-left transition-all group shadow-xs cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs">
                    <Mail className="w-4 h-4" />
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-sky-600 group-hover:translate-x-0.5 transition-transform" />
                </div>
                <strong className="block text-slate-900 font-bold text-xs">Email / Gmail</strong>
                <span className="text-[11px] text-slate-500 block mt-0.5 truncate">
                  {enquiry.email || 'Open Mail Client'}
                </span>
                <span className="inline-block mt-2 text-[10px] font-bold text-sky-800 bg-white px-2 py-0.5 rounded-full border border-sky-200">
                  Pre-filled Email Body
                </span>
              </button>

              {/* Telegram Button */}
              <button
                type="button"
                onClick={handleSendTelegram}
                className="p-4 rounded-2xl border-2 border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100/70 hover:border-indigo-400 text-left transition-all group shadow-xs cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs">
                    <Send className="w-4 h-4" />
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-indigo-600 group-hover:translate-x-0.5 transition-transform" />
                </div>
                <strong className="block text-slate-900 font-bold text-xs">Telegram</strong>
                <span className="text-[11px] text-slate-500 block mt-0.5">Share with Client</span>
                <span className="inline-block mt-2 text-[10px] font-bold text-indigo-800 bg-white px-2 py-0.5 rounded-full border border-indigo-200">
                  Instant Telegram Share
                </span>
              </button>
            </div>
          </div>

          {/* Formatted Message Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Receipt Message Text
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 flex items-center gap-1 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied to Clipboard' : 'Copy Message'}</span>
              </button>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 font-mono text-[11px] text-slate-800 whitespace-pre-wrap max-h-48 overflow-y-auto leading-relaxed select-all">
              {receiptMessage}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            Payment receipt synced across hotel Cashier Desk &amp; Audit Chronicle.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
