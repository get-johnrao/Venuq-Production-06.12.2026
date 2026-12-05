import React, { useState } from 'react';
import { Check } from 'lucide-react';
import {
  AdvanceReceiptPreview,
  FunctionProspectusPreview,
  HourlyHallTimelinePreview,
  NewEventInquiryPreview,
  PostEventSettlementPreview,
  ProformaInvoicePreview,
  ReportsBIPreview,
  SettingsMastersPreview,
} from './AuthenticAppPreviews';
import type { LandingPageRoute } from './VenuqLandingSite';

interface PlatformPageProps {
  onNavigate: (route: LandingPageRoute) => void;
}

const WORKFLOW_TABS = [
  {
    id: 'timeline',
    shortLabel: '24-Hr Hall Grid',
    title: 'Zero-Overlap 24-Hour Multi-Hall Timeline',
    summary:
      'View every ballroom, suite, and boardroom side by side from 00:00 to 23:00 with Minimum Guarantee thresholds, closed turnaround hours, and direct "+ Book" controls.',
    points: [
      'Instant visual status for Confirmed locks, Tentative holds, and Closed turnaround windows',
      'Linked-partition collision blocking prevents accidental double bookings automatically',
      'Integrated Muhurtham calendar highlights peak auspicious dates early',
    ],
    renderPreview: () => <HourlyHallTimelinePreview />,
  },
  {
    id: 'inquiry',
    shortLabel: '3-Step Inquiry',
    title: 'Guided 3-Step Event Inquiry & Pax Alignment',
    summary:
      'Capture client profiles, seating layouts, layout MG guardrails, Guaranteed Pax (G.Pax), and Expected Pax (+10%) with instant commercial totals.',
    points: [
      'Stacked multi-hall cards keep each hall’s meals, rooms, and AV completely independent',
      'Selective tariff cloning copies commercial slabs cleanly when adding a second hall',
      'Overdue callback and 48-hour quote expiry alerts keep every lead inside SLA',
    ],
    renderPreview: () => <NewEventInquiryPreview />,
  },
  {
    id: 'proforma',
    shortLabel: 'Proforma PDF',
    title: 'Ready-to-Send Branded Proforma Estimates (PI-...)',
    summary:
      'Generate structured commercial estimates with per-plate or hall-rent slabs, add-on meal sessions, statutory GST, property bank/UPI details, and validity terms.',
    points: [
      'One-click Print, Download PDF, or direct WhatsApp/Email dispatch with send logs',
      'Explicit validity rules and advance payment milestones printed automatically',
      'Revision history preserves every version shared with corporate or wedding hosts',
    ],
    renderPreview: () => <ProformaInvoicePreview />,
  },
  {
    id: 'advances',
    shortLabel: 'Advance Audit',
    title: 'Tentative-Until-Verified Advance Control',
    summary:
      'Issue sequential receipts (REC-...) while enforcing strict finance governance: bookings stay Tentative until Accounts verifies cash or bank/UPI deposits.',
    points: [
      'Separate Cash Counter vs. UPI / Card / NEFT tracking across every cashier shift',
      'Formal shift handovers and midnight Night Audit day-close seal historical records',
      'Clear tracking from Open Pipeline to Confirmed Bookings and Final Settlements',
    ],
    renderPreview: () => <AdvanceReceiptPreview />,
  },
  {
    id: 'fp',
    shortLabel: 'Function Prospectus',
    title: 'Hard-Locked Function Prospectus & 4-Stage Reprint Trail',
    summary:
      'Lock course-wise Veg/Non-Veg menus, auxiliary suites, and AV inclusions into an official Function Prospectus across all five operational departments.',
    points: [
      'Post-publish edits strictly require Unit Admin Unlock with a recorded revision reason',
      'Commercial tariffs and guest contacts stay redacted for Kitchen, Service & Engineering',
      '4-Stage Completed Actions drawer preserves instant reprints for Enquiry, PI, Receipt & FP',
    ],
    renderPreview: () => <FunctionProspectusPreview />,
  },
  {
    id: 'settlement',
    shortLabel: 'Final Settlement',
    title: 'Actual Pax Reconciliation & Audit Log Closure',
    summary:
      'Close every event by reconciling Actual Pax Served, Extra Plates, and add-on consumption against verified advances into a locked Final GST Tax Invoice.',
    points: [
      'Automatic deduction of all verified advance receipts with sequential Tax Invoice numbers',
      'Once settled, action controls lock cleanly to "View Final Invoice" preventing tampering',
      'Every commercial override and settlement posts permanently to the Forensic Audit Log',
    ],
    renderPreview: () => <PostEventSettlementPreview />,
  },
  {
    id: 'bi',
    shortLabel: 'Banquet BI',
    title: 'Realized Revenue Ledgers, Utilization & Excel Exports',
    summary:
      'Inspect realized event revenues across Month, Quarter, Year, or All-Lifetime windows with Average Function Value, total Pax catered, and Excel (.xlsx) exports.',
    points: [
      'Published FP updates inform kitchen, service, and engineering',
      'Business source attribution tracks Walk-ins, Referrals, Digital leads & Agencies',
      'All historical ledgers stay stored safely inside the Business Owner’s own cloud',
    ],
    renderPreview: () => <ReportsBIPreview />,
  },
  {
    id: 'masters',
    shortLabel: '18 ERP Masters',
    title: 'Complete Property-Level Configuration Control',
    summary:
      'Configure halls, seating layout MG thresholds, digital venue brochures, session windows, dish libraries, Muhurtham calendars, and GL codes per Property Unit Code.',
    points: [
      '18 structured master engines eliminate spreadsheet drift across sales and accounts',
      'Unit-isolated configuration supports standalone marriage halls and multi-unit hotels',
      'Backed by HotQube on-site setup, SOP improvement, and periodic refresher training',
    ],
    renderPreview: () => <SettingsMastersPreview />,
  },
] as const;

export const PlatformPage: React.FC<PlatformPageProps> = () => {
  const [activeId, setActiveId] = useState<(typeof WORKFLOW_TABS)[number]['id']>('timeline');
  const activeBlock = WORKFLOW_TABS.find((t) => t.id === activeId) || WORKFLOW_TABS[0];

  return (
    <div className="bg-white">
      {/* Compact Header + Tab Selector (No Redundant Numbering, No Redundant Call Buttons) */}
      <section className="border-b border-slate-200 bg-[#f8fafc]">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-6 space-y-4">
          <div className="space-y-1.5 max-w-3xl">
            <p className="text-[14px] font-bold text-teal-700">
              Platform Tour · Authentic Live-Data Screens
            </p>
            <h1
              className="text-[26px] sm:text-[32px] font-extrabold tracking-tight text-slate-950 leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Banquet ERP &amp; Venue Management Platform — 8 Core Workflows
            </h1>
          </div>

          {/* 8-Workflow Interactive Selector Tabs with Clean 1-8 Badges */}
          <div
            role="tablist"
            aria-label="Platform Workflow Modules"
            className="flex flex-wrap items-center gap-2"
          >
            {WORKFLOW_TABS.map((tab, idx) => {
              const active = tab.id === activeBlock.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setActiveId(tab.id)}
                  className={`px-3.5 py-2 rounded-xl border text-[14px] font-bold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-2 ${
                    active
                      ? 'bg-slate-950 text-white border-slate-950'
                      : 'bg-white text-slate-800 border-slate-200 hover:border-teal-500'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-extrabold inline-flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-teal-500 text-slate-950'
                        : 'bg-teal-50 text-teal-800 border border-teal-200'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span>{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Active Workflow Panel */}
      <section className="py-7">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 space-y-1.5">
              <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-slate-950">
                {activeBlock.title}
              </h2>
              <p className="text-[16px] text-slate-600 leading-relaxed">{activeBlock.summary}</p>
            </div>
            <div className="lg:col-span-6 space-y-2">
              {activeBlock.points.map((pt) => (
                <div key={pt} className="flex items-start gap-2.5 text-[15px] text-slate-800">
                  <Check className="w-4 h-4 text-teal-700 shrink-0 mt-1" />
                  <span>{pt}</span>
                </div>
              ))}
            </div>
          </div>

          <div>{activeBlock.renderPreview()}</div>
        </div>
      </section>
    </div>
  );
};
