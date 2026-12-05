import React, { useState, useMemo } from 'react';
import { useBEMS } from '../context/BEMSContext';
import { Enquiry } from '../types';
import {
  FileText,
  Calendar,
  Download,
  Filter,
  CheckCircle2,
  Clock,
  Building2,
  Users,
  TrendingUp,
  FileSpreadsheet,
  Layers,
  ChevronRight,
  Info,
  CalendarDays,
} from 'lucide-react';
import { formatINR, formatIndianNumber, formatDisplayDate } from '../utils/formatters';
import { downloadMultiSheetSpreadsheet } from '../utils/spreadsheetExport';
import { canViewConfidentialData, REDACTED_TEXT } from '../utils/rbacPolicy';

interface ReportsWorkspaceProps {
  onSelectEnquiry: (enquiry: Enquiry) => void;
  onBackToDashboard?: () => void;
}

export const ReportsWorkspace: React.FC<ReportsWorkspaceProps> = ({
  onSelectEnquiry,
}) => {
  const { enquiries, activeUnitCode, activeUnit, venues, auditLogs, currentUser } = useBEMS();
  const canSeeFinancials = canViewConfidentialData(currentUser);

  // Period filter for Past Revenue: monthly, quarterly, yearly, all
  const [periodType, setPeriodType] = useState<'monthly' | 'quarterly' | 'yearly' | 'all'>('monthly');
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth() + 1); // 1-12
  const [selectedQuarter, setSelectedQuarter] = useState<number>(Math.ceil((new Date().getMonth() + 1) / 3));
  const [activeReportTab, setActiveReportTab] = useState<'pastRevenue' | 'departmentAck' | 'hallUtilization'>(
    () => (canSeeFinancials ? 'pastRevenue' : 'departmentAck')
  );
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  React.useEffect(() => {
    if (!canSeeFinancials && activeReportTab === 'pastRevenue') {
      setActiveReportTab('departmentAck');
    }
  }, [canSeeFinancials, activeReportTab]);

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Helper to test if booking is completed/realized
  const isCompletedEvent = (e: Enquiry) => {
    if (e.status === 'Cancelled' || e.finalStatus === 'Cancelled') return false;
    if (
      e.status === 'Function Completed' ||
      e.status === 'Function Completed and Gift Sent' ||
      e.finalStatus === 'Completed' ||
      e.finalStatus === 'Archived'
    ) {
      return true;
    }
    // Also consider events whose date is in the past and are confirmed/settled
    if (e.eventDate && e.eventDate < todayStr) {
      if (
        e.status === 'Confirmed' ||
        e.status === 'Balance Paid' ||
        e.status === 'Advance Paid (EXCLUSIVE LOCK)' ||
        e.finalStatus === 'Confirmed' ||
        e.finalStatus === 'Exclusive Lock' ||
        (e.invoices && e.invoices.length > 0)
      ) {
        return true;
      }
    }
    return false;
  };

  const allCompletedBookings = useMemo(() => {
    return enquiries.filter(isCompletedEvent);
  }, [enquiries, todayStr]);

  // Filter completed bookings according to selected period
  const filteredCompletedBookings = useMemo(() => {
    if (periodType === 'all') return allCompletedBookings;

    return allCompletedBookings.filter(e => {
      if (!e.eventDate) return false;
      const [yStr, mStr] = e.eventDate.split('-');
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10);

      if (y !== selectedYear) return false;

      if (periodType === 'yearly') return true;

      if (periodType === 'monthly') {
        return m === selectedMonth;
      }

      if (periodType === 'quarterly') {
        const q = Math.ceil(m / 3);
        return q === selectedQuarter;
      }

      return true;
    });
  }, [allCompletedBookings, periodType, selectedYear, selectedMonth, selectedQuarter]);

  const pastRevenueTotal = useMemo(() => {
    return filteredCompletedBookings.reduce((sum, e) => {
      const val = e.finalBillValue || e.quotedBaseRate || 0;
      return sum + val;
    }, 0);
  }, [filteredCompletedBookings]);

  const pastPaxTotal = useMemo(() => {
    return filteredCompletedBookings.reduce((sum, e) => sum + (e.gPax || e.expPax || 0), 0);
  }, [filteredCompletedBookings]);

  const lifetimeCompletedTotal = useMemo(() => {
    return allCompletedBookings.reduce((sum, e) => sum + (e.finalBillValue || e.quotedBaseRate || 0), 0);
  }, [allCompletedBookings]);

  const publishedFPs = useMemo(() => enquiries.filter(e => e.isFpPublished || e.fpReleased), [enquiries]);


  // Hall Utilization Summary
  const hallUtilization = useMemo(() => {
    const summary: Record<string, { name: string; count: number; totalVal: number; totalPax: number }> = {};
    (venues || []).forEach(h => {
      summary[h.id] = { name: h.name, count: 0, totalVal: 0, totalPax: 0 };
    });

    enquiries.forEach(e => {
      if (e.status === 'Cancelled' || e.finalStatus === 'Cancelled') return false;
      const targetHallId = e.hallId;
      if (summary[targetHallId]) {
        summary[targetHallId].count++;
        summary[targetHallId].totalVal += e.finalBillValue || e.quotedBaseRate || 0;
        summary[targetHallId].totalPax += e.gPax || e.expPax || 0;
      }
    });

    return Object.values(summary);
  }, [enquiries, venues]);

  // Export current report as CSV
  const handleExportCSV = () => {
    setExportNotice(null);
    const rows = filteredCompletedBookings.map(e => ({
      'Ref No': e.refNo,
      'Event Date': e.eventDate,
      'Guest Name': e.guestName,
      'Company': e.companyName || '-',
      'Hall': e.hallName,
      'Session': e.session,
      'Guaranteed Pax': e.gPax,
      'Expected Pax': e.expPax,
      'Revenue (INR)': canSeeFinancials ? (e.finalBillValue || e.quotedBaseRate || 0) : REDACTED_TEXT,
      'Status': e.status,
    }));

    if (rows.length === 0) {
      setExportNotice('No completed records available for CSV export in the selected period.');
      setTimeout(() => setExportNotice(null), 4000);
      return;
    }

    const headers = Object.keys(rows[0]).join(',');
    const csvContent = [
      headers,
      ...rows.map(r => Object.values(r).map(val => `"${String(val).replace(/"/g, '""')}"`).join(',')),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `VenuQ_PastRevenue_${activeUnitCode}_${selectedYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in duration-150">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-sky-200/80 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="w-6 h-6 text-teal-700" />
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Reports &amp; Banquet Business Intelligence
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Relocated historical ledger lookups, past revenue calendars, FP revision summaries &amp; exports
          </p>
        </div>

        {canSeeFinancials && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleExportCSV}
              className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-900 font-semibold text-xs border border-teal-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-teal-700" />
              <span>Export CSV</span>
            </button>

            <button
              onClick={() =>
                downloadMultiSheetSpreadsheet(
                  enquiries,
                  auditLogs,
                  venues,
                  `VenuQ_${activeUnitCode}_Master_Workbook_${new Date().toISOString().split('T')[0]}.xlsx`,
                  canSeeFinancials,
                  activeUnit.name
                )
              }
              className="px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-bold text-xs border border-emerald-300 flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
              title="Download full multi-sheet banquet master spreadsheet (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Export Master Workbook (.xlsx)</span>
            </button>
          </div>
        )}
      </div>

      {exportNotice && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-xs font-semibold text-amber-900 flex items-center gap-2">
          <Info className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{exportNotice}</span>
        </div>
      )}

      {/* Report View Tabs */}
      <div className="flex items-center gap-2 p-1 bg-sky-100/70 rounded-2xl border border-sky-200 w-fit text-xs">
        {canSeeFinancials && (
          <button
            onClick={() => setActiveReportTab('pastRevenue')}
            className={`px-4 py-2 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeReportTab === 'pastRevenue'
                ? 'bg-gradient-to-r from-teal-600 to-cyan-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-teal-900 hover:bg-white/60'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>Revenue History (Past Functions)</span>
          </button>
        )}

        <button
          onClick={() => setActiveReportTab('departmentAck')}
          className={`px-4 py-2 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-2 ${
            activeReportTab === 'departmentAck'
              ? 'bg-gradient-to-r from-teal-600 to-cyan-600 text-white shadow-sm'
              : 'text-slate-600 hover:text-teal-900 hover:bg-white/60'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Published FP Register</span>
        </button>

        <button
          onClick={() => setActiveReportTab('hallUtilization')}
          className={`px-4 py-2 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-2 ${
            activeReportTab === 'hallUtilization'
              ? 'bg-gradient-to-r from-teal-600 to-cyan-600 text-white shadow-sm'
              : 'text-slate-600 hover:text-teal-900 hover:bg-white/60'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Hall Utilization</span>
        </button>
      </div>

      {/* TAB 1: REVENUE HISTORY (RELOCATED FROM DASHBOARD DECK) */}
      {canSeeFinancials && activeReportTab === 'pastRevenue' && (
        <div className="space-y-6">
          {/* Controls Bar: Period Selector */}
          <div className="bg-white border border-sky-200 rounded-3xl p-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                Historical Period Filtering
              </span>
              <p className="text-xs text-slate-500">
                Inspect realized revenues and finalized banquet accounts by month, quarter, or year
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Period Type Pills */}
              <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-semibold">
                {(['monthly', 'quarterly', 'yearly', 'all'] as const).map(pt => (
                  <button
                    key={pt}
                    onClick={() => setPeriodType(pt)}
                    className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                      periodType === pt
                        ? 'bg-white text-teal-900 shadow-xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {pt === 'monthly' ? 'Month' : pt === 'quarterly' ? 'Quarter' : pt === 'yearly' ? 'Year' : 'All Lifetime'}
                  </button>
                ))}
              </div>

              {/* Year Dropdown */}
              {periodType !== 'all' && (
                <select
                  value={selectedYear}
                  onChange={e => setSelectedYear(parseInt(e.target.value, 10))}
                  className="px-3 py-1.5 bg-white border border-sky-200 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-teal-500"
                >
                  {[2024, 2025, 2026, 2027].map(y => (
                    <option key={y} value={y}>Year {y}</option>
                  ))}
                </select>
              )}

              {/* Month Dropdown */}
              {periodType === 'monthly' && (
                <select
                  value={selectedMonth}
                  onChange={e => setSelectedMonth(parseInt(e.target.value, 10))}
                  className="px-3 py-1.5 bg-white border border-sky-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-teal-500"
                >
                  {monthNames.map((m, idx) => (
                    <option key={idx + 1} value={idx + 1}>{m}</option>
                  ))}
                </select>
              )}

              {/* Quarter Selector */}
              {periodType === 'quarterly' && (
                <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-semibold">
                  {[1, 2, 3, 4].map(q => (
                    <button
                      key={q}
                      onClick={() => setSelectedQuarter(q)}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        selectedQuarter === q
                          ? 'bg-teal-600 text-white font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Q{q}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Metric Summary Strips */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="p-4 bg-white border border-sky-200 rounded-2xl shadow-xs">
              <span className="text-[10px] uppercase font-mono text-slate-400 block">Period Realized Revenue</span>
              <div className="text-xl sm:text-2xl font-extrabold text-teal-800 font-mono tracking-tight mt-1">
                {formatINR(pastRevenueTotal)}
              </div>
              <span className="text-[11px] text-teal-700 font-medium mt-1 block">
                {periodType === 'monthly' ? `${monthNames[selectedMonth - 1]} ${selectedYear}` : periodType === 'quarterly' ? `Q${selectedQuarter} ${selectedYear}` : periodType === 'yearly' ? `Year ${selectedYear}` : 'All Completed'}
              </span>
            </div>

            <div className="p-4 bg-white border border-sky-200 rounded-2xl shadow-xs">
              <span className="text-[10px] uppercase font-mono text-slate-400 block">Functions Hosted</span>
              <div className="text-xl sm:text-2xl font-extrabold text-slate-900 font-mono tracking-tight mt-1">
                {filteredCompletedBookings.length} Events
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">Successfully settled</span>
            </div>

            <div className="p-4 bg-white border border-sky-200 rounded-2xl shadow-xs">
              <span className="text-[10px] uppercase font-mono text-slate-400 block">Guests Catered</span>
              <div className="text-xl sm:text-2xl font-extrabold text-slate-900 font-mono tracking-tight mt-1">
                {formatIndianNumber(pastPaxTotal)} Pax
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">Guaranteed / Billed Pax</span>
            </div>

            <div className="p-4 bg-white border border-sky-200 rounded-2xl shadow-xs">
              <span className="text-[10px] uppercase font-mono text-slate-400 block">Average Function Value</span>
              <div className="text-xl sm:text-2xl font-extrabold text-slate-900 font-mono tracking-tight mt-1">
                {formatINR(filteredCompletedBookings.length > 0 ? Math.round(pastRevenueTotal / filteredCompletedBookings.length) : 0)}
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">Per hosted banquet</span>
            </div>
          </div>

          {/* Bookings Table */}
          <div className="bg-white border border-sky-200 rounded-3xl overflow-hidden shadow-xs">
            <div className="p-4 bg-sky-50/60 border-b border-sky-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Completed Banquet Accounts ({filteredCompletedBookings.length})
              </span>
              <span className="text-[11px] text-slate-500 font-mono">
                Lifetime Realized: <strong className="text-teal-800">{formatINR(lifetimeCompletedTotal)}</strong> across {allCompletedBookings.length} functions
              </span>
            </div>

            {filteredCompletedBookings.length === 0 ? (
              <div className="p-12 text-center text-slate-500 text-xs">
                No past completed functions found in this selected timeframe. Try selecting a different month/year or "All Lifetime".
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-sky-100/50 text-slate-600 font-bold uppercase text-[10px] border-b border-sky-200 font-mono">
                    <tr>
                      <th className="py-2.5 px-4">Ref #</th>
                      <th className="py-2.5 px-4">Date &amp; Slot</th>
                      <th className="py-2.5 px-4">Guest / Company</th>
                      <th className="py-2.5 px-4">Venue Hall</th>
                      <th className="py-2.5 px-4 text-right">Pax</th>
                      <th className="py-2.5 px-4 text-right">Settled Amount</th>
                      <th className="py-2.5 px-4 text-center">Status</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100">
                    {filteredCompletedBookings.map(e => (
                      <tr key={e.id} className="hover:bg-sky-50/50 transition-colors">
                        <td className="py-2.5 px-4 font-mono font-bold text-teal-800">
                          #{e.refNo}
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="font-medium text-slate-800 block">{formatDisplayDate(e.eventDate)}</span>
                          <span className="text-[10px] text-slate-400 font-mono">{e.session}</span>
                        </td>
                        <td className="py-2.5 px-4">
                          <strong className="text-slate-800 block truncate max-w-[160px]">{e.guestName}</strong>
                          {e.companyName && (
                            <span className="text-[10px] text-slate-500 truncate block max-w-[160px]">{e.companyName}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-700">
                          {e.hallName}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-600">
                          {e.gPax} Pax
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-teal-900">
                          {formatINR(e.finalBillValue || e.quotedBaseRate || 0)}
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Settled
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            onClick={() => onSelectEnquiry(e)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-teal-700 hover:text-white hover:bg-teal-600 border border-teal-300 transition-colors cursor-pointer"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {activeReportTab === 'departmentAck' && (
        <div className="bg-white border border-sky-200 rounded-2xl p-5 space-y-3">
          <h3 className="font-bold text-teal-900">Published FP Register · {publishedFPs.length}</h3>
          {publishedFPs.map(e => <div key={e.id} className="border-b border-slate-100 py-2 text-sm">
            <strong>#{e.refNo} · {e.hallName}</strong> · {e.eventDate} · Revision {e.fpDetails?.revisionNumber || e.beoDetails?.revisionNumber || 1}
            <div className="text-slate-500">{e.lastRevisionAt || e.fpPublishedAt || ''} · {e.lastRevisionBy || e.fpPublishedBy || ''}</div>
            {e.revisionSummary && <div>{e.revisionSummary}</div>}
          </div>)}
        </div>
      )}

      {/* TAB 3: HALL UTILIZATION */}
      {activeReportTab === 'hallUtilization' && (
        <div className="space-y-4">
          <div className="bg-white border border-sky-200 rounded-3xl overflow-hidden shadow-xs">
            <div className="p-4 bg-sky-50/60 border-b border-sky-200">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Venue Hall Performance &amp; Revenue Generation
              </span>
            </div>

            <div className="divide-y divide-sky-100">
              {hallUtilization.map((hall, idx) => (
                <div key={idx} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-sky-50/40 transition-colors">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{hall.name}</h4>
                    <span className="text-xs text-slate-500">{hall.count} Total Bookings Assigned</span>
                  </div>

                  <div className="flex items-center gap-6">
                    <div>
                      <span className="text-[10px] uppercase font-mono text-slate-400 block">Total Revenue</span>
                      <span className={`text-sm font-bold font-mono tabular-nums ${canSeeFinancials ? 'text-teal-800' : 'text-rose-700'}`}>
                        {canSeeFinancials ? formatINR(hall.totalVal) : REDACTED_TEXT}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase font-mono text-slate-400 block">Total Pax</span>
                      <span className="text-sm font-bold text-slate-700 font-mono">{formatIndianNumber(hall.totalPax)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
