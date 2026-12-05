import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  Lock,
  Calendar,
  DollarSign,
  Building2,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
  History,
  Clock,
  ArrowRight,
  FileWarning,
} from 'lucide-react';
import { useBEMS } from '../context/BEMSContext';
import {
  Enquiry,
  NightAuditExecutionMode,
  NightAuditRecord,
  PaymentReceipt,
  PendingAuditInvoiceItem,
  TaxInvoice,
} from '../types';
import {
  addCalendarDays,
  computeNightAuditDaySummary,
  extractPendingInvoiceItems,
  formatLocalDateStr,
  formatTimeUntilMidnight,
} from '../utils/nightAuditEngine';

interface NightAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDate?: string;
}

const getExecutionModeLabel = (mode?: NightAuditExecutionMode): string => {
  if (mode === 'AUTO_MIDNIGHT') return 'Auto-Sealed at Midnight (00:00)';
  if (mode === 'AUTO_CATCHUP') return 'Auto-Sealed (Midnight Catch-Up)';
  return 'Manually Sealed';
};

const getExecutionModeShortLabel = (mode?: NightAuditExecutionMode): string => {
  if (mode === 'AUTO_MIDNIGHT') return 'Auto Midnight';
  if (mode === 'AUTO_CATCHUP') return 'Midnight Catch-Up';
  return 'Manual Seal';
};

export const NightAuditModal: React.FC<NightAuditModalProps> = ({
  isOpen,
  onClose,
  initialDate,
}) => {
  const {
    currentUser,
    activeUnit,
    activeBusinessDate,
    units,
    nightAuditRecords,
    executeNightAudit,
    fetchUnitAuditSnapshot,
    isDateFrozen,
    paymentReceipts,
    enquiries,
    taxInvoices,
  } = useBEMS();

  const isSuperAdmin =
    currentUser?.role === 'SuperAdmin' || currentUser?.assignedUnitCode === 'ALL';

  const resolveDefaultUnitCode = (): string => {
    if (activeUnit?.code && activeUnit.code.toUpperCase() !== 'ALL') {
      return activeUnit.code;
    }
    return units[0]?.code || 'IN00';
  };

  const [selectedUnitCode, setSelectedUnitCode] = useState<string>(resolveDefaultUnitCode);
  const [selectedDate, setSelectedDate] = useState<string>(
    initialDate || activeBusinessDate || formatLocalDateStr(new Date())
  );
  const [auditNotes, setAuditNotes] = useState<string>('');
  const [showManualSealControls, setShowManualSealControls] = useState<boolean>(false);
  const [actionFeedback, setActionFeedback] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [midnightCountdown, setMidnightCountdown] = useState<string>(() =>
    formatTimeUntilMidnight(new Date())
  );
  const [remoteUnitSnapshot, setRemoteUnitSnapshot] = useState<{
    receipts: PaymentReceipt[];
    enquiries: Enquiry[];
    nightAuditRecords: NightAuditRecord[];
    taxInvoices: TaxInvoice[];
    activeBusinessDate: string;
  } | null>(null);
  const [snapshotLoading, setSnapshotLoading] = useState(false);

  // Live 1-second countdown until next 00:00 local Midnight while modal is open
  useEffect(() => {
    if (!isOpen) return;
    setMidnightCountdown(formatTimeUntilMidnight(new Date()));
    const timer = window.setInterval(() => {
      setMidnightCountdown(formatTimeUntilMidnight(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  // Sync target unit and initial date cleanly every time the modal opens
  useEffect(() => {
    if (!isOpen) return;
    setActionFeedback(null);
    setShowManualSealControls(false);
    setAuditNotes('');
    const nextUnit =
      activeUnit?.code && activeUnit.code.toUpperCase() !== 'ALL'
        ? activeUnit.code
        : units[0]?.code || 'IN00';
    setSelectedUnitCode(nextUnit);
    setSelectedDate(initialDate || activeBusinessDate || formatLocalDateStr(new Date()));
  }, [isOpen, activeUnit?.code, units, initialDate, activeBusinessDate]);

  const targetUnit = useMemo(() => {
    return units.find((u) => u.code === selectedUnitCode) || units[0] || activeUnit;
  }, [units, selectedUnitCode, activeUnit]);

  const isSelectedActiveUnit =
    selectedUnitCode.toUpperCase() === (activeUnit?.code || '').toUpperCase() &&
    selectedUnitCode.toUpperCase() !== 'ALL';

  // Load target unit snapshot from local storage when SuperAdmin inspects another unit
  useEffect(() => {
    if (!isOpen) return;
    if (isSelectedActiveUnit) {
      setRemoteUnitSnapshot(null);
      setSnapshotLoading(false);
      return;
    }

    let cancelled = false;
    setSnapshotLoading(true);
    fetchUnitAuditSnapshot(selectedUnitCode)
      .then((snap) => {
        if (!cancelled) {
          setRemoteUnitSnapshot(snap);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRemoteUnitSnapshot({
            receipts: [],
            enquiries: [],
            nightAuditRecords: [],
            taxInvoices: [],
            activeBusinessDate: formatLocalDateStr(new Date()),
          });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSnapshotLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedUnitCode, isSelectedActiveUnit, fetchUnitAuditSnapshot]);

  const targetUnitData = useMemo(() => {
    const fallbackToday = formatLocalDateStr(new Date());
    if (isSelectedActiveUnit) {
      return {
        receipts: paymentReceipts,
        enquiriesList: enquiries,
        records: nightAuditRecords,
        invoices: taxInvoices || [],
        businessDate: activeBusinessDate || fallbackToday,
      };
    }
    return {
      receipts: remoteUnitSnapshot?.receipts || [],
      enquiriesList: remoteUnitSnapshot?.enquiries || [],
      records: remoteUnitSnapshot?.nightAuditRecords || [],
      invoices: remoteUnitSnapshot?.taxInvoices || [],
      businessDate: remoteUnitSnapshot?.activeBusinessDate || fallbackToday,
    };
  }, [
    isSelectedActiveUnit,
    paymentReceipts,
    enquiries,
    nightAuditRecords,
    taxInvoices,
    activeBusinessDate,
    remoteUnitSnapshot,
  ]);

  const daySummary = useMemo(
    () =>
      computeNightAuditDaySummary(
        selectedDate,
        targetUnitData.receipts,
        targetUnitData.enquiriesList,
        targetUnitData.invoices
      ),
    [
      selectedDate,
      targetUnitData.receipts,
      targetUnitData.enquiriesList,
      targetUnitData.invoices,
    ]
  );

  const {
    dayReceipts,
    dayEnquiries,
    pendingInvoicedEnquiries,
    cashTotal,
    upiTotal,
    cardTotal,
    bankTotal,
    btcTotal,
    totalCollections,
  } = daySummary;

  const sortedAuditHistory = useMemo(() => {
    return [...targetUnitData.records].sort((a, b) => b.date.localeCompare(a.date));
  }, [targetUnitData.records]);

  const existingAudit = useMemo(
    () => targetUnitData.records.find((r) => r.date === selectedDate),
    [targetUnitData.records, selectedDate]
  );

  // Prefer immutable snapshot of pending invoices stored on the sealed certificate; fall back to live evaluation
  const displayedPendingInvoices: PendingAuditInvoiceItem[] = useMemo(() => {
    if (existingAudit && Array.isArray(existingAudit.pendingInvoiceItems)) {
      return existingAudit.pendingInvoiceItems;
    }
    return extractPendingInvoiceItems(pendingInvoicedEnquiries);
  }, [existingAudit, pendingInvoicedEnquiries]);

  // All hooks safely above early return
  if (!isOpen) return null;

  const unitBusinessDate = targetUnitData.businessDate;
  const yesterdayOfBusinessDate = addCalendarDays(unitBusinessDate, -1);
  const nextAutoRolloverDate = addCalendarDays(unitBusinessDate, 1);

  const isFrozen = isSelectedActiveUnit
    ? isDateFrozen(selectedDate)
    : targetUnitData.records.some((r) => r.date === selectedDate);

  const isInspectingActiveDay = selectedDate === unitBusinessDate;
  const isInspectingFutureDay = selectedDate > unitBusinessDate;

  const isAuthorized =
    currentUser?.role === 'Admin' ||
    isSuperAdmin ||
    Boolean(currentUser?.rights?.canOverrideNightAudit);

  const displayCashTotal = existingAudit ? existingAudit.cashTotal : cashTotal;
  const displayUpiTotal = existingAudit ? existingAudit.upiTotal : upiTotal;
  const displayCardTotal = existingAudit ? existingAudit.cardTotal : cardTotal;
  const displayBankTotal = existingAudit ? existingAudit.bankTotal : bankTotal;
  const displayBtcTotal = existingAudit ? existingAudit.btcTotal : btcTotal;
  const displayTotalCollections = existingAudit
    ? existingAudit.totalCollections
    : totalCollections;
  const displayReceiptsCount = existingAudit
    ? existingAudit.receiptsCount
    : dayReceipts.length;
  const displayEventsCount = existingAudit
    ? existingAudit.eventsCount
    : dayEnquiries.length;

  const handleExecuteEarlyManualSeal = () => {
    if (!isAuthorized) {
      setActionFeedback({
        success: false,
        message: 'Only SuperAdmin or Unit Admin has authorization to seal a business date early.',
      });
      return;
    }

    const result = executeNightAudit(
      selectedDate,
      auditNotes || 'Early manual Night Audit seal verified by management.',
      selectedUnitCode
    );
    setActionFeedback(result);

    if (result.success && result.record && !isSelectedActiveUnit) {
      setRemoteUnitSnapshot((prev) => ({
        receipts: prev?.receipts || [],
        enquiries: prev?.enquiries || [],
        taxInvoices: prev?.taxInvoices || [],
        activeBusinessDate: prev?.activeBusinessDate || unitBusinessDate,
        nightAuditRecords: [result.record!, ...(prev?.nightAuditRecords || [])],
      }));
    }

    if (result.success) {
      setShowManualSealControls(false);
      setAuditNotes('');
      window.setTimeout(() => {
        setActionFeedback(null);
      }, 4500);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="night-audit-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-4xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header — Deep Indigo Enterprise PMS Console */}
        <div className="bg-indigo-950 text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-indigo-200">
              <span className="font-mono tabular-nums font-semibold text-white">
                {targetUnit.code}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{targetUnit.name}</span>
              <span aria-hidden="true">·</span>
              <span>
                Active Business Date:{' '}
                <strong className="font-mono tabular-nums text-white">{unitBusinessDate}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>Auto-Close 00:00 Midnight</span>
            </div>
            <h2
              id="night-audit-modal-title"
              className="text-base sm:text-lg font-bold text-white tracking-tight mt-0.5"
            >
              Night Audit Certificate &amp; Business Date Ledger
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Night Audit Ledger"
            className="p-2 rounded-lg text-indigo-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* SuperAdmin Multi-Property Scope Selector */}
        {isSuperAdmin && (
          <div className="bg-slate-900 px-6 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-300">
              <Building2 className="w-4 h-4 text-indigo-300 shrink-0" />
              <span className="font-semibold text-white">Portfolio Property Scope</span>
              <span className="text-slate-400 hidden sm:inline">
                · Midnight rollover executes automatically across all {units.length} registered units
              </span>
            </div>
            <label className="flex items-center gap-2">
              <span className="sr-only">Select Hotel Property</span>
              <select
                aria-label="Select Hotel Property"
                value={selectedUnitCode}
                onChange={(e) => {
                  setSelectedUnitCode(e.target.value);
                  setActionFeedback(null);
                  setShowManualSealControls(false);
                }}
                className="text-xs font-semibold px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 cursor-pointer"
              >
                {units.map((u) => (
                  <option key={u.code} value={u.code} className="bg-slate-900 text-white">
                    {u.name} ({u.code}){u.city ? ` · ${u.city}` : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {/* Business Date Controls & Live Auto-Audit Schedule Bar */}
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Calendar className="w-4 h-4 text-slate-600 shrink-0" />
            <label htmlFor="night-audit-date-input" className="text-xs font-semibold text-slate-700">
              Inspect Date:
            </label>
            <input
              id="night-audit-date-input"
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setActionFeedback(null);
                setShowManualSealControls(false);
              }}
              className="text-xs font-mono tabular-nums font-semibold px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(yesterdayOfBusinessDate);
                  setActionFeedback(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  selectedDate === yesterdayOfBusinessDate
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(unitBusinessDate);
                  setActionFeedback(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  isInspectingActiveDay
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Active Day
              </button>
            </div>
          </div>

          {/* Clean Unboxed Semantic Status + Live Midnight Countdown */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {isFrozen ? (
              <span
                className="inline-flex items-center gap-1.5 font-semibold text-emerald-700"
                data-testid="night-audit-status-label"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{getExecutionModeLabel(existingAudit?.executionMode)}</span>
              </span>
            ) : isInspectingFutureDay ? (
              <span
                className="inline-flex items-center gap-1.5 font-semibold text-slate-600"
                data-testid="night-audit-status-label"
              >
                <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Scheduled Future Date</span>
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 font-semibold text-indigo-900"
                data-testid="night-audit-status-label"
              >
                <Clock className="w-4 h-4 text-indigo-700 shrink-0" />
                <span>Auto-Close Active · Next Midnight in</span>
                <span
                  className="font-mono tabular-nums font-bold text-indigo-950"
                  data-testid="midnight-countdown"
                >
                  {midnightCountdown}
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-sm text-slate-700 bg-white">
          {snapshotLoading && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-medium">
              Loading property ledger snapshot for {selectedUnitCode}...
            </div>
          )}

          {/* Action Feedback Banner */}
          {actionFeedback && (
            <div
              className={`p-3.5 rounded-xl text-xs flex items-center gap-2 border font-medium ${
                actionFeedback.success
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {actionFeedback.success ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              )}
              <span>{actionFeedback.message}</span>
            </div>
          )}

          {/* Active Business Day Autonomous Schedule Summary (No Operational Quarantine) */}
          {!isFrozen && !isInspectingFutureDay && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <span className="text-xs font-semibold text-indigo-950 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-indigo-700 shrink-0" />
                  <span>Autonomous Midnight Night Audit Active</span>
                </span>
                <div className="text-xs text-slate-600 flex items-center gap-1.5 font-mono tabular-nums">
                  <span>{unitBusinessDate}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-semibold text-indigo-900">{nextAutoRolloverDate}</span>
                  <span className="text-slate-400">at 00:00</span>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                At <strong className="font-mono text-slate-900">00:00</strong> local Midnight (or automatically on the first morning session if closed overnight), VenuQ reconciles all 5 settlement modes, seals <strong className="font-mono text-slate-900">{selectedDate}</strong> into an immutable Audit Certificate, flags any confirmed functions still missing a Final GST Tax Invoice for Finance review, and opens <strong className="font-mono text-slate-900">{nextAutoRolloverDate}</strong> cleanly without blocking morning shift operations.
              </p>
            </div>
          )}

          {/* Auto-Sealed / Sealed Audit Execution Certificate */}
          {existingAudit && (
            <div
              className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
              data-testid="audit-certificate-panel"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="text-xs font-bold text-slate-900">
                    Audit Execution Certificate
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs font-semibold text-emerald-700">
                    {getExecutionModeLabel(existingAudit.executionMode)}
                  </span>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  Sealed {new Date(existingAudit.auditedAt).toLocaleString('en-IN')}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <span className="text-slate-500 block">Executed By</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {existingAudit.auditedByName}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Total Sealed Intake</span>
                  <span className="font-bold text-emerald-700 font-mono tabular-nums mt-0.5 block">
                    ₹{existingAudit.totalCollections.toLocaleString('en-IN')}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Day Activity</span>
                  <span className="font-semibold text-slate-900 font-mono tabular-nums mt-0.5 block">
                    {existingAudit.eventsCount} Events · {existingAudit.receiptsCount} Receipts
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Next Business Date</span>
                  <span className="font-semibold text-indigo-900 font-mono tabular-nums mt-0.5 block">
                    {existingAudit.generatedNextBusinessDate || addCalendarDays(existingAudit.date, 1)}
                  </span>
                </div>
              </div>

              {existingAudit.totalCollections === 0 &&
                existingAudit.receiptsCount === 0 &&
                displayedPendingInvoices.length === 0 && (
                  <div className="pt-2 border-t border-slate-200 text-xs text-emerald-700 font-medium flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Zero-collection day confirmed (₹0 intake) — Auto-sealed cleanly with zero pending GST invoice flags.
                    </span>
                  </div>
                )}

              {existingAudit.notes && (
                <div className="pt-2 border-t border-slate-200 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Audit Notes: </span>
                  {existingAudit.notes}
                </div>
              )}
            </div>
          )}

          {/* Flagged Pending GST Invoices Review Panel (Morning Finance Review) */}
          {displayedPendingInvoices.length > 0 && (
            <div
              className="bg-amber-50/70 border border-amber-300 rounded-xl p-4 space-y-3"
              data-testid="flagged-pending-invoices-panel"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-200">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <FileWarning className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Pending GST Invoices Flagged for Finance Review ({displayedPendingInvoices.length})
                  </span>
                </div>
                <span className="text-xs text-amber-800 font-medium">
                  {isFrozen
                    ? 'Non-blocking Midnight Flag · Settle from Bookings'
                    : 'Will be flagged automatically at 00:00 Midnight close'}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-amber-200 text-amber-900">
                      <th className="py-1.5 pr-3 font-semibold">Ref #</th>
                      <th className="py-1.5 pr-3 font-semibold">Host Name</th>
                      <th className="py-1.5 pr-3 font-semibold">Banquet Hall</th>
                      <th className="py-1.5 text-right font-semibold">Billed Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-amber-200/70">
                    {displayedPendingInvoices.map((item) => (
                      <tr key={item.enquiryId} className="text-slate-800">
                        <td className="py-2 pr-3 font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          #{item.refNo}
                        </td>
                        <td className="py-2 pr-3 font-medium">{item.guestName}</td>
                        <td className="py-2 pr-3 text-slate-600">{item.hallName}</td>
                        <td className="py-2 text-right font-mono tabular-nums font-bold text-amber-900 whitespace-nowrap">
                          ₹{item.estimatedTotal.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5-Mode Day Cashier Collection Summary */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-indigo-700" />
                <span>Day Cashier Collection Breakdown</span>
                <span className="text-slate-400" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-slate-600">{selectedDate}</span>
              </h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {displayReceiptsCount} Receipts · {displayEventsCount} Functions
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-xs text-slate-500 font-medium block">Physical Cash</span>
                <span className="text-base font-bold text-slate-900 font-mono tabular-nums mt-1 block">
                  ₹{displayCashTotal.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-xs text-slate-500 font-medium block">UPI / QR</span>
                <span className="text-base font-bold text-slate-900 font-mono tabular-nums mt-1 block">
                  ₹{displayUpiTotal.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-xs text-slate-500 font-medium block">Card POS</span>
                <span className="text-base font-bold text-slate-900 font-mono tabular-nums mt-1 block">
                  ₹{displayCardTotal.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-xs text-slate-500 font-medium block">Bank / NEFT</span>
                <span className="text-base font-bold text-slate-900 font-mono tabular-nums mt-1 block">
                  ₹{displayBankTotal.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-xs text-slate-500 font-medium block">BTC / Other</span>
                <span className="text-base font-bold text-slate-900 font-mono tabular-nums mt-1 block">
                  ₹{displayBtcTotal.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {/* Total Intake Summary Row */}
            <div className="mt-3 px-4 py-3 bg-indigo-50/70 border border-indigo-200 rounded-xl flex items-center justify-between gap-3">
              <div className="text-xs">
                <span className="font-bold text-indigo-950 block">Total Daily Shift &amp; Advance Intake</span>
                <span className="text-indigo-800">
                  Reconciled across Cash, UPI/QR, Card, NEFT/RTGS, and BTC settlement ledgers
                </span>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xl font-bold font-mono tabular-nums text-indigo-950">
                  ₹{displayTotalCollections.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>

          {/* Itemized Receipts */}
          <div>
            <h4 className="text-xs font-bold text-slate-800 mb-2">
              Itemized Receipts ({dayReceipts.length})
            </h4>
            {dayReceipts.length === 0 ? (
              <div className="p-4 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-500">
                No payment receipts recorded on {selectedDate}.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white max-h-44 overflow-y-auto">
                {dayReceipts.map((r) => (
                  <div
                    key={r.id}
                    className="px-3.5 py-2.5 text-xs flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-mono tabular-nums font-bold text-slate-900">
                        {r.receiptNo}
                      </span>
                      <span className="text-slate-400 mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-700">
                        Ref #{r.enquiryRefNo}
                      </span>
                      <span className="text-slate-400 mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-600">{r.guestName}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-slate-500">{r.settlementMode}</span>
                      <span className="font-bold font-mono tabular-nums text-emerald-700">
                        ₹{r.amount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Optional Early Manual Seal Disclosure (Authorized Admin/SuperAdmin Only) */}
          {!isFrozen && !isInspectingFutureDay && isAuthorized && showManualSealControls && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="manual-night-audit-notes"
                  className="text-xs font-bold text-slate-800"
                >
                  Early Manual Seal Verification Remarks
                </label>
                <button
                  type="button"
                  onClick={() => setShowManualSealControls(false)}
                  className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <textarea
                id="manual-night-audit-notes"
                rows={2}
                value={auditNotes}
                onChange={(e) => setAuditNotes(e.target.value)}
                placeholder="Optional note confirming cash counter balance and digital receipts prior to Midnight"
                className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleExecuteEarlyManualSeal}
                  className="px-4 py-2 bg-indigo-900 hover:bg-indigo-950 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Confirm Early Seal ({selectedDate})</span>
                </button>
              </div>
            </div>
          )}

          {/* Clickable Sealed Night Audit History */}
          <div>
            <h4 className="text-xs font-bold text-slate-800 mb-2 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-indigo-700" />
              <span>
                Sealed Night Audit History ({sortedAuditHistory.length}{' '}
                {sortedAuditHistory.length === 1 ? 'Date' : 'Dates'} Closed)
              </span>
            </h4>
            {sortedAuditHistory.length === 0 ? (
              <div className="p-4 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-500">
                No prior dates sealed yet for {targetUnit.code}. Today&apos;s ledger ({unitBusinessDate}) will seal automatically at 00:00 Midnight.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white max-h-44 overflow-y-auto">
                {sortedAuditHistory.map((rec) => {
                  const flaggedCount = rec.pendingInvoiceCount || 0;
                  const isSelectedRow = rec.date === selectedDate;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => {
                        setSelectedDate(rec.date);
                        setActionFeedback(null);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left text-xs flex flex-wrap items-center justify-between gap-2 hover:bg-indigo-50/60 transition-colors cursor-pointer ${
                        isSelectedRow ? 'bg-indigo-50/80' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="font-mono tabular-nums font-bold text-slate-900">
                          {rec.date}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-600 font-medium">
                          {getExecutionModeShortLabel(rec.executionMode)}
                        </span>
                        {flaggedCount > 0 && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-amber-700 font-semibold">
                              {flaggedCount} Pending GST Flagged
                            </span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-3 font-mono tabular-nums">
                        <span className="text-slate-500">
                          {rec.eventsCount} Events · {rec.receiptsCount} Rcpts
                        </span>
                        <span className="font-bold text-emerald-700">
                          ₹{rec.totalCollections.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600">
            <span>Unit {targetUnit.code}</span>
            <span className="mx-1.5 text-slate-400" aria-hidden="true">
              ·
            </span>
            <span>Auto-Audit runs daily at 00:00 Midnight</span>
          </div>

          <div className="flex items-center gap-2">
            {!isFrozen && !isInspectingFutureDay && isAuthorized && !showManualSealControls && (
              <button
                type="button"
                onClick={() => setShowManualSealControls(true)}
                className="px-3.5 py-2 border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-900 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Seal Date Early
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-indigo-950 hover:bg-indigo-900 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
