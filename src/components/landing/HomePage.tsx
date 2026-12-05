import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  Check,
  Clock,
  Cloud,
  Database,
  Lock,
  Phone,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  DashboardOverviewPreview,
  HourlyHallTimelinePreview,
  MuhurthamCalendarPreview,
  SettingsMastersPreview,
} from './AuthenticAppPreviews';
import {
  CALL_PHONE_DISPLAY,
  CALL_PHONE_HREF,
  LandingPageRoute,
} from './VenuqLandingSite';

interface HomePageProps {
  onNavigate: (route: LandingPageRoute) => void;
}

type CommandCenterTab = 'dashboard' | 'timeline' | 'calendar' | 'masters';

const SIX_STEP_LOOP = [
  { title: 'Live 24-Hr Hall Slots', detail: 'Check hourly hall & partition availability before quoting.' },
  { title: 'Structured Enquiries', detail: 'Capture seating layout, MG guardrails & Guaranteed Pax.' },
  { title: 'Branded Proforma PDF', detail: 'Send itemized commercial estimates via WhatsApp or Email.' },
  { title: 'Verified Advances', detail: 'Bookings stay tentative until Accounts verifies receipts.' },
  { title: 'Locked Function Prospectus', detail: 'Lock menus, suites & AV across all 5 hotel departments.' },
  { title: 'Settlement & Final Tax Invoice', detail: 'Reconcile actual pax served and seal the audit log.' },
];

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [activeTab, setActiveTab] = useState<CommandCenterTab>('dashboard');

  return (
    <div>
      {/* Section 1: Wide Split Hero + Single Unified Interactive Command Center */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 pt-6 pb-8 lg:pt-7 lg:pb-10 space-y-6">
          {/* Compact 12-Col Hero Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-8 space-y-2.5">
              <p className="text-[14px] font-bold tracking-wide text-teal-700">
                Smart Venue Management · Powered by HotQube Hospitality Consultancy
              </p>
              <h1
                className="font-extrabold tracking-tight text-slate-950 leading-[1.08]"
                style={{ fontSize: 'clamp(2.0rem, 2.9vw, 2.85rem)', textWrap: 'balance' }}
              >
                Smart Venue &amp; Banquet Hall Management Software
              </h1>
              <p className="text-[17px] sm:text-[18px] text-slate-600 leading-snug max-w-3xl">
                Eliminate double bookings and revenue leaks across marriage halls, convention centres, and hotel banquet wings — with{' '}
                <strong className="text-slate-900">
                  100% of your data safely stored in cloud storage owned by your business itself.
                </strong>
              </p>
            </div>

            <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col items-stretch gap-2.5">
              <a
                href={CALL_PHONE_HREF}
                className="px-5 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[16px] font-bold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Phone className="w-4 h-4 shrink-0" />
                <span>Call {CALL_PHONE_DISPLAY}</span>
              </a>
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 text-[15px] font-bold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span>Schedule 15-Min Live Demo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Unified Interactive Live App Preview */}
          <div className="space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Live Application Previews"
                className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100 rounded-xl border border-slate-200"
              >
                {(
                  [
                    { id: 'dashboard', label: 'Executive Dashboard', icon: TrendingUp },
                    { id: 'timeline', label: '24-Hr Hall Grid', icon: Clock },
                    { id: 'calendar', label: 'Muhurtham Calendar', icon: Calendar },
                    { id: 'masters', label: '18 ERP Masters', icon: Building2 },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-3.5 py-2 rounded-lg text-[14px] font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${active ? 'text-teal-700' : 'text-slate-500'}`} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('platform')}
                className="inline-flex items-center gap-1.5 text-[15px] font-bold text-teal-800 hover:text-teal-950 cursor-pointer whitespace-nowrap"
              >
                <span>Explore all 8 workflow screens</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div>
              {activeTab === 'dashboard' && <DashboardOverviewPreview />}
              {activeTab === 'timeline' && <HourlyHallTimelinePreview />}
              {activeTab === 'calendar' && <MuhurthamCalendarPreview />}
              {activeTab === 'masters' && <SettingsMastersPreview />}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Compact Wide Bento — Owner Cloud Sovereignty + Control Loop (No Redundant Numbering) */}
      <section className="bg-slate-950 text-slate-100 border-b border-slate-800">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-9 lg:py-11">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-3.5">
              <p className="text-[14px] font-bold tracking-wide text-teal-400">
                Owner-First Cloud · Zero Vendor Lock-In
              </p>
              <h2
                className="text-[26px] sm:text-[30px] font-extrabold tracking-tight text-white leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Owner-Owned Cloud Storage for Banquet &amp; Venue Data
              </h2>
              <p className="text-[16px] text-slate-300 leading-relaxed">
                Your client list, negotiated tariffs, advance ledgers, and GST invoices live inside your own
                dedicated business cloud — never co-mingled on a shared vendor server.
              </p>

              <div className="grid grid-cols-2 gap-3 pt-1">
                {[
                  { icon: Cloud, label: 'Owner-Owned Cloud' },
                  { icon: Lock, label: 'Unit-Code Isolation' },
                  { icon: Database, label: 'Excel / CSV Export' },
                  { icon: ShieldCheck, label: '5-Tier Role Security' },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-2.5 text-[14px] font-semibold text-white"
                    >
                      <Icon className="w-4 h-4 text-teal-400 shrink-0" />
                      <span>{item.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-3.5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-[22px] sm:text-[26px] font-extrabold text-white">
                  6-Step Banquet Operations Control Loop
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('solutions')}
                  className="text-[14px] font-bold text-teal-400 hover:text-teal-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>See Who It&apos;s For</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {SIX_STEP_LOOP.map((step) => (
                  <div
                    key={step.title}
                    className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5"
                  >
                    <h3 className="text-[16px] font-bold text-white leading-snug">{step.title}</h3>
                    <p className="text-[14px] text-slate-300 leading-snug">{step.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Compact Consultancy Backing Strip (No Redundant Call Buttons) */}
      <section className="bg-[#f8fafc]">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-8">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 lg:p-7 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[14px] font-bold text-teal-700">
                  Backed by HotQube Hospitality Consultancy · Dedicated Implementation Partner
                </p>
                <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-slate-950">
                  Hospitality Onboarding, 24×7 Support &amp; Monthly Quality Audits
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('faqs')}
                className="px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Explore 32 FAQs (VenuQ &amp; HotQube)</span>
                <ArrowRight className="w-4 h-4 text-teal-400" />
              </button>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] font-medium text-slate-700 pt-1">
              {[
                'On-site training',
                'Periodic refresher training',
                '24 × 7 Software Support',
                'SOP Improvement',
                'Free Monthly Quality Audit',
              ].map((perk) => (
                <span key={perk} className="inline-flex items-center gap-2">
                  <Check className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>{perk}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
