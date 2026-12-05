import React, { useMemo } from 'react';
import { useBEMS } from '../context/BEMSContext';
import { Enquiry } from '../types';
import { STATUS_CONFIG } from './HallAvailabilityMatrix';
import {
  formatINR,
  formatDisplayDate,
} from '../utils/formatters';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  Sparkles,
  History,
} from 'lucide-react';
import { getUnitMuhurthamInfo } from '../data/muhurthamData';
import {
  canViewConfidentialData,
  getFPAckSummary,
  isManagerLevelUser,
  REDACTED_TEXT,
} from '../utils/rbacPolicy';
import { evaluateBookingSLA } from '../utils/slaEngine';

interface HallAvailabilityMonthViewProps {
  currentMonth: number; // 1 - 12
  currentYear: number;
  onMonthChange: (month: number, year: number) => void;
  selectedDate: string; // YYYY-MM-DD
  onSelectDateAndSwitchToDay: (dateStr: string) => void;
  onOpenPastDateAuditLog: (dateStr: string) => void;
  onSelectEnquiry: (enquiry: Enquiry) => void;
  hallFilter: string;
  setHallFilter: (hallId: string) => void;
  statusFilter: string;
  setStatusFilter: (status: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  highlightedDate?: string | null;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const HallAvailabilityMonthView: React.FC<HallAvailabilityMonthViewProps> = ({
  currentMonth,
  currentYear,
  onMonthChange,
  selectedDate,
  onSelectDateAndSwitchToDay,
  onOpenPastDateAuditLog,
  onSelectEnquiry,
  hallFilter,
  setHallFilter,
  statusFilter,
  setStatusFilter,
  searchQuery,
  setSearchQuery,
  highlightedDate,
}) => {
  const { enquiries, muhurthamDates, currentUser, slaClockNow } = useBEMS();
  const canSeeConfidential = canViewConfidentialData(currentUser);
  const isManager = isManagerLevelUser(currentUser);

  // Today Date string
  const todayStr = useMemo(() => {
    const today = new Date();
    return `${today.getFullYear()}-${(today.getMonth() + 1).toString().padStart(2, '0')}-${today.getDate().toString().padStart(2, '0')}`;
  }, []);

  // Available Years for Dropdown (Current - 1 to Current + 3)
  const availableYears = useMemo(() => {
    const currentY = new Date().getFullYear();
    return [currentY - 1, currentY, currentY + 1, currentY + 2];
  }, []);

  // Shift month by offset
  const handleShiftMonth = (offset: number) => {
    let newM = currentMonth + offset;
    let newY = currentYear;
    if (newM > 12) {
      newM = 1;
      newY += 1;
    } else if (newM < 1) {
      newM = 12;
      newY -= 1;
    }
    onMonthChange(newM, newY);
  };

  // Build Calendar Days Grid (Sundays through Saturdays)
  const calendarCells = useMemo(() => {
    // First day of month: 0 (Sun) to 6 (Sat)
    const firstDayIndex = new Date(currentYear, currentMonth - 1, 1).getDay();
    const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
    const daysInPrevMonth = new Date(currentYear, currentMonth - 1, 0).getDate();

    interface CalendarDayCell {
      dateStr: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      isSelected: boolean;
    }

    const cells: CalendarDayCell[] = [];

    // Leading days from previous month
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      let prevM = currentMonth - 1;
      let prevY = currentYear;
      if (prevM < 1) {
        prevM = 12;
        prevY -= 1;
      }
      const dStr = `${prevY}-${prevM.toString().padStart(2, '0')}-${dayNum.toString().padStart(2, '0')}`;
      cells.push({
        dateStr: dStr,
        dayNumber: dayNum,
        isCurrentMonth: false,
        isToday: dStr === todayStr,
        isSelected: dStr === selectedDate,
      });
    }

    // Days in current month
    for (let d = 1; d <= daysInMonth; d++) {
      const dStr = `${currentYear}-${currentMonth.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
      cells.push({
        dateStr: dStr,
        dayNumber: d,
        isCurrentMonth: true,
        isToday: dStr === todayStr,
        isSelected: dStr === selectedDate,
      });
    }

    // Trailing days from next month to complete 35 or 42 grid cells
    const remainingSlots = (7 - (cells.length % 7)) % 7;
    // ensure at least 35 cells for consistent height
    const totalNeeded = cells.length + remainingSlots < 35 ? remainingSlots + 7 : remainingSlots;
    for (let d = 1; d <= totalNeeded; d++) {
      let nextM = currentMonth + 1;
      let nextY = currentYear;
      if (nextM > 12) {
        nextM = 1;
        nextY += 1;
      }
      const dStr = `${nextY}-${nextM.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
      cells.push({
        dateStr: dStr,
        dayNumber: d,
        isCurrentMonth: false,
        isToday: dStr === todayStr,
        isSelected: dStr === selectedDate,
      });
    }

    return cells;
  }, [currentYear, currentMonth, todayStr, selectedDate]);

  // Index enquiries by date for fast O(1) lookup
  const enquiriesByDate = useMemo(() => {
    const map = new Map<string, Enquiry[]>();
    enquiries.forEach(e => {
      if (e.status === 'Cancelled') return;

      const extraHalls = (e.hallBookings || []).slice(1);

      // Hall filter (matches primary, stacked halls, composite secondary halls, or additional meal sessions)
      if (
        hallFilter !== 'ALL' &&
        e.hallId !== hallFilter &&
        !e.secondaryHalls?.some(sh => sh.hallId === hallFilter) &&
        !e.additionalSessions?.some(ms => ms.hallId === hallFilter) &&
        !extraHalls.some(
          hb =>
            hb.hallId === hallFilter ||
            hb.secondaryHalls?.some(sh => sh.hallId === hallFilter) ||
            hb.additionalSessions?.some(ms => ms.hallId === hallFilter)
        )
      ) {
        return;
      }

      // Status filter
      if (statusFilter !== 'ALL') {
        const matchesStatus =
          e.status === statusFilter ||
          (statusFilter === 'Confirmed' &&
            (e.status === 'Balance Paid' ||
              e.status === 'Advance Paid (EXCLUSIVE LOCK)' ||
              e.finalStatus === 'Confirmed' ||
              e.finalStatus === 'Exclusive Lock'));
        if (!matchesStatus) return;
      }

      // Search query across all primary, stacked halls, composite & meal session fields
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matches =
          e.guestName.toLowerCase().includes(q) ||
          e.companyName.toLowerCase().includes(q) ||
          e.refNo.toLowerCase().includes(q) ||
          e.hallName.toLowerCase().includes(q) ||
          e.eventType.toLowerCase().includes(q) ||
          (e.salesPerson && e.salesPerson.toLowerCase().includes(q)) ||
          (canSeeConfidential && e.contactPhone && e.contactPhone.toLowerCase().includes(q)) ||
          (e.status && e.status.toLowerCase().includes(q)) ||
          (e.notes && e.notes.toLowerCase().includes(q)) ||
          e.secondaryHalls?.some(sh => sh.hallName.toLowerCase().includes(q)) ||
          e.additionalSessions?.some(
            ms => ms.hallName.toLowerCase().includes(q) || ms.sessionName.toLowerCase().includes(q)
          ) ||
          extraHalls.some(
            hb =>
              hb.hallName.toLowerCase().includes(q) ||
              hb.secondaryHalls?.some(sh => sh.hallName.toLowerCase().includes(q)) ||
              hb.additionalSessions?.some(
                ms => ms.hallName.toLowerCase().includes(q) || ms.sessionName.toLowerCase().includes(q)
              )
          );
        if (!matches) return;
      }

      const targetDates = new Set<string>();
      if (
        hallFilter === 'ALL' ||
        e.hallId === hallFilter ||
        e.secondaryHalls?.some(sh => sh.hallId === hallFilter)
      ) {
        targetDates.add(e.eventDate);
      }
      e.additionalSessions?.forEach(ms => {
        if (hallFilter === 'ALL' || ms.hallId === hallFilter) {
          targetDates.add(ms.eventDate || e.eventDate);
        }
      });
      extraHalls.forEach(hb => {
        const hbDate = hb.eventDate || e.eventDate;
        if (
          hallFilter === 'ALL' ||
          hb.hallId === hallFilter ||
          hb.secondaryHalls?.some(sh => sh.hallId === hallFilter)
        ) {
          targetDates.add(hbDate);
        }
        hb.additionalSessions?.forEach(ms => {
          if (hallFilter === 'ALL' || ms.hallId === hallFilter) {
            targetDates.add(ms.eventDate || hbDate);
          }
        });
      });

      targetDates.forEach(dateKey => {
        const existing = map.get(dateKey) || [];
        existing.push(e);
        map.set(dateKey, existing);
      });
    });
    return map;
  }, [enquiries, hallFilter, statusFilter, searchQuery, canSeeConfidential]);

  // Live instantaneous search results triggered on single character typing
  const matchingSearchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    return enquiries
      .filter(e => {
        if (e.status === 'Cancelled') return false;
        const extraHalls = (e.hallBookings || []).slice(1);
        return (
          e.guestName.toLowerCase().includes(q) ||
          e.companyName.toLowerCase().includes(q) ||
          e.refNo.toLowerCase().includes(q) ||
          e.hallName.toLowerCase().includes(q) ||
          e.eventType.toLowerCase().includes(q) ||
          (e.salesPerson && e.salesPerson.toLowerCase().includes(q)) ||
          (canSeeConfidential && e.contactPhone && e.contactPhone.toLowerCase().includes(q)) ||
          (e.status && e.status.toLowerCase().includes(q)) ||
          (e.notes && e.notes.toLowerCase().includes(q)) ||
          e.secondaryHalls?.some(sh => sh.hallName.toLowerCase().includes(q)) ||
          e.additionalSessions?.some(
            ms => ms.hallName.toLowerCase().includes(q) || ms.sessionName.toLowerCase().includes(q)
          ) ||
          extraHalls.some(
            hb =>
              hb.hallName.toLowerCase().includes(q) ||
              hb.secondaryHalls?.some(sh => sh.hallName.toLowerCase().includes(q)) ||
              hb.additionalSessions?.some(
                ms => ms.hallName.toLowerCase().includes(q) || ms.sessionName.toLowerCase().includes(q)
              )
          )
        );
      })
      .slice(0, 8);
  }, [enquiries, searchQuery, canSeeConfidential]);

  return (
    <div id="hall-availability-month-view" className="flex-1 min-h-0 flex flex-col gap-1.5">
      {/* Month Navigation & Search Bar (Single Unified Row) */}
      <div className="px-2.5 py-1.5 bg-white border border-sky-200 rounded-xl shadow-xs shrink-0 relative z-20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          {/* Steppers on either side: Prev, November - 2026, Next */}
          <div className="flex items-center gap-1.5 bg-sky-50/70 p-0.5 rounded-xl border border-sky-200 shrink-0">
            <button
              type="button"
              onClick={() => handleShiftMonth(-1)}
              className="px-2.5 py-0.5 text-slate-700 hover:text-slate-900 hover:bg-white rounded-lg transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer shadow-2xs"
              title="Previous Month"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>

            <div className="flex items-center gap-1.5 px-2.5 py-0.5 bg-white rounded-lg border border-sky-200 shadow-2xs font-bold text-xs sm:text-sm text-slate-900">
              <Calendar className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              <select
                value={currentMonth}
                onChange={e => onMonthChange(Number(e.target.value), currentYear)}
                className="bg-transparent font-bold text-xs sm:text-sm text-slate-900 focus:outline-none cursor-pointer"
                title="Select Month"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
              <span className="text-slate-400 font-normal">-</span>
              <select
                value={currentYear}
                onChange={e => onMonthChange(currentMonth, Number(e.target.value))}
                className="bg-transparent font-bold text-xs sm:text-sm text-slate-900 focus:outline-none cursor-pointer"
                title="Select Year"
              >
                {availableYears.map(y => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => handleShiftMonth(1)}
              className="px-2.5 py-0.5 text-slate-700 hover:text-slate-900 hover:bg-white rounded-lg transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer shadow-2xs"
              title="Next Month"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Operational Search Bar reduced by ~25% to fit same row, with live results underneath */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder="Search bookings..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="bg-white border border-sky-200 rounded-xl pl-8 pr-7 py-1 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 shadow-2xs w-44 sm:w-48 md:w-56"
              title="Type to search bookings by guest name, company, ref number, hall, or event"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Live Instant Search Results Dropdown Underneath Search Bar */}
            {searchQuery.trim().length >= 1 && (
              <div className="absolute right-0 top-full mt-1.5 w-72 sm:w-88 bg-white border border-sky-200 rounded-2xl shadow-2xl p-2 z-50 animate-fadeIn text-xs max-h-80 overflow-y-auto">
                <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between border-b border-sky-100 pb-1 mb-1">
                  <span>Matching Bookings ({matchingSearchResults.length})</span>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer text-[10px]"
                  >
                    Clear
                  </button>
                </div>
                {matchingSearchResults.length === 0 ? (
                  <div className="p-3 text-center text-slate-500 text-xs">
                    No bookings found matching "{searchQuery}"
                  </div>
                ) : (
                  <div className="space-y-1">
                    {matchingSearchResults.map(enq => (
                      <button
                        key={enq.id}
                        type="button"
                        onClick={() => {
                          const [y, m] = enq.eventDate.split('-').map(Number);
                          if (y && m && (y !== currentYear || m !== currentMonth)) {
                            onMonthChange(m, y);
                          }
                          onSelectEnquiry(enq);
                        }}
                        className="w-full text-left p-2 rounded-xl hover:bg-sky-50 border border-transparent hover:border-sky-200 transition-colors flex items-center justify-between gap-2 cursor-pointer group"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900 group-hover:text-teal-700 truncate">
                              {enq.guestName}
                            </span>
                            <span className="text-[9px] font-mono text-slate-500 bg-slate-100 px-1 py-0.2 rounded shrink-0">
                              #{enq.refNo}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 truncate flex items-center gap-1.5 mt-0.5">
                            <span className="text-teal-700 font-medium">{enq.hallName}</span>
                            <span>•</span>
                            <span>{enq.eventType}</span>
                            <span>•</span>
                            <span className="font-mono text-slate-700">{formatDisplayDate(enq.eventDate)}</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold bg-teal-50 text-teal-800 border border-teal-200 block">
                            {enq.status}
                          </span>
                          <span className={`text-[10px] font-bold font-mono mt-0.5 block ${canSeeConfidential ? 'text-slate-700' : 'text-rose-700'}`}>
                            {canSeeConfidential
                              ? formatINR(enq.grandTotal || enq.totalAmount || enq.finalBillValue || 0)
                              : REDACTED_TEXT}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Calendar Grid Container (Single Static Sheet) */}
      <div className="flex-1 min-h-0 flex flex-col bg-white border border-sky-200 rounded-xl shadow-xs overflow-hidden">
        {/* Weekday Headers — Distinct Weekend Styling for Sun & Sat */}
        <div className="grid grid-cols-7 divide-x divide-sky-200/70 border-b border-sky-200 bg-sky-50/80 text-center text-[11px] font-bold tracking-wider shrink-0">
          {WEEKDAY_NAMES.map((wd, i) => {
            const isWeekendHeader = i === 0 || i === 6;
            return (
              <div
                key={wd}
                className={`py-1 ${
                  isWeekendHeader
                    ? 'bg-rose-100/85 text-rose-800 font-extrabold'
                    : 'text-slate-700'
                }`}
              >
                {wd}
              </div>
            );
          })}
        </div>

        {/* 35 or 42 Day Grid Cells — Dynamic Equal-Height Rows Fitting Viewport */}
        <div className="flex-1 min-h-0 grid grid-cols-7 auto-rows-fr divide-x divide-y divide-sky-100 bg-slate-50/30">
          {calendarCells.map((cell, idx) => {
            const isWeekend = idx % 7 === 0 || idx % 7 === 6;
            const dayEvents = enquiriesByDate.get(cell.dateStr) || [];
            const hasEvents = dayEvents.length > 0;
            const muhurtham = getUnitMuhurthamInfo(cell.dateStr, muhurthamDates);

            const hasLocked = dayEvents.some(
              e => e.status === 'Advance Paid (EXCLUSIVE LOCK)' || e.finalStatus === 'Exclusive Lock'
            );
            const hasConfirmed = dayEvents.some(
              e =>
                e.status === 'Confirmed' ||
                e.status === 'Balance Paid' ||
                e.finalStatus === 'Confirmed' ||
                e.finalStatus === 'Completed'
            );

            const isRedirectHighlighted = highlightedDate === cell.dateStr;
            const isPastDate = cell.dateStr < todayStr;

            return (
              <div
                key={cell.dateStr}
                onClick={() => {
                  if (isPastDate) {
                    onOpenPastDateAuditLog(cell.dateStr);
                  }
                }}
                onDoubleClick={() => {
                  if (isPastDate) {
                    onOpenPastDateAuditLog(cell.dateStr);
                  } else {
                    onSelectDateAndSwitchToDay(cell.dateStr);
                  }
                }}
                className={`min-h-0 p-1 sm:px-1.5 sm:py-1 flex flex-col justify-between transition-all cursor-pointer group relative overflow-hidden ${
                  isPastDate
                    ? 'hover:bg-slate-100/90'
                    : 'hover:bg-teal-50/60 hover:shadow-inner'
                } ${
                  isRedirectHighlighted
                    ? 'ring-2 ring-inset ring-emerald-500 animate-pulse bg-emerald-100/70 shadow-lg z-20'
                    : !cell.isCurrentMonth
                    ? isWeekend
                      ? 'bg-rose-50/35 text-rose-300'
                      : 'bg-slate-50/70 text-slate-400'
                    : cell.isToday
                    ? 'bg-teal-50/40 ring-1 ring-inset ring-teal-400'
                    : isPastDate
                    ? 'bg-slate-50/85 text-slate-600'
                    : isWeekend && muhurtham
                    ? 'bg-rose-50/75 ring-1 ring-inset ring-amber-400/80 text-slate-800'
                    : isWeekend
                    ? 'bg-rose-50/70 text-slate-800'
                    : muhurtham
                    ? 'bg-amber-50/30 ring-1 ring-inset ring-amber-300/70'
                    : 'bg-white text-slate-800'
                } ${cell.isSelected && !isRedirectHighlighted ? 'ring-2 ring-inset ring-teal-500 z-10' : ''}`}
                title={
                  isPastDate
                    ? `${formatDisplayDate(cell.dateStr)} • Past Date (Read-Only) — Click to view Historical Audit Log`
                    : `${formatDisplayDate(cell.dateStr)}${isWeekend ? ' • Weekend' : ''}${muhurtham ? ` • Auspicious Subha Muhurtham (${muhurtham.tamilMonth}, ${muhurtham.nakshatra})` : ''} - Double-click to open Day view`
                }
              >
                {/* Cell Header: Day Number & Count Badge */}
                <div className="flex items-center justify-between mb-0.5 shrink-0">
                  <div className="flex items-center gap-1">
                    <div className="relative inline-flex items-center justify-center">
                      {isRedirectHighlighted && (
                        <svg className="absolute -inset-1 w-6 h-6 -rotate-90 pointer-events-none" viewBox="0 0 32 32">
                          <circle
                            cx="16"
                            cy="16"
                            r="13"
                            stroke="#10b981"
                            strokeWidth="2.5"
                            fill="none"
                            strokeDasharray="81.68"
                            style={{
                              animation: 'calendarProgressRing 2000ms ease-out forwards',
                            }}
                          />
                        </svg>
                      )}
                      <span
                        className={`text-[11px] font-bold font-mono inline-flex items-center justify-center w-[18px] h-[18px] rounded-full transition-transform group-hover:scale-105 ${
                          isRedirectHighlighted
                            ? 'bg-emerald-600 text-white shadow-md'
                            : cell.isToday
                            ? 'bg-teal-600 text-white shadow-2xs'
                            : cell.isCurrentMonth
                            ? isWeekend
                              ? 'text-rose-700 font-extrabold group-hover:text-teal-700'
                              : 'text-slate-800 group-hover:text-teal-700'
                            : isWeekend
                            ? 'text-rose-300'
                            : 'text-slate-400'
                        }`}
                      >
                        {cell.dayNumber}
                      </span>
                    </div>

                    {isRedirectHighlighted && (
                      <span className="text-[8px] font-extrabold uppercase tracking-wider text-emerald-950 bg-emerald-300 px-1 py-0.2 rounded shadow-2xs flex items-center gap-0.5 animate-pulse">
                        <span className="w-1 h-1 rounded-full bg-emerald-800 animate-ping" />
                        <span>Target</span>
                      </span>
                    )}
                    {cell.isToday && !isRedirectHighlighted && (
                      <span className="text-[8px] font-bold uppercase tracking-wider text-teal-700 bg-teal-100/70 px-1 py-0.2 rounded hidden sm:inline">
                        Today
                      </span>
                    )}
                    {muhurtham && (
                      <span
                        className="text-[8px] font-bold text-amber-800 bg-amber-100/90 border border-amber-300 px-1 py-0.2 rounded flex items-center gap-0.5 shadow-2xs"
                        title={`Auspicious Subha Muhurtham: ${muhurtham.tamilMonth} • ${muhurtham.nakshatra} (${muhurtham.auspiciousTiming})\nDemand Level: ${muhurtham.peakYieldLevel}`}
                      >
                        <Sparkles className="w-2 h-2 text-amber-600 shrink-0" />
                        <span className="hidden xl:inline">Muhurtham</span>
                      </span>
                    )}
                  </div>

                  {/* Booking count chip */}
                  {hasEvents ? (
                    <span
                      className={`text-[9px] font-mono font-bold px-1.5 py-0.2 rounded-full border ${
                        hasLocked
                          ? 'bg-purple-50 text-purple-700 border-purple-200'
                          : hasConfirmed
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {dayEvents.length} {dayEvents.length === 1 ? 'Ev' : 'Evs'}
                    </span>
                  ) : isPastDate ? (
                    <span className="text-[9px] text-slate-400 font-mono group-hover:text-slate-700 transition-colors">
                      Audit
                    </span>
                  ) : (
                    <span className="text-[9px] text-slate-300 font-mono group-hover:text-teal-600 transition-colors">
                      Free
                    </span>
                  )}
                </div>

                {/* Event Summary List for this Day (Compact single static sheet style) */}
                <div className="flex-1 min-h-0 space-y-0.5 overflow-hidden">
                  {dayEvents.slice(0, 2).map(ev => {
                    const isLock =
                      ev.status === 'Advance Paid (EXCLUSIVE LOCK)' || ev.finalStatus === 'Exclusive Lock';
                    const isConf =
                      ev.status === 'Confirmed' ||
                      ev.status === 'Balance Paid' ||
                      ev.finalStatus === 'Confirmed' ||
                      ev.finalStatus === 'Completed';
                    const ackSummary = getFPAckSummary(ev);
                    const slaSnap = isManager ? evaluateBookingSLA(ev, slaClockNow) : null;
                    const managerSlaTag = !slaSnap || slaSnap.isCompleted || slaSnap.isCancelled
                      ? ''
                      : !slaSnap.isWithin72Hours
                      ? slaSnap.compactBadgeLabel
                      : slaSnap.isUnpublishedEscalated
                      ? '24h ESC'
                      : slaSnap.activeTriggeredCheckpoints[0]?.shortTag || slaSnap.compactBadgeLabel;

                    return (
                      <div
                        key={ev.id}
                        onClick={e => {
                          e.stopPropagation();
                          onSelectEnquiry(ev);
                        }}
                        className={`px-1 py-0.2 rounded text-[9px] truncate border font-medium flex items-center justify-between gap-1 shadow-2xs hover:brightness-95 transition-all ${
                          ackSummary.isPublished ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : isLock
                            ? 'bg-purple-50 border-purple-200 text-purple-900'
                            : isConf
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-sky-50 border-sky-200 text-slate-800'
                        }`}
                        title={`${ev.hallName} • ${ev.session}\n${ev.guestName} (${ev.eventType})\nStatus: ${ev.status}${slaSnap && !slaSnap.isCompleted && !slaSnap.isCancelled ? `\nCountdown: ${slaSnap.countdownLabel}` : ''}${ackSummary.isPublished ? `\nFP Published` : ''}\nPax: ${ev.gPax || ev.expPax}`}
                      >
                        <div className="flex items-center gap-1 truncate">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              ackSummary.isPublished ? 'bg-emerald-600'
                                : isLock
                                ? 'bg-purple-600'
                                : isConf
                                ? 'bg-emerald-600'
                                : 'bg-amber-500'
                            }`}
                          />
                          <strong className="truncate font-semibold">{ev.hallName}</strong>
                          <span className="text-slate-500 truncate hidden sm:inline text-[8px]">
                            • {ev.guestName.split(' ')[0]}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0 font-mono tabular-nums">
                          {isManager && managerSlaTag && (
                            <span
                              className={`px-1 py-0.2 rounded text-[7px] font-bold text-white ${
                                slaSnap?.isUnpublishedEscalated
                                  ? 'bg-rose-700'
                                  : slaSnap?.isWithin72Hours
                                  ? 'bg-amber-600'
                                  : 'bg-slate-700'
                              }`}
                            >
                              {managerSlaTag}
                            </span>
                          )}
                          {ackSummary.isPublished && !managerSlaTag && (
                            <span className="text-[7px] font-bold text-slate-600">
                              FP
                            </span>
                          )}
                          <span className="text-[8px] text-slate-500">
                            {ev.gPax || ev.expPax}p
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {/* If more than 2 events */}
                  {dayEvents.length > 2 && (
                    <div className="text-[8px] font-semibold text-teal-700 bg-teal-50 px-1 py-0.2 rounded border border-teal-200/60 text-center">
                      +{dayEvents.length - 2} more
                    </div>
                  )}

                  {/* Empty state subtle hint */}
                  {!hasEvents && cell.isCurrentMonth && (
                    <div className="h-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      {isPastDate ? (
                        <span className="text-[8px] text-slate-600 font-semibold flex items-center gap-0.5">
                          <History className="w-2.5 h-2.5" />
                          <span>Audit Log</span>
                        </span>
                      ) : (
                        <span className="text-[8px] text-teal-600 font-medium flex items-center gap-0.5">
                          <span>Open Day</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <style>{`
        @keyframes calendarProgressRing {
          0% {
            stroke-dashoffset: 81.68;
            opacity: 0.4;
          }
          100% {
            stroke-dashoffset: 0;
            opacity: 1;
          }
        }
      `}</style>
    </div>
  );
};
