import React, { useMemo, useState } from 'react';
import {
  X,
  History,
  FileText,
  CheckCircle2,
  ShieldCheck,
  Search,
  Calendar,
  ExternalLink,
  Lock,
  Receipt,
  ClipboardCheck,
  Clock,
} from 'lucide-react';
import { useBEMS } from '../context/BEMSContext';
import { Enquiry, TaxInvoice, PaymentReceipt, AuditLogEntry } from '../types';
import { formatINR, formatReadableDate, formatDisplayDate } from '../utils/formatters';
import { canViewConfidentialData, REDACTED_TEXT } from '../utils/rbacPolicy';

interface PastDateAuditLogModalProps {
  date: string; // YYYY-MM-DD
  onClose: () => void;
  onSelectEnquiry: (enquiry: Enquiry) => void;
  onOpenDayTimeline?: (date: string) => void;
}

type AuditTabKey = 'overview' | 'bookings' | 'invoices' | 'completed' | 'trail';

export const PastDateAuditLogModal: React.FC<PastDateAuditLogModalProps> = ({
  date,
  onClose,
  onSelectEnquiry,
  onOpenDayTimeline,
}) => {
  const {
    enquiries,
    taxInvoices,
    paymentReceipts,
    auditLogs,
    nightAuditRecords,
    activeUnit,
    activeUnitCode,
    isDateFrozen,
    currentUser,
    getRedactedEnquiry,
  } = useBEMS();

  const [activeTab, setActiveTab] = useState<AuditTabKey>('overview');
  const [searchTerm, setSearchTerm] = useState('');

  const canSeeFinancials = canViewConfidentialData(currentUser);
  const frozenByNightAudit = isDateFrozen(date);

  const nightAuditRecord = useMemo(
    () => (nightAuditRecords || []).find((r) => r.date === date),
    [nightAuditRecords, date]
  );

  // 1. All bookings recorded for this past date (redacted per role policy)
  const dateBookings = useMemo(() => {
    return enquiries
      .filter((e) => e.eventDate === date)
      .map((e) => getRedactedEnquiry(e))
      .sort((a, b) => a.session.localeCompare(b.session));
  }, [enquiries, date, getRedactedEnquiry]);

  const bookingRefSet = useMemo(
    () => new Set(dateBookings.map((b) => b.refNo)),
    [dateBookings]
  );
  const bookingIdSet = useMemo(
    () => new Set(dateBookings.map((b) => b.id)),
    [dateBookings]
  );

  // 2. Completed Event Records for this date
  const completedEvents = useMemo(() => {
    return dateBookings.filter(
      (e) =>
        e.status === 'Function Completed' ||
        e.status === 'Function Completed and Gift Sent' ||
        e.status === 'Balance Paid' ||
        e.finalStatus === 'Completed' ||
        e.finalStatus === 'Archived'
    );
  }, [dateBookings]);

  // 3. Deduplicated Invoices (linked to bookings on this date OR issued on this date)
  const dateInvoices = useMemo(() => {
    const byId = new Map<string, TaxInvoice>();

    (taxInvoices || []).forEach((inv) => {
      if (
        inv.invoiceDate === date ||
        bookingIdSet.has(inv.enquiryId) ||
        bookingRefSet.has(inv.enquiryRefNo)
      ) {
        byId.set(inv.id || inv.invoiceNo, inv);
      }
    });

    dateBookings.forEach((enq) => {
      (enq.invoices || []).forEach((inv) => {
        const key = inv.id || inv.invoiceNo;
        if (!byId.has(key)) {
          byId.set(key, inv);
        }
      });
    });

    return Array.from(byId.values()).sort((a, b) =>
      (b.invoiceDate || '').localeCompare(a.invoiceDate || '')
    );
  }, [taxInvoices, dateBookings, date, bookingIdSet, bookingRefSet]);

  // 4. Deduplicated Payment Receipts (linked to bookings on this date OR collected on this date)
  const dateReceipts = useMemo(() => {
    const byId = new Map<string, PaymentReceipt>();

    (paymentReceipts || []).forEach((rcpt) => {
      const rcptDay = rcpt.date || (rcpt.timestamp ? rcpt.timestamp.slice(0, 10) : '');
      if (
        rcptDay === date ||
        bookingIdSet.has(rcpt.enquiryId) ||
        bookingRefSet.has(rcpt.enquiryRefNo)
      ) {
        byId.set(rcpt.id || rcpt.receiptNo, rcpt);
      }
    });

    dateBookings.forEach((enq) => {
      (enq.paymentReceipts || []).forEach((rcpt) => {
        const key = rcpt.id || rcpt.receiptNo;
        if (!byId.has(key)) {
          byId.set(key, rcpt);
        }
      });
    });

    return Array.from(byId.values()).sort((a, b) =>
      (b.timestamp || '').localeCompare(a.timestamp || '')
    );
  }, [paymentReceipts, dateBookings, date, bookingIdSet, bookingRefSet]);

  // 5. System Audit Trail entries associated with this date's bookings or logged on this date
  const dateAuditLogs = useMemo(() => {
    return (auditLogs || [])
      .filter((log: AuditLogEntry) => {
        const logDay = log.systemTimestamp ? log.systemTimestamp.slice(0, 10) : '';
        return bookingRefSet.has(log.refNo) || logDay === date;
      })
      .sort((a, b) => (b.systemTimestamp || '').localeCompare(a.systemTimestamp || ''));
  }, [auditLogs, bookingRefSet, date]);

  // Client-side search filtering
  const normalizedQuery = searchTerm.trim().toLowerCase();

  const filteredBookings = useMemo(() => {
    if (!normalizedQuery) return dateBookings;
    return dateBookings.filter(
      (b) =>
        b.refNo.toLowerCase().includes(normalizedQuery) ||
        b.guestName.toLowerCase().includes(normalizedQuery) ||
        b.companyName.toLowerCase().includes(normalizedQuery) ||
        b.hallName.toLowerCase().includes(normalizedQuery) ||
        b.eventType.toLowerCase().includes(normalizedQuery) ||
        b.status.toLowerCase().includes(normalizedQuery)
    );
  }, [dateBookings, normalizedQuery]);

  const filteredCompleted = useMemo(() => {
    if (!normalizedQuery) return completedEvents;
    return completedEvents.filter(
      (b) =>
        b.refNo.toLowerCase().includes(normalizedQuery) ||
        b.guestName.toLowerCase().includes(normalizedQuery) ||
        b.companyName.toLowerCase().includes(normalizedQuery) ||
        b.hallName.toLowerCase().includes(normalizedQuery) ||
        b.eventType.toLowerCase().includes(normalizedQuery)
    );
  }, [completedEvents, normalizedQuery]);

  const filteredInvoices = useMemo(() => {
    if (!normalizedQuery) return dateInvoices;
    return dateInvoices.filter(
      (inv) =>
        inv.invoiceNo.toLowerCase().includes(normalizedQuery) ||
        inv.enquiryRefNo.toLowerCase().includes(normalizedQuery) ||
        inv.guestName.toLowerCase().includes(normalizedQuery) ||
        (inv.companyName || '').toLowerCase().includes(normalizedQuery) ||
        inv.invoiceType.toLowerCase().includes(normalizedQuery)
    );
  }, [dateInvoices, normalizedQuery]);

  const filteredAuditLogs = useMemo(() => {
    if (!normalizedQuery) return dateAuditLogs;
    return dateAuditLogs.filter(
      (l) =>
        l.refNo.toLowerCase().includes(normalizedQuery) ||
        l.userId.toLowerCase().includes(normalizedQuery) ||
        l.fieldModified.toLowerCase().includes(normalizedQuery) ||
        l.newValue.toLowerCase().includes(normalizedQuery) ||
        l.actionType.toLowerCase().includes(normalizedQuery)
    );
  }, [dateAuditLogs, normalizedQuery]);

  // Financial aggregates (only rendered if canSeeFinancials)
  const totalInvoicedAmount = useMemo(
    () =>
      dateInvoices
        .filter((i) => i.status !== 'Void')
        .reduce((sum, i) => sum + (i.totalAmount || 0), 0),
    [dateInvoices]
  );

  const totalBookedValue = useMemo(
    () =>
      dateBookings
        .filter((b) => b.status !== 'Cancelled')
        .reduce((sum, b) => sum + (b.finalBillValue || b.quotedBaseRate || 0), 0),
    [dateBookings]
  );

  const totalReceiptsCollected = useMemo(
    () => dateReceipts.reduce((sum, r) => sum + (r.amount || 0), 0),
    [dateReceipts]
  );

  const formatMoney = (amount?: number) => {
    if (!canSeeFinancials) return REDACTED_TEXT;
    return formatINR(amount || 0);
  };

  return (
    <div
      id="past-date-audit-log-modal"
      className="fixed inset-0 z-[1100] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-start sm:items-center justify-between gap-4 shrink-0">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-700 shrink-0">
              <History className="w-5 h-5 text-teal-700" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Historical Audit Log — {formatReadableDate(date)}
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  ({formatDisplayDate(date)})
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 flex-wrap">
                <span>
                  {activeUnit.name} ({activeUnitCode})
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                  <Lock className="w-3 h-3 text-slate-500" />
                  Read-Only Archive (New Bookings Disabled)
                </span>
                {frozenByNightAudit && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-teal-800 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
                      Night Audit Sealed
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenDayTimeline && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDayTimeline(date);
                }}
                className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                title="Inspect 24-hour hall occupancy timeline in read-only mode"
              >
                <Calendar className="w-3.5 h-3.5 text-teal-700" />
                <span className="hidden sm:inline">View 24h Timeline</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer"
              aria-label="Close Historical Audit Log"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 bg-white shrink-0">
          <div className="px-5 py-3">
            <div className="text-xs text-slate-500">Past Bookings</div>
            <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
              {dateBookings.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
              Value: {formatMoney(totalBookedValue)}
            </div>
          </div>

          <div className="px-5 py-3">
            <div className="text-xs text-slate-500">Completed Events</div>
            <div className="text-lg font-bold text-emerald-700 font-mono tabular-nums mt-0.5">
              {completedEvents.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
              {dateBookings.reduce((s, b) => s + (b.gPax || 0), 0)} Guaranteed Pax
            </div>
          </div>

          <div className="px-5 py-3">
            <div className="text-xs text-slate-500">Invoices Issued</div>
            <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
              {dateInvoices.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
              Billed: {formatMoney(totalInvoicedAmount)}
            </div>
          </div>

          <div className="px-5 py-3">
            <div className="text-xs text-slate-500">Receipts &amp; Audit Entries</div>
            <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
              {dateReceipts.length} / {dateAuditLogs.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
              Settled: {formatMoney(totalReceiptsCollected)}
            </div>
          </div>
        </div>

        {/* Interactive Filter Tabs & Search Bar */}
        <div className="px-5 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
            {(
              [
                { key: 'overview', label: 'All Records' },
                { key: 'bookings', label: `Past Bookings (${dateBookings.length})` },
                { key: 'invoices', label: `Invoices (${dateInvoices.length})` },
                { key: 'completed', label: `Completed Events (${completedEvents.length})` },
                { key: 'trail', label: `System Trail (${dateAuditLogs.length})` },
              ] as { key: AuditTabKey; label: string }[]
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === tab.key
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter bookings, invoices, logs..."
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-600"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Clear filter"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-6 bg-white">
          {/* Night Audit Closure Summary if available */}
          {nightAuditRecord && activeTab === 'overview' && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-800">
                <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <span>
                  <strong>Night Audit Verified</strong> by {nightAuditRecord.auditedByName}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {new Date(nightAuditRecord.auditedAt).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="font-mono tabular-nums text-slate-700 font-semibold">
                Audited Collections: {formatMoney(nightAuditRecord.totalCollections)} ({nightAuditRecord.receiptsCount} receipts)
              </div>
            </div>
          )}

          {/* SECTION 1: PAST BOOKINGS */}
          {(activeTab === 'overview' || activeTab === 'bookings') && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-teal-700" />
                  <span>Past Bookings Ledger</span>
                </h3>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {filteredBookings.length} record{filteredBookings.length === 1 ? '' : 's'}
                </span>
              </div>

              {filteredBookings.length === 0 ? (
                <div className="p-6 border border-slate-200 rounded-xl text-center text-xs text-slate-500 bg-slate-50/50">
                  No historical bookings recorded on {formatReadableDate(date)}.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="py-2.5 px-3">Inq No.</th>
                        <th className="py-2.5 px-3">Guest &amp; Account</th>
                        <th className="py-2.5 px-3">Venue &amp; Session</th>
                        <th className="py-2.5 px-3 text-right">Pax (G/Exp)</th>
                        <th className="py-2.5 px-3">Stage</th>
                        <th className="py-2.5 px-3 text-right">Bill Value</th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredBookings.map((enq) => (
                        <tr
                          key={enq.id}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-teal-800 whitespace-nowrap">
                            Inq No. {enq.refNo}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">{enq.guestName}</div>
                            <div className="text-[11px] text-slate-500">
                              {enq.companyName} · {enq.eventType}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-slate-800">{enq.hallName}</div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-500">
                              {enq.session}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {enq.gPax} / {enq.expPax}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 font-medium">
                            {enq.status}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                            {formatMoney(enq.finalBillValue || enq.quotedBaseRate)}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onSelectEnquiry(enq)}
                              className="px-2.5 py-1 bg-white hover:bg-teal-50 text-teal-800 border border-slate-300 hover:border-teal-300 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <span>Inspect</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* SECTION 2: INVOICES & PAYMENT RECEIPTS */}
          {(activeTab === 'overview' || activeTab === 'invoices') && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-teal-700" />
                  <span>Invoices &amp; Settlement Receipts</span>
                </h3>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {filteredInvoices.length} invoice{filteredInvoices.length === 1 ? '' : 's'} · {dateReceipts.length} receipt{dateReceipts.length === 1 ? '' : 's'}
                </span>
              </div>

              {filteredInvoices.length === 0 && dateReceipts.length === 0 ? (
                <div className="p-6 border border-slate-200 rounded-xl text-center text-xs text-slate-500 bg-slate-50/50">
                  No tax invoices, proforma bills, or payment receipts recorded for {formatReadableDate(date)}.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredInvoices.length > 0 && (
                    <div className="border border-slate-200 rounded-xl overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-2.5 px-3">Invoice No.</th>
                            <th className="py-2.5 px-3">Type</th>
                            <th className="py-2.5 px-3">Linked Booking</th>
                            <th className="py-2.5 px-3">Billing Party</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3 text-right">Total Billed</th>
                            <th className="py-2.5 px-3 text-right">Net Payable</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredInvoices.map((inv) => (
                            <tr key={inv.id || inv.invoiceNo} className="hover:bg-slate-50/80">
                              <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                                {inv.invoiceNo}
                              </td>
                              <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                                {inv.invoiceType}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-teal-800 whitespace-nowrap">
                                Inq No. {inv.enquiryRefNo}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-medium text-slate-900">{inv.guestName}</div>
                                {inv.companyName && (
                                  <div className="text-[11px] text-slate-500">
                                    {inv.companyName}
                                    {inv.gstin ? ` · GSTIN: ${inv.gstin}` : ''}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-medium text-slate-700 whitespace-nowrap">
                                {inv.status}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                                {formatMoney(inv.totalAmount)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                {formatMoney(inv.netPayable)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {dateReceipts.length > 0 && (
                    <div className="border border-slate-200 rounded-xl overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-2.5 px-3">Receipt No.</th>
                            <th className="py-2.5 px-3">Linked Booking</th>
                            <th className="py-2.5 px-3">Guest</th>
                            <th className="py-2.5 px-3">Payment Type &amp; Mode</th>
                            <th className="py-2.5 px-3">Received By</th>
                            <th className="py-2.5 px-3 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {dateReceipts.map((rcpt) => (
                            <tr key={rcpt.id || rcpt.receiptNo} className="hover:bg-slate-50/80">
                              <td className="py-2 px-3 font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1">
                                  <Receipt className="w-3.5 h-3.5 text-teal-700" />
                                  {rcpt.receiptNo}
                                </span>
                              </td>
                              <td className="py-2 px-3 font-mono tabular-nums text-teal-800 whitespace-nowrap">
                                Inq No. {rcpt.enquiryRefNo}
                              </td>
                              <td className="py-2 px-3 text-slate-800 font-medium">
                                {rcpt.guestName}
                              </td>
                              <td className="py-2 px-3 text-slate-600">
                                {rcpt.paymentType} · {rcpt.settlementMode}
                              </td>
                              <td className="py-2 px-3 text-slate-600">{rcpt.receivedBy}</td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                                {formatMoney(rcpt.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* SECTION 3: COMPLETED EVENT RECORDS */}
          {(activeTab === 'overview' || activeTab === 'completed') && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>Completed Event Records</span>
                </h3>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {filteredCompleted.length} completed event{filteredCompleted.length === 1 ? '' : 's'}
                </span>
              </div>

              {filteredCompleted.length === 0 ? (
                <div className="p-6 border border-slate-200 rounded-xl text-center text-xs text-slate-500 bg-slate-50/50">
                  No completed event records found for {formatReadableDate(date)}.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredCompleted.map((ev) => {
                    return (
                      <div
                        key={ev.id}
                        className="p-4 border border-slate-200 rounded-xl bg-white flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono tabular-nums text-xs font-bold text-teal-800">
                              Inq No. {ev.refNo}
                            </span>
                            <span className="text-xs font-semibold text-emerald-700">
                              {ev.status}
                            </span>
                          </div>
                          <div className="text-sm font-bold text-slate-900">
                            {ev.guestName} — {ev.eventType}
                          </div>
                          <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                            <span>{ev.hallName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{ev.session}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{ev.gPax} Pax</span>
                          </div>
                        </div>

                        <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-600">
                          <div className="flex items-center gap-2 font-mono tabular-nums">
                            <ClipboardCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                            <span>FP: {ev.isFpPublished || ev.fpReleased ? "Published" : "Draft"}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectEnquiry(ev)}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Open Record
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* SECTION 4: SYSTEM AUDIT TRAIL */}
          {(activeTab === 'overview' || activeTab === 'trail') && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-700" />
                  <span>Chronological Audit Trail</span>
                </h3>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {filteredAuditLogs.length} log entr{filteredAuditLogs.length === 1 ? 'y' : 'ies'}
                </span>
              </div>

              {filteredAuditLogs.length === 0 ? (
                <div className="p-6 border border-slate-200 rounded-xl text-center text-xs text-slate-500 bg-slate-50/50">
                  No field-level audit trail mutations recorded for this date.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="py-2 px-3">Timestamp</th>
                        <th className="py-2 px-3">Action</th>
                        <th className="py-2 px-3">Inq No.</th>
                        <th className="py-2 px-3">Actor</th>
                        <th className="py-2 px-3">Field &amp; Recorded Change</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAuditLogs.slice(0, 50).map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/80">
                          <td className="py-2 px-3 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                            {log.systemTimestamp
                              ? new Date(log.systemTimestamp).toLocaleString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : '—'}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                            {log.actionType}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums text-teal-800 whitespace-nowrap">
                            {log.refNo || '—'}
                          </td>
                          <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                            {log.userId}
                          </td>
                          <td className="py-2 px-3 text-slate-600">
                            <span className="font-semibold text-slate-800">{log.fieldModified}:</span>{' '}
                            {log.previousValue ? `${log.previousValue} → ` : ''}
                            {log.newValue}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 text-xs text-slate-500 shrink-0">
          <span>
            Past calendar dates prior to current system date are locked against new booking intake.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Close Audit View
          </button>
        </div>
      </div>
    </div>
  );
};
