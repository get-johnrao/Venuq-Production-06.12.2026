import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useBEMS } from '../context/BEMSContext';
import { Enquiry, VenueHall, PipelineStage, SecondaryHallBooking, AdditionalMealSession } from '../types';
import { PIPELINE_STAGES } from '../data/initialData';
import {
  formatDisplayDate,
  formatReadableDate,
  addDaysToDate,
  parseSessionTimeSlot,
  minutesToTimeString,
  formatIndianNumber,
  formatINR,
} from '../utils/formatters';
import {
  Calendar,
  Building2,
  Lock,
  Clock,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Plus,
  Info,
  Search,
  CheckCircle2,
  Filter,
  Layers,
  Sparkles,
  Utensils,
  FileText,
  Eye,
  Award,
  Gift,
  AlertTriangle,
  Users,
  Maximize2,
  SlidersHorizontal,
  X,
  ExternalLink,
  FileSpreadsheet,
  HelpCircle,
  Code2,
  Copy,
  Check,
  Download,
  BookOpen,
  Flame,
  History,
  Link2,
} from 'lucide-react';
import { HallAvailabilityMonthView } from './HallAvailabilityMonthView';
import { getUnitMuhurthamInfo, isUnitMuhurthamDate } from '../data/muhurthamData';
import {
  canViewConfidentialData,
  getFPAckSummary,
  isManagerLevelUser,
  REDACTED_TEXT,
} from '../utils/rbacPolicy';
import {
  isSuperAdminUser,
  isStrictViewOnlyShiftPlanner,
  isTier3DailyOperator,
} from '../utils/lifecycleGovernance';
import { evaluateBookingSLA } from '../utils/slaEngine';
import {
  TURNAROUND_BUFFER_MINUTES,
  formatMinutesHHMM,
  getLinkedPartitionRelations,
  isBookingConfirmedTier,
  resolveSecondarySession,
} from '../utils/conflictEngine';
import { useToast } from '../context/ToastContext';

interface HallAvailabilityMatrixProps {
  onSelectSlot: (hallId: string, date: string, session: string) => void;
  onSelectEnquiry: (enquiry: Enquiry) => void;
  onOpenBEO?: (enquiry: Enquiry) => void;
  onOpenPastDateAuditLog?: (date: string) => void;
  highlightedDate?: string | null;
  forcedDayTimelineDate?: { date: string; nonce: number } | null;
}

// 24 Whole-Hour Slots from 00:00 to 24:00 (Fluid layout fitting single static page)
const TOTAL_HOURS = 24;

// Helper to calculate ISO week number (pure UTC to avoid positive-offset timezone shift)
const getWeekNumber = (dateStr: string): number => {
  const d = new Date(dateStr + 'T00:00:00Z');
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
};

// Status Color & Style Configurations
export const STATUS_CONFIG: Record<
  string,
  {
    label: string;
    shortLabel: string;
    bgClass: string;
    borderClass: string;
    textClass: string;
    badgeBg: string;
    badgeText: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  'Portfolio Created': {
    label: 'Portfolio Created',
    shortLabel: 'Portfolio',
    bgClass: 'bg-sky-600 hover:bg-sky-700',
    borderClass: 'border-sky-300',
    textClass: 'text-white',
    badgeBg: 'bg-sky-50',
    badgeText: 'text-sky-700 border-sky-200',
    icon: Sparkles,
  },
  'Quote Shared': {
    label: 'Quote Shared',
    shortLabel: 'Quote Shared',
    bgClass: 'bg-blue-600 hover:bg-blue-700',
    borderClass: 'border-blue-300',
    textClass: 'text-white',
    badgeBg: 'bg-blue-50',
    badgeText: 'text-blue-700 border-blue-200',
    icon: FileText,
  },
  'Negotiation': {
    label: 'Negotiation',
    shortLabel: 'Negotiation',
    bgClass: 'bg-amber-500 hover:bg-amber-600',
    borderClass: 'border-amber-300',
    textClass: 'text-slate-900 font-bold',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-800 border-amber-200',
    icon: Clock,
  },
  'Confirmed': {
    label: 'Confirmed',
    shortLabel: 'Confirmed',
    bgClass: 'bg-emerald-600 hover:bg-emerald-700',
    borderClass: 'border-emerald-300',
    textClass: 'text-white',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-700 border-emerald-200',
    icon: CheckCircle2,
  },
  'Postponed': {
    label: 'Postponed',
    shortLabel: 'Postponed',
    bgClass: 'bg-slate-500 hover:bg-slate-600',
    borderClass: 'border-slate-300',
    textClass: 'text-white',
    badgeBg: 'bg-slate-100',
    badgeText: 'text-slate-700 border-slate-200',
    icon: AlertTriangle,
  },
  'Cancelled': {
    label: 'Cancelled',
    shortLabel: 'Cancelled',
    bgClass: 'bg-rose-600 hover:bg-rose-700',
    borderClass: 'border-rose-300',
    textClass: 'text-white',
    badgeBg: 'bg-rose-50',
    badgeText: 'text-rose-700 border-rose-200',
    icon: X,
  },

  // Legacy mappings for backwards compatibility
  'Advance Paid (EXCLUSIVE LOCK)': {
    label: 'Confirmed (Advance Paid)',
    shortLabel: 'Confirmed',
    bgClass: 'bg-emerald-600 hover:bg-emerald-700',
    borderClass: 'border-emerald-300',
    textClass: 'text-white',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-700 border-emerald-200',
    icon: Lock,
  },
  'Balance Paid': {
    label: 'Confirmed (Balance Paid)',
    shortLabel: 'Confirmed',
    bgClass: 'bg-emerald-600 hover:bg-emerald-700',
    borderClass: 'border-emerald-300',
    textClass: 'text-white',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-700 border-emerald-200',
    icon: CheckCircle2,
  },
  'Food Trial': {
    label: 'Food Trial',
    shortLabel: 'Food Trial',
    bgClass: 'bg-teal-600 hover:bg-teal-700',
    borderClass: 'border-teal-300',
    textClass: 'text-white',
    badgeBg: 'bg-teal-50',
    badgeText: 'text-teal-700 border-teal-200',
    icon: Utensils,
  },
  'Negotiation (Tentative)': {
    label: 'Negotiation',
    shortLabel: 'Negotiation',
    bgClass: 'bg-amber-500 hover:bg-amber-600',
    borderClass: 'border-amber-300',
    textClass: 'text-slate-900 font-bold',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-800 border-amber-200',
    icon: Clock,
  },
  'Expression of Interest (Tentative)': {
    label: 'Quote Shared',
    shortLabel: 'Quote Shared',
    bgClass: 'bg-blue-600 hover:bg-blue-700',
    borderClass: 'border-blue-300',
    textClass: 'text-white',
    badgeBg: 'bg-blue-50',
    badgeText: 'text-blue-700 border-blue-200',
    icon: Sparkles,
  },
  'Venue Walkthrough Completed (Tentative)': {
    label: 'Quote Shared',
    shortLabel: 'Quote Shared',
    bgClass: 'bg-blue-600 hover:bg-blue-700',
    borderClass: 'border-blue-300',
    textClass: 'text-white',
    badgeBg: 'bg-blue-50',
    badgeText: 'text-blue-700 border-blue-200',
    icon: Eye,
  },
  'Initial Discussion - Quote Sharing (Tentative)': {
    label: 'Quote Shared',
    shortLabel: 'Quote Shared',
    bgClass: 'bg-blue-600 hover:bg-blue-700',
    borderClass: 'border-blue-300',
    textClass: 'text-white',
    badgeBg: 'bg-blue-50',
    badgeText: 'text-blue-700 border-blue-200',
    icon: FileText,
  },
  'Function Completed': {
    label: 'Function Completed',
    shortLabel: 'Completed',
    bgClass: 'bg-indigo-600 hover:bg-indigo-700',
    borderClass: 'border-indigo-300',
    textClass: 'text-white',
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-700 border-indigo-200',
    icon: Award,
  },
  'Function Completed and Gift Sent': {
    label: 'Function Completed & Gift Sent',
    shortLabel: 'Completed & Gifted',
    bgClass: 'bg-cyan-600 hover:bg-cyan-700',
    borderClass: 'border-cyan-300',
    textClass: 'text-white',
    badgeBg: 'bg-cyan-50',
    badgeText: 'text-cyan-700 border-cyan-200',
    icon: Gift,
  },
};

const DEFAULT_STATUS_STYLE = {
  label: 'Tentative Booking',
  shortLabel: 'Tentative',
  bgClass: 'bg-amber-600 hover:bg-amber-700',
  borderClass: 'border-amber-300',
  textClass: 'text-white',
  badgeBg: 'bg-amber-50',
  badgeText: 'text-amber-800 border-amber-200',
  icon: Clock,
};

export const HallAvailabilityMatrix: React.FC<HallAvailabilityMatrixProps> = ({
  onSelectSlot,
  onSelectEnquiry,
  onOpenBEO,
  onOpenPastDateAuditLog,
  highlightedDate,
  forcedDayTimelineDate,
}) => {
  const {
    venues,
    enquiries,
    currentUser,
    activeBusinessDate,
    isDateFrozen,
    sessionSlotsConfig,
    muhurthamDates,
    slaClockNow,
    checkConflicts,
  } = useBEMS();
  const { showToast } = useToast();
  const isStrictViewOnly = isStrictViewOnlyShiftPlanner(currentUser);
  const canCreateDailyBookings = isSuperAdminUser(currentUser) || isTier3DailyOperator(currentUser);
  const canSeeConfidential = canViewConfidentialData(currentUser) && !isStrictViewOnly;
  const isManager = isManagerLevelUser(currentUser);

  const nonOpStart = Math.max(0, Math.min(23, Number(sessionSlotsConfig?.nonOperationalStartHour ?? 1)));
  const nonOpEnd = Math.max(0, Math.min(24, Number(sessionSlotsConfig?.nonOperationalEndHour ?? 3)));
  const hasNonOpWindow = nonOpEnd > nonOpStart;
  const isHourClosed = (hour: number) => hasNonOpWindow && hour >= nonOpStart && hour < nonOpEnd;
  const nonOpLabel = `${nonOpStart.toString().padStart(2, '0')}:00-${nonOpEnd.toString().padStart(2, '0')}:00`;
  const defaultBookSlot = sessionSlotsConfig?.defaultSessionSlot || '09:00-18:00';

  // 1. Availability View Mode: default is 'month' calendar. Day view opens on double-click
  const [availabilityViewMode, setAvailabilityViewMode] = useState<'day' | 'month'>('month');

  // Single Day View Date State
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    if (highlightedDate) return highlightedDate;
    if (activeBusinessDate) return activeBusinessDate;
    const today = new Date();
    return `${today.getFullYear()}-${(today.getMonth() + 1).toString().padStart(2, '0')}-${today.getDate().toString().padStart(2, '0')}`;
  });
  const prevBusinessDateRef = React.useRef<string>(activeBusinessDate);

  // Auto-advance Day Matrix if Midnight rollover advances activeBusinessDate while viewing closing day
  useEffect(() => {
    if (
      activeBusinessDate &&
      prevBusinessDateRef.current &&
      activeBusinessDate !== prevBusinessDateRef.current
    ) {
      if (selectedDate === prevBusinessDateRef.current) {
        setSelectedDate(activeBusinessDate);
      }
      prevBusinessDateRef.current = activeBusinessDate;
    }
  }, [activeBusinessDate, selectedDate]);

  // When highlightedDate is provided from Dashboard redirect, ensure month view is active and date matches
  useEffect(() => {
    if (highlightedDate) {
      setAvailabilityViewMode('month');
      setSelectedDate(highlightedDate);
      const parts = highlightedDate.split('-');
      if (parts.length === 3) {
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10);
        if (!isNaN(y) && !isNaN(m)) {
          setMonthViewYear(y);
          setMonthViewMonth(m);
        }
      }
    }
  }, [highlightedDate]);

  // Allow switching directly to 24h Day Timeline in read-only mode from PastDateAuditLogModal
  useEffect(() => {
    if (forcedDayTimelineDate?.date) {
      setSelectedDate(forcedDayTimelineDate.date);
      setAvailabilityViewMode('day');
    }
  }, [forcedDayTimelineDate]);

  // Month-wise calendar state
  const [monthViewMonth, setMonthViewMonth] = useState<number>(() => {
    const parts = selectedDate.split('-');
    return parts.length === 3 ? parseInt(parts[1], 10) : new Date().getMonth() + 1;
  });
  const [monthViewYear, setMonthViewYear] = useState<number>(() => {
    const parts = selectedDate.split('-');
    return parts.length === 3 ? parseInt(parts[0], 10) : new Date().getFullYear();
  });

  // Synchronize month calendar when selectedDate changes
  useEffect(() => {
    const parts = selectedDate.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (!isNaN(y) && !isNaN(m)) {
        setMonthViewYear(y);
        setMonthViewMonth(m);
      }
    }
  }, [selectedDate]);

  // Escape key handler to return to Month view from Day view
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && availabilityViewMode === 'day') {
        setAvailabilityViewMode('month');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [availabilityViewMode]);

  const handleSelectDateAndSwitchToDay = (dateStr: string) => {
    setSelectedDate(dateStr);
    setAvailabilityViewMode('day');
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');

  // Selected date formatted metadata: Date, Week number, Day of week
  const selectedDateInfo = useMemo(() => {
    try {
      const d = new Date(selectedDate + 'T00:00:00');
      const dayOfWeek = d.toLocaleDateString('en-IN', { weekday: 'long' });
      const formattedDate = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
      const weekNum = getWeekNumber(selectedDate);
      return { dayOfWeek, formattedDate, weekNum };
    } catch {
      return { dayOfWeek: '', formattedDate: selectedDate, weekNum: 1 };
    }
  }, [selectedDate]);

  // Tooltip & Hover states
  const [hoveredBooking, setHoveredBooking] = useState<{
    booking: Enquiry;
    isSecondary?: boolean;
    secondaryInfo?: SecondaryHallBooking;
    isLinkedPartition?: boolean;
    linkedSourceHallName?: string;
    linkedRelationLabel?: string;
    startMinutes?: number;
    endMinutes?: number;
    turnaroundEndMinutes?: number;
    x: number;
    y: number;
  } | null>(null);

  // Drag-to-select range for creating new bookings in Day view timeline
  // Active Business Date string (auto-advances at 00:00 Midnight)
  const todayStr = useMemo(() => {
    if (activeBusinessDate) return activeBusinessDate;
    const today = new Date();
    return `${today.getFullYear()}-${(today.getMonth() + 1).toString().padStart(2, '0')}-${today.getDate().toString().padStart(2, '0')}`;
  }, [activeBusinessDate]);

  const [dragSelection, setDragSelection] = useState<{
    hallId: string;
    startHour: number;
    currentHour: number;
    isDragging: boolean;
  } | null>(null);

  useEffect(() => {
    if (!dragSelection?.isDragging) return;

    const handleGlobalMouseUp = () => {
      // Hard block: do not allow booking creation on past dates
      if (selectedDate < todayStr) {
        setDragSelection(null);
        return;
      }

      const minH = Math.min(dragSelection.startHour, dragSelection.currentHour);
      const maxH = Math.max(dragSelection.startHour, dragSelection.currentHour) + 1;
      const isSingleClick = dragSelection.startHour === dragSelection.currentHour;

      const endH = isSingleClick ? Math.min(minH + 4, 24) : Math.min(maxH, 24);
      const startStr = `${minH.toString().padStart(2, '0')}:00`;
      const endStr = `${endH.toString().padStart(2, '0')}:00`;
      const formattedSession = `${startStr}-${endStr}`;
      const hallId = dragSelection.hallId;

      setDragSelection(null);

      // Immediate double-booking & linked partition check before opening creation modal
      const dragConflict = checkConflicts(hallId, selectedDate, formattedSession, undefined, {
        status: 'Portfolio Created',
      });
      if (dragConflict.hasHardConflict) {
        showToast(
          dragConflict.primaryErrorMessage ||
            'Selected time window conflicts with an existing confirmed booking or linked divisible partition.',
          'error',
          6000
        );
        return;
      }
      if (dragConflict.shouldWaitlistTentative && dragConflict.tentativeAdvisories[0]) {
        showToast(
          `Tentative hold active (Ref #${dragConflict.tentativeAdvisories[0].blockingRefNo}) — new enquiry will be registered as Waitlisted Tentative.`,
          'warning',
          5000
        );
      }

      onSelectSlot(hallId, selectedDate, formattedSession);
    };

    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => {
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [dragSelection, selectedDate, todayStr, onSelectSlot, checkConflicts, showToast]);

  const timelineContainerRef = useRef<HTMLDivElement>(null);
  const datePickerRef = useRef<HTMLInputElement>(null);
  const lastWheelStepAtRef = useRef<number>(0);

  const isToday = selectedDate === todayStr;

  const handleOpenDatePicker = () => {
    const input = datePickerRef.current;
    if (!input) return;
    try {
      if (typeof (input as HTMLInputElement & { showPicker?: () => void }).showPicker === 'function') {
        (input as HTMLInputElement & { showPicker: () => void }).showPicker();
        return;
      }
    } catch {
      // Fallback for browsers where showPicker is restricted
    }
    input.focus();
    input.click();
  };

  const handleDateScrollerWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const now = Date.now();
    if (now - lastWheelStepAtRef.current < 160) return;
    if (Math.abs(e.deltaY) < 4 && Math.abs(e.deltaX) < 4) return;
    lastWheelStepAtRef.current = now;
    const primaryDelta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    handleShiftDay(primaryDelta > 0 ? 1 : -1);
  };

  // Active Venues (all active halls displayed without hallFilter restriction)
  const activeVenues = useMemo(() => {
    return venues.filter(v => {
      if (v.status !== 'Active') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesHall = v.name.toLowerCase().includes(q);
        // Check if any booking on this day in this hall matches (primary, stacked halls, secondary, or additional meal session)
        const matchesBooking = enquiries.some(e => {
          const extraHalls = (e.hallBookings || []).slice(1);
          const matchesPrimaryOrSec =
            (e.hallId === v.id || e.secondaryHalls?.some(sh => sh.hallId === v.id)) &&
            e.eventDate === selectedDate;
          const matchesMealSession = e.additionalSessions?.some(
            ms => ms.hallId === v.id && (ms.eventDate || e.eventDate) === selectedDate
          );
          const matchesStackedHall = extraHalls.some(
            hb =>
              ((hb.hallId === v.id || hb.secondaryHalls?.some(sh => sh.hallId === v.id)) &&
                (hb.eventDate || e.eventDate) === selectedDate) ||
              hb.additionalSessions?.some(
                ms => ms.hallId === v.id && (ms.eventDate || hb.eventDate || e.eventDate) === selectedDate
              )
          );
          return (
            (matchesPrimaryOrSec || matchesMealSession || matchesStackedHall) &&
            (e.guestName.toLowerCase().includes(q) ||
              e.companyName.toLowerCase().includes(q) ||
              e.refNo.toLowerCase().includes(q) ||
              e.eventType.toLowerCase().includes(q) ||
              extraHalls.some(hb => hb.hallName.toLowerCase().includes(q)) ||
              e.additionalSessions?.some(ms => ms.sessionName.toLowerCase().includes(q)))
          );
        });
        return matchesHall || matchesBooking;
      }
      return true;
    });
  }, [venues, searchQuery, enquiries, selectedDate]);

  // Bookings on the selected single day (Primary date OR any Stacked Hall OR any Multi-Day Additional Meal Session on selectedDate)
  const dayBookings = useMemo(() => {
    return enquiries.filter(e => {
      const extraHalls = (e.hallBookings || []).slice(1);
      const hasStackedOnDay = extraHalls.some(
        hb =>
          (hb.eventDate || e.eventDate) === selectedDate ||
          Boolean(hb.additionalSessions?.some(ms => (ms.eventDate || hb.eventDate || e.eventDate) === selectedDate))
      );
      return (
        (e.eventDate === selectedDate ||
          hasStackedOnDay ||
          Boolean(e.additionalSessions?.some(ms => (ms.eventDate || e.eventDate) === selectedDate))) &&
        e.status !== 'Cancelled' &&
        e.status !== 'Postponed' &&
        e.finalStatus !== 'Cancelled' &&
        e.finalStatus !== 'Postponed'
      );
    });
  }, [enquiries, selectedDate]);

  // Day Statistics Summary
  const dayStats = useMemo(() => {
    const totalBlockedHalls = new Set(
      dayBookings.flatMap(b => {
        const extraHalls = (b.hallBookings || []).slice(1);
        return [
          ...(b.eventDate === selectedDate ? [b.hallId, ...(b.secondaryHalls?.map(sh => sh.hallId) || [])] : []),
          ...(b.additionalSessions
            ?.filter(ms => (ms.eventDate || b.eventDate) === selectedDate)
            .map(ms => ms.hallId) || []),
          ...extraHalls.flatMap(hb => [
            ...((hb.eventDate || b.eventDate) === selectedDate
              ? [hb.hallId, ...(hb.secondaryHalls?.map(sh => sh.hallId) || [])]
              : []),
            ...(hb.additionalSessions
              ?.filter(ms => (ms.eventDate || hb.eventDate || b.eventDate) === selectedDate)
              .map(ms => ms.hallId) || []),
          ]),
        ];
      })
    ).size;
    const exclusiveCount = dayBookings.filter(
      b => b.status === 'Advance Paid (EXCLUSIVE LOCK)' || b.finalStatus === 'Exclusive Lock'
    ).length;
    const confirmedCount = dayBookings.filter(
      b => b.status === 'Confirmed' || b.status === 'Balance Paid' || b.finalStatus === 'Confirmed'
    ).length;
    const tentativeCount = Math.max(0, dayBookings.length - exclusiveCount - confirmedCount);

    return {
      totalBookings: dayBookings.length,
      totalBlockedHalls,
      exclusiveCount,
      confirmedCount,
      tentativeCount,
    };
  }, [dayBookings, selectedDate]);

  // Day Navigator Handlers
  const handleShiftDay = (delta: number) => {
    setSelectedDate(prev => addDaysToDate(prev, delta));
  };

  const handleJumpToToday = () => {
    setSelectedDate(todayStr);
  };

  // Scroll to Specific Hour - Single static page renders all 24 hours without horizontal scrolling
  const scrollToHour = (_hour: number) => {
    // All 24 hours are visible simultaneously on a single static page
  };

  // Generate 24 Whole-Hour Slots Array (00:00 to 23:00)
  const wholeHourSlots = useMemo(() => {
    const slots: { hour: number; startMinutes: number; timeStr: string }[] = [];
    for (let h = 0; h < TOTAL_HOURS; h++) {
      slots.push({
        hour: h,
        startMinutes: h * 60,
        timeStr: `${h.toString().padStart(2, '0')}:00`,
      });
    }
    return slots;
  }, []);

  // Compute Layout Lanes for a Hall's Bookings on this Day (Primary + Stacked Halls + Additional + Linked Partitions + 30m Turnaround)
  const getHallLanes = (hallId: string) => {
    type TimelineLaneItem = {
      id: string;
      enquiry: Enquiry;
      isSecondary: boolean;
      secondaryInfo?: SecondaryHallBooking;
      mealSessionInfo?: AdditionalMealSession;
      isLinkedPartition: boolean;
      linkedSourceHallName?: string;
      linkedRelationLabel?: string;
      startMinutes: number;
      endMinutes: number;
      turnaroundEndMinutes: number;
      durationMinutes: number;
      formattedSession: string;
    };

    const items: TimelineLaneItem[] = [];
    const seenEnquiryKeys = new Set<string>();

    // 1. Primary bookings directly on this hall (on primary eventDate)
    dayBookings
      .filter(e => e.eventDate === selectedDate && e.hallId === hallId)
      .forEach(e => {
        const { startMinutes, endMinutes, durationMinutes, formatted } = parseSessionTimeSlot(e.session);
        const safeEnd = Math.max(startMinutes + 30, endMinutes);
        seenEnquiryKeys.add(`${e.id}::direct`);
        items.push({
          id: `${e.id}-primary`,
          enquiry: e,
          isSecondary: false,
          secondaryInfo: undefined,
          isLinkedPartition: false,
          startMinutes,
          endMinutes: safeEnd,
          turnaroundEndMinutes: safeEnd + TURNAROUND_BUFFER_MINUTES,
          durationMinutes: Math.max(30, durationMinutes),
          formattedSession: formatted,
        });
      });

    // 2. Synchronized Additional Hall bookings on this hall (on primary eventDate)
    dayBookings
      .filter(e => e.eventDate === selectedDate && e.secondaryHalls?.some(sh => sh.hallId === hallId))
      .forEach(e => {
        const sh = e.secondaryHalls!.find(s => s.hallId === hallId)!;
        const secSession = resolveSecondarySession(sh, e.session);
        const { startMinutes, endMinutes, durationMinutes, formatted } = parseSessionTimeSlot(secSession);
        const safeEnd = Math.max(startMinutes + 30, endMinutes);
        seenEnquiryKeys.add(`${e.id}::direct`);
        items.push({
          id: `${e.id}-sec-${hallId}`,
          enquiry: e,
          isSecondary: true,
          secondaryInfo: sh,
          isLinkedPartition: false,
          startMinutes,
          endMinutes: safeEnd,
          turnaroundEndMinutes: safeEnd + TURNAROUND_BUFFER_MINUTES,
          durationMinutes: Math.max(30, durationMinutes),
          formattedSession: formatted,
        });
      });

    // 2b. Multi-Day Additional Meal Sessions served in this hall on selectedDate
    dayBookings.forEach(e => {
      (e.additionalSessions || [])
        .filter(ms => ms.hallId === hallId && (ms.eventDate || e.eventDate) === selectedDate)
        .forEach(ms => {
          const rawWindow = `${ms.startTime || '10:00'}-${ms.endTime || '12:00'}`;
          const { startMinutes, endMinutes, durationMinutes, formatted } = parseSessionTimeSlot(rawWindow);
          const safeEnd = Math.max(startMinutes + 30, endMinutes);
          seenEnquiryKeys.add(`${e.id}::direct`);
          items.push({
            id: `${e.id}-ms-${ms.id}`,
            enquiry: e,
            isSecondary: true,
            secondaryInfo: {
              hallId: ms.hallId,
              hallName: ms.hallName,
              purpose: `${ms.sessionName} (${ms.paxCount} Pax)` as any,
              allocatedPax: ms.paxCount,
              paxCount: ms.paxCount,
              session: rawWindow,
            },
            mealSessionInfo: ms,
            isLinkedPartition: false,
            startMinutes,
            endMinutes: safeEnd,
            turnaroundEndMinutes: safeEnd + TURNAROUND_BUFFER_MINUTES,
            durationMinutes: Math.max(30, durationMinutes),
            formattedSession: formatted,
          });
        });

      // 2c. Stacked Hall Cards (Hall #2+) and their nested auxiliary spaces & meal sessions
      (e.hallBookings || []).slice(1).forEach((hb, hbIdx) => {
        const hbDate = hb.eventDate || e.eventDate;
        const hbSession = hb.session || e.session;
        if (hbDate === selectedDate && hb.hallId === hallId) {
          const { startMinutes, endMinutes, durationMinutes, formatted } = parseSessionTimeSlot(hbSession);
          const safeEnd = Math.max(startMinutes + 30, endMinutes);
          seenEnquiryKeys.add(`${e.id}::direct`);
          items.push({
            id: `${e.id}-hb-${hb.id || hbIdx}`,
            enquiry: { ...e, gPax: hb.gPax || e.gPax, hallName: hb.hallName || e.hallName },
            isSecondary: true,
            secondaryInfo: {
              hallId: hb.hallId,
              hallName: hb.hallName,
              purpose: `Hall #${hbIdx + 2} (${hb.gPax || 0} Pax)` as any,
              allocatedPax: hb.gPax,
              paxCount: hb.gPax,
              session: hbSession,
            },
            isLinkedPartition: false,
            startMinutes,
            endMinutes: safeEnd,
            turnaroundEndMinutes: safeEnd + TURNAROUND_BUFFER_MINUTES,
            durationMinutes: Math.max(30, durationMinutes),
            formattedSession: formatted,
          });
        }
        if (hbDate === selectedDate) {
          (hb.secondaryHalls || [])
            .filter(sh => sh.hallId === hallId)
            .forEach(sh => {
              const secSession = resolveSecondarySession(sh, hbSession);
              const { startMinutes, endMinutes, durationMinutes, formatted } = parseSessionTimeSlot(secSession);
              const safeEnd = Math.max(startMinutes + 30, endMinutes);
              seenEnquiryKeys.add(`${e.id}::direct`);
              items.push({
                id: `${e.id}-hb-${hb.id || hbIdx}-sec-${sh.hallId}`,
                enquiry: e,
                isSecondary: true,
                secondaryInfo: sh,
                isLinkedPartition: false,
                startMinutes,
                endMinutes: safeEnd,
                turnaroundEndMinutes: safeEnd + TURNAROUND_BUFFER_MINUTES,
                durationMinutes: Math.max(30, durationMinutes),
                formattedSession: formatted,
              });
            });
        }
        (hb.additionalSessions || [])
          .filter(ms => ms.hallId === hallId && (ms.eventDate || hbDate) === selectedDate)
          .forEach(ms => {
            const rawWindow = `${ms.startTime || '10:00'}-${ms.endTime || '12:00'}`;
            const { startMinutes, endMinutes, durationMinutes, formatted } = parseSessionTimeSlot(rawWindow);
            const safeEnd = Math.max(startMinutes + 30, endMinutes);
            seenEnquiryKeys.add(`${e.id}::direct`);
            items.push({
              id: `${e.id}-hb-${hb.id || hbIdx}-ms-${ms.id}`,
              enquiry: e,
              isSecondary: true,
              secondaryInfo: {
                hallId: ms.hallId,
                hallName: ms.hallName,
                purpose: `${ms.sessionName} (${ms.paxCount} Pax)` as any,
                allocatedPax: ms.paxCount,
                paxCount: ms.paxCount,
                session: rawWindow,
              },
              mealSessionInfo: ms,
              isLinkedPartition: false,
              startMinutes,
              endMinutes: safeEnd,
              turnaroundEndMinutes: safeEnd + TURNAROUND_BUFFER_MINUTES,
              durationMinutes: Math.max(30, durationMinutes),
              formattedSession: formatted,
            });
          });
      });
    });

    // 3. Linked Divisible Partition Hall blocks (Parent <-> Child automatic synchronized blocking)
    const { parentHall, childHalls } = getLinkedPartitionRelations(hallId, venues);
    const linkedSources: Array<{ sourceHall: VenueHall; relationLabel: string }> = [];
    if (parentHall) {
      linkedSources.push({
        sourceHall: parentHall,
        relationLabel: `Combined Ballroom (${parentHall.name})`,
      });
    }
    childHalls.forEach(ch => {
      linkedSources.push({
        sourceHall: ch,
        relationLabel: `Linked Sub-Hall (${ch.name})`,
      });
    });

    linkedSources.forEach(({ sourceHall, relationLabel }) => {
      dayBookings.forEach(e => {
        if (seenEnquiryKeys.has(`${e.id}::direct`)) return;
        const extraHalls = (e.hallBookings || []).slice(1);
        const primaryMatches = e.eventDate === selectedDate && e.hallId === sourceHall.id;
        const secMatch =
          e.eventDate === selectedDate
            ? e.secondaryHalls?.find(sh => sh.hallId === sourceHall.id)
            : undefined;
        const mealMatch = (e.additionalSessions || []).find(
          ms => ms.hallId === sourceHall.id && (ms.eventDate || e.eventDate) === selectedDate
        );
        const stackedHallMatch = extraHalls.find(
          hb => (hb.eventDate || e.eventDate) === selectedDate && hb.hallId === sourceHall.id
        );
        const stackedSecMatch = extraHalls
          .filter(hb => (hb.eventDate || e.eventDate) === selectedDate)
          .map(hb => ({
            hb,
            sh: hb.secondaryHalls?.find(sh => sh.hallId === sourceHall.id),
          }))
          .find(pair => Boolean(pair.sh));
        const stackedMealMatch = extraHalls
          .flatMap(hb =>
            (hb.additionalSessions || []).map(ms => ({ hb, ms }))
          )
          .find(
            ({ hb, ms }) =>
              ms.hallId === sourceHall.id && (ms.eventDate || hb.eventDate || e.eventDate) === selectedDate
          );

        if (!primaryMatches && !secMatch && !mealMatch && !stackedHallMatch && !stackedSecMatch && !stackedMealMatch) {
          return;
        }

        const linkedKey = `${e.id}::linked::${sourceHall.id}`;
        if (seenEnquiryKeys.has(linkedKey)) return;
        seenEnquiryKeys.add(linkedKey);

        const rawSession = primaryMatches
          ? e.session
          : secMatch
          ? resolveSecondarySession(secMatch, e.session)
          : mealMatch
          ? `${mealMatch.startTime || '10:00'}-${mealMatch.endTime || '12:00'}`
          : stackedHallMatch
          ? stackedHallMatch.session || e.session
          : stackedSecMatch?.sh
          ? resolveSecondarySession(stackedSecMatch.sh, stackedSecMatch.hb.session || e.session)
          : `${stackedMealMatch!.ms.startTime || '10:00'}-${stackedMealMatch!.ms.endTime || '12:00'}`;
        const { startMinutes, endMinutes, durationMinutes, formatted } = parseSessionTimeSlot(rawSession);
        const safeEnd = Math.max(startMinutes + 30, endMinutes);
        items.push({
          id: `${e.id}-part-${hallId}-from-${sourceHall.id}`,
          enquiry: e,
          isSecondary: false,
          secondaryInfo: undefined,
          isLinkedPartition: true,
          linkedSourceHallName: sourceHall.name,
          linkedRelationLabel: relationLabel,
          startMinutes,
          endMinutes: safeEnd,
          turnaroundEndMinutes: safeEnd + TURNAROUND_BUFFER_MINUTES,
          durationMinutes: Math.max(30, durationMinutes),
          formattedSession: formatted,
        });
      });
    });

    const bookings = items.sort((a, b) => a.startMinutes - b.startMinutes);

    // Lane stacking uses exact Event footprint (0-minute turnaround gap: back-to-back bookings sit cleanly inline)
    const lanes: TimelineLaneItem[][] = [];

    bookings.forEach(item => {
      let placed = false;
      for (let l = 0; l < lanes.length; l++) {
        const lastInLane = lanes[l][lanes[l].length - 1];
        if (lastInLane.endMinutes <= item.startMinutes) {
          lanes[l].push(item);
          placed = true;
          break;
        }
      }
      if (!placed) {
        lanes.push([item]);
      }
    });

    return {
      lanes,
      totalLanes: Math.max(1, lanes.length),
      allBookings: bookings,
    };
  };

  // Current time minute offset for today marker
  const currentTimeMinutes = useMemo(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  }, []);

  return (
    <div id="hall-availability-view" className="flex-1 min-h-0 flex flex-col">
      <div className="w-full min-w-0 flex-1 min-h-0 flex flex-col">
        {availabilityViewMode === 'month' ? (
          <HallAvailabilityMonthView
            currentMonth={monthViewMonth}
            currentYear={monthViewYear}
            onMonthChange={(m, y) => {
              setMonthViewMonth(m);
              setMonthViewYear(y);
            }}
            selectedDate={selectedDate}
            onSelectDateAndSwitchToDay={handleSelectDateAndSwitchToDay}
            onOpenPastDateAuditLog={(dateStr) => {
              if (onOpenPastDateAuditLog) {
                onOpenPastDateAuditLog(dateStr);
              } else {
                handleSelectDateAndSwitchToDay(dateStr);
              }
            }}
            onSelectEnquiry={onSelectEnquiry}
            hallFilter="ALL"
            setHallFilter={() => {}}
            statusFilter={selectedStatusFilter}
            setStatusFilter={setSelectedStatusFilter}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            highlightedDate={highlightedDate}
          />
        ) : (
          <div className="flex-1 min-h-0 flex flex-col gap-2">
              {/* Auspicious Muhurtham Day Banner (Integrated directly into Day View) */}
              {isUnitMuhurthamDate(selectedDate, muhurthamDates) && (() => {
                const mInfo = getUnitMuhurthamInfo(selectedDate, muhurthamDates);
                return (
                  <div className="bg-gradient-to-r from-amber-500/15 via-yellow-500/20 to-amber-500/15 border border-amber-300 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 shadow-2xs shrink-0">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-800 flex items-center justify-center shrink-0 border border-amber-400/40">
                        <Sparkles className="w-5 h-5 text-amber-600 animate-pulse" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 font-bold text-amber-950 text-sm">
                          <span>Auspicious Subha Muhurtham Day: {mInfo?.tamilMonth} ({selectedDate})</span>
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-600 text-white uppercase tracking-wider">
                            {mInfo?.peakYieldLevel}
                          </span>
                        </div>
                        <span className="text-xs text-amber-900 mt-0.5 block">
                          Nakshatra: <strong>{mInfo?.nakshatra}</strong> • Auspicious Hours: <strong>{mInfo?.auspiciousTiming}</strong> • Thithi: {mInfo?.thithi}
                        </span>
                      </div>
                    </div>
                    <div className="text-xs font-medium text-amber-900 bg-white/90 px-3.5 py-2 rounded-xl border border-amber-200 shadow-2xs">
                      Min Guaranteed Pax: <strong className="font-bold text-amber-950">{mInfo?.recommendedMinPax} Pax</strong> ({mInfo?.notes})
                    </div>
                  </div>
                );
              })()}

              {/* Past Date Read-Only Historical Banner */}
              {selectedDate < todayStr && (
                <div className="bg-slate-100 border border-slate-300 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800 shrink-0">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-slate-600 shrink-0" />
                    <div>
                      <span className="font-bold">Past Date Read-Only Mode ({formatReadableDate(selectedDate)}): </span>
                      <span>
                        {isDateFrozen(selectedDate)
                          ? 'Auto-sealed by Midnight Night Audit. New booking intake is disabled for closed dates.'
                          : 'Dates prior to the active Business Date are read-only. Click any slot or Audit Log to review historical records.'}
                      </span>
                    </div>
                  </div>
                  {onOpenPastDateAuditLog && (
                    <button
                      type="button"
                      onClick={() => onOpenPastDateAuditLog(selectedDate)}
                      className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <History className="w-3.5 h-3.5 text-teal-700" />
                      <span>Open Historical Audit Log</span>
                    </button>
                  )}
                </div>
              )}

              {/* DAY-WISE VIEW CONTROLS: UNIFIED SINGLE-LINE COMMAND BAR */}
              <div
                className="px-2.5 py-1.5 bg-white border border-sky-200 rounded-xl shadow-xs flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 shrink-0"
                data-testid="day-timeline-toolbar"
              >
                {/* Left: Back to Month + Verified Calendar Date Scroller + Today Quick Jump */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAvailabilityViewMode('month')}
                    className="h-8 w-8 flex items-center justify-center bg-sky-50 hover:bg-sky-100 text-teal-800 hover:text-teal-900 border border-sky-200 rounded-lg transition-colors cursor-pointer shrink-0"
                    title="Back to Month (or press Escape)"
                    aria-label="Back to Month"
                  >
                    <ArrowLeft className="w-4 h-4 text-teal-700" />
                  </button>

                  {/* Date Scroller (Click date for picker, arrows or mouse wheel to step days) */}
                  <div
                    onWheel={handleDateScrollerWheel}
                    className="flex items-center gap-0.5 bg-sky-50/80 p-0.5 rounded-lg border border-sky-200 shrink-0 h-8"
                    title="Use Prev/Next arrows, mouse wheel, or click the date to jump"
                    data-testid="calendar-date-scroller"
                  >
                    <button
                      type="button"
                      onClick={() => handleShiftDay(-1)}
                      className="h-7 px-2 text-slate-700 hover:text-slate-900 hover:bg-white rounded-md transition-colors flex items-center gap-0.5 text-xs font-semibold cursor-pointer"
                      title="Previous Day"
                      aria-label="Previous Day"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Prev</span>
                    </button>

                    <div className="relative">
                      <button
                        type="button"
                        onClick={handleOpenDatePicker}
                        data-testid="date-picker-trigger"
                        className="h-7 flex items-center gap-1.5 px-2.5 bg-white hover:bg-sky-50/70 rounded-md border border-sky-200 transition-colors cursor-pointer whitespace-nowrap"
                        title="Click to open calendar date picker"
                      >
                        <Calendar className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span className="font-bold text-xs text-slate-900">
                          {selectedDateInfo.dayOfWeek}, {selectedDateInfo.formattedDate}
                        </span>
                        <span className="text-[10px] text-teal-700 font-mono font-semibold tabular-nums">
                          · Wk {selectedDateInfo.weekNum}
                        </span>
                      </button>
                      <input
                        ref={datePickerRef}
                        type="date"
                        value={selectedDate}
                        onChange={e => e.target.value && setSelectedDate(e.target.value)}
                        tabIndex={-1}
                        aria-label="Jump to calendar date"
                        className="sr-only"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleShiftDay(1)}
                      className="h-7 px-2 text-slate-700 hover:text-slate-900 hover:bg-white rounded-md transition-colors flex items-center gap-0.5 text-xs font-semibold cursor-pointer"
                      title="Next Day"
                      aria-label="Next Day"
                    >
                      <span className="hidden sm:inline">Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {!isToday && (
                    <button
                      type="button"
                      onClick={handleJumpToToday}
                      data-testid="jump-to-today-btn"
                      className="h-8 px-2.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      title={`Jump to active Business Date (${formatReadableDate(todayStr)})`}
                    >
                      Today
                    </button>
                  )}
                </div>

                {/* Center: Search Bar */}
                <div className="relative flex-1 min-w-[200px] max-w-md">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search Guest, Party, Ref #, Hall, Event..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    data-testid="day-timeline-search"
                    className="w-full h-8 bg-slate-50/80 border border-sky-200 rounded-lg pl-8 pr-7 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 focus:bg-white transition-all"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      title="Clear search"
                      aria-label="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Right: Compact Booking Count & Status Summary */}
                <div
                  className="flex items-center gap-2 text-[11px] font-mono tabular-nums shrink-0"
                  data-testid="day-bookings-summary"
                >
                  <div className="h-8 px-2.5 rounded-lg bg-sky-50/80 border border-sky-200 flex items-center gap-2 whitespace-nowrap">
                    <span className="font-bold text-slate-800">
                      {dayStats.totalBookings} Booking{dayStats.totalBookings === 1 ? '' : 's'}
                    </span>
                    {dayStats.exclusiveCount > 0 && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-purple-700 font-bold">{dayStats.exclusiveCount} Locked</span>
                      </>
                    )}
                    {dayStats.confirmedCount > 0 && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-emerald-700 font-bold">{dayStats.confirmedCount} Confirmed</span>
                      </>
                    )}
                    {dayStats.tentativeCount > 0 && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-amber-800 font-bold">{dayStats.tentativeCount} Tentative</span>
                      </>
                    )}
                  </div>

                  {selectedStatusFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setSelectedStatusFilter('ALL')}
                      className="h-8 px-2 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-[11px] text-teal-800 flex items-center gap-1 font-sans font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <X className="w-3 h-3" />
                      <span>{selectedStatusFilter}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 3. MAIN TIMELINE MATRIX (00:00 - 24:00 WHOLE HOURS, STATIC SINGLE-PAGE VIEW) */}
              <div className="bg-white border border-sky-200 rounded-xl shadow-md overflow-hidden w-full flex-1 min-h-0 flex flex-col">
                <div
                  ref={timelineContainerRef}
                  className="flex-1 min-h-0 overflow-x-hidden overflow-y-auto relative select-none w-full"
                >
                  <div className="w-full">
                    {/* A. TIMELINE HEADER: WHOLE HOURS (STICKY TOP, STATIC FIT) */}
                    <div className="flex border-b border-sky-200 bg-sky-100 sticky top-0 z-20 shadow-xs w-full">
                      {/* Sticky Top-Left Corner: Hall Header with Status Colors Hover (i) Info Tooltip */}
                      <div className="w-48 sm:w-52 min-w-[190px] sm:min-w-[210px] max-w-[210px] shrink-0 p-2.5 bg-sky-100 border-r border-sky-200 sticky left-0 z-30 flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider block">
                              Venue Halls ({activeVenues.length})
                            </span>

                            {/* Status Colors Hover Info Icon with Rich Popover */}
                            <div className="relative group/statusInfo inline-block">
                              <button
                                type="button"
                                className="w-4 h-4 rounded-full bg-teal-500/20 hover:bg-teal-600 hover:text-white text-teal-800 flex items-center justify-center text-[10px] font-bold transition-colors cursor-pointer shadow-2xs"
                                aria-label="Status Colors Legend"
                              >
                                <Info className="w-3 h-3" />
                              </button>

                              {/* Hover Popover Tooltip */}
                              <div className="absolute left-0 top-6 w-72 p-3 bg-slate-900 text-white text-xs rounded-xl shadow-2xl border border-slate-700 opacity-0 pointer-events-none group-hover/statusInfo:opacity-100 group-hover/statusInfo:pointer-events-auto transition-all z-50">
                                <div className="text-[11px] font-bold tracking-wider uppercase text-teal-300 pb-1.5 border-b border-slate-800 flex items-center justify-between">
                                  <span>Status &amp; Ack Color Guide</span>
                                  <span className="text-[9px] text-slate-400 font-mono">Click to filter</span>
                                </div>

                                <div className="space-y-1.5 pt-2">
                                  {PIPELINE_STAGES.map(stageName => {
                                    const cfg = STATUS_CONFIG[stageName] || DEFAULT_STATUS_STYLE;
                                    const count = dayBookings.filter(
                                      b =>
                                        b.status === stageName ||
                                        (stageName === 'Confirmed' &&
                                          (b.status === 'Balance Paid' ||
                                            b.status === 'Advance Paid (EXCLUSIVE LOCK)' ||
                                            b.finalStatus === 'Confirmed' ||
                                            b.finalStatus === 'Exclusive Lock'))
                                    ).length;

                                    return (
                                      <button
                                        key={stageName}
                                        onClick={() =>
                                          setSelectedStatusFilter(prev => (prev === stageName ? 'ALL' : stageName))
                                        }
                                        className={`w-full flex items-center justify-between px-2 py-1 rounded-lg text-left transition-colors cursor-pointer ${
                                          selectedStatusFilter === stageName
                                            ? 'bg-teal-600 text-white font-bold'
                                            : 'hover:bg-slate-800 text-slate-200'
                                        }`}
                                      >
                                        <div className="flex items-center gap-2">
                                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${cfg.bgClass.split(' ')[0]}`} />
                                          <span className="text-[11px]">{stageName}</span>
                                        </div>
                                        {count > 0 && (
                                          <span className="font-mono text-[10px] text-teal-300 font-bold">
                                            {count}
                                          </span>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>

                                <div className="pt-2 mt-2 border-t border-slate-800 space-y-1 text-[10px]">
                                  <div className="flex items-center gap-1.5 text-amber-200">
                                    <span
                                      className="w-3 h-2 rounded-xs shrink-0 border border-amber-400"
                                      style={{
                                        backgroundImage:
                                          'repeating-linear-gradient(135deg, #FEF3C7 0px, #FEF3C7 3px, #F59E0B 3px, #F59E0B 6px)',
                                      }}
                                    />
                                    <span>Striped Amber: Tentative Hold</span>
                                  </div>
                                  <div className="flex items-center gap-1.5 text-indigo-300">
                                    <span className="w-3 h-2 rounded-xs shrink-0 bg-indigo-400/40 border border-dashed border-indigo-300" />
                                    <span>Indigo Hatched: Linked Partition Blocked</span>
                                  </div>
                                  <div className="flex items-center gap-1.5 text-emerald-300">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                    <span>Solid Emerald: FP Published</span>
                                  </div>
                                  {hasNonOpWindow && (
                                    <div className="flex items-center gap-1.5 text-slate-400">
                                      <span className="w-2 h-2 rounded-full bg-slate-500 shrink-0" />
                                      <span>Hatched ({nonOpLabel}): Non-Op Window</span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                          <span className="text-[9px] text-teal-700 font-mono font-medium block">
                            {formatDisplayDate(selectedDate)}
                          </span>
                        </div>
                        <Building2 className="w-4 h-4 text-teal-600 shrink-0" />
                      </div>

                      {/* Linear 24-Hour Timeline Header Tracks (00 to 23 Whole Hours) */}
                      <div className="flex-1 min-w-0 relative">
                        {/* Whole Hours Row (00, 01, 02 ... 23) */}
                        <div
                          className="grid bg-sky-100/90 border-b border-sky-200 w-full"
                          style={{
                            gridTemplateColumns: 'repeat(24, minmax(0, 1fr))',
                          }}
                        >
                          {wholeHourSlots.map(s => {
                            const isClosed = isHourClosed(s.hour);
                            const isBusinessHours = s.hour >= 7 && s.hour < 23;
                            const twoDigitHour = s.hour.toString().padStart(2, '0');
                            return (
                              <div
                                key={s.hour}
                                className={`py-1.5 px-0.5 text-center border-r border-sky-200 font-mono select-none flex flex-col items-center justify-center min-w-0 ${
                                  isClosed
                                    ? 'bg-slate-200/90 text-slate-600 font-bold'
                                    : isBusinessHours
                                    ? 'text-teal-800 font-bold bg-teal-50/70'
                                    : 'text-slate-400 font-normal bg-sky-50/30'
                                }`}
                                title={isClosed ? `${nonOpLabel}: Hall Closed (Non-Operational Maintenance Window)` : `${twoDigitHour}:00`}
                              >
                                <span className="block leading-tight text-[11px] font-semibold">{twoDigitHour}</span>
                                {isClosed ? (
                                  <span className="block text-[7px] font-sans text-rose-700 font-extrabold uppercase tracking-tighter scale-90">
                                    Off
                                  </span>
                                ) : (
                                  <span className="block text-[8px] font-sans text-slate-400 font-medium leading-none">
                                    {s.hour < 12 ? 'am' : 'pm'}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

            {/* B. VENUE HALL LINES & INDIVIDUAL PARTY BLOCKINGS */}
            <div className="divide-y divide-sky-100">
              {activeVenues.length === 0 ? (
                <div className="p-12 text-center text-slate-500 text-xs">
                  No active venue halls matched the filter or search criteria.
                </div>
              ) : (
                activeVenues.map(hall => {
                  const { lanes, totalLanes, allBookings } = getHallLanes(hall.id);
                  const rowHeight = Math.max(60, totalLanes * 44 + 16);
                  const { parentHall, childHalls } = getLinkedPartitionRelations(hall.id, venues);

                  return (
                    <div
                      key={hall.id}
                      className="flex hover:bg-sky-50/40 transition-colors relative group"
                      style={{ minHeight: `${rowHeight}px` }}
                    >
                      {/* 1. Left Sticky Column: Hall Name & Specs */}
                      <div
                        className="w-48 sm:w-52 min-w-[190px] sm:min-w-[210px] max-w-[210px] shrink-0 p-2.5 bg-white border-r border-sky-200 sticky left-0 z-10 shadow-xs flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <strong className="text-slate-800 text-[11px] font-bold truncate">
                              {hall.name}
                            </strong>
                            <span className="text-[9px] font-mono text-teal-700 bg-teal-50 px-1 py-0.5 rounded border border-teal-200 font-medium shrink-0">
                              MG:{hall.defaultMg}
                            </span>
                          </div>
                          <p className="text-[9px] text-slate-500 mt-0.5 truncate">
                            {hall.areaSqFt ? `${formatIndianNumber(hall.areaSqFt)} sqft` : ''}
                            {hall.dimensions ? ` • ${hall.dimensions}` : ''}
                          </p>
                          {childHalls.length > 0 && (
                            <p className="text-[9px] text-indigo-700 font-medium mt-0.5 truncate flex items-center gap-1">
                              <Link2 className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">Combined · {childHalls.length} Sub-Halls</span>
                            </p>
                          )}
                          {parentHall && (
                            <p className="text-[9px] text-indigo-700 font-medium mt-0.5 truncate flex items-center gap-1">
                              <Link2 className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">Sub-Hall of {parentHall.name}</span>
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-1 pt-1 border-t border-sky-100 mt-1">
                          <span className="text-[8px] font-mono text-slate-400 truncate">
                            {allBookings.length === 0
                              ? selectedDate < todayStr
                                ? 'No Events'
                                : 'Available'
                              : `${allBookings.length} Slot${allBookings.length === 1 ? '' : 's'}`}
                          </span>
                          {selectedDate < todayStr ? (
                            !isStrictViewOnly ? (
                              <button
                                type="button"
                                onClick={() => onOpenPastDateAuditLog?.(selectedDate)}
                                className="px-1.5 py-0.5 rounded text-[8.5px] font-semibold text-slate-700 hover:bg-slate-200 bg-slate-100 border border-slate-300 transition-colors flex items-center gap-0.5 shrink-0 cursor-pointer whitespace-nowrap"
                                title={`Past date (${formatDisplayDate(selectedDate)}) — Click to view Historical Audit Log`}
                              >
                                <History className="w-2.5 h-2.5 text-teal-700" />
                                <span>Audit Log</span>
                              </button>
                            ) : null
                          ) : canCreateDailyBookings ? (
                            <button
                              onClick={() => onSelectSlot(hall.id, selectedDate, defaultBookSlot)}
                              className="px-1.5 py-0.5 rounded text-[9px] font-semibold text-teal-700 hover:text-white hover:bg-teal-600 border border-teal-300 transition-colors flex items-center gap-0.5 shadow-2xs shrink-0 cursor-pointer whitespace-nowrap"
                              title={`Add new booking in ${hall.name} for ${formatDisplayDate(selectedDate)}`}
                            >
                              <Plus className="w-2.5 h-2.5" />
                              <span>Book</span>
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {/* 2. Right Timeline Grid Line & Party Blocks (00:00 to 24:00 - Fluid 100% width) */}
                      <div
                        className="flex-1 min-w-0 relative w-full"
                        style={{
                          height: `${rowHeight}px`,
                        }}
                      >
                        {/* A. Whole-Hour Grid Background Columns */}
                        <div
                          className="absolute inset-0 grid h-full pointer-events-none w-full"
                          style={{
                            gridTemplateColumns: 'repeat(24, minmax(0, 1fr))',
                          }}
                        >
                          {wholeHourSlots.map(s => {
                            const isBusinessHours = s.hour >= 7 && s.hour < 23;
                            return (
                              <div
                                key={s.hour}
                                className={`h-full border-r ${
                                  s.hour % 2 === 0 ? 'border-sky-200' : 'border-sky-100'
                                } ${isBusinessHours ? 'bg-teal-500/[0.02]' : 'bg-transparent'}`}
                              />
                            );
                          })}
                        </div>

                        {/* Non-Operational Window Hatched Overlay */}
                        {hasNonOpWindow && (
                          <div
                            className="absolute top-0 bottom-0 pointer-events-none z-5 border-r border-slate-300"
                            style={{
                              left: `${(nonOpStart / 24) * 100}%`,
                              width: `${((nonOpEnd - nonOpStart) / 24) * 100}%`,
                              background:
                                'repeating-linear-gradient(45deg, rgba(148, 163, 184, 0.22), rgba(148, 163, 184, 0.22) 6px, rgba(241, 245, 249, 0.5) 6px, rgba(241, 245, 249, 0.5) 12px)',
                            }}
                          >
                            <div className="h-full flex items-center justify-center select-none overflow-hidden">
                              <span className="text-[8px] font-bold text-slate-500 uppercase tracking-widest rotate-[-90deg] whitespace-nowrap">
                                Closed
                              </span>
                            </div>
                          </div>
                        )}

                        {/* B. Interactive Clickable & Draggable Empty Slot Ticks (1-Hour blocks) */}
                        <div
                          className="absolute inset-0 grid h-full w-full"
                          style={{
                            gridTemplateColumns: 'repeat(24, minmax(0, 1fr))',
                          }}
                        >
                          {wholeHourSlots.map(s => {
                            const isClosedHour = isHourClosed(s.hour);
                            const isPastDay = selectedDate < todayStr;
                            const nextTime = `${(s.hour + 1).toString().padStart(2, '0')}:00`;
                            return (
                              <div
                                key={s.hour}
                                onClick={() => {
                                  if (isPastDay && onOpenPastDateAuditLog) {
                                    onOpenPastDateAuditLog(selectedDate);
                                  }
                                }}
                                onMouseDown={e => {
                                  if (e.button !== 0) return;
                                  if (isClosedHour || isPastDay) return; // Non-operational or past date
                                  setDragSelection({
                                    hallId: hall.id,
                                    startHour: s.hour,
                                    currentHour: s.hour,
                                    isDragging: true,
                                  });
                                }}
                                onMouseEnter={() => {
                                  if (isPastDay) return;
                                  if (dragSelection?.isDragging && dragSelection.hallId === hall.id) {
                                    setDragSelection(prev => (prev ? { ...prev, currentHour: s.hour } : null));
                                  }
                                }}
                                className={`h-full select-none transition-colors group/slot relative ${
                                  isPastDay
                                    ? 'cursor-pointer bg-slate-100/40 hover:bg-slate-200/50'
                                    : isClosedHour
                                    ? 'cursor-not-allowed bg-slate-100/40'
                                    : 'hover:bg-teal-500/10 cursor-crosshair'
                                }`}
                                title={
                                  isPastDay
                                    ? `Past Date (${formatDisplayDate(selectedDate)}): New bookings disabled • Click to open Historical Audit Log`
                                    : isClosedHour
                                    ? `${nonOpLabel}: Non-Operational Maintenance Window`
                                    : `Available: ${s.timeStr} - ${nextTime} in ${hall.name} • Click or drag across hours to book`
                                }
                              >
                                {!isPastDay && !isClosedHour && (
                                  <span className="opacity-0 group-hover/slot:opacity-100 absolute inset-0 flex items-center justify-center text-teal-600 transition-opacity">
                                    <Plus className="w-3.5 h-3.5 pointer-events-none" />
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* Drag Selection Highlight Overlay with Live Duration Badge */}
                        {dragSelection?.isDragging && dragSelection.hallId === hall.id && (() => {
                          const minH = Math.min(dragSelection.startHour, dragSelection.currentHour);
                          const maxH = Math.max(dragSelection.startHour, dragSelection.currentHour) + 1;
                          const durHours = maxH - minH;
                          const leftPct = (minH / 24) * 100;
                          const widthPct = (durHours / 24) * 100;
                          const startStr = `${minH.toString().padStart(2, '0')}:00`;
                          const endStr = `${Math.min(maxH, 24).toString().padStart(2, '0')}:00`;

                          return (
                            <div
                              className="absolute top-1 bottom-1 z-25 rounded-xl border-2 border-teal-500 bg-teal-500/25 backdrop-blur-[1px] shadow-lg pointer-events-none flex items-center justify-center transition-all duration-75 select-none"
                              style={{
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                              }}
                            >
                              <div className="bg-teal-950/90 text-white border border-teal-400/60 px-2 py-0.5 rounded-full text-[11px] font-bold font-mono shadow-md flex items-center gap-1 whitespace-nowrap animate-in fade-in duration-75">
                                <Clock className="w-3 h-3 text-teal-300" />
                                <span>{startStr}–{endStr}</span>
                                <span className="bg-teal-800 text-teal-200 text-[9px] px-1 py-0.2 rounded font-sans">
                                  {durHours}h
                                </span>
                              </div>
                            </div>
                          );
                        })()}

                        {/* C. Current Time Vertical Line Indicator (If today) */}
                        {isToday && (
                          <div
                            className="absolute top-0 bottom-0 z-20 pointer-events-none border-l-2 border-rose-500"
                            style={{
                              left: `${(currentTimeMinutes / 1440) * 100}%`,
                            }}
                          >
                            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 block -ml-[5px] -mt-1 shadow-xs shadow-rose-500 animate-pulse" />
                          </div>
                        )}

                        {/* D. PARTY BLOCKINGS + MANDATORY 30-MIN TURNAROUND TAIL + LINKED PARTITIONS */}
                        {lanes.map((lane, laneIdx) =>
                          lane.map(item => {
                            const {
                              id: itemId,
                              enquiry,
                              isSecondary,
                              secondaryInfo,
                              mealSessionInfo,
                              isLinkedPartition,
                              linkedSourceHallName,
                              linkedRelationLabel,
                              startMinutes,
                              endMinutes,
                              turnaroundEndMinutes,
                              durationMinutes,
                            } = item;
                            const statusCfg = STATUS_CONFIG[enquiry.status] || DEFAULT_STATUS_STYLE;
                            const Icon = statusCfg.icon;
                            const isConfirmedTier = isBookingConfirmedTier(
                              enquiry.status,
                              enquiry.finalStatus,
                              enquiry.isFpPublished,
                              enquiry.fpReleased
                            );
                            const isTentativeHold = !isConfirmedTier;

                            // 5-Department Acknowledgement, Post-Publish Re-Ack & Manager-Only SLA Evaluation
                            const ackSummary = getFPAckSummary(enquiry);
                            const slaSnapshot = isManager ? evaluateBookingSLA(enquiry, slaClockNow) : null;
                            const topSlaTag = !slaSnapshot || slaSnapshot.isCompleted || slaSnapshot.isCancelled
                              ? ''
                              : !slaSnapshot.isWithin72Hours
                              ? slaSnapshot.compactBadgeLabel
                              : slaSnapshot.isUnpublishedEscalated
                              ? '24h ESC'
                              : slaSnapshot.activeTriggeredCheckpoints[0]?.shortTag || slaSnapshot.compactBadgeLabel;

                            let effectiveBgClass = statusCfg.bgClass;
                            let effectiveBorderClass = statusCfg.borderClass;
                            let effectiveTextClass = statusCfg.textClass;
                            let inlinePatternStyle: React.CSSProperties | undefined;
                            let fpTag = '';

                            if (isLinkedPartition) {
                              effectiveBgClass = 'bg-indigo-50/95 hover:bg-indigo-100';
                              effectiveBorderClass = 'border-indigo-400 border-dashed';
                              effectiveTextClass = 'text-indigo-950 font-semibold';
                              inlinePatternStyle = {
                                backgroundImage:
                                  'repeating-linear-gradient(135deg, rgba(224,231,255,0.92) 0px, rgba(224,231,255,0.92) 7px, rgba(238,242,255,0.96) 7px, rgba(238,242,255,0.96) 14px)',
                              };
                              fpTag = isTentativeHold ? 'Linked · Tentative' : 'Linked Partition';
                            } else if (ackSummary.isPublished) {
                              effectiveBgClass = 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white shadow-md';
                              effectiveBorderClass = 'border-emerald-400';
                              effectiveTextClass = 'text-white font-bold';
                              fpTag = 'FP Published';
                            } else if (isTentativeHold) {
                              // Distinct amber/striped visual guardrail for Tentative Holds
                              effectiveBgClass = 'bg-amber-100 hover:bg-amber-200 shadow-xs';
                              effectiveBorderClass = 'border-amber-600';
                              effectiveTextClass = 'text-amber-950 font-bold';
                              inlinePatternStyle = {
                                backgroundImage:
                                  'repeating-linear-gradient(135deg, #FEF3C7 0px, #FEF3C7 7px, #FDE68A 7px, #FDE68A 14px)',
                              };
                              fpTag = enquiry.isWaitlisted ? 'Waitlisted Hold' : 'Tentative Hold';
                            } else if (topSlaTag) {
                              fpTag = topSlaTag;
                              if (slaSnapshot?.isUnpublishedEscalated) {
                                effectiveBorderClass = 'border-rose-400 ring-1 ring-rose-400';
                              }
                            }

                            // Calculate exact horizontal position & width as percentage of 24h (1440 minutes)
                            const leftPct = (startMinutes / 1440) * 100;
                            const eventWidthPct = Math.max((durationMinutes / 1440) * 100, 2.5);
                            const topPx = laneIdx * 44 + 8;

                            const rawStatus = String(enquiry.status);
                            const isFilteredOut =
                              selectedStatusFilter !== 'ALL' &&
                              rawStatus !== selectedStatusFilter &&
                              !(
                                selectedStatusFilter === 'Confirmed' &&
                                (rawStatus === 'Balance Paid' ||
                                  rawStatus === 'Advance Paid (EXCLUSIVE LOCK)' ||
                                  enquiry.finalStatus === 'Confirmed' ||
                                  enquiry.finalStatus === 'Exclusive Lock')
                              ) &&
                              !(
                                selectedStatusFilter === 'Quote Shared' &&
                                (rawStatus === 'Initial Discussion - Quote Sharing (Tentative)' ||
                                  rawStatus === 'Expression of Interest (Tentative)' ||
                                  rawStatus === 'Venue Walkthrough Completed (Tentative)')
                              ) &&
                              !(
                                selectedStatusFilter === 'Negotiation' &&
                                rawStatus === 'Negotiation (Tentative)'
                              );

                            const showHoverTooltip = (e: React.MouseEvent<HTMLDivElement>) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              setHoveredBooking({
                                booking: enquiry,
                                isSecondary,
                                secondaryInfo,
                                isLinkedPartition,
                                linkedSourceHallName,
                                linkedRelationLabel,
                                startMinutes,
                                endMinutes,
                                turnaroundEndMinutes,
                                x: rect.left + rect.width / 2,
                                y: rect.top,
                              });
                            };

                            return (
                              <React.Fragment key={itemId}>
                                {/* Main Event Block */}
                                <div
                                  onMouseDown={e => {
                                    e.stopPropagation();
                                  }}
                                  onClick={e => {
                                    e.stopPropagation();
                                    onSelectEnquiry(enquiry);
                                  }}
                                  onDoubleClick={e => {
                                    e.stopPropagation();
                                    onSelectEnquiry(enquiry);
                                  }}
                                  onMouseEnter={showHoverTooltip}
                                  onMouseLeave={() => setHoveredBooking(null)}
                                  className={`absolute z-10 px-2 py-1 cursor-pointer border transition-all rounded-xl ${effectiveBgClass} ${effectiveBorderClass} ${effectiveTextClass} ${
                                    isFilteredOut ? 'opacity-25 grayscale' : 'opacity-100'
                                  } ${isSecondary ? 'ring-1 ring-white/70 border-dashed' : ''} hover:z-30 hover:shadow-xl`}
                                  style={{
                                    left: `${leftPct}%`,
                                    width: `${eventWidthPct}%`,
                                    top: `${topPx}px`,
                                    height: '36px',
                                    ...inlinePatternStyle,
                                  }}
                                >
                                  <div className="flex items-center justify-between gap-1 h-full overflow-hidden">
                                    {isLinkedPartition ? (
                                      <div className="flex items-center gap-1 truncate min-w-0">
                                        <Link2 className="w-3 h-3 shrink-0 text-indigo-700" />
                                        <span className="font-mono font-bold text-[9px] text-indigo-900 shrink-0">
                                          #{enquiry.refNo}
                                        </span>
                                        <span className="text-[10px] font-bold truncate hidden md:inline text-indigo-950">
                                          Blocked by {linkedSourceHallName}
                                        </span>
                                      </div>
                                    ) : isSecondary ? (
                                      <div className="flex items-center gap-1 truncate min-w-0">
                                        <Layers className="w-3.5 h-3.5 shrink-0 opacity-90" />
                                        <span className="font-mono font-bold text-[9px] bg-black/15 px-1 py-0.2 rounded shrink-0">
                                          #{enquiry.refNo}
                                        </span>
                                        {fpTag && (
                                          <span className="font-mono text-[8px] font-bold px-1 py-0.2 rounded bg-black/15 shrink-0">
                                            {fpTag}
                                          </span>
                                        )}
                                        <span className="font-bold text-[11px] truncate hidden md:inline">
                                          {mealSessionInfo
                                            ? `${mealSessionInfo.sessionName} · ${mealSessionInfo.paxCount} Pax`
                                            : `Add-On: ${secondaryInfo?.purpose || enquiry.guestName}`}
                                        </span>
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-1 truncate min-w-0">
                                        <Icon className="w-3.5 h-3.5 shrink-0" />
                                        <span className="font-mono font-bold text-[9px] shrink-0">
                                          #{enquiry.refNo}
                                        </span>
                                        {fpTag && (
                                          <span
                                            className={`font-mono text-[8px] font-bold px-1 py-0.2 rounded shrink-0 ${
                                              isTentativeHold
                                                ? 'bg-amber-900/15 text-amber-950'
                                                : 'bg-black/25 text-white'
                                            }`}
                                          >
                                            {fpTag}
                                          </span>
                                        )}
                                        <span className="font-bold text-[11px] truncate hidden md:inline">
                                          {enquiry.guestName}
                                        </span>
                                      </div>
                                    )}

                                    <div className="flex items-center gap-1 shrink-0 text-[9px] font-mono tabular-nums">
                                      <span
                                        className={`px-1 py-0.5 rounded font-bold hidden lg:inline ${
                                          isTentativeHold || isLinkedPartition
                                            ? 'bg-black/10'
                                            : 'bg-black/25'
                                        }`}
                                      >
                                        {isSecondary && secondaryInfo?.allocatedPax
                                          ? `${secondaryInfo.allocatedPax}p`
                                          : `${enquiry.gPax}p`}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </React.Fragment>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )}
</div>

      {/* 4. HOVER TOOLTIP FLOATING CARD */}
      {hoveredBooking && (
        <div
          className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-full mb-3 w-80 p-4 bg-white/95 border border-sky-200 rounded-2xl shadow-2xl text-xs space-y-2 backdrop-blur-xs text-slate-800"
          style={{
            left: `${hoveredBooking.x}px`,
            top: `${hoveredBooking.y}px`,
          }}
        >
          <div className="flex justify-between items-start">
            <span className="font-mono font-bold text-teal-700">
              Ref #{hoveredBooking.booking.refNo}
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                STATUS_CONFIG[hoveredBooking.booking.status]?.badgeBg || 'bg-sky-50'
              } ${STATUS_CONFIG[hoveredBooking.booking.status]?.badgeText || 'text-slate-700 border-sky-200'}`}
            >
              {hoveredBooking.booking.status}
            </span>
          </div>

          <div>
            <h4 className="font-bold text-slate-800 text-sm">
              {hoveredBooking.booking.guestName}
            </h4>
            {hoveredBooking.booking.companyName && (
              <p className="text-slate-500 text-xs">
                {hoveredBooking.booking.companyName}
              </p>
            )}

            {hoveredBooking.isSecondary && (
              <div className="mt-1.5 p-1.5 bg-amber-50 border border-amber-200 rounded-lg text-[10px] text-amber-900 flex items-center gap-1.5">
                <Layers className="w-3 h-3 text-amber-600 shrink-0" />
                <span>
                  <strong>Additional Hall Allocation:</strong> {hoveredBooking.secondaryInfo?.purpose || 'Auxiliary Function'} (Synchronized with Primary Hall <strong>{hoveredBooking.booking.hallName}</strong>)
                </span>
              </div>
            )}

            {hoveredBooking.isLinkedPartition && (
              <div className="mt-1.5 p-1.5 bg-indigo-50 border border-indigo-200 rounded-lg text-[10px] text-indigo-950 flex items-center gap-1.5">
                <Link2 className="w-3 h-3 text-indigo-600 shrink-0" />
                <span>
                  <strong>Linked Partition Blocked:</strong> Unavailable due to booking in{' '}
                  <strong>{hoveredBooking.linkedSourceHallName}</strong> ({hoveredBooking.linkedRelationLabel})
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 p-2 bg-sky-50/60 rounded-xl border border-sky-100 font-mono text-[11px]">
            <div>
              <span className="text-slate-500 block text-[9px] uppercase">Venue & Layout</span>
              <span className="text-slate-800 font-semibold truncate block">
                {hoveredBooking.booking.hallName}
              </span>
              <span className="text-slate-500 text-[10px]">
                {hoveredBooking.booking.seatingArrangement}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[9px] uppercase">Session &amp; Pax</span>
              <span className="text-teal-700 font-semibold block tabular-nums">
                {hoveredBooking.startMinutes !== undefined && hoveredBooking.endMinutes !== undefined
                  ? `${formatMinutesHHMM(hoveredBooking.startMinutes)}–${formatMinutesHHMM(hoveredBooking.endMinutes)}`
                  : hoveredBooking.booking.session}
              </span>
              <span className="text-slate-600 text-[10px] block tabular-nums">
                {hoveredBooking.booking.gPax} Pax (Guaranteed)
              </span>
            </div>
          </div>

          <div className="flex justify-between text-[11px] text-slate-700 pt-1">
            <span>Handler: {hoveredBooking.booking.accountHandler || hoveredBooking.booking.firstContactPerson || 'Staff'}</span>
            <span className={`font-mono font-bold ${canSeeConfidential ? 'text-teal-700' : 'text-rose-700'}`}>
              {canSeeConfidential
                ? formatINR(hoveredBooking.booking.finalBillValue || hoveredBooking.booking.quotedBaseRate)
                : REDACTED_TEXT}
            </span>
          </div>

          {hoveredBooking.booking.remarks && (
            <p className="text-[10px] text-slate-600 italic bg-sky-50/40 p-1.5 rounded border border-sky-100 truncate">
              "{hoveredBooking.booking.remarks}"
            </p>
          )}

          <div className="text-[9px] text-center text-teal-600 font-mono pt-1">
            Click to view full event details & edit
          </div>
        </div>
      )}
    </div>
  );
};
