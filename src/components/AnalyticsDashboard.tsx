import React, { useState, useMemo } from 'react';
import { useBEMS } from '../context/BEMSContext';
import { getActiveNextFollowUpDate } from '../utils/followUpUtils';
import { Enquiry, PipelineStage } from '../types';
import { PIPELINE_STAGES } from '../data/initialData';
import {
  formatINR,
  formatIndianNumber,
  formatDisplayDate,
  isOverdueOrToday,
  isWithinNextDays,
  getDaysRemaining,
} from '../utils/formatters';
import {
  TrendingUp,
  Calendar,
  AlertCircle,
  Users,
  Clock,
  ArrowUpRight,
  Filter,
  CheckCircle2,
  Phone,
  Layers,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  X,
  Eye,
  Lock,
  Info,
  HelpCircle,
  History,
  CalendarDays,
  CheckCheck,
  FileCheck,
  Receipt,
} from 'lucide-react';
import { AnalyticsEnquiriesDrawer } from './AnalyticsEnquiriesDrawer';
import { NightAuditModal } from './NightAuditModal';
import { canAccessSystemConfig, canViewConfidentialData, REDACTED_TEXT } from '../utils/rbacPolicy';
import { summarizeCashierShiftReceipts } from '../utils/billingSettlement';

interface AnalyticsDashboardProps {
  onSelectEnquiry: (enquiry: Enquiry) => void;
  onNewEnquiry: () => void;
  onOpenBEO?: (enquiry: Enquiry) => void;
  onEditEnquiry?: (enquiry: Enquiry) => void;
  onFilterByStatus?: (status: PipelineStage) => void;
  onNavigateToReports?: () => void;
}

// Helper to calculate the true total revenue for an enquiry
export const getEnquiryTotalRevenue = (e: Enquiry): number => {
  if (typeof e.finalBillValue === 'number' && e.finalBillValue > 0) {
    return e.finalBillValue;
  }
  const pax = e.gPax || e.expPax || 0;
  const rate = typeof e.quotedBaseRate === 'number' ? e.quotedBaseRate : 0;
  if (pax > 0 && rate > 0) {
    const subtotal = rate * pax;
    const taxRate = typeof e.taxRatePercent === 'number' ? e.taxRatePercent : 18.0;
    const tax = Math.round(subtotal * (taxRate / 100));
    return subtotal + tax;
  }
  if (typeof e.quotedBaseRate === 'number') {
    return e.quotedBaseRate;
  }
  return 0;
};

// Helper to check if an enquiry is a completed function (Past Revenue)
export const isCompletedBooking = (e: Enquiry): boolean => {
  if (
    e.status === 'Cancelled' ||
    e.status === 'Postponed' ||
    e.finalStatus === 'Cancelled' ||
    e.finalStatus === 'Postponed'
  ) {
    return false;
  }
  return (
    e.status === 'Function Completed' ||
    e.status === 'Function Completed and Gift Sent' ||
    e.finalStatus === 'Completed' ||
    e.finalStatus === 'Archived'
  );
};

// Helper to check if an enquiry is an active upcoming/current confirmed function (Confirmed Event Revenue)
export const isActiveConfirmedBooking = (e: Enquiry): boolean => {
  if (
    e.status === 'Cancelled' ||
    e.status === 'Postponed' ||
    e.finalStatus === 'Cancelled' ||
    e.finalStatus === 'Postponed'
  ) {
    return false;
  }
  if (isCompletedBooking(e)) {
    return false;
  }
  return (
    e.status === 'Confirmed' ||
    e.status === 'Advance Paid (EXCLUSIVE LOCK)' ||
    e.status === 'Balance Paid' ||
    e.finalStatus === 'Confirmed' ||
    e.finalStatus === 'Exclusive Lock' ||
    e.finalStatus === 'Published'
  );
};

// Helper to check if an enquiry has any active (non-Void) final Tax Invoice generated
export const hasTaxInvoice = (e: Enquiry): boolean => {
  if (e.invoices && e.invoices.length > 0) {
    return e.invoices.some(inv => inv.invoiceType === 'Tax Invoice' && inv.status !== 'Void');
  }
  return false;
};

// Helper to calculate total invoiced revenue strictly from active (non-Void) final Tax Invoices
export const getEnquiryInvoicedRevenue = (e: Enquiry): number => {
  if (e.invoices && e.invoices.length > 0) {
    const taxInvoices = e.invoices.filter(
      inv => inv.invoiceType === 'Tax Invoice' && inv.status !== 'Void'
    );
    if (taxInvoices.length > 0) {
      return taxInvoices.reduce((sum, inv) => sum + (inv.totalAmount || inv.subtotal || 0), 0);
    }
  }
  return 0;
};

// Helper to check if an enquiry is considered a confirmed function (Active or Completed)
export const isConfirmedBooking = (e: Enquiry): boolean => {
  return isActiveConfirmedBooking(e) || isCompletedBooking(e);
};

// Maps any enquiry (including Published, Balance Paid, Exclusive Lock, Function Completed / Closed)
// into its authoritative 6-card Analytics milestone bucket.
export const resolvePipelineMilestoneBucket = (e: Enquiry): PipelineStage => {
  if (e.status === 'Cancelled' || e.finalStatus === 'Cancelled') return 'Cancelled';
  if (e.status === 'Postponed' || e.finalStatus === 'Postponed') return 'Postponed';
  if (isConfirmedBooking(e)) return 'Confirmed';
  if (e.status === 'Negotiation') return 'Negotiation';
  if (e.status === 'Quote Shared') return 'Quote Shared';
  return 'Portfolio Created';
};

// Parse event calendar date parts strictly from eventDate (Month calendar only, not rolling from today)
export const parseEventCalendar = (dateStr: string) => {
  if (!dateStr) return null;
  const clean = dateStr.split('T')[0];
  const parts = clean.split('-');
  if (parts.length !== 3) return null;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10); // 1 - 12
  const day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return null;
  const quarter = Math.ceil(month / 3); // 1: Jan-Mar, 2: Apr-Jun, 3: Jul-Sep, 4: Oct-Dec
  return { year, month, day, quarter };
};

export const CALENDAR_MONTHS = [
  { value: 1, name: 'January', short: 'Jan' },
  { value: 2, name: 'February', short: 'Feb' },
  { value: 3, name: 'March', short: 'Mar' },
  { value: 4, name: 'April', short: 'Apr' },
  { value: 5, name: 'May', short: 'May' },
  { value: 6, name: 'June', short: 'Jun' },
  { value: 7, name: 'July', short: 'Jul' },
  { value: 8, name: 'August', short: 'Aug' },
  { value: 9, name: 'September', short: 'Sep' },
  { value: 10, name: 'October', short: 'Oct' },
  { value: 11, name: 'November', short: 'Nov' },
  { value: 12, name: 'December', short: 'Dec' },
];

export const CALENDAR_QUARTERS = [
  { value: 1, label: 'Q1 (Jan – Mar)', short: 'Q1' },
  { value: 2, label: 'Q2 (Apr – Jun)', short: 'Q2' },
  { value: 3, label: 'Q3 (Jul – Sep)', short: 'Q3' },
  { value: 4, label: 'Q4 (Oct – Dec)', short: 'Q4' },
];

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  onSelectEnquiry,
  onNewEnquiry,
  onOpenBEO,
  onEditEnquiry,
  onFilterByStatus,
  onNavigateToReports,
}) => {
  const {
    enquiries,
    venues,
    currentUser,
    activeBusinessDate,
    getRedactedEnquiry,
    paymentReceipts,
    isDateFrozen,
    hasPermission,
  } = useBEMS();
  const canSeeFinancials = canViewConfidentialData(currentUser);
  const canRunNightAudit = canAccessSystemConfig(currentUser?.role);

  const [isNightAuditOpen, setIsNightAuditOpen] = useState(false);

  // Interactive Enquiry Drawer State
  const [drawerState, setDrawerState] = useState<{
    isOpen: boolean;
    title: string;
    subtitle?: string;
    filterStage?: PipelineStage | 'ALL';
    filterHallId?: string | 'ALL';
    customFilteredEnquiries?: Enquiry[];
  }>({
    isOpen: false,
    title: '',
  });

  // Cashier Modal State
  const [showCashierModal, setShowCashierModal] = useState(false);

  // Calendar-Month Horizon Type: Current Month ('m0'), Next Month ('m1'), Following Month ('m2'), or 'all'
  type CalendarHorizonKey = 'm0' | 'm1' | 'm2' | 'all';

  // Active Business Date (auto-rolls forward at 00:00 Midnight) & dynamic 3-month window
  const todayObj = new Date();
  const todayLocalStr = useMemo(() => {
    if (activeBusinessDate) return activeBusinessDate;
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, [activeBusinessDate]);

  const horizonMonths = useMemo(() => {
    const base = new Date();
    const baseYear = base.getFullYear();
    const baseMonthIdx = base.getMonth(); // 0-11

    const buildMonthWindow = (offset: 0 | 1 | 2, key: 'm0' | 'm1' | 'm2') => {
      const target = new Date(baseYear, baseMonthIdx + offset, 1);
      const year = target.getFullYear();
      const month = target.getMonth() + 1; // 1-12
      const lastDay = new Date(year, month, 0).getDate();
      const mMeta = CALENDAR_MONTHS[month - 1];
      const mm = String(month).padStart(2, '0');
      return {
        key,
        year,
        month,
        lastDay,
        shortLabel: mMeta.short,
        fullLabel: `${mMeta.name} ${year}`,
        startDate: `${year}-${mm}-01`,
        endDate: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
      };
    };

    const m0 = buildMonthWindow(0, 'm0');
    const m1 = buildMonthWindow(1, 'm1');
    const m2 = buildMonthWindow(2, 'm2');
    return { m0, m1, m2, list: [m0, m1, m2] as const };
  }, []);

  // Independent calendar-month toggle for Card 1 (Open Pipeline): defaults to Current Month ('m0')
  const [revenueHorizon, setRevenueHorizon] = useState<CalendarHorizonKey>('m0');

  // Independent calendar-month toggle for Card 2 (Confirmed Bookings): defaults to Current Month ('m0')
  const [forecastRevenueHorizon, setForecastRevenueHorizon] = useState<CalendarHorizonKey>('m0');
  const [showForecastBreakdownModal, setShowForecastBreakdownModal] = useState(false);

  // Card 3 (Billed Revenue) has NO toggle options — strictly Month-to-Date (1st of Current Month till Today)
  const [showInvoicedBreakdownModal, setShowInvoicedBreakdownModal] = useState(false);

  // Legacy modal aliases preserved for compatibility
  const showConfirmedBreakdownModal = showInvoicedBreakdownModal;
  const setShowConfirmedBreakdownModal = setShowInvoicedBreakdownModal;

  // Past Revenue Calendar States (Month, Quarter, Year -- Month calendar only, not picking up from Today date)
  const [pastRevenuePeriodType, setPastRevenuePeriodType] = useState<'monthly' | 'quarterly' | 'yearly' | 'all'>('monthly');
  const [selectedPastYear, setSelectedPastYear] = useState<number>(todayObj.getFullYear());
  const [selectedPastMonth, setSelectedPastMonth] = useState<number>(todayObj.getMonth() + 1); // 1-12
  const [selectedPastQuarter, setSelectedPastQuarter] = useState<number>(Math.ceil((todayObj.getMonth() + 1) / 3)); // 1-4
  const [showPastRevenueModal, setShowPastRevenueModal] = useState<boolean>(false);

  // Confirmed Upcoming Functions Filter Options (Default 10 Days)
  const [upcomingTimeframe, setUpcomingTimeframe] = useState<'10' | '7' | '15' | '30' | 'all'>('10');
  const [upcomingVenueFilter, setUpcomingVenueFilter] = useState<string>('ALL');

  // CARD 1: OPEN PIPELINE
  // Current Month ('m0'): From Current Date till End of Current Month
  // Next / Following Month ('m1' / 'm2'): Full target calendar month (1st to month-end)
  // All ('all'): All upcoming open proposals from Current Date onward
  const pipelineRevenue = useMemo(() => {
    const tentativeEnquiries = enquiries.filter(e => {
      if (isConfirmedBooking(e)) return false;
      if (
        e.status === 'Cancelled' ||
        e.status === 'Postponed' ||
        e.finalStatus === 'Cancelled' ||
        e.finalStatus === 'Postponed'
      ) {
        return false;
      }

      const isTentativeStage =
        e.status === 'Portfolio Created' ||
        e.status === 'Portfolio Creation' ||
        e.status === 'Quote Shared' ||
        e.status === 'Negotiation' ||
        e.status.includes('Tentative') ||
        e.status === 'Food Trial' ||
        e.finalStatus === 'Tentative';

      if (!isTentativeStage) return false;

      const evDate = (e.eventDate || '').split('T')[0];
      if (!evDate) return false;

      if (revenueHorizon === 'm0') {
        return evDate >= todayLocalStr && evDate <= horizonMonths.m0.endDate;
      }
      if (revenueHorizon === 'm1') {
        return evDate >= horizonMonths.m1.startDate && evDate <= horizonMonths.m1.endDate;
      }
      if (revenueHorizon === 'm2') {
        return evDate >= horizonMonths.m2.startDate && evDate <= horizonMonths.m2.endDate;
      }
      // 'all' -> all active open pipeline from current date onward
      return evDate >= todayLocalStr;
    });

    const totalEstimated = tentativeEnquiries.reduce(
      (sum, e) => sum + getEnquiryTotalRevenue(e),
      0
    );
    const totalExpectedPax = tentativeEnquiries.reduce(
      (sum, e) => sum + (e.expPax || e.gPax || 0),
      0
    );

    const periodDescription =
      revenueHorizon === 'm0'
        ? `${formatDisplayDate(todayLocalStr)} – ${formatDisplayDate(horizonMonths.m0.endDate)} (${horizonMonths.m0.shortLabel} remaining)`
        : revenueHorizon === 'm1'
        ? `${horizonMonths.m1.fullLabel} (01 ${horizonMonths.m1.shortLabel} – ${horizonMonths.m1.lastDay} ${horizonMonths.m1.shortLabel})`
        : revenueHorizon === 'm2'
        ? `${horizonMonths.m2.fullLabel} (01 ${horizonMonths.m2.shortLabel} – ${horizonMonths.m2.lastDay} ${horizonMonths.m2.shortLabel})`
        : `All upcoming dates from ${formatDisplayDate(todayLocalStr)}`;

    return {
      count: tentativeEnquiries.length,
      totalAmount: totalEstimated,
      totalPax: totalExpectedPax,
      tentativeEnquiries,
      periodDescription,
    };
  }, [enquiries, revenueHorizon, todayLocalStr, horizonMonths]);

  // Available calendar years for past revenue selection
  const availableYears = useMemo(() => {
    const currentY = new Date().getFullYear();
    const yearSet = new Set<number>([currentY, currentY - 1, currentY + 1]);
    enquiries.forEach(e => {
      const c = parseEventCalendar(e.eventDate);
      if (c) yearSet.add(c.year);
    });
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [enquiries]);

  // Past Revenue Calculation: Realized from Completed Functions by Calendar Period (Month calendar only, not from Today)
  const pastRevenueData = useMemo(() => {
    const completedList = enquiries.filter(isCompletedBooking);

    const filtered = completedList.filter(e => {
      const cal = parseEventCalendar(e.eventDate);
      if (!cal) return false;

      if (pastRevenuePeriodType === 'monthly') {
        return cal.year === selectedPastYear && cal.month === selectedPastMonth;
      }
      if (pastRevenuePeriodType === 'quarterly') {
        return cal.year === selectedPastYear && cal.quarter === selectedPastQuarter;
      }
      if (pastRevenuePeriodType === 'yearly') {
        return cal.year === selectedPastYear;
      }
      if (pastRevenuePeriodType === 'all') {
        return true;
      }
      return true;
    });

    const totalAmount = filtered.reduce((acc, curr) => acc + getEnquiryTotalRevenue(curr), 0);
    const totalPax = filtered.reduce((acc, curr) => acc + (curr.gPax || curr.expPax || 0), 0);
    const allCompletedAmount = completedList.reduce((acc, curr) => acc + getEnquiryTotalRevenue(curr), 0);

    return {
      filteredBookings: filtered,
      allCompletedBookings: completedList,
      totalAmount,
      totalPax,
      count: filtered.length,
      allCount: completedList.length,
      allCompletedAmount,
    };
  }, [enquiries, pastRevenuePeriodType, selectedPastYear, selectedPastMonth, selectedPastQuarter]);

  // All active confirmed enquiries across the database (excluding completed functions which reflect in Past Revenue)
  const allActiveConfirmedEnquiries = useMemo(() => {
    return enquiries.filter(isActiveConfirmedBooking);
  }, [enquiries]);

  // CARD 3: BILLED REVENUE (Strictly Month-to-Date: From 1st of Current Month till Today — Overall Sales Done for the Month)
  const allInvoicedEnquiries = useMemo(() => {
    return enquiries.filter(e => {
      if (e.status === 'Cancelled' || e.finalStatus === 'Cancelled') return false;
      return hasTaxInvoice(e);
    });
  }, [enquiries]);

  const confirmedInvoicedRevenue = useMemo(() => {
    const inHorizonEnquiries = allInvoicedEnquiries.filter(e => {
      const evDate = (e.eventDate || '').split('T')[0];
      if (!evDate) return false;
      return evDate >= horizonMonths.m0.startDate && evDate <= todayLocalStr;
    });

    const totalInvoicedAmount = inHorizonEnquiries.reduce(
      (sum, e) => sum + getEnquiryInvoicedRevenue(e),
      0
    );

    const totalPax = inHorizonEnquiries.reduce(
      (sum, e) => sum + (e.gPax || e.expPax || 0),
      0
    );

    const invoiceCount = inHorizonEnquiries.reduce((sum, e) => {
      const count = e.invoices?.filter(inv => inv.invoiceType === 'Tax Invoice').length || 0;
      return sum + count;
    }, 0);

    const mtdRangeLabel = `${formatDisplayDate(horizonMonths.m0.startDate)} – ${formatDisplayDate(todayLocalStr)}`;

    return {
      count: inHorizonEnquiries.length,
      invoiceCount,
      totalAmount: totalInvoicedAmount,
      totalPax,
      inHorizonEnquiries,
      allInvoicedCount: allInvoicedEnquiries.length,
      mtdRangeLabel,
    };
  }, [allInvoicedEnquiries, horizonMonths, todayLocalStr]);

  // Today's date string for comparison
  const todayStr = todayLocalStr;

  // CARD 2: CONFIRMED BOOKINGS (Contracted Value on Schedule — Full Calendar Month 1st to 30th/31st)
  const allForecastableEnquiries = useMemo(() => {
    return enquiries.filter(e => {
      if (!isConfirmedBooking(e)) return false;
      const rev = getEnquiryTotalRevenue(e);
      return rev > 0;
    });
  }, [enquiries]);

  const forecastedRevenue = useMemo(() => {
    const inHorizonEnquiries = allForecastableEnquiries.filter(e => {
      const evDate = (e.eventDate || '').split('T')[0];
      if (!evDate) return false;

      if (forecastRevenueHorizon === 'm0') {
        return evDate >= horizonMonths.m0.startDate && evDate <= horizonMonths.m0.endDate;
      }
      if (forecastRevenueHorizon === 'm1') {
        return evDate >= horizonMonths.m1.startDate && evDate <= horizonMonths.m1.endDate;
      }
      if (forecastRevenueHorizon === 'm2') {
        return evDate >= horizonMonths.m2.startDate && evDate <= horizonMonths.m2.endDate;
      }
      return true; // 'all'
    });

    const totalForecastAmount = inHorizonEnquiries.reduce(
      (sum, e) => sum + getEnquiryTotalRevenue(e),
      0
    );

    const totalPax = inHorizonEnquiries.reduce(
      (sum, e) => sum + (e.gPax || e.expPax || 0),
      0
    );

    const periodDescription =
      forecastRevenueHorizon === 'm0'
        ? `${horizonMonths.m0.fullLabel} (01 ${horizonMonths.m0.shortLabel} – ${horizonMonths.m0.lastDay} ${horizonMonths.m0.shortLabel})`
        : forecastRevenueHorizon === 'm1'
        ? `${horizonMonths.m1.fullLabel} (01 ${horizonMonths.m1.shortLabel} – ${horizonMonths.m1.lastDay} ${horizonMonths.m1.shortLabel})`
        : forecastRevenueHorizon === 'm2'
        ? `${horizonMonths.m2.fullLabel} (01 ${horizonMonths.m2.shortLabel} – ${horizonMonths.m2.lastDay} ${horizonMonths.m2.shortLabel})`
        : 'All scheduled dates';

    return {
      count: inHorizonEnquiries.length,
      confirmedCount: inHorizonEnquiries.length,
      tentativeCount: 0,
      totalAmount: totalForecastAmount,
      totalPax,
      inHorizonEnquiries,
      allForecastCount: allForecastableEnquiries.length,
      periodDescription,
    };
  }, [allForecastableEnquiries, forecastRevenueHorizon, horizonMonths]);

  // Backward compatibility alias for any existing references
  const confirmedRevenue = confirmedInvoicedRevenue;

  // 5. Cashier Card Calculations (Today's Advances & Final Settlements across Cash, UPI/Card, Bank/NEFT/Cheque, BTC)
  const cashierSummary = useMemo(
    () => summarizeCashierShiftReceipts(paymentReceipts || [], enquiries, todayStr),
    [paymentReceipts, enquiries, todayStr]
  );

  // 4. Pending Follow-Ups (Follow up date <= Today and event is in future/active)
  // If the FUNCTION IS CONFIRMED or COMPLETED, there needn't be any followup!
  const pendingFollowUps = useMemo(() => {
    return enquiries.filter(e => {
      if (
        isActiveConfirmedBooking(e) ||
        isCompletedBooking(e) ||
        e.status === 'Confirmed' ||
        e.status === 'Advance Paid (EXCLUSIVE LOCK)' ||
        e.status === 'Balance Paid' ||
        e.status === 'Function Completed' ||
        e.status === 'Function Completed and Gift Sent' ||
        e.finalStatus === 'Confirmed' ||
        e.finalStatus === 'Exclusive Lock' ||
        e.finalStatus === 'Completed' ||
        e.finalStatus === 'Archived' ||
        e.status === 'Cancelled' ||
        e.status === 'Postponed' ||
        e.finalStatus === 'Cancelled' ||
        e.finalStatus === 'Postponed'
      ) {
        return false;
      }
      if (e.noFollowUpRequired) return false;

      const activeNextDate = getActiveNextFollowUpDate(e);
      return Boolean(activeNextDate && isOverdueOrToday(activeNextDate));
    });
  }, [enquiries]);

  // Quotations nearing expiration within 48 hours (or active pipeline quotes needing prompt action)
  const expiringProposals = useMemo(() => {
    const now = Date.now();
    const fortyEightHoursMs = 48 * 60 * 60 * 1000;
    return enquiries.filter(e => {
      if (
        isActiveConfirmedBooking(e) ||
        isCompletedBooking(e) ||
        e.status === 'Cancelled' ||
        e.status === 'Postponed' ||
        e.finalStatus === 'Cancelled'
      ) {
        return false;
      }
      if (e.validUntil) {
        const validTime = new Date(e.validUntil).getTime();
        const diff = validTime - now;
        return diff > 0 && diff <= fortyEightHoursMs;
      }
      // If quote shared without explicit validUntil, highlight quotes active for 2-5 days
      if (e.status === 'Quote Shared' && e.createdAt) {
        const ageMs = now - new Date(e.createdAt).getTime();
        return ageMs >= 2 * 24 * 3600 * 1000 && ageMs <= 5 * 24 * 3600 * 1000;
      }
      return false;
    });
  }, [enquiries]);

  // Confirmed Upcoming Functions Data Table (Default 10 Days, with Filter Options)
  const upcomingConfirmedFunctions = useMemo(() => {
    const daysMax =
      upcomingTimeframe === '7'
        ? 7
        : upcomingTimeframe === '10'
        ? 10
        : upcomingTimeframe === '15'
        ? 15
        : upcomingTimeframe === '30'
        ? 30
        : 99999;

    return enquiries
      .filter(e => {
        if (!isConfirmedBooking(e)) return false;

        // Venue filter
        if (upcomingVenueFilter !== 'ALL' && e.hallId !== upcomingVenueFilter) {
          return false;
        }

        // Timeframe filter
        if (upcomingTimeframe === 'all') return true;
        return isWithinNextDays(e.eventDate, 0, daysMax);
      })
      .sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime());
  }, [enquiries, upcomingTimeframe, upcomingVenueFilter]);

  // 6. Enquiry Status & Pax Breakdown (buckets every booking including Published/Closed into its milestone)
  const statusPaxBreakdown = useMemo(() => {
    const breakdown: Record<
      PipelineStage,
      { count: number; totalExpPax: number; totalGPax: number; totalVal: number; enquiries: Enquiry[] }
    > = {} as any;

    PIPELINE_STAGES.forEach(st => {
      breakdown[st] = { count: 0, totalExpPax: 0, totalGPax: 0, totalVal: 0, enquiries: [] };
    });

    enquiries.forEach(e => {
      const bucket = resolvePipelineMilestoneBucket(e);
      if (breakdown[bucket]) {
        breakdown[bucket].count += 1;
        breakdown[bucket].totalExpPax += e.expPax || e.gPax || 0;
        breakdown[bucket].totalGPax += e.gPax || 0;
        breakdown[bucket].totalVal += getEnquiryTotalRevenue(e);
        breakdown[bucket].enquiries.push(e);
      }
    });

    return breakdown;
  }, [enquiries]);

  return (
    <div id="analytics-dashboard" className="space-y-6">
      {/* TIER 1: SALES & REVENUE PERFORMANCE (3-COLUMN SALES FUNNEL: PIPELINE -> CONFIRMED -> BILLED) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-teal-700" />
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Sales &amp; Revenue Overview
            </h2>
          </div>
          {onNavigateToReports && (
            <button
              onClick={onNavigateToReports}
              className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 flex items-center gap-1 hover:underline cursor-pointer"
            >
              <span>Past Revenue History &amp; Reports</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4.5">
          {/* CARD 1: OPEN PIPELINE (Today till End of Current Month | Next Month | Following Month | All) */}
          <div
            onClick={() => {
              setDrawerState({
                isOpen: true,
                title: 'Open Pipeline (Tentative Proposals & Quotes)',
                subtitle: `Prospective business and unconfirmed banquet proposals (${pipelineRevenue.periodDescription})`,
                customFilteredEnquiries: pipelineRevenue.tentativeEnquiries,
              });
            }}
            className="p-4 bg-white border border-sky-200 rounded-2xl shadow-sm flex flex-col justify-between relative overflow-hidden group hover:border-teal-400 transition-colors cursor-pointer"
          >
            <div>
              {/* Header */}
              <div className="mb-2.5">
                <span className="text-xs font-bold text-teal-700 uppercase tracking-wider block">
                  Open Pipeline
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">Tentative banquet proposals &amp; open inquiries</p>
              </div>

              {/* Calendar Month Toggle Pills (Current Month | Next Month | Following Month | All) */}
              <div
                onClick={e => e.stopPropagation()}
                className="flex bg-sky-100/80 rounded-lg p-0.5 border border-sky-200 text-[10px] w-full mb-3"
              >
                {horizonMonths.list.map(m => (
                  <button
                    key={m.key}
                    onClick={() => setRevenueHorizon(m.key)}
                    className={`flex-1 py-1 px-1 rounded-md font-bold transition-all text-center cursor-pointer whitespace-nowrap ${
                      revenueHorizon === m.key
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title={
                      m.key === 'm0'
                        ? `${m.fullLabel} — From today (${formatDisplayDate(todayLocalStr)}) till ${m.lastDay} ${m.shortLabel}`
                        : `${m.fullLabel} (01 ${m.shortLabel} – ${m.lastDay} ${m.shortLabel})`
                    }
                  >
                    {m.shortLabel}
                  </button>
                ))}
                <button
                  onClick={() => setRevenueHorizon('all')}
                  className={`flex-1 py-1 px-1 rounded-md font-bold transition-all text-center cursor-pointer whitespace-nowrap ${
                    revenueHorizon === 'all'
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title={`All upcoming proposals from ${formatDisplayDate(todayLocalStr)}`}
                >
                  All
                </button>
              </div>
            </div>

            <div>
              <div className={`text-2xl font-extrabold font-mono tabular-nums tracking-tight mb-2 ${canSeeFinancials ? 'text-teal-700' : 'text-rose-700'}`}>
                {canSeeFinancials ? formatINR(pipelineRevenue.totalAmount) : REDACTED_TEXT}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2.5 border-t border-sky-100">
                <span className="font-semibold text-teal-800 truncate">{pipelineRevenue.count} Active Quotes</span>
                <span className="font-mono tabular-nums truncate">{formatIndianNumber(pipelineRevenue.totalPax)} Exp. Pax</span>
              </div>
            </div>
          </div>

          {/* CARD 2: CONFIRMED BOOKINGS (Full Month 1–30/31 | Next Month | Following Month | All) */}
          <div
            onClick={() => {
              setDrawerState({
                isOpen: true,
                title: 'Confirmed Bookings (Contracted Value on Schedule)',
                subtitle: `Calendar reservations with signed contracts and locked event dates (${forecastedRevenue.periodDescription})`,
                customFilteredEnquiries: forecastedRevenue.inHorizonEnquiries,
              });
            }}
            className="p-4 bg-white border border-sky-200 rounded-2xl shadow-sm flex flex-col justify-between relative overflow-hidden group hover:border-cyan-400 transition-all cursor-pointer"
          >
            <div>
              {/* Header */}
              <div className="mb-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-cyan-800 uppercase tracking-wider block">
                    Confirmed Bookings
                  </span>
                  {canSeeFinancials && (
                    <button
                      onClick={e => {
                        e.stopPropagation();
                        setShowForecastBreakdownModal(true);
                      }}
                      className="text-cyan-600 hover:text-cyan-800 p-0.5 rounded hover:bg-cyan-50 transition-colors cursor-pointer"
                      title="View full audit of confirmed event contracts and schedules"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">Contracted event value on schedule</p>
              </div>

              {/* Calendar Month Toggle Pills (Current Month | Next Month | Following Month | All) */}
              <div
                onClick={e => e.stopPropagation()}
                className="flex bg-cyan-50 rounded-lg p-0.5 border border-cyan-200 text-[10px] w-full mb-3"
              >
                {horizonMonths.list.map(m => (
                  <button
                    key={m.key}
                    onClick={() => setForecastRevenueHorizon(m.key)}
                    className={`flex-1 py-1 px-1 rounded-md font-bold transition-all text-center cursor-pointer whitespace-nowrap ${
                      forecastRevenueHorizon === m.key
                        ? 'bg-cyan-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-cyan-900'
                    }`}
                    title={`${m.fullLabel} — Full month (01 ${m.shortLabel} – ${m.lastDay} ${m.shortLabel})`}
                  >
                    {m.shortLabel}
                  </button>
                ))}
                <button
                  onClick={() => setForecastRevenueHorizon('all')}
                  className={`flex-1 py-1 px-1 rounded-md font-bold transition-all text-center cursor-pointer whitespace-nowrap ${
                    forecastRevenueHorizon === 'all'
                      ? 'bg-cyan-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-cyan-900'
                  }`}
                  title="All scheduled confirmed bookings"
                >
                  All
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between mb-1.5">
                <div className={`text-2xl font-extrabold font-mono tabular-nums tracking-tight ${canSeeFinancials ? 'text-cyan-800' : 'text-rose-700'}`}>
                  {canSeeFinancials ? formatINR(forecastedRevenue.totalAmount) : REDACTED_TEXT}
                </div>
                {canSeeFinancials && (
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      setShowForecastBreakdownModal(true);
                    }}
                    className="text-[11px] text-cyan-700 hover:text-cyan-900 font-semibold underline underline-offset-2 flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>Audit</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2.5 border-t border-sky-100">
                <span className="text-cyan-800 font-semibold flex items-center gap-1 truncate">
                  <TrendingUp className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                  <span className="truncate">{forecastedRevenue.count} Bookings</span>
                </span>
                <span className="font-mono tabular-nums truncate">{formatIndianNumber(forecastedRevenue.totalPax)} Exp. Pax</span>
              </div>
            </div>
          </div>

          {/* CARD 3: BILLED REVENUE (Strictly Month-to-Date: 1st of Current Month till Today — No Toggle Options) */}
          <div
            onClick={() => {
              setDrawerState({
                isOpen: true,
                title: `Billed Revenue — ${horizonMonths.m0.fullLabel} (Month-to-Date)`,
                subtitle: `Overall banquet sales billed from beginning of month till date (${confirmedInvoicedRevenue.mtdRangeLabel})`,
                customFilteredEnquiries: confirmedInvoicedRevenue.inHorizonEnquiries,
              });
            }}
            className="p-4 bg-white border border-sky-200 rounded-2xl shadow-sm flex flex-col justify-between relative overflow-hidden group hover:border-emerald-400 transition-all cursor-pointer"
          >
            <div>
              {/* Header */}
              <div className="mb-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider block">
                    Billed Revenue
                  </span>
                  {canSeeFinancials && (
                    <button
                      onClick={e => {
                        e.stopPropagation();
                        setShowInvoicedBreakdownModal(true);
                      }}
                      className="text-emerald-600 hover:text-emerald-800 p-0.5 rounded hover:bg-emerald-50 transition-colors cursor-pointer"
                      title="View Month-to-Date audit & breakdown of final invoiced revenues"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-emerald-600 font-medium mt-0.5">Overall sales done for the month</p>
              </div>

              {/* Clean Fixed MTD Scope Line (No Toggle Buttons) */}
              <div className="flex items-center justify-between py-1.5 mb-3 border-b border-emerald-100/80 text-[11px] text-slate-600">
                <span className="font-medium text-emerald-800 whitespace-nowrap">
                  Month-to-Date ({horizonMonths.m0.shortLabel})
                </span>
                <span className="font-mono tabular-nums text-[10px] text-slate-500 whitespace-nowrap">
                  01 {horizonMonths.m0.shortLabel} – {String(todayObj.getDate()).padStart(2, '0')} {horizonMonths.m0.shortLabel}
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between mb-1.5">
                <div className={`text-2xl font-extrabold font-mono tabular-nums tracking-tight ${canSeeFinancials ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {canSeeFinancials ? formatINR(confirmedInvoicedRevenue.totalAmount) : REDACTED_TEXT}
                </div>
                {canSeeFinancials && (
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      setShowInvoicedBreakdownModal(true);
                    }}
                    className="text-[11px] text-emerald-700 hover:text-emerald-900 font-semibold underline underline-offset-2 flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>Audit</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2.5 border-t border-sky-100">
                <span className="text-emerald-700 font-semibold flex items-center gap-1 truncate">
                  <FileCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="truncate">{confirmedInvoicedRevenue.count} Invoiced</span>
                </span>
                <span className="font-mono tabular-nums truncate">{formatIndianNumber(confirmedInvoicedRevenue.totalPax)} G.Pax</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* TIER 2: TODAY'S OPERATIONS & FRONT DESK (2-COLUMN GRID) */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-teal-700" />
          <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Today's Operations &amp; Front Desk
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4.5">
          {/* CARD 4: ACTION PRIORITY DESK (Formerly Follow-Ups) */}
          <div
            onClick={() => {
              setDrawerState({
                isOpen: true,
                title: 'Action Priority Desk (Lead SLA Queue)',
                subtitle: 'Overdue client callbacks and quotations nearing 48-hour expiration',
                customFilteredEnquiries: [...pendingFollowUps, ...expiringProposals.filter(ep => !pendingFollowUps.some(pf => pf.id === ep.id))],
              });
            }}
            className="p-5 bg-white border border-sky-200 rounded-2xl shadow-sm flex flex-col justify-between relative overflow-hidden group hover:border-rose-400 transition-colors cursor-pointer"
          >
            <div>
              {/* Header */}
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <span className="text-xs font-bold text-rose-700 uppercase tracking-wider flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Action Priority Desk</span>
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">Lead follow-up queue &amp; SLA warnings</p>
                </div>

                {/* Priority Indicator Status Badge */}
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border flex items-center gap-1 ${
                  pendingFollowUps.length + expiringProposals.length > 0
                    ? 'bg-rose-100 text-rose-800 border-rose-300'
                    : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${pendingFollowUps.length + expiringProposals.length > 0 ? 'bg-rose-600' : 'bg-emerald-600'}`} />
                  <span>{pendingFollowUps.length + expiringProposals.length > 0 ? 'Action Priority' : 'All Clear'}</span>
                </span>
              </div>

              {/* SLA Alerts Strip */}
              <div className="grid grid-cols-2 gap-2 mb-3">
                <div className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                  pendingFollowUps.length > 0
                    ? 'bg-rose-50/80 border-rose-200 text-rose-900'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}>
                  <Phone className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <div>
                    <span className="text-xs font-bold font-mono block leading-none">
                      {pendingFollowUps.length} Overdue
                    </span>
                    <span className="text-[10px] text-slate-500 mt-0.5 block">Client Callbacks</span>
                  </div>
                </div>

                <div className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                  expiringProposals.length > 0
                    ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}>
                  <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <div>
                    <span className="text-xs font-bold font-mono block leading-none">
                      {expiringProposals.length} Expiring
                    </span>
                    <span className="text-[10px] text-slate-500 mt-0.5 block">Quotes in 48 Hours</span>
                  </div>
                </div>
              </div>

              {/* Lead Queue Preview */}
              <div className="space-y-1.5 mb-3">
                {pendingFollowUps.length === 0 && expiringProposals.length === 0 ? (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-center">
                    <p className="text-xs text-emerald-700 font-medium">All enquiries and quotations are within SLA targets</p>
                  </div>
                ) : (
                  [...pendingFollowUps, ...expiringProposals.filter(ep => !pendingFollowUps.some(pf => pf.id === ep.id))].slice(0, 2).map(pe => (
                    <div
                      key={pe.id}
                      onClick={e => {
                        e.stopPropagation();
                        onSelectEnquiry(pe);
                      }}
                      className="p-2 bg-sky-50/60 hover:bg-sky-100 border border-sky-200 hover:border-teal-400 rounded-xl text-xs flex justify-between items-center cursor-pointer transition-colors"
                    >
                      <div className="truncate mr-2">
                        <strong className="text-slate-800 block truncate text-xs">{pe.guestName}</strong>
                        <span className="text-[10px] text-slate-500 truncate block">{pe.hallName} • Ref #{pe.refNo}</span>
                      </div>
                      <span className="text-[10px] font-mono text-rose-700 font-bold bg-rose-100 px-1.5 py-0.5 rounded shrink-0">
                        SLA Due
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* CTA Button */}
            <div className="pt-2 border-t border-sky-100 flex items-center justify-between">
              <span className="text-[10px] text-slate-400 font-mono">
                {pendingFollowUps.length + expiringProposals.length} active leads pending resolution
              </span>
              <button
                onClick={e => {
                  e.stopPropagation();
                  setDrawerState({
                    isOpen: true,
                    title: 'Action Priority Desk (Lead SLA Queue)',
                    subtitle: 'Overdue client callbacks and quotations nearing 48-hour expiration',
                    customFilteredEnquiries: [...pendingFollowUps, ...expiringProposals.filter(ep => !pendingFollowUps.some(pf => pf.id === ep.id))],
                  });
                }}
                className="px-3 py-1 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-xs rounded-lg border border-rose-200 transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span>Open Lead Queue</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </div>

        {/* CARD 5: CASHIER & SHIFT DESK */}
        <div
          onClick={() => {
            if (canSeeFinancials) setShowCashierModal(true);
          }}
          className={`p-5 bg-white border border-sky-200/90 rounded-2xl shadow-sm flex flex-col justify-between relative overflow-hidden group transition-all ${
            canSeeFinancials ? 'hover:border-amber-400 hover:shadow-md cursor-pointer' : 'opacity-90'
          }`}
        >
          <div>
            {/* Card Title & Recommended Subtitle */}
            <div className="flex items-start justify-between mb-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-amber-900 uppercase tracking-wider block">
                    Cashier &amp; Shift Desk
                  </span>
                  {canSeeFinancials && (
                    <button
                      onClick={e => {
                        e.stopPropagation();
                        setShowCashierModal(true);
                      }}
                      className="text-amber-600 hover:text-amber-800 p-0.5 rounded hover:bg-amber-50 transition-colors cursor-pointer"
                      title="View shift cashier receipts & register reconciliation"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 font-medium">
                  Daily advances, final settlements &amp; counter collections
                </p>
              </div>
              <span className="text-[10px] font-bold text-emerald-700 font-mono">
                Active Shift
              </span>
            </div>

            {/* Shift Intake Metric & Advance Balances */}
            <div className="bg-gradient-to-br from-amber-50/60 to-orange-50/30 rounded-xl p-3 border border-amber-200/70 mb-3">
              <div className="flex items-baseline justify-between mb-1">
                <span className="text-[11px] font-bold text-amber-900 uppercase tracking-wide flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-amber-700" />
                  <span>Shift Intake</span>
                </span>
                <span className="text-[11px] font-mono tabular-nums font-bold text-amber-800">
                  {canSeeFinancials ? `${cashierSummary.receiptCount} Receipts` : REDACTED_TEXT}
                </span>
              </div>
              <div className={`text-2xl font-black font-mono tabular-nums tracking-tight ${canSeeFinancials ? 'text-slate-900' : 'text-rose-700'}`}>
                {canSeeFinancials ? formatINR(cashierSummary.totalCollectedToday) : REDACTED_TEXT}
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-600">
                <span>
                  Advances: <strong className="text-emerald-800">{canSeeFinancials ? formatINR(cashierSummary.advanceTotal) : REDACTED_TEXT}</strong>
                </span>
                <span>
                  Settlements: <strong className="text-indigo-800">{canSeeFinancials ? formatINR(cashierSummary.settlementTotal) : REDACTED_TEXT}</strong>
                </span>
              </div>

              <div className="mt-2 pt-2 border-t border-amber-200/60 flex items-center justify-between text-[11px]">
                <span className="text-slate-600 font-medium">Outstanding Balances:</span>
                <span className={`font-mono tabular-nums font-bold ${canSeeFinancials ? 'text-amber-900' : 'text-rose-700'}`}>
                  {canSeeFinancials ? formatINR(cashierSummary.totalPendingBalance) : REDACTED_TEXT}
                </span>
              </div>
            </div>

            {/* Shift Cash / UPI / Bank Breakdown */}
            <div className="grid grid-cols-3 gap-2 py-2 px-3 bg-slate-50 rounded-xl border border-slate-100 text-[11px] font-mono tabular-nums mb-3">
              <div>
                <span className="text-slate-400 block text-[9px] uppercase tracking-wider">Cash Counter</span>
                <span className={`font-bold ${canSeeFinancials ? 'text-slate-800' : 'text-rose-700'}`}>
                  {canSeeFinancials ? formatINR(cashierSummary.cashTotal) : REDACTED_TEXT}
                </span>
              </div>
              <div className="text-center">
                <span className="text-slate-400 block text-[9px] uppercase tracking-wider">UPI / Card</span>
                <span className={`font-bold ${canSeeFinancials ? 'text-teal-700' : 'text-rose-700'}`}>
                  {canSeeFinancials ? formatINR(cashierSummary.upiCardTotal) : REDACTED_TEXT}
                </span>
              </div>
              <div className="text-right">
                <span className="text-slate-400 block text-[9px] uppercase tracking-wider">Bank / Chq</span>
                <span className={`font-bold ${canSeeFinancials ? 'text-indigo-700' : 'text-rose-700'}`}>
                  {canSeeFinancials ? formatINR(cashierSummary.bankOtherTotal + cashierSummary.btcTotal) : REDACTED_TEXT}
                </span>
              </div>
            </div>
          </div>

          {/* Shift Closing Action CTAs */}
          <div className="pt-3 border-t border-sky-100 flex items-center justify-between gap-2">
            {canSeeFinancials ? (
              <button
                onClick={e => {
                  e.stopPropagation();
                  setShowCashierModal(true);
                }}
                className="text-[11px] text-amber-700 hover:text-amber-900 font-bold flex items-center gap-1 hover:underline cursor-pointer"
              >
                <span>Shift Audit</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span className="text-[11px] text-slate-400 font-mono">Accounts / Admin Scope</span>
            )}
            {canRunNightAudit && (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  setIsNightAuditOpen(true);
                }}
                className="px-3 py-1 bg-indigo-950 hover:bg-indigo-900 text-white font-semibold text-[11px] rounded-lg transition-colors cursor-pointer flex items-center gap-1 whitespace-nowrap"
              >
                <span>Night Audit</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>

      {/* Secondary Operational Analytics: Enquiry Status & Pax Distribution */}
      <div className="p-4 sm:p-5 bg-white border border-sky-200/90 rounded-2xl shadow-sm space-y-3">
        <div className="flex items-center justify-between pb-2.5 border-b border-sky-100">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-teal-600" />
            <h3 className="text-xs sm:text-sm font-bold text-slate-800 uppercase tracking-wider">
              Enquiry Status & Pax Distribution
            </h3>
          </div>
          <span className="text-xs text-slate-500 font-mono font-medium">
            Total Pipeline: {enquiries.length} Enquiries
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {PIPELINE_STAGES.map(st => {
            const data = statusPaxBreakdown[st] || {
              count: 0,
              totalExpPax: 0,
              totalGPax: 0,
              totalVal: 0,
              enquiries: [],
            };

            // Semantic stage accent styling
            const getStageStyle = (stage: string) => {
              switch (stage) {
                case 'Portfolio Created':
                  return { dot: 'bg-sky-500', hoverBorder: 'hover:border-sky-400', badge: 'bg-sky-50 text-sky-800 border-sky-200' };
                case 'Quote Shared':
                  return { dot: 'bg-teal-500', hoverBorder: 'hover:border-teal-400', badge: 'bg-teal-50 text-teal-800 border-teal-200' };
                case 'Negotiation':
                  return { dot: 'bg-amber-500', hoverBorder: 'hover:border-amber-400', badge: 'bg-amber-50 text-amber-800 border-amber-200' };
                case 'Confirmed':
                  return { dot: 'bg-emerald-500', hoverBorder: 'hover:border-emerald-400', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
                case 'Postponed':
                  return { dot: 'bg-amber-600', hoverBorder: 'hover:border-amber-400', badge: 'bg-amber-50 text-amber-900 border-amber-200' };
                case 'Cancelled':
                  return { dot: 'bg-rose-500', hoverBorder: 'hover:border-rose-400', badge: 'bg-rose-50 text-rose-800 border-rose-200' };
                default:
                  return { dot: 'bg-slate-400', hoverBorder: 'hover:border-slate-400', badge: 'bg-slate-50 text-slate-800 border-slate-200' };
              }
            };

            const style = getStageStyle(st);

            return (
              <div
                key={st}
                onClick={() => {
                  setDrawerState({
                    isOpen: true,
                    title: `${st} Enquiries`,
                    subtitle: `All enquiries currently at milestone: ${st}`,
                    filterStage: 'ALL',
                    customFilteredEnquiries: data.enquiries,
                  });
                }}
                className={`p-3 bg-slate-50/70 hover:bg-white border border-sky-200/90 ${style.hoverBorder} rounded-xl flex flex-col justify-between transition-all duration-150 cursor-pointer group shadow-2xs hover:shadow-xs`}
                title={`Click to inspect all "${st}" enquiries in the interactive drawer`}
              >
                {/* Header: Stage Dot, Name, Count & Chevron */}
                <div className="flex items-center justify-between pb-2 border-b border-sky-100">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full ${style.dot} shrink-0 group-hover:scale-125 transition-transform`} />
                    <span className="font-bold text-slate-800 group-hover:text-teal-900 truncate text-xs">
                      {st}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-2 py-0.5 rounded-md font-mono font-bold text-[11px] border ${style.badge}`}>
                      {data.count} Enq
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>

                {/* Body: Headcount & Pipeline Value */}
                <div className="grid grid-cols-2 gap-2 pt-2 font-mono text-[11px]">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-sans font-semibold block">Headcount</span>
                    <span className="font-bold text-slate-700">
                      {formatIndianNumber(data.totalExpPax)} Pax
                    </span>
                    {data.totalGPax > 0 && data.totalGPax !== data.totalExpPax && (
                      <span className="text-[9px] text-slate-400 block font-normal">
                        ({formatIndianNumber(data.totalGPax)} Gtd)
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 uppercase font-sans font-semibold block">Pipeline Value</span>
                    <span className={`font-bold text-xs tabular-nums ${canSeeFinancials ? 'text-teal-800' : 'text-rose-700'}`}>
                      {canSeeFinancials ? formatINR(data.totalVal) : REDACTED_TEXT}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Upcoming Functions Data Table */}
      <div className="p-5 bg-white border border-sky-200 rounded-2xl shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-sky-100">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
              Confirmed Upcoming Functions
            </h3>
            <span className="text-xs text-emerald-700 font-semibold bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
              {upcomingConfirmedFunctions.length} Scheduled
            </span>
          </div>

          {/* Filter Options */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Horizon Filter */}
            <div className="flex items-center gap-1 bg-sky-50 border border-sky-200 rounded-xl p-1">
              <span className="text-[10px] font-bold text-slate-500 px-1.5 uppercase">Horizon:</span>
              {(
                [
                  { id: '10', label: '10 Days' },
                  { id: '7', label: '7 Days' },
                  { id: '15', label: '15 Days' },
                  { id: '30', label: '30 Days' },
                  { id: 'all', label: 'All Upcoming' },
                ] as const
              ).map(opt => (
                <button
                  key={opt.id}
                  onClick={() => setUpcomingTimeframe(opt.id)}
                  className={`px-2 py-1 rounded-lg font-medium transition-all ${
                    upcomingTimeframe === opt.id
                      ? 'bg-emerald-600 text-white font-bold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-sky-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Venue Filter Dropdown */}
            <div className="flex items-center gap-1.5">
              <select
                value={upcomingVenueFilter}
                onChange={e => setUpcomingVenueFilter(e.target.value)}
                className="p-1.5 bg-white border border-sky-200 rounded-xl text-slate-700 text-xs focus:outline-none focus:border-teal-500"
              >
                <option value="ALL">All Venues & Halls</option>
                {venues.map(v => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {upcomingConfirmedFunctions.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs bg-sky-50/40 rounded-xl border border-sky-100">
            No confirmed banquet functions scheduled in the upcoming 10 days horizon.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-sky-200 bg-sky-50/90 text-slate-700 font-bold uppercase tracking-wider">
                  <th className="py-2.5 px-3">Ref No</th>
                  <th className="py-2.5 px-3">Client / Host Name</th>
                  <th className="py-2.5 px-3">Hall / Venue</th>
                  <th className="py-2.5 px-3">Event Date & Time</th>
                  <th className="py-2.5 px-3">Contact Number</th>
                  <th className="py-2.5 px-3 text-right">Guaranteed Pax</th>
                  <th className="py-2.5 px-3 text-center">Payment Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100">
                {upcomingConfirmedFunctions.map(fn => {
                  const daysLeft = getDaysRemaining(fn.eventDate);
                  const isBalanceSettled = fn.status === 'Confirmed' || fn.status === 'Balance Paid' || fn.finalStatus === 'Confirmed';

                  return (
                    <tr
                      key={fn.id}
                      className="hover:bg-sky-50/60 transition-colors"
                    >
                      <td className="py-3 px-3 font-mono font-bold text-teal-700">
                        {fn.refNo}
                      </td>
                      <td className="py-3 px-3">
                        <strong className="text-slate-800 block">{fn.guestName}</strong>
                        <span className="text-[11px] text-slate-500 truncate block">{fn.companyName}</span>
                      </td>
                      <td className="py-3 px-3 text-slate-700 font-medium">
                        {fn.hallName}
                        <span className="block text-[10px] text-slate-400">{fn.seatingArrangement}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-slate-800 font-mono font-bold block">{formatDisplayDate(fn.eventDate)}</span>
                        <span className="text-[10px] text-teal-700 font-mono font-medium">{fn.session} ({daysLeft === 0 ? 'Today' : `in ${daysLeft} days`})</span>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-700">
                        {!canSeeFinancials ? (
                          <div>
                            <span className="text-rose-700 font-bold block">{REDACTED_TEXT}</span>
                            <span className="text-[10px] font-sans text-teal-700 font-semibold block">
                              Owner: {fn.accountHandler || fn.firstContactPerson || 'Banquet Sales'}
                            </span>
                          </div>
                        ) : (
                          fn.guestMobileMain || '—'
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
                        {formatIndianNumber(fn.gPax)} Pax
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                          isBalanceSettled
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-teal-50 text-teal-700 border border-teal-200'
                        }`}>
                          {fn.status === 'Confirmed' ? '✓ Confirmed' : isBalanceSettled ? '✓ Balance Paid' : '⚡ Advance Only'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          onClick={() => onSelectEnquiry(fn)}
                          className="px-3 py-1 bg-sky-50 hover:bg-sky-100 text-teal-700 border border-sky-200 rounded-lg font-semibold transition-colors"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {/* Billed Revenue (Month-to-Date Tax Invoices) Breakdown & Audit Modal */}
      {showInvoicedBreakdownModal && (
        <div
          id="invoiced-revenue-breakdown-modal"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-150"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-emerald-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-sky-100 flex items-center justify-between bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                  <FileCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-bold text-slate-800">
                      Billed Revenue Audit — {horizonMonths.m0.fullLabel} (Month-to-Date)
                    </h2>
                    <span className="text-xs text-emerald-800 font-mono tabular-nums font-bold">
                      · {confirmedInvoicedRevenue.count} functions / {confirmedInvoicedRevenue.invoiceCount} invoices
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Overall banquet sales billed from beginning of the month till date ({confirmedInvoicedRevenue.mtdRangeLabel})
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowInvoicedBreakdownModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Summary Strip (Fixed Month-to-Date Window — No Toggle Options) */}
            <div className="p-5 border-b border-sky-100 bg-sky-50/30 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-slate-700">
                  <span className="font-bold text-slate-800">Accounting Period: </span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-800">
                    {confirmedInvoicedRevenue.mtdRangeLabel}
                  </span>
                  <span className="text-slate-500"> · Beginning of {horizonMonths.m0.fullLabel} till Today</span>
                </div>

                {/* Total Stats in Window */}
                <div className="flex items-center gap-4 bg-white px-4 py-2 rounded-xl border border-emerald-200 text-right">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                      MTD Billed Sales
                    </span>
                    <span className="text-lg font-mono tabular-nums font-extrabold text-emerald-700">
                      {formatINR(confirmedInvoicedRevenue.totalAmount)}
                    </span>
                  </div>
                  <div className="border-l border-sky-200 pl-4">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                      Guaranteed Pax
                    </span>
                    <span className="text-sm font-mono tabular-nums font-bold text-slate-700">
                      {formatIndianNumber(confirmedInvoicedRevenue.totalPax)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Explanatory Help Notice */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-600 bg-emerald-50/70 p-3 rounded-xl border border-emerald-200/60">
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Month-to-Date Sales Rule:</strong> Aggregates overall banquet sales from the 1st of {horizonMonths.m0.fullLabel} through today where a final <strong>GST Tax Invoice</strong> has been issued.
                  </span>
                </div>
                <button
                  onClick={() => {
                    setShowInvoicedBreakdownModal(false);
                    setShowForecastBreakdownModal(true);
                  }}
                  className="px-3 py-1 bg-cyan-700 hover:bg-cyan-800 text-white font-semibold rounded-lg text-xs transition-colors shrink-0 cursor-pointer flex items-center gap-1 whitespace-nowrap"
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>View Confirmed Bookings Audit</span>
                </button>
              </div>
            </div>

            {/* Invoiced Bookings Table (Month-to-Date) */}
            <div className="flex-1 overflow-y-auto p-5">
              {confirmedInvoicedRevenue.inHorizonEnquiries.length === 0 ? (
                <div className="text-center py-12 text-slate-400 bg-sky-50/40 rounded-xl border border-sky-100">
                  <AlertCircle className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  <p className="font-semibold text-sm text-slate-600">
                    No tax-invoiced functions recorded for {confirmedInvoicedRevenue.mtdRangeLabel}.
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Issue a final GST Tax Invoice on completed or current-month functions to reflect in Month-to-Date Billed Revenue.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-sky-200 bg-sky-50/90 text-slate-700 font-bold uppercase tracking-wider">
                      <th className="py-2.5 px-3">Ref No</th>
                      <th className="py-2.5 px-3">Client / Host</th>
                      <th className="py-2.5 px-3">Hall / Venue</th>
                      <th className="py-2.5 px-3">Event Date</th>
                      <th className="py-2.5 px-3">Tax Invoice #</th>
                      <th className="py-2.5 px-3 text-right">Invoiced Amount</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100">
                    {confirmedInvoicedRevenue.inHorizonEnquiries.map(enq => {
                      const invoicedAmount = getEnquiryInvoicedRevenue(enq);
                      const taxInvoices = enq.invoices?.filter(inv => inv.invoiceType === 'Tax Invoice') || [];

                      return (
                        <tr
                          key={enq.id}
                          className="hover:bg-sky-50/60 transition-colors bg-white"
                        >
                          <td className="py-3 px-3 font-mono tabular-nums font-bold text-teal-700 whitespace-nowrap">
                            {enq.refNo}
                          </td>
                          <td className="py-3 px-3">
                            <strong className="text-slate-800 block">{enq.guestName}</strong>
                            {enq.companyName && (
                              <span className="text-[11px] text-slate-500 block truncate">{enq.companyName}</span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <span className="text-slate-800 font-medium block">{enq.hallName}</span>
                            <span className="text-[11px] text-teal-700 font-mono font-medium">{enq.session}</span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="text-slate-800 font-mono tabular-nums font-semibold block">
                              {formatDisplayDate(enq.eventDate)}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="space-y-0.5">
                              {taxInvoices.map(inv => (
                                <span
                                  key={inv.id}
                                  className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-mono font-semibold text-[11px] border border-emerald-200 mr-1"
                                >
                                  {inv.invoiceNo}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                            {formatINR(invoicedAmount)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="text-[11px] font-semibold text-emerald-800">
                              {enq.status}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <button
                              onClick={() => {
                                setShowInvoicedBreakdownModal(false);
                                onSelectEnquiry(enq);
                              }}
                              className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-teal-700 border border-sky-200 rounded-lg font-semibold text-xs transition-colors cursor-pointer"
                            >
                              View Details
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-sky-100 bg-sky-50/40 flex items-center justify-between">
              <div className="text-xs text-slate-500">
                Historical prior-month ledgers are available in Past Revenue History &amp; Reports.
              </div>
              <button
                onClick={() => setShowInvoicedBreakdownModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer"
              >
                Close Audit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmed Bookings (Contracted Schedule) Audit Modal */}
      {showForecastBreakdownModal && (
        <div
          id="forecast-revenue-breakdown-modal"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-150"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-cyan-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-sky-100 flex items-center justify-between bg-gradient-to-r from-cyan-50 via-sky-50 to-teal-50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-700 text-white flex items-center justify-center shadow-sm">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-bold text-slate-800">
                      Confirmed Bookings (Contracted Schedule) Audit
                    </h2>
                    <span className="text-xs text-cyan-800 font-mono tabular-nums font-bold">
                      · {forecastedRevenue.count} in view / {forecastedRevenue.allForecastCount} total
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Contracted event value across full calendar month schedules ({forecastedRevenue.periodDescription})
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowForecastBreakdownModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Controls & Quick Summary */}
            <div className="p-5 border-b border-sky-100 bg-sky-50/30 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {/* Calendar Month Horizon Switcher Tabs */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-bold text-slate-700 mr-1">
                    Calendar Month:
                  </span>
                  {horizonMonths.list.map(m => (
                    <button
                      key={m.key}
                      onClick={() => setForecastRevenueHorizon(m.key)}
                      className={`px-3 py-1.5 rounded-xl font-medium text-xs transition-all cursor-pointer whitespace-nowrap ${
                        forecastRevenueHorizon === m.key
                          ? 'bg-cyan-700 text-white font-bold shadow-xs'
                          : 'bg-white border border-sky-200 text-slate-600 hover:bg-sky-100'
                      }`}
                    >
                      {m.shortLabel} (1–{m.lastDay})
                    </button>
                  ))}
                  <button
                    onClick={() => setForecastRevenueHorizon('all')}
                    className={`px-3 py-1.5 rounded-xl font-medium text-xs transition-all cursor-pointer whitespace-nowrap ${
                      forecastRevenueHorizon === 'all'
                        ? 'bg-cyan-700 text-white font-bold shadow-xs'
                        : 'bg-white border border-sky-200 text-slate-600 hover:bg-sky-100'
                    }`}
                  >
                    All
                  </button>
                </div>

                {/* Total Stats in Window */}
                <div className="flex items-center gap-4 bg-white px-4 py-2 rounded-xl border border-cyan-200 text-right">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                      Contracted Value
                    </span>
                    <span className="text-lg font-mono tabular-nums font-extrabold text-cyan-800">
                      {formatINR(forecastedRevenue.totalAmount)}
                    </span>
                  </div>
                  <div className="border-l border-sky-200 pl-4">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                      Expected Pax
                    </span>
                    <span className="text-sm font-mono tabular-nums font-bold text-slate-700">
                      {formatIndianNumber(forecastedRevenue.totalPax)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Composition Breakdown */}
              <div className="flex items-center justify-between text-xs text-slate-600 bg-cyan-50/70 p-3 rounded-xl border border-cyan-200/60">
                <div className="flex items-center gap-4">
                  <span className="font-semibold text-cyan-900">
                    Active Window: {forecastedRevenue.periodDescription} · {forecastedRevenue.confirmedCount} Confirmed Bookings
                  </span>
                </div>
                <button
                  onClick={() => {
                    setShowForecastBreakdownModal(false);
                    setShowInvoicedBreakdownModal(true);
                  }}
                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs transition-colors shrink-0 cursor-pointer flex items-center gap-1 whitespace-nowrap"
                >
                  <FileCheck className="w-3.5 h-3.5" />
                  <span>View MTD Billed Revenue Audit</span>
                </button>
              </div>
            </div>

            {/* Bookings Table */}
            <div className="flex-1 overflow-y-auto p-5">
              {forecastedRevenue.inHorizonEnquiries.length === 0 ? (
                <div className="text-center py-12 text-slate-400 bg-sky-50/40 rounded-xl border border-sky-100">
                  <AlertCircle className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  <p className="font-semibold text-sm text-slate-600">
                    No confirmed bookings scheduled for {forecastedRevenue.periodDescription}.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-sky-200 bg-sky-50/90 text-slate-700 font-bold uppercase tracking-wider">
                      <th className="py-2.5 px-3">Ref No</th>
                      <th className="py-2.5 px-3">Client / Host</th>
                      <th className="py-2.5 px-3">Hall / Venue</th>
                      <th className="py-2.5 px-3">Event Date</th>
                      <th className="py-2.5 px-3 text-right">Guaranteed Pax</th>
                      <th className="py-2.5 px-3 text-right">Contracted Value</th>
                      <th className="py-2.5 px-3 text-center">Status Stage</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100">
                    {forecastedRevenue.inHorizonEnquiries.map(enq => {
                      const billVal = getEnquiryTotalRevenue(enq);

                      return (
                        <tr
                          key={enq.id}
                          className="hover:bg-sky-50/60 transition-colors bg-white"
                        >
                          <td className="py-3 px-3 font-mono tabular-nums font-bold text-teal-700 whitespace-nowrap">
                            {enq.refNo}
                          </td>
                          <td className="py-3 px-3">
                            <strong className="text-slate-800 block">{enq.guestName}</strong>
                            {enq.companyName && (
                              <span className="text-[11px] text-slate-500 block truncate">{enq.companyName}</span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <span className="text-slate-800 font-medium block">{enq.hallName}</span>
                            <span className="text-[11px] text-teal-700 font-mono font-medium">{enq.session}</span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="text-slate-800 font-mono tabular-nums font-semibold block">
                              {formatDisplayDate(enq.eventDate)}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-700">
                            {formatIndianNumber(enq.gPax || enq.expPax || 0)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-cyan-800">
                            {formatINR(billVal)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="text-[11px] font-semibold text-emerald-700">
                              {enq.status}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <button
                              onClick={() => {
                                setShowForecastBreakdownModal(false);
                                onSelectEnquiry(enq);
                              }}
                              className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-teal-700 border border-sky-200 rounded-lg font-semibold text-xs transition-colors cursor-pointer"
                            >
                              View Details
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-sky-100 bg-sky-50/40 flex items-center justify-between">
              <div className="text-xs text-slate-500">
                Confirmed Bookings aggregates full-month contracted event values from the 1st through month-end.
              </div>
              <button
                onClick={() => setShowForecastBreakdownModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer"
              >
                Close Audit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Past Revenue Audit & Calendar Breakdown Modal */}
      {showPastRevenueModal && (
        <div
          id="past-revenue-breakdown-modal"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-150"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-indigo-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-indigo-100 flex items-center justify-between bg-gradient-to-r from-indigo-50 via-purple-50 to-sky-50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-800">
                      Past Revenue Audit & Calendar Breakdown
                    </h2>
                    <span className="text-xs bg-indigo-100 text-indigo-800 font-mono font-bold px-2.5 py-0.5 rounded-full border border-indigo-300">
                      {pastRevenueData.count} in Period / {pastRevenueData.allCount} Total Completed
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Realized earnings from completed functions filtered by calendar month, quarter, or year (not rolling from today)
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowPastRevenueModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Period Controls & Quick Summary */}
            <div className="p-5 border-b border-indigo-100 bg-indigo-50/20 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                {/* Period Mode Selector Tabs */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider mr-1">
                    Calendar Period:
                  </span>
                  {(
                    [
                      { id: 'monthly', label: 'Monthly Calendar' },
                      { id: 'quarterly', label: 'Quarterly Calendar' },
                      { id: 'yearly', label: 'Yearly Calendar' },
                      { id: 'all', label: 'All Completed (Lifetime)' },
                    ] as const
                  ).map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setPastRevenuePeriodType(tab.id)}
                      className={`px-3 py-1.5 rounded-xl font-medium text-xs transition-all cursor-pointer ${
                        pastRevenuePeriodType === tab.id
                          ? 'bg-indigo-600 text-white font-bold shadow-xs'
                          : 'bg-white border border-sky-200 text-slate-600 hover:bg-sky-50'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Direct Dropdown Calendar Selectors */}
                <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-indigo-200 shadow-xs">
                  <CalendarDays className="w-4 h-4 text-indigo-600" />
                  {pastRevenuePeriodType === 'monthly' && (
                    <div className="flex items-center gap-1.5 text-xs font-medium">
                      <span className="text-slate-500">Month:</span>
                      <select
                        value={selectedPastMonth}
                        onChange={e => setSelectedPastMonth(Number(e.target.value))}
                        className="bg-indigo-50 font-bold text-indigo-900 rounded-lg px-2 py-1 border border-indigo-200 cursor-pointer"
                      >
                        {CALENDAR_MONTHS.map(m => (
                          <option key={m.value} value={m.value}>{m.name}</option>
                        ))}
                      </select>
                      <select
                        value={selectedPastYear}
                        onChange={e => setSelectedPastYear(Number(e.target.value))}
                        className="bg-indigo-50 font-bold text-indigo-900 rounded-lg px-2 py-1 border border-indigo-200 cursor-pointer"
                      >
                        {availableYears.map(y => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {pastRevenuePeriodType === 'quarterly' && (
                    <div className="flex items-center gap-1.5 text-xs font-medium">
                      <span className="text-slate-500">Quarter:</span>
                      <select
                        value={selectedPastQuarter}
                        onChange={e => setSelectedPastQuarter(Number(e.target.value))}
                        className="bg-indigo-50 font-bold text-indigo-900 rounded-lg px-2 py-1 border border-indigo-200 cursor-pointer"
                      >
                        {CALENDAR_QUARTERS.map(q => (
                          <option key={q.value} value={q.value}>{q.label}</option>
                        ))}
                      </select>
                      <select
                        value={selectedPastYear}
                        onChange={e => setSelectedPastYear(Number(e.target.value))}
                        className="bg-indigo-50 font-bold text-indigo-900 rounded-lg px-2 py-1 border border-indigo-200 cursor-pointer"
                      >
                        {availableYears.map(y => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {pastRevenuePeriodType === 'yearly' && (
                    <div className="flex items-center gap-1.5 text-xs font-medium">
                      <span className="text-slate-500">Year:</span>
                      <select
                        value={selectedPastYear}
                        onChange={e => setSelectedPastYear(Number(e.target.value))}
                        className="bg-indigo-50 font-bold text-indigo-900 rounded-lg px-2 py-1 border border-indigo-200 cursor-pointer"
                      >
                        {availableYears.map(y => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {pastRevenuePeriodType === 'all' && (
                    <span className="text-xs text-indigo-800 font-semibold px-2 py-1">
                      Lifetime Realized Accounting
                    </span>
                  )}
                </div>
              </div>

              {/* 4 Summary Metric Badges */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white p-3 rounded-xl border border-indigo-100 shadow-xs">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Realized Past Revenue
                  </span>
                  <span className="text-lg font-mono font-extrabold text-indigo-700 block mt-0.5">
                    {formatINR(pastRevenueData.totalAmount)}
                  </span>
                </div>

                <div className="bg-white p-3 rounded-xl border border-indigo-100 shadow-xs">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Completed Functions
                  </span>
                  <span className="text-lg font-mono font-bold text-slate-800 block mt-0.5">
                    {pastRevenueData.count} Events
                  </span>
                </div>

                <div className="bg-white p-3 rounded-xl border border-indigo-100 shadow-xs">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Total Pax Hosted
                  </span>
                  <span className="text-lg font-mono font-bold text-slate-800 block mt-0.5">
                    {formatIndianNumber(pastRevenueData.totalPax)} Guests
                  </span>
                </div>

                <div className="bg-white p-3 rounded-xl border border-indigo-100 shadow-xs">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Avg Yield / Function
                  </span>
                  <span className="text-lg font-mono font-bold text-indigo-900 block mt-0.5">
                    {formatINR(pastRevenueData.count > 0 ? Math.round(pastRevenueData.totalAmount / pastRevenueData.count) : 0)}
                  </span>
                </div>
              </div>

              {/* Calendar Logic Explanatory Notice */}
              <div className="flex items-start gap-2 text-xs text-slate-600 bg-indigo-50/70 p-3 rounded-xl border border-indigo-200/60">
                <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Calendar Month / Accounting Period Logic:</strong> Completed functions are reconciled strictly by event date calendar month, quarter, or year. Unlike pipeline cards which count rolling days from today, this ensures strict alignment with hotel accounting statements and tax periods.
                </span>
              </div>
            </div>

            {/* Completed Functions Table */}
            <div className="flex-1 overflow-y-auto p-5">
              {pastRevenueData.filteredBookings.length === 0 ? (
                <div className="text-center py-12 text-slate-400 bg-indigo-50/30 rounded-xl border border-indigo-100">
                  <History className="w-8 h-8 mx-auto mb-2 text-indigo-300" />
                  <p className="font-semibold text-sm text-slate-700">
                    No completed functions found for this selected calendar period.
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {pastRevenueData.allCount > 0
                      ? `There are ${pastRevenueData.allCount} completed functions in other periods (${formatINR(pastRevenueData.allCompletedAmount)} total). Switch the month/year or select "All Completed" to inspect them.`
                      : "Once an event's pipeline stage is updated to 'Function Completed' or 'Function Completed and Gift Sent', it will appear here."}
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-indigo-200 bg-indigo-50/80 text-slate-700 font-bold uppercase tracking-wider">
                      <th className="py-2.5 px-3">Ref No</th>
                      <th className="py-2.5 px-3">Client / Host</th>
                      <th className="py-2.5 px-3">Hall & Session</th>
                      <th className="py-2.5 px-3">Event Date</th>
                      <th className="py-2.5 px-3 text-right">Pax Hosted</th>
                      <th className="py-2.5 px-3 text-right">Realized Revenue</th>
                      <th className="py-2.5 px-3 text-center">Settlement</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-indigo-100">
                    {pastRevenueData.filteredBookings.map(enq => {
                      const billVal = getEnquiryTotalRevenue(enq);
                      const cal = parseEventCalendar(enq.eventDate);

                      return (
                        <tr
                          key={enq.id}
                          className="hover:bg-indigo-50/50 bg-white transition-colors"
                        >
                          <td className="py-3 px-3 font-mono font-bold text-indigo-700 whitespace-nowrap">
                            {enq.refNo}
                          </td>
                          <td className="py-3 px-3">
                            <strong className="text-slate-800 block">{enq.guestName}</strong>
                            {enq.companyName && (
                              <span className="text-[11px] text-slate-500 block truncate">{enq.companyName}</span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <span className="text-slate-800 font-medium block">{enq.hallName}</span>
                            <span className="text-[11px] text-indigo-700 font-mono font-medium">{enq.session}</span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="text-slate-800 font-mono font-semibold block">
                              {formatDisplayDate(enq.eventDate)}
                            </span>
                            {cal && (
                              <span className="text-[10px] font-mono text-slate-400">
                                {CALENDAR_MONTHS[cal.month - 1]?.short} {cal.year} • Q{cal.quarter}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-medium text-slate-700">
                            {formatIndianNumber(enq.gPax || enq.expPax || 0)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-indigo-700">
                            {formatINR(billVal)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200">
                              <CheckCheck className="w-3 h-3 text-indigo-600" />
                              <span>{enq.status}</span>
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <button
                              onClick={() => {
                                setShowPastRevenueModal(false);
                                onSelectEnquiry(enq);
                              }}
                              className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg font-semibold text-xs transition-colors cursor-pointer"
                            >
                              View Details
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-indigo-100 bg-indigo-50/40 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                Lifetime Realized Revenue across all {pastRevenueData.allCount} completed functions:{' '}
                <strong className="text-indigo-800 font-mono">{formatINR(pastRevenueData.allCompletedAmount)}</strong>
              </div>
              <button
                onClick={() => setShowPastRevenueModal(false)}
                className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
              >
                Close Audit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cashier Desk & Shift Audit Modal */}
      {showCashierModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-amber-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-amber-700 via-amber-800 to-slate-900 text-white px-6 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-300">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base tracking-wide flex items-center gap-2">
                    <span>Cashier Desk &amp; Shift Settlement Audit</span>
                  </h3>
                  <p className="text-xs text-amber-100">
                    Daily advances &amp; final settlements by mode (Cash, UPI/Card, Bank/NEFT/Cheque) &amp; outstanding balances
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCashierModal(false)}
                className="p-1.5 rounded-lg text-amber-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Metrics Overview Strip */}
            <div className="p-5 bg-amber-50/50 border-b border-amber-100 space-y-4 shrink-0">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="bg-white p-3 rounded-xl border border-amber-200/80 shadow-xs">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Total Collections Today
                  </span>
                  <span className="text-lg font-mono font-extrabold text-slate-900 block mt-0.5">
                    {formatINR(cashierSummary.totalCollectedToday)}
                  </span>
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    {cashierSummary.advanceCount} Adv · {cashierSummary.settlementCount} Settlement
                  </span>
                </div>

                <div className="bg-white p-3 rounded-xl border border-amber-200/80 shadow-xs">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Cash Collections
                  </span>
                  <span className="text-lg font-mono font-bold text-amber-800 block mt-0.5">
                    {formatINR(cashierSummary.cashTotal)}
                  </span>
                  <span className="text-[10px] text-slate-500 mt-1 block">Physical currency</span>
                </div>

                <div className="bg-white p-3 rounded-xl border border-amber-200/80 shadow-xs">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    UPI / Card / Digital
                  </span>
                  <span className="text-lg font-mono font-bold text-teal-700 block mt-0.5">
                    {formatINR(cashierSummary.upiCardTotal)}
                  </span>
                  <span className="text-[10px] text-slate-500 mt-1 block">POS &amp; UPI QR</span>
                </div>

                <div className="bg-white p-3 rounded-xl border border-indigo-200/80 shadow-xs">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Bank / NEFT / Cheque
                  </span>
                  <span className="text-lg font-mono font-bold text-indigo-700 block mt-0.5">
                    {formatINR(cashierSummary.bankOtherTotal + cashierSummary.btcTotal)}
                  </span>
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    {cashierSummary.btcTotal > 0 ? `Incl. BTC ${formatINR(cashierSummary.btcTotal)}` : 'Bank transfers & cheques'}
                  </span>
                </div>

                <div className="bg-white p-3 rounded-xl border border-amber-200/80 shadow-xs">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Pending Balances Due
                  </span>
                  <span className="text-lg font-mono font-bold text-rose-700 block mt-0.5">
                    {formatINR(cashierSummary.totalPendingBalance)}
                  </span>
                  <span className="text-[10px] text-rose-600 font-semibold mt-1 block">
                    {cashierSummary.pendingCount} bookings to settle
                  </span>
                </div>
              </div>
            </div>

            {/* Receipts & Pending Balances Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* Section 1: Today's Payment Receipts */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center justify-between">
                  <span>Today's Issued Advance &amp; Final Settlement Receipts ({cashierSummary.todayReceipts.length})</span>
                  <span className="text-[11px] font-normal text-slate-400 font-mono">Date: {todayStr}</span>
                </h4>
                {cashierSummary.todayReceipts.length === 0 ? (
                  <div className="p-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                    No payment receipts issued today yet. Receipts logged via Collect Advance or Final Settlement will populate here automatically.
                  </div>
                ) : (
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-100 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                        <th className="py-2 px-3">Receipt #</th>
                        <th className="py-2 px-3">Ref No</th>
                        <th className="py-2 px-3">Guest / Client</th>
                        <th className="py-2 px-3">Type</th>
                        <th className="py-2 px-3">Mode &amp; Ref</th>
                        <th className="py-2 px-3 text-right">Amount</th>
                        <th className="py-2 px-3">Received By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cashierSummary.todayReceipts.map(r => {
                        const isSettlement = (r.paymentType || '').toLowerCase().includes('settlement');
                        return (
                          <tr key={r.id} className="hover:bg-amber-50/40">
                            <td className="py-2 px-3 font-mono font-bold text-amber-900">{r.receiptNo}</td>
                            <td className="py-2 px-3 font-mono text-slate-600">{r.enquiryRefNo}</td>
                            <td className="py-2 px-3 font-medium text-slate-800">{r.guestName}</td>
                            <td className="py-2 px-3">
                              <span
                                className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${
                                  isSettlement
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {r.paymentType || 'Advance'}
                              </span>
                            </td>
                            <td className="py-2 px-3">
                              <span className="font-semibold text-slate-700 block">{r.settlementMode}</span>
                              {r.transactionRef && (
                                <span className="text-[10px] font-mono text-slate-400 block">Ref: {r.transactionRef}</span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                              {formatINR(r.amount)}
                            </td>
                            <td className="py-2 px-3 text-slate-500 text-[11px]">{r.receivedBy}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Section 2: Outstanding Balances */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center justify-between">
                  <span>Banquet Events with Outstanding Balance ({cashierSummary.activeEnquiriesWithBalance.length})</span>
                  <span className="text-[11px] font-mono text-amber-700 font-bold">Total Due: {formatINR(cashierSummary.totalPendingBalance)}</span>
                </h4>
                {cashierSummary.activeEnquiriesWithBalance.length === 0 ? (
                  <div className="p-6 text-center text-emerald-600 bg-emerald-50 rounded-xl border border-emerald-200 text-xs font-semibold">
                    All banquet accounts are 100% settled! No open balances pending collection.
                  </div>
                ) : (
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-100 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                        <th className="py-2 px-3">Ref No</th>
                        <th className="py-2 px-3">Client</th>
                        <th className="py-2 px-3">Event Date</th>
                        <th className="py-2 px-3">Hall</th>
                        <th className="py-2 px-3 text-right">Total Bill</th>
                        <th className="py-2 px-3 text-right">Advance Paid</th>
                        <th className="py-2 px-3 text-right">Balance Due</th>
                        <th className="py-2 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cashierSummary.activeEnquiriesWithBalance.map(e => {
                        const totalBill = getEnquiryTotalRevenue(e);
                        const adv = e.advancePaidAmount || e.advanceAmount || 0;
                        const bal = e.balanceDueAmount || Math.max(0, totalBill - adv);
                        return (
                          <tr key={e.id} className="hover:bg-amber-50/40">
                            <td className="py-2 px-3 font-mono font-bold text-slate-700">#{e.refNo}</td>
                            <td className="py-2 px-3 font-medium text-slate-900">{e.guestName}</td>
                            <td className="py-2 px-3 text-slate-600">{e.eventDate}</td>
                            <td className="py-2 px-3 text-slate-600">{e.hallName}</td>
                            <td className="py-2 px-3 text-right font-mono text-slate-700">{formatINR(totalBill)}</td>
                            <td className="py-2 px-3 text-right font-mono text-emerald-700">{formatINR(adv)}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-rose-700">{formatINR(bal)}</td>
                            <td className="py-2 px-3 text-right">
                              <button
                                onClick={() => {
                                  setShowCashierModal(false);
                                  onSelectEnquiry(e);
                                }}
                                className="px-2 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold text-[10px] transition-colors cursor-pointer"
                              >
                                View / Settle
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-amber-100 bg-amber-50/40 flex items-center justify-between">
              <span className="text-xs text-slate-600">
                Shift Collections Reconciled • Daily Cashier Register
              </span>
              <button
                onClick={() => setShowCashierModal(false)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
              >
                Close Register
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Enquiries Drawer (Click-through from any KPI, Funnel, or Hall rank) */}
      <AnalyticsEnquiriesDrawer
        isOpen={drawerState.isOpen}
        onClose={() => setDrawerState(prev => ({ ...prev, isOpen: false }))}
        title={drawerState.title}
        subtitle={drawerState.subtitle}
        filterStage={drawerState.filterStage}
        filterHallId={drawerState.filterHallId}
        customFilteredEnquiries={drawerState.customFilteredEnquiries}
        onSelectEnquiry={onSelectEnquiry}
        onOpenBEO={enq => onOpenBEO?.(enq)}
        onEditEnquiry={onEditEnquiry}
      />

      {/* Night Audit / Shift Register Closing Modal */}
      <NightAuditModal
        isOpen={isNightAuditOpen}
        onClose={() => setIsNightAuditOpen(false)}
      />
    </div>
  );
};
