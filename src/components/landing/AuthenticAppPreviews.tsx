import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Compass,
  CreditCard,
  DollarSign,
  Eye,
  FileCheck,
  FileDown,
  FileSpreadsheet,
  FileText,
  Info,
  Layers,
  Lock,
  MessageSquare,
  PhoneCall,
  Plus,
  Printer,
  Receipt,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  TrendingUp,
  Unlock,
  User,
  Users,
  UtensilsCrossed,
  Wallet,
  Wrench,
  X,
  Zap,
} from 'lucide-react';

interface PreviewHeaderProps {
  activeModule: 'Dashboard' | 'Calendar' | 'Reports' | 'Settings';
}

const AuthenticAppTopBar: React.FC<PreviewHeaderProps> = ({ activeModule }) => {
  const carouselMap: Record<PreviewHeaderProps['activeModule'], [string, string, string]> = {
    Dashboard: ['Finance', 'Dashboard', 'Calendar'],
    Calendar: ['Dashboard', 'Calendar', 'Reports'],
    Reports: ['Calendar', 'Reports', 'Settings'],
    Settings: ['Reports', 'Settings', 'Engineering'],
  };
  const [leftMod, centerMod, rightMod] = carouselMap[activeModule];

  const renderModIcon = (mod: string, isCenter: boolean) => {
    const cls = `w-3.5 h-3.5 ${isCenter ? 'text-white' : 'text-slate-400'}`;
    if (mod === 'Finance') return <DollarSign className={cls} />;
    if (mod === 'Dashboard') return <TrendingUp className={cls} />;
    if (mod === 'Calendar') return <Calendar className={cls} />;
    if (mod === 'Reports') return <BarChart3 className={cls} />;
    if (mod === 'Settings') return <Settings className={cls} />;
    return <Wrench className={cls} />;
  };

  return (
    <div className="bg-white/95 border-b border-sky-200/80 px-4 py-2.5 flex items-center justify-between gap-3">
      {/* Brand */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-500 via-cyan-600 to-sky-700 p-0.5 shadow-sm flex items-center justify-center">
          <div className="w-full h-full bg-slate-900 rounded-[10px] flex items-center justify-center text-teal-400 font-extrabold text-[13.5px] tracking-tighter">
            VQ
          </div>
        </div>
        <div className="leading-tight">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[15.5px] font-extrabold tracking-tight text-slate-900">VenuQ</span>
            <span className="text-[11px] font-semibold text-teal-700 hidden sm:inline">
              Smart Venue Management
            </span>
          </div>
          <p className="text-[10px] text-slate-500 font-medium hidden sm:block">(Powered by HotQube)</p>
        </div>
      </div>

      {/* Centered 3-Module Carousel */}
      <div className="hidden md:flex items-center gap-1.5 bg-[#f0f7fb] border border-sky-200 rounded-full px-2.5 py-1">
        <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />
        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[12px] font-semibold text-slate-400">
          {renderModIcon(leftMod, false)}
          {leftMod}
        </span>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-700 text-white text-[12px] font-bold shadow-xs">
          {renderModIcon(centerMod, true)}
          {centerMod}
        </span>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[12px] font-semibold text-slate-500">
          {renderModIcon(rightMod, false)}
          {rightMod}
        </span>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
      </div>

      {/* Right Action Cluster */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-[12px] font-semibold text-slate-700">
          <Bell className="w-3.5 h-3.5 text-slate-600" />
          <span>Alerts</span>
        </div>
        <div className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-[12px] font-bold text-indigo-900">
          <MessageSquare className="w-3.5 h-3.5 text-indigo-700" />
          <span>Chat</span>
        </div>
        <div className="flex items-center gap-2 px-2 py-1 rounded-xl bg-slate-100 border border-slate-300">
          <div className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 font-bold text-[11px] flex items-center justify-center shrink-0">
            AM
          </div>
          <div className="text-left leading-tight hidden sm:block">
            <div className="flex items-center gap-1">
              <span className="text-[11px] font-bold text-slate-800">Arjun Menon</span>
              <span className="font-mono text-[9px] px-1 rounded bg-teal-100 text-teal-800 font-bold border border-teal-200">
                TN01
              </span>
            </div>
            <div className="text-[10px] text-slate-500 truncate max-w-[105px]">Grand Meridian Banquets</div>
          </div>
          <ChevronDown className="w-3 h-3 text-slate-500 hidden sm:block" />
        </div>
      </div>
    </div>
  );
};

/**
 * 1. Executive Dashboard Overview Preview (Authentic replica of 02_Dashboard_Overview with realistic banquet data)
 */
export const DashboardOverviewPreview: React.FC = () => {
  const [selectedMonth, setSelectedMonth] = useState<'Nov' | 'Dec' | 'Jan' | 'All'>('Nov');

  const monthMetrics = {
    Nov: {
      pipelineValue: '₹28,45,000',
      quotesCount: '7 Active Quotes',
      pipelinePax: '1,640 Exp. Pax',
      confirmedValue: '₹42,80,000',
      bookingsCount: '9 Bookings',
      confirmedPax: '2,140 Exp. Pax',
      billedValue: '₹18,90,000',
      invoicedCount: '5 Invoiced',
      billedPax: '1,180 G.Pax',
      mtdLabel: 'Month-to-Date (Nov)',
    },
    Dec: {
      pipelineValue: '₹36,20,000',
      quotesCount: '11 Active Quotes',
      pipelinePax: '2,380 Exp. Pax',
      confirmedValue: '₹58,40,000',
      bookingsCount: '14 Bookings',
      confirmedPax: '3,410 Exp. Pax',
      billedValue: '₹24,15,000',
      invoicedCount: '7 Invoiced',
      billedPax: '1,620 G.Pax',
      mtdLabel: 'Peak Muhurtham (Dec)',
    },
    Jan: {
      pipelineValue: '₹21,90,000',
      quotesCount: '6 Active Quotes',
      pipelinePax: '1,290 Exp. Pax',
      confirmedValue: '₹31,50,000',
      bookingsCount: '7 Bookings',
      confirmedPax: '1,780 Exp. Pax',
      billedValue: '₹12,40,000',
      invoicedCount: '4 Invoiced',
      billedPax: '860 G.Pax',
      mtdLabel: 'Pongal Season (Jan)',
    },
    All: {
      pipelineValue: '₹86,55,000',
      quotesCount: '24 Active Quotes',
      pipelinePax: '5,310 Exp. Pax',
      confirmedValue: '₹1,32,70,000',
      bookingsCount: '30 Bookings',
      confirmedPax: '7,330 Exp. Pax',
      billedValue: '₹1,24,60,000',
      invoicedCount: '28 Invoiced',
      billedPax: '6,420 G.Pax',
      mtdLabel: 'FY 2026-27 Realized',
    },
  }[selectedMonth];

  return (
    <div className="rounded-2xl overflow-hidden border border-sky-200 bg-[#f0f7fb] shadow-sm text-slate-800 select-none">
      <AuthenticAppTopBar activeModule="Dashboard" />

      <div className="p-4 sm:p-5 space-y-5">
        {/* Section 1: Sales & Revenue Overview */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[12px] font-extrabold tracking-wide text-slate-800 uppercase">
              <TrendingUp className="w-3.5 h-3.5 text-teal-600" />
              <span>Sales &amp; Revenue Overview</span>
            </div>
            <span className="text-[12px] font-semibold text-teal-700">
              Past Revenue History &amp; Reports &rsaquo;
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {/* Open Pipeline */}
            <div className="bg-white border border-sky-200/90 rounded-2xl p-4 space-y-3 shadow-2xs">
              <div>
                <div className="text-[12px] font-extrabold text-teal-800 uppercase tracking-wide">
                  Open Pipeline
                </div>
                <p className="text-[12px] text-slate-500">Tentative banquet proposals &amp; open inquiries</p>
              </div>
              <div className="grid grid-cols-4 gap-1 bg-sky-50 border border-sky-100 rounded-lg p-0.5 text-[11px] font-bold">
                {(['Nov', 'Dec', 'Jan', 'All'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSelectedMonth(m)}
                    className={`py-1 rounded-md transition-colors cursor-pointer ${
                      selectedMonth === m
                        ? 'bg-teal-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="font-mono tabular-nums text-[26.5px] font-extrabold text-teal-900">
                {monthMetrics.pipelineValue}
              </div>
              <div className="flex items-center justify-between text-[12px] pt-1 border-t border-slate-100">
                <span className="font-bold text-teal-700">{monthMetrics.quotesCount}</span>
                <span className="font-mono tabular-nums text-slate-500">{monthMetrics.pipelinePax}</span>
              </div>
            </div>

            {/* Confirmed Bookings */}
            <div className="bg-white border border-sky-200/90 rounded-2xl p-4 space-y-3 shadow-2xs">
              <div>
                <div className="flex items-center gap-1.5 text-[12px] font-extrabold text-sky-900 uppercase tracking-wide">
                  <span>Confirmed Bookings</span>
                  <Info className="w-3 h-3 text-sky-500" />
                </div>
                <p className="text-[12px] text-slate-500">Contracted event value on schedule</p>
              </div>
              <div className="grid grid-cols-4 gap-1 bg-sky-50 border border-sky-100 rounded-lg p-0.5 text-[11px] font-bold">
                {(['Nov', 'Dec', 'Jan', 'All'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSelectedMonth(m)}
                    className={`py-1 rounded-md transition-colors cursor-pointer ${
                      selectedMonth === m
                        ? 'bg-sky-700 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="flex items-baseline justify-between">
                <span className="font-mono tabular-nums text-[26.5px] font-extrabold text-slate-900">
                  {monthMetrics.confirmedValue}
                </span>
                <span className="text-[12px] font-bold text-sky-800 underline">Audit &rsaquo;</span>
              </div>
              <div className="flex items-center justify-between text-[12px] pt-1 border-t border-slate-100">
                <span className="font-bold text-sky-700 inline-flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" />
                  {monthMetrics.bookingsCount}
                </span>
                <span className="font-mono tabular-nums text-slate-500">{monthMetrics.confirmedPax}</span>
              </div>
            </div>

            {/* Billed Revenue */}
            <div className="bg-white border border-sky-200/90 rounded-2xl p-4 space-y-3 shadow-2xs">
              <div>
                <div className="flex items-center gap-1.5 text-[12px] font-extrabold text-emerald-800 uppercase tracking-wide">
                  <span>Billed Revenue</span>
                  <Info className="w-3 h-3 text-emerald-500" />
                </div>
                <p className="text-[12px] font-semibold text-emerald-700">Overall sales done for the month</p>
              </div>
              <div className="flex items-center justify-between text-[12px] py-1">
                <span className="font-bold text-slate-700">{monthMetrics.mtdLabel}</span>
                <span className="font-mono text-[11px] text-slate-400">01 Nov – 26 Nov</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="font-mono tabular-nums text-[26.5px] font-extrabold text-emerald-800">
                  {monthMetrics.billedValue}
                </span>
                <span className="text-[12px] font-bold text-emerald-800 underline">Audit &rsaquo;</span>
              </div>
              <div className="flex items-center justify-between text-[12px] pt-1 border-t border-slate-100">
                <span className="font-bold text-emerald-700 inline-flex items-center gap-1">
                  <FileCheck className="w-3 h-3" />
                  {monthMetrics.invoicedCount}
                </span>
                <span className="font-mono tabular-nums text-slate-500">{monthMetrics.billedPax}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Today's Operations & Front Desk */}
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-[12px] font-extrabold tracking-wide text-slate-800 uppercase">
            <Clock className="w-3.5 h-3.5 text-teal-600" />
            <span>Today&apos;s Operations &amp; Front Desk</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {/* Action Priority Desk */}
            <div className="bg-white border border-sky-200/90 rounded-2xl p-4 space-y-3 shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-[12px] font-extrabold text-rose-700 uppercase tracking-wide">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                    <span>Action Priority Desk</span>
                  </div>
                  <p className="text-[12px] text-slate-500">Lead follow-up queue &amp; SLA warnings</p>
                </div>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  5 Action Items
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-rose-50/60 border border-rose-200/80 rounded-xl p-2.5 flex items-center gap-2.5">
                  <PhoneCall className="w-4 h-4 text-rose-600 shrink-0" />
                  <div>
                    <div className="text-[13.5px] font-extrabold text-slate-900 font-mono tabular-nums">2 Overdue</div>
                    <div className="text-[11px] text-slate-500">Client Callbacks</div>
                  </div>
                </div>
                <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-2.5 flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <div className="text-[13.5px] font-extrabold text-slate-900 font-mono tabular-nums">3 Expiring</div>
                    <div className="text-[11px] text-slate-500">Quotes in 48 Hours</div>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-[12px]">
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/70">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-800">Dr. Karthik Subramanian</span>
                    <span className="text-slate-500"> · Sapphire Suite · 150 Pax</span>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-rose-700 shrink-0">Callback Due</span>
                </div>
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/70">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-800">Meenakshi Family Reception</span>
                    <span className="text-slate-500"> · Grand Ballroom · 380 Pax</span>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-amber-700 shrink-0">PI Expires 18h</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-[12px]">
                <span className="font-mono text-slate-500">5 active leads pending resolution</span>
                <span className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 font-bold text-rose-800">
                  Open Lead Queue &rsaquo;
                </span>
              </div>
            </div>

            {/* Cashier & Shift Desk */}
            <div className="bg-white border border-sky-200/90 rounded-2xl p-4 space-y-3 shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-[12px] font-extrabold text-amber-900 uppercase tracking-wide">
                    <span>Cashier &amp; Shift Desk</span>
                    <Info className="w-3 h-3 text-amber-600" />
                  </div>
                  <p className="text-[12px] text-slate-500">Daily counter collections &amp; advance deposits</p>
                </div>
                <span className="text-[11px] font-bold text-teal-700 font-mono">Active Shift</span>
              </div>

              <div className="bg-amber-50/50 border border-amber-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-extrabold text-amber-900 uppercase inline-flex items-center gap-1">
                    <Receipt className="w-3.5 h-3.5 text-amber-700" />
                    Shift Intake
                  </span>
                  <span className="font-mono font-bold text-amber-800">6 Receipts</span>
                </div>
                <div className="font-mono tabular-nums text-[26.5px] font-extrabold text-slate-900">₹4,85,000</div>
                <div className="flex items-center justify-between text-[12px] pt-1.5 border-t border-amber-200/70">
                  <span className="font-semibold text-slate-700">Pending Verification Advances:</span>
                  <span className="font-mono tabular-nums font-bold text-amber-900">₹1,51,101</span>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 flex items-center justify-between text-[12px]">
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Cash Counter</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900">₹1,35,000</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">UPI / Card / NEFT</div>
                  <div className="font-mono tabular-nums font-bold text-emerald-700">₹3,50,000</div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-0.5 text-[12px]">
                <span className="font-bold text-amber-800">Shift Audit &rsaquo;</span>
                <span className="px-3 py-1 rounded-lg bg-slate-900 text-white font-bold">Night Audit</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * 2. Monthly Muhurtham Calendar Preview (Authentic replica of 03_Monthly_Muhurtham_Calendar with populated bookings)
 */
export const MuhurthamCalendarPreview: React.FC = () => {
  const days = [
    { num: 15, past: true, tag: 'Audit', events: [{ label: '2 Settled · ₹9.4L', tone: 'slate' }] },
    { num: 16, past: true, tag: 'Audit', events: [{ label: '1 Settled · ₹3.2L', tone: 'slate' }] },
    { num: 17, past: true, tag: 'Audit', events: [] },
    { num: 18, past: true, tag: 'Audit', events: [{ label: 'Corp AGM · 240p', tone: 'slate' }] },
    { num: 19, past: true, muhurtham: true, tag: 'Audit', events: [{ label: '3 Settled · Full', tone: 'slate' }] },
    { num: 20, past: true, tag: 'Audit', events: [{ label: 'Reception · 320p', tone: 'slate' }] },
    { num: 21, past: true, tag: 'Audit', events: [{ label: '2 Settled · ₹11.1L', tone: 'slate' }] },
    { num: 22, past: true, muhurtham: true, tag: 'Audit', events: [{ label: '3 Settled · Peak', tone: 'slate' }] },
    { num: 23, past: true, tag: 'Audit', events: [] },
    { num: 24, past: true, tag: 'Audit', events: [{ label: 'MedCon · 180p', tone: 'slate' }] },
    { num: 25, past: true, tag: 'Audit', events: [{ label: 'Sangeet · 280p', tone: 'slate' }] },
    {
      num: 26,
      today: true,
      tag: '2 Active',
      events: [
        { label: 'Grand Ballroom · Confirmed', tone: 'teal' },
        { label: 'Boardroom · 24p', tone: 'sky' },
      ],
    },
    {
      num: 27,
      tag: '1 Hold',
      events: [{ label: 'Apex Gala · Hold', tone: 'amber' }],
    },
    {
      num: 28,
      weekend: true,
      tag: '3 Booked',
      events: [
        { label: 'Wedding · 380p', tone: 'teal' },
        { label: 'Reception · 140p', tone: 'teal' },
      ],
    },
    {
      num: 29,
      weekend: true,
      muhurtham: true,
      tag: 'Peak',
      events: [
        { label: 'Full House · 3/3', tone: 'teal' },
        { label: 'Yield +22%', tone: 'amber' },
      ],
    },
    { num: 30, tag: 'Free', events: [] },
    { num: 1, nextMonth: true, tag: '1 Booked', events: [{ label: 'Summit · 220p', tone: 'sky' }] },
    {
      num: 2,
      nextMonth: true,
      tag: '2 Booked',
      events: [
        { label: 'Sapphire · 120p', tone: 'teal' },
        { label: 'Ballroom · Hold', tone: 'amber' },
      ],
    },
    {
      num: 3,
      nextMonth: true,
      muhurtham: true,
      tag: 'Peak',
      events: [
        { label: 'Muhurtham · 3/3', tone: 'teal' },
        { label: '₹14.6L Locked', tone: 'teal' },
      ],
    },
    { num: 4, nextMonth: true, tag: '1 Booked', events: [{ label: 'Engagement · 190p', tone: 'sky' }] },
    { num: 5, nextMonth: true, weekend: true, tag: '2 Booked', events: [{ label: 'Gala Dinner · 340p', tone: 'teal' }] },
  ];

  return (
    <div className="rounded-2xl overflow-hidden border border-sky-200 bg-[#f0f7fb] shadow-sm text-slate-800 select-none">
      <AuthenticAppTopBar activeModule="Calendar" />
      <div className="p-4 space-y-3">
        {/* Calendar Toolbar */}
        <div className="bg-white border border-sky-200 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[13.5px] font-bold">
            <span className="px-2.5 py-1 rounded-lg border border-sky-200 text-slate-600">&lsaquo; Prev</span>
            <span className="px-3 py-1 rounded-lg border border-teal-300 bg-teal-50/50 text-slate-900 inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-teal-700" />
              November – 2026
            </span>
            <span className="px-2.5 py-1 rounded-lg border border-sky-200 text-slate-600">Next &rsaquo;</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-1 rounded-lg border border-sky-200 bg-slate-50 text-[12px] text-slate-400 min-w-[190px]">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <span>Search bookings...</span>
          </div>
        </div>

        {/* Month Grid */}
        <div className="bg-white border border-sky-200 rounded-xl overflow-hidden">
          <div className="grid grid-cols-7 border-b border-sky-200 text-center text-[12px] font-bold">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, idx) => (
              <div
                key={d}
                className={`py-1.5 ${
                  idx === 0 || idx === 6 ? 'bg-rose-50/80 text-rose-800' : 'bg-sky-50/70 text-slate-700'
                }`}
              >
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-sky-100">
            {days.map((day, idx) => (
              <div
                key={idx}
                className={`min-h-[82px] p-1.5 flex flex-col justify-between ${
                  day.today
                    ? 'bg-teal-50/50 ring-2 ring-inset ring-teal-500'
                    : day.weekend
                    ? 'bg-rose-50/30'
                    : 'bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1 min-w-0">
                    <span
                      className={`text-[12px] font-bold font-mono tabular-nums ${
                        day.today
                          ? 'w-5 h-5 rounded-full bg-teal-600 text-white inline-flex items-center justify-center'
                          : day.nextMonth
                          ? 'text-slate-400'
                          : day.weekend
                          ? 'text-rose-700'
                          : 'text-slate-800'
                      }`}
                    >
                      {day.num}
                    </span>
                    {day.today && (
                      <span className="text-[9px] font-extrabold px-1 py-0.5 rounded bg-teal-100 text-teal-800 uppercase">
                        Today
                      </span>
                    )}
                    {day.muhurtham && (
                      <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 truncate">
                        ✦ Muhurtham
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">{day.tag}</span>
                </div>
                <div className="space-y-1 mt-1">
                  {day.events.map((ev, eIdx) => (
                    <div
                      key={eIdx}
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded truncate ${
                        ev.tone === 'teal'
                          ? 'bg-teal-600 text-white'
                          : ev.tone === 'amber'
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : ev.tone === 'sky'
                          ? 'bg-sky-100 text-sky-900'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {ev.label}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * 3. Multi-Hall Hourly Timeline Grid (Authentic replica of 04/07_Hourly_Hall_Timeline with live bookings)
 */
export const HourlyHallTimelinePreview: React.FC = () => {
  const hours = ['00', '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23'];

  const halls = [
    {
      name: 'Grand Showcase Ballroom',
      spec: '5,000 sqft • 80 ft x 62 ft',
      mg: 'MG:350',
      status: '2 Confirmed',
      blocks: [
        { start: 8, span: 7, title: 'Meenakshi Wedding Reception', meta: '08:00–15:00 · 380 Pax · Confirmed', tone: 'teal' },
        { start: 18, span: 5, title: 'Apex Tech Annual Gala', meta: '18:00–23:00 · 400 Pax · Confirmed', tone: 'indigo' },
      ],
    },
    {
      name: 'Sapphire Banquet Suite',
      spec: '2,400 sqft • 48 ft x 50 ft',
      mg: 'MG:120',
      status: '1 Hold',
      blocks: [
        { start: 9, span: 8, title: 'MedCare Diagnostics Symposium', meta: '09:00–17:00 · 150 Pax · Tentative Hold', tone: 'amber' },
      ],
    },
    {
      name: 'Executive Boardroom',
      spec: '850 sqft • 25 ft x 34 ft',
      mg: 'MG:20',
      status: '1 Confirmed',
      blocks: [
        { start: 10, span: 4, title: 'Meridian Q4 Board Review', meta: '10:00–14:00 · 24 Pax · Confirmed', tone: 'sky' },
      ],
    },
  ];

  return (
    <div className="rounded-2xl overflow-hidden border border-sky-200 bg-[#f0f7fb] shadow-sm text-slate-800 select-none">
      <AuthenticAppTopBar activeModule="Calendar" />
      <div className="p-4 space-y-3">
        {/* Toolbar */}
        <div className="bg-white border border-sky-200 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
          <div className="flex items-center gap-1.5">
            <span className="p-1.5 rounded-lg border border-sky-200 text-slate-600">
              <ArrowLeft className="w-3.5 h-3.5" />
            </span>
            <span className="px-2.5 py-1 rounded-lg border border-sky-200 font-semibold text-slate-600">&lsaquo; Prev</span>
            <span className="px-3 py-1 rounded-lg border border-teal-300 bg-teal-50/40 font-bold text-slate-900 inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-teal-700" />
              Saturday, 28 Nov 2026 <span className="font-mono text-[11px] text-teal-700">· Wk 48</span>
            </span>
            <span className="px-2.5 py-1 rounded-lg border border-sky-200 font-semibold text-slate-600">Next &rsaquo;</span>
            <span className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 font-bold text-teal-800">Today</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-sky-200 text-[12px] text-slate-400">
              <Search className="w-3 h-3" /> Search Guest, Party, Ref #, Hall...
            </span>
            <span className="px-2.5 py-1 rounded-lg border border-teal-200 bg-teal-50 font-mono text-[12px] font-bold text-teal-900">
              4 Bookings
            </span>
          </div>
        </div>

        {/* 24-Hour Grid */}
        <div className="bg-white border border-sky-200 rounded-xl overflow-x-auto">
          <div className="min-w-[880px]">
            {/* Hour Header */}
            <div className="grid grid-cols-[236px_repeat(24,minmax(24px,1fr))] border-b border-sky-200 bg-sky-50/70">
              <div className="px-3 py-2 border-r border-sky-200 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-extrabold text-slate-800 uppercase">Venue Halls (3)</div>
                  <div className="font-mono text-[10px] text-teal-700">28/11/2026</div>
                </div>
                <Building2 className="w-4 h-4 text-teal-700" />
              </div>
              {hours.map((hr, idx) => {
                const isClosed = hr === '01' || hr === '02';
                return (
                  <div
                    key={hr}
                    className={`py-1.5 text-center border-r border-sky-100 last:border-r-0 ${
                      isClosed ? 'bg-rose-50/70 text-rose-700' : 'text-slate-700'
                    }`}
                  >
                    <div className="font-mono text-[11px] font-bold leading-none">{hr}</div>
                    <div className="text-[9px] font-semibold leading-tight mt-0.5 uppercase">
                      {isClosed ? 'OFF' : idx < 12 ? 'am' : 'pm'}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Hall Rows */}
            {halls.map((hall) => (
              <div
                key={hall.name}
                className="grid grid-cols-[236px_1fr] border-b border-sky-100 last:border-b-0 min-h-[78px]"
              >
                <div className="p-2.5 border-r border-sky-200 flex flex-col justify-between bg-white">
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <div className="text-[12px] font-bold text-slate-900 leading-snug">{hall.name}</div>
                      <div className="text-[10px] text-slate-500">{hall.spec}</div>
                    </div>
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 shrink-0">
                      {hall.mg}
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-[11px] text-teal-700 font-semibold">{hall.status}</span>
                    <span className="text-[11px] font-bold text-teal-700 border border-teal-300 bg-teal-50/40 px-2 py-0.5 rounded-md inline-flex items-center gap-0.5">
                      <Plus className="w-2.5 h-2.5" /> Book
                    </span>
                  </div>
                </div>

                {/* Timeline cells + positioned booking blocks */}
                <div className="relative grid grid-cols-24">
                  {hours.map((hr) => {
                    const isClosed = hr === '01' || hr === '02';
                    return (
                      <div
                        key={hr}
                        className={`border-r border-sky-100 last:border-r-0 ${
                          isClosed ? 'bg-slate-100/90' : ''
                        }`}
                      />
                    );
                  })}
                  {/* Closed strip */}
                  <div
                    className="absolute top-1 bottom-1 flex items-center justify-center bg-slate-200/70 border border-slate-300/60 text-[9px] font-bold text-slate-500 tracking-widest uppercase"
                    style={{ left: `${(1 / 24) * 100}%`, width: `${(2 / 24) * 100}%` }}
                  >
                    <span className="-rotate-90 whitespace-nowrap">CLOSED</span>
                  </div>
                  {/* Event blocks */}
                  {hall.blocks.map((block) => (
                    <div
                      key={block.title}
                      style={{
                        left: `${(block.start / 24) * 100}%`,
                        width: `${(block.span / 24) * 100}%`,
                      }}
                      className={`absolute top-2 bottom-2 rounded-lg px-2 py-1.5 flex flex-col justify-center overflow-hidden shadow-2xs border ${
                        block.tone === 'teal'
                          ? 'bg-teal-600 text-white border-teal-700'
                          : block.tone === 'indigo'
                          ? 'bg-indigo-600 text-white border-indigo-700'
                          : block.tone === 'amber'
                          ? 'bg-amber-100 text-amber-950 border-amber-400'
                          : 'bg-sky-600 text-white border-sky-700'
                      }`}
                    >
                      <div className="text-[11px] font-bold leading-tight truncate">{block.title}</div>
                      <div className="text-[10px] opacity-90 font-mono truncate">{block.meta}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * 4. Guided 3-Step Event Inquiry Preview (Authentic replica of 08_New_Event_Inquiry — filled with data, no John SuperAdmin)
 */
export const NewEventInquiryPreview: React.FC = () => {
  return (
    <div className="rounded-2xl overflow-hidden border border-sky-200 bg-white shadow-sm text-slate-800 select-none">
      {/* Modal Header */}
      <div className="px-4 py-3 bg-[#f4fafd] border-b border-sky-200 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="w-7 h-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center">
            <Calendar className="w-4 h-4 text-teal-700" />
          </div>
          <span className="text-[15.5px] font-extrabold text-slate-900">New Event Inquiry · Ref #26110042</span>
          <span className="text-[12px] text-slate-500 hidden sm:inline">Grand Meridian Banquets (TN01)</span>
          <span className="text-[12px] font-bold text-teal-700">Portfolio Created</span>
        </div>
        <X className="w-4 h-4 text-slate-400" />
      </div>

      {/* 3-Step Tabs */}
      <div className="px-4 border-b border-sky-100 flex items-center gap-5 text-[13.5px] font-semibold">
        <div className="py-2.5 text-teal-700 border-b-2 border-teal-600 inline-flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" />
          <span>01. Client &amp; Venue</span>
        </div>
        <div className="py-2.5 text-slate-500 inline-flex items-center gap-1.5">
          <ClipboardList className="w-3.5 h-3.5" />
          <span>02. Menu, Rates &amp; Add-Ons</span>
        </div>
        <div className="py-2.5 text-slate-500 hidden sm:inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" />
          <span>03. Communications &amp; Follow-Ups (2)</span>
        </div>
      </div>

      {/* Body Grid */}
      <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 bg-white">
        {/* Left: Client Profile */}
        <div className="border border-sky-100 rounded-xl p-3.5 space-y-2.5 bg-slate-50/30">
          <div className="flex items-center justify-between text-[13.5px] font-bold text-slate-800">
            <span className="inline-flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-teal-600" />
              Client Profile &amp; Contact Information
            </span>
            <span className="font-mono text-[11px] text-slate-400">Intake: 2026-11-26</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-[12px]">
            <div>
              <div className="font-semibold text-slate-600 mb-1">Guest / Host Name *</div>
              <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-900">
                Dr. Karthik Subramanian
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-600 mb-1">Company / Account *</div>
              <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-900 truncate">
                MedCare Diagnostics Pvt Ltd
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-600 mb-1">Primary Guest Mobile *</div>
              <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-slate-800">
                +91 98400 71245
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-600 mb-1">Business Source *</div>
              <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800">
                Corporate Repeat Patron
              </div>
            </div>
            <div className="col-span-2">
              <div className="font-semibold text-slate-600 mb-1">Account Handler (Booking Owner) *</div>
              <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-900">
                Priya Sharma (Sr. Sales Manager)
              </div>
            </div>
          </div>
        </div>

        {/* Right: Venue Reservation & Pax Math */}
        <div className="border border-sky-100 rounded-xl p-3.5 space-y-2.5 bg-slate-50/30">
          <div className="flex items-center justify-between text-[13.5px] font-bold text-slate-800">
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-teal-600" />
              Venue Reservation &amp; Guest Guarantees
            </span>
            <span className="font-mono text-[11px] font-bold text-teal-700">Layout MG: 120 Pax</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-[12px]">
            <div>
              <div className="font-semibold text-slate-600 mb-1">Event Date *</div>
              <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono font-bold text-slate-900">
                02-12-2026
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-600 mb-1">Session Time Slot *</div>
              <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono font-bold text-slate-900">
                Custom: 09:00–17:00
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-600 mb-1">Primary Hall / Venue *</div>
              <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-900 truncate">
                Sapphire Banquet Suite (2400 sq ft)
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-600 mb-1">Seating Layout *</div>
              <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-900">
                Theatre
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-600 mb-1">Guaranteed Pax (G.Pax) *</div>
              <div className="px-2.5 py-1.5 rounded-lg border border-teal-300 bg-teal-50/30 font-mono font-bold text-slate-900">
                150
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-600 mb-1">Expected Pax (Exp.Pax)</div>
              <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-slate-600">
                Suggested: 165 (+10%)
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live Billing Footer */}
      <div className="px-4 py-3 bg-[#f4fafd] border-t border-sky-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-[13.5px]">
          <div>
            <div className="text-[11px] text-slate-500">Guaranteed Pax</div>
            <div className="font-mono tabular-nums font-bold text-slate-900">150 Pax</div>
          </div>
          <div className="h-6 w-px bg-sky-200" />
          <div>
            <div className="text-[11px] text-slate-500">Base Subtotal</div>
            <div className="font-mono tabular-nums font-bold text-slate-900">₹4,20,000</div>
          </div>
          <div className="h-6 w-px bg-sky-200" />
          <div>
            <div className="text-[11px] text-slate-500">GST (18%)</div>
            <div className="font-mono tabular-nums font-bold text-amber-700">₹75,600</div>
          </div>
          <div className="h-6 w-px bg-sky-200" />
          <div>
            <div className="text-[11px] text-teal-700 font-semibold">Final Billed Value</div>
            <div className="font-mono tabular-nums font-extrabold text-teal-900">₹4,95,600</div>
          </div>
        </div>
        <div className="px-4 py-2 rounded-xl bg-teal-700 text-white text-[13.5px] font-bold inline-flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5" />
          <span>Save Enquiry</span>
        </div>
      </div>
    </div>
  );
};

/**
 * 5. Proforma Invoice v1 Preview (Authentic replica of 09_Send_Proforma_Invoice_v1)
 */
export const ProformaInvoicePreview: React.FC = () => {
  return (
    <div className="rounded-2xl overflow-hidden border border-slate-300 bg-white shadow-sm text-slate-800 select-none">
      <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
        <div>
          <div className="text-[15.5px] font-bold">Send Proforma Invoice (v1) · 26110001</div>
          <div className="text-[12px] text-slate-300">Grand Meridian Banquets (TN01) · VenuQ Smart Venue Management</div>
        </div>
        <X className="w-4 h-4 text-slate-400" />
      </div>

      <div className="p-4 bg-slate-50/70">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5 text-[13.5px]">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <div className="text-[15.5px] font-extrabold text-slate-900">Grand Meridian Banquets</div>
              <div className="text-[12px] text-slate-500">48, Cathedral Garden Road, Alwarpet, Chennai</div>
              <div className="text-[12px] text-slate-500">+91 44 2815 6377 · banquets@grandmeridian.in</div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-extrabold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded inline-block">
                PROFORMA INVOICE · V1
              </div>
              <div className="font-mono font-bold text-slate-900 mt-1">PI-TN01-26110001</div>
              <div className="text-[11px] text-slate-500">Valid for 7 Days</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-[12px]">
            <div>
              <div className="text-[11px] font-bold text-slate-400 uppercase">Client / Host</div>
              <div className="font-bold text-slate-900">Aravind Shankara</div>
              <div className="text-slate-500">Individual / Private Patron</div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-bold text-slate-400 uppercase">Event Schedule</div>
              <div className="font-bold text-slate-900">Sapphire Banquet Suite</div>
              <div className="text-slate-500 font-mono">2026-12-02 · 04:00–14:00 · G.Pax 120</div>
            </div>
          </div>

          <div className="border-t border-b border-slate-200 divide-y divide-slate-100 text-[12px]">
            <div className="py-1.5 grid grid-cols-[1fr_56px_72px_84px] text-slate-400 font-semibold">
              <span>Description</span>
              <span className="text-right">Qty</span>
              <span className="text-right">Rate</span>
              <span className="text-right">Amount</span>
            </div>
            <div className="py-2 grid grid-cols-[1fr_56px_72px_84px] items-center">
              <span className="font-bold text-slate-900">F&amp;B Fullstack (Veg)</span>
              <span className="text-right font-mono tabular-nums">120</span>
              <span className="text-right font-mono tabular-nums">₹2,807</span>
              <span className="text-right font-mono tabular-nums font-bold">₹3,36,840</span>
            </div>
            <div className="py-2 grid grid-cols-[1fr_56px_72px_84px] items-center">
              <div>
                <div className="font-bold text-slate-900">Executive Breakfast Buffet</div>
                <div className="text-[11px] text-slate-500">2026-12-02 · 08:00–09:30 · Sapphire Suite</div>
              </div>
              <span className="text-right font-mono tabular-nums">120</span>
              <span className="text-right font-mono tabular-nums">₹750</span>
              <span className="text-right font-mono tabular-nums font-bold">₹90,000</span>
            </div>
            <div className="py-2 flex items-center justify-between text-slate-600">
              <span>Applicable GST (18%)</span>
              <span className="font-mono tabular-nums font-bold text-slate-800">₹76,831</span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[15.5px] font-extrabold text-slate-900">Proforma Estimated Total</span>
            <span className="font-mono tabular-nums text-[17.5px] font-extrabold text-indigo-700">₹5,03,671</span>
          </div>

          <div className="bg-slate-50 rounded-lg p-2.5 text-[11px] text-slate-600 space-y-1 border border-slate-200/70">
            <div>
              <strong className="text-slate-800">Bank Details (Grand Meridian Banquets):</strong> HDFC Bank Ltd · A/C 50200084729183 · IFSC HDFC0000004 · UPI{' '}
              <span className="font-mono font-bold text-teal-700">banquets.tn01@hdfcbank</span>
            </div>
            <div>
              <strong className="text-slate-800">Payment Terms:</strong> 30% Advance on Booking Confirmation, 70% Final Settlement 3 Days Prior to Function Date.
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-end gap-2 text-[12px] font-bold">
          <span className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 inline-flex items-center gap-1">
            <Printer className="w-3.5 h-3.5" /> Print
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-slate-900 text-white inline-flex items-center gap-1">
            <FileDown className="w-3.5 h-3.5" /> Download PDF
          </span>
          <span className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white inline-flex items-center gap-1">
            <Send className="w-3.5 h-3.5" /> Send Proforma Invoice (v1)
          </span>
        </div>
      </div>
    </div>
  );
};

/**
 * 6. Advance Receipt Preview (Authentic replica of 10_Record_Advance_Deposit — no John SuperAdmin)
 */
export const AdvanceReceiptPreview: React.FC = () => {
  return (
    <div className="rounded-2xl overflow-hidden border border-teal-200 bg-white shadow-sm text-slate-800 select-none">
      <div className="px-4 py-3 bg-teal-700 text-white flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center">
            <Receipt className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[15.5px] font-extrabold">Record Advance &amp; Deposit</span>
              <span className="font-mono text-[11px] bg-white/20 px-1.5 py-0.5 rounded font-bold">26110001</span>
            </div>
            <div className="text-[12px] text-teal-100">Official Cashier Desk • Grand Meridian Banquets (TN01)</div>
          </div>
        </div>
        <X className="w-4 h-4 text-teal-100" />
      </div>

      <div className="p-4 space-y-3.5">
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-center space-y-1">
          <CheckCircle2 className="w-5 h-5 text-amber-600 mx-auto" />
          <div className="text-[13.5px] font-extrabold text-amber-950">
            Advance Receipt Issued — Pending Accounts Verification
          </div>
          <p className="text-[12px] text-amber-900">
            Receipt <strong className="font-mono">REC-TN01-2026-0142</strong> is logged. Booking remains{' '}
            <strong>Tentative</strong> until the <strong>Accounts Manager</strong> verifies physical/bank receipt.
          </p>
        </div>

        <div className="border border-slate-200 rounded-xl p-4 space-y-3 text-[13.5px]">
          <div className="flex items-start justify-between border-b border-slate-100 pb-2.5">
            <div>
              <div className="font-bold text-slate-900">Grand Meridian Banquets</div>
              <div className="text-[11px] text-slate-500">Banquet Cashier Receipt</div>
            </div>
            <div className="text-right font-mono">
              <div className="font-bold text-teal-700">REC-TN01-2026-0142</div>
              <div className="text-[11px] text-slate-500">26 Nov 2026, 05:34 pm</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-[12px]">
            <div>
              <div className="text-[11px] text-slate-400">Guest / Host</div>
              <div className="font-bold text-slate-900">Aravind Shankara</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Enquiry Ref</div>
              <div className="font-mono font-bold text-slate-900">26110001</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Event Date &amp; Hall</div>
              <div className="font-semibold text-slate-800">2026-12-02 (Sapphire Suite)</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Payment Mode</div>
              <div className="font-bold text-slate-900">Cash Counter</div>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between">
            <span className="font-bold text-slate-800">Amount Received:</span>
            <span className="font-mono tabular-nums text-[20px] font-extrabold text-teal-700">₹1,51,101</span>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-mono">
            <span>Received By: Meenakshi S. (Cashier)</span>
            <span>Computer Generated</span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 text-[12px] font-bold">
          <span className="px-3 py-1.5 rounded-lg bg-slate-900 text-white inline-flex items-center gap-1">
            <Printer className="w-3.5 h-3.5" /> Print Receipt
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 inline-flex items-center gap-1">
            <FileDown className="w-3.5 h-3.5" /> Download PDF
          </span>
          <span className="px-3.5 py-1.5 rounded-lg bg-teal-600 text-white">Done</span>
        </div>
      </div>
    </div>
  );
};

/**
 * 7. Reports & Banquet Business Intelligence Preview (Authentic replica of 05_Reports_Business_Intelligence with data)
 */
export const ReportsBIPreview: React.FC = () => {
  const completedRows = [
    { ref: '#26110018', host: 'Lakshmi Narayanan Wedding', hall: 'Grand Showcase Ballroom', pax: '410 Pax', total: '₹11,84,200' },
    { ref: '#26110012', host: 'Southern Pharma Conclave', hall: 'Sapphire Banquet Suite', pax: '160 Pax', total: '₹4,92,400' },
    { ref: '#26110007', host: 'Ananya & Vikram Sangeet', hall: 'Grand Showcase Ballroom', pax: '340 Pax', total: '₹9,65,800' },
  ];

  return (
    <div className="rounded-2xl overflow-hidden border border-sky-200 bg-[#f0f7fb] shadow-sm text-slate-800 select-none">
      <AuthenticAppTopBar activeModule="Reports" />
      <div className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-[17.5px] font-extrabold text-slate-900">
              <FileText className="w-4 h-4 text-teal-700" />
              <span>Reports &amp; Banquet Business Intelligence</span>
            </div>
            <p className="text-[12px] text-slate-500">
              Historical ledger lookups, past revenue calendars, operational revision summaries &amp; exports
            </p>
          </div>
          <div className="flex items-center gap-2 text-[12px] font-bold">
            <span className="px-2.5 py-1.5 rounded-lg bg-white border border-teal-200 text-teal-800 inline-flex items-center gap-1">
              <FileDown className="w-3.5 h-3.5" /> Export CSV
            </span>
            <span className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 inline-flex items-center gap-1">
              <FileSpreadsheet className="w-3.5 h-3.5" /> Export Master Workbook (.xlsx)
            </span>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="inline-flex items-center gap-1.5 bg-white border border-sky-200 rounded-xl p-1 text-[12px] font-bold">
          <span className="px-3 py-1.5 rounded-lg bg-teal-700 text-white inline-flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" /> Revenue History (Past Functions)
          </span>
          <span className="px-3 py-1.5 text-slate-600 hidden sm:inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> FP Revision Audit
          </span>
          <span className="px-3 py-1.5 text-slate-600 hidden sm:inline-flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5" /> Hall Utilization
          </span>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Period Realized Revenue', value: '₹1,24,60,000', sub: 'FY 2026–27 YTD', accent: 'text-teal-800' },
            { label: 'Functions Hosted', value: '28 Events', sub: 'Successfully settled', accent: 'text-slate-900' },
            { label: 'Guests Catered', value: '6,420 Pax', sub: 'Guaranteed / Billed Pax', accent: 'text-slate-900' },
            { label: 'Average Function Value', value: '₹4,45,000', sub: 'Per hosted banquet', accent: 'text-slate-900' },
          ].map((kpi) => (
            <div key={kpi.label} className="bg-white border border-sky-200 rounded-xl p-3.5 space-y-1">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{kpi.label}</div>
              <div className={`font-mono tabular-nums text-[20px] font-extrabold ${kpi.accent}`}>{kpi.value}</div>
              <div className="text-[11px] text-teal-700 font-medium">{kpi.sub}</div>
            </div>
          ))}
        </div>

        {/* Settled Accounts Table */}
        <div className="bg-white border border-sky-200 rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-sky-100 flex items-center justify-between text-[12px]">
            <span className="font-extrabold text-slate-800 uppercase">Completed Banquet Accounts (28)</span>
            <span className="font-mono text-slate-500">Lifetime Realized: ₹1,24,60,000 across 28 functions</span>
          </div>
          <div className="divide-y divide-sky-100 text-[12px]">
            {completedRows.map((row) => (
              <div key={row.ref} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono font-bold text-teal-700">{row.ref}</span>
                  <span className="font-bold text-slate-900 truncate">{row.host}</span>
                  <span className="text-slate-500 hidden sm:inline">· {row.hall}</span>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span className="text-slate-600">{row.pax}</span>
                  <span className="font-extrabold text-emerald-800">{row.total}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * 8. Settings & 18 Operational/ERP Masters Preview (Authentic replica of 06_Settings_18_Masters)
 */
export const SettingsMastersPreview: React.FC = () => {
  const masters = [
    { name: 'Venues & Layouts', sub: 'Capacities, MG & Hall Config', icon: Building2, tone: 'bg-teal-50 text-teal-700' },
    { name: 'Venue Brochure & Kit', sub: 'Sections, Photos, Links & Maps', icon: BookOpen, tone: 'bg-indigo-50 text-indigo-700' },
    { name: 'Session Slots & Timings', sub: 'Slots, Lead Mins & Closed Hours', icon: Clock, tone: 'bg-sky-50 text-sky-700' },
    { name: 'Meal Session Templates', sub: 'Additional Sessions, Menus & Rates', icon: UtensilsCrossed, tone: 'bg-amber-50 text-amber-700' },
    { name: 'Menu & F&B Packages', sub: 'Buffet, High Tea & Per-Plate Tiers', icon: UtensilsCrossed, tone: 'bg-emerald-50 text-emerald-700' },
    { name: 'Menu Courses & Dish Library', sub: 'Prefixed Courses & Veg / Non-Veg Dishes', icon: UtensilsCrossed, tone: 'bg-teal-50 text-teal-700' },
    { name: 'Amenities & Inclusions', sub: 'AV, Stage, Welcome Drinks & FOC', icon: FileText, tone: 'bg-indigo-50 text-indigo-700' },
    { name: 'Event Types', sub: 'Weddings, Corporate & Social', icon: Sparkles, tone: 'bg-purple-50 text-purple-700' },
    { name: 'Dropdowns & Lists', sub: 'Seating, Shifts, Reasons & Categories', icon: Sliders, tone: 'bg-cyan-50 text-cyan-700' },
    { name: 'BEO & FP Presets', sub: 'Setup Defaults, Linen & Signatories', icon: ClipboardList, tone: 'bg-teal-50 text-teal-700' },
    { name: 'Muhurtham Calendar Master', sub: 'Auspicious Dates & Yield Tiers', icon: Calendar, tone: 'bg-amber-50 text-amber-700' },
    { name: 'Rate, Tax & Tariff Rules', sub: 'GST Slabs, SAC, Splits & Hold Rules', icon: CreditCard, tone: 'bg-orange-50 text-orange-700' },
    { name: 'Corporate Clients & Agencies', sub: 'GSTINs, Tiers & Credit Terms', icon: Briefcase, tone: 'bg-blue-50 text-blue-700' },
    { name: 'Lead Sources & Channels', sub: 'Direct, Referral, Digital & OTA', icon: Compass, tone: 'bg-rose-50 text-rose-700' },
    { name: 'Key Account Managers', sub: 'Sales Coordinators & Contacts', icon: Users, tone: 'bg-violet-50 text-violet-700' },
    { name: 'Settlement Modes & GL', sub: 'Cash, UPI, Card, NEFT & BTC', icon: Wallet, tone: 'bg-emerald-50 text-emerald-700' },
    { name: 'Cashier Invoice Series', sub: 'Counters, Prefixes & Sequences', icon: Receipt, tone: 'bg-sky-50 text-sky-700' },
    { name: 'ERP Foundation Masters', sub: 'Finance, HRM & Engineering', icon: Wrench, tone: 'bg-slate-100 text-slate-700' },
  ];

  return (
    <div className="rounded-2xl overflow-hidden border border-sky-200 bg-[#f0f7fb] shadow-sm text-slate-800 select-none">
      <AuthenticAppTopBar activeModule="Settings" />
      <div className="p-4 sm:p-5">
        <div className="bg-white border border-sky-200 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-teal-900 uppercase">
                <Layers className="w-4 h-4 text-teal-700" />
                <span>Operational, Commercial &amp; ERP Masters (18 Categories)</span>
              </div>
              <p className="text-[12px] text-slate-500">
                Customize venues, digital brochures, session slots, meal templates, Muhurtham dates, tariffs &amp; ERP masters per unit.
              </p>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
              Editable (Unit Admin)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {masters.map((m) => {
              const Icon = m.icon;
              return (
                <div
                  key={m.name}
                  className="border border-sky-100 rounded-xl p-2.5 flex items-center justify-between gap-2.5 bg-white hover:border-teal-200 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${m.tone}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12px] font-bold text-slate-900 truncate">{m.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">{m.sub}</div>
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * 9. Function Prospectus (FP) Hard-Lock & 4-Stage Reprint Drawer Preview
 */
export const FunctionProspectusPreview: React.FC = () => {
  return (
    <div className="rounded-2xl overflow-hidden border border-sky-200 bg-white shadow-sm text-slate-800 select-none">
      <div className="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-teal-400" />
          <span className="text-[13.5px] font-extrabold">Function Prospectus (FP) — Hard-Locked · Ref #26110001</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-bold">
          <span className="px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-400/30">
            Published to 5 Departments
          </span>
          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30 inline-flex items-center gap-1">
            <Unlock className="w-3 h-3" /> Unit Admin Unlock
          </span>
        </div>
      </div>

      <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-[13.5px]">
        <div className="space-y-3">
          <div className="border border-teal-100 rounded-xl p-3 bg-teal-50/30 space-y-1.5">
            <div className="flex items-center justify-between font-bold text-teal-900">
              <span>Course-Wise Menu Spread</span>
              <span className="font-mono text-[11px]">5 Courses · 24 Dishes</span>
            </div>
            <div className="text-[12px] text-slate-600 space-y-1">
              <div><strong className="text-slate-800">Starters (Veg):</strong> Paneer Tikka, Babycorn Pepper Fry, Veg Seekh</div>
              <div><strong className="text-slate-800">Main Course:</strong> Chettinad Veg Kurma, Dal Makhani, Subz Dum Biryani</div>
              <div><strong className="text-slate-800">Desserts:</strong> Elaneer Payasam, Hot Gulab Jamun, Assorted Gelato</div>
            </div>
          </div>
          <div className="border border-sky-100 rounded-xl p-3 bg-slate-50/60 space-y-1 text-[12px]">
            <div className="font-bold text-slate-900">Auxiliary Spaces &amp; AV Inclusions</div>
            <div className="text-slate-600">• Bridal Wash &amp; Change Suite (Complimentary · 04:00–14:00)</div>
            <div className="text-slate-600">• Line-Array PA System + 4 Cordless Mics + LED Stage Wall</div>
          </div>
        </div>

        {/* 4-Stage Completed Actions Reprint Trail */}
        <div className="border border-sky-200 rounded-xl p-3.5 bg-[#f7fbfd] space-y-2.5">
          <div className="text-[12px] font-extrabold text-slate-900 uppercase tracking-wide">
            4-Stage Document Reprint Trail
          </div>
          {[
            { stage: 'Stage 1', name: 'Venue Showcase & Enquiry Summary', id: 'ENQ-26110001' },
            { stage: 'Stage 2', name: 'Proforma Invoice (v1)', id: 'PI-TN01-26110001' },
            { stage: 'Stage 3', name: 'Verified Advance Receipt', id: 'REC-TN01-2026-0142' },
            { stage: 'Stage 4', name: 'Published Function Prospectus', id: 'FP-TN01-26110001' },
          ].map((doc) => (
            <div
              key={doc.stage}
              className="flex items-center justify-between gap-2 bg-white border border-sky-100 rounded-lg px-2.5 py-1.5 text-[12px]"
            >
              <div className="min-w-0">
                <span className="font-mono font-bold text-teal-700 mr-1.5">{doc.stage}</span>
                <span className="font-semibold text-slate-800 truncate">{doc.name}</span>
              </div>
              <span className="font-mono text-[11px] font-bold text-indigo-700 shrink-0 inline-flex items-center gap-1">
                <Printer className="w-3 h-3" /> Reprint
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/**
 * 10. Post-Event Final Settlement & GST Tax Invoice Lock Preview
 */
export const PostEventSettlementPreview: React.FC = () => {
  return (
    <div className="rounded-2xl overflow-hidden border border-emerald-200 bg-white shadow-sm text-slate-800 select-none">
      <div className="px-4 py-3 bg-emerald-800 text-white flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileCheck className="w-4 h-4 text-emerald-200" />
          <span className="text-[13.5px] font-extrabold">Post-Event Settlement &amp; Final GST Tax Invoice</span>
        </div>
        <span className="font-mono text-[11px] font-bold bg-white/15 px-2 py-0.5 rounded">
          INV/GMB/2026-27/1048
        </span>
      </div>

      <div className="p-4 space-y-3 text-[13.5px]">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: 'Guaranteed Pax', val: '120 Pax' },
            { label: 'Actual Pax Served', val: '128 Pax (+8)' },
            { label: 'Extra Plate Rate', val: '₹2,807 / plate' },
            { label: 'Bar / Add-On Actuals', val: '₹36,500' },
          ].map((cell) => (
            <div key={cell.label} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
              <div className="text-[11px] text-slate-500">{cell.label}</div>
              <div className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">{cell.val}</div>
            </div>
          ))}
        </div>

        <div className="border border-slate-200 rounded-xl p-3 space-y-1.5 text-[12px]">
          <div className="flex justify-between">
            <span className="text-slate-600">Contracted Base + Extra Plates (8) + Actuals</span>
            <span className="font-mono tabular-nums font-bold text-slate-900">₹4,85,796</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Statutory GST (9% CGST + 9% SGST)</span>
            <span className="font-mono tabular-nums font-bold text-slate-900">₹87,443</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Final GST Tax Invoice Total</span>
            <span className="font-mono tabular-nums font-extrabold text-slate-900">₹5,73,239</span>
          </div>
          <div className="flex justify-between text-emerald-700">
            <span>Less Verified Advance Paid (REC-TN01-2026-0142)</span>
            <span className="font-mono tabular-nums font-bold">− ₹1,51,101</span>
          </div>
          <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[15.5px]">
            <span className="font-extrabold text-slate-900">Net Balance Payable</span>
            <span className="font-mono tabular-nums font-extrabold text-teal-800">₹4,22,138</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] text-emerald-800 font-semibold inline-flex items-center gap-1">
            <ShieldCheck className="w-4 h-4" /> Settled &amp; Locked in Forensic Audit Trail
          </span>
          <span className="px-3.5 py-1.5 rounded-xl bg-teal-700 text-white font-bold text-[12px] inline-flex items-center gap-1.5">
            <FileCheck className="w-3.5 h-3.5" /> View Final Invoice
          </span>
        </div>
      </div>
    </div>
  );
};

/**
 * 11. Unit-Coded Multi-Tenant Sign-In Preview (Authentic replica of 01_Sign_In — zero John SuperAdmin)
 */
export const StaffSignInPreview: React.FC = () => {
  return (
    <div className="rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 p-6 max-w-sm mx-auto text-slate-100 shadow-lg select-none">
      <div className="text-center space-y-2 mb-5">
        <div className="w-11 h-11 mx-auto rounded-2xl bg-gradient-to-br from-teal-500 via-cyan-600 to-sky-700 p-0.5 flex items-center justify-center">
          <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center text-teal-400 font-extrabold text-[17.5px] tracking-tighter">
            VQ
          </div>
        </div>
        <div className="text-[20px] font-bold text-white leading-tight">VenuQ</div>
        <div className="text-[13.5px] font-medium text-teal-400">Smart Venue Management (Powered by HotQube)</div>
      </div>

      <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-center mb-4">
        <div className="text-[13.5px] font-semibold text-slate-200">Staff &amp; Property Sign In</div>
        <div className="text-[12px] text-slate-400 mt-0.5">Enter your Property Unit Code, Username, and Password</div>
      </div>

      <div className="space-y-3 text-[13.5px]">
        <div>
          <div className="text-[11px] font-semibold text-slate-300 uppercase tracking-wide flex items-center gap-1 mb-1">
            <Building2 className="w-3 h-3 text-amber-400" /> Property / Unit Code *
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 font-mono font-bold text-amber-300 tracking-wider">
            TN01
          </div>
        </div>
        <div>
          <div className="text-[11px] font-semibold text-slate-300 uppercase tracking-wide flex items-center gap-1 mb-1">
            <User className="w-3 h-3 text-teal-400" /> Username *
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-100 text-slate-900 font-semibold">arjun.menon</div>
        </div>
        <div>
          <div className="text-[11px] font-semibold text-slate-300 uppercase tracking-wide flex items-center gap-1 mb-1">
            <Lock className="w-3 h-3 text-teal-400" /> Password *
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-100 text-slate-900 flex items-center justify-between font-mono">
            <span>••••••••••••</span>
            <Eye className="w-4 h-4 text-slate-500" />
          </div>
        </div>
        <div className="w-full py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-600 text-white font-bold flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-4 h-4" />
          <span>Sign In to VenuQ</span>
          <ArrowRight className="w-4 h-4" />
        </div>
        <div className="text-[12px] text-center text-slate-400 pt-1">
          Emergency Helpline :- +91 82497 70898
        </div>
      </div>
    </div>
  );
};
