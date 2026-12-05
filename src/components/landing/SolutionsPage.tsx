import React, { useState } from 'react';
import { Check, Cloud, Landmark, ShieldCheck, Users } from 'lucide-react';
import type { LandingPageRoute } from './VenuqLandingSite';

interface SolutionsPageProps {
  onNavigate: (route: LandingPageRoute) => void;
}

type SolutionsTab = 'properties' | 'roles' | 'pillars';

const PROPERTY_TYPES = [
  {
    title: 'Marriage & Kalyana Mandapam Halls',
    subtitle: 'Traditional Multi-Day Events & Muhurtham Yield Control',
    outcomes: [
      'Visual Muhurtham calendar highlights peak auspicious dates early',
      'Custom open-choice time slots (e.g. 04:00–14:00) with turnaround buffers',
      'Strict advance receipt verification stops informal verbal holds',
    ],
  },
  {
    title: 'Banquet Halls & Convention Centres',
    subtitle: 'Multi-Hall Partitioning & Corporate MICE Events',
    outcomes: [
      'Stacked multi-hall cards keep each hall’s menu, breakout rooms & AV separate',
      'Linked partition blocking stops selling sub-halls when main hall is locked',
      'Automated 18% GST Proforma & Final Tax Invoice computation',
    ],
  },
  {
    title: 'Hotels & Resorts with Banquet Wings',
    subtitle: 'Inter-Department Coordination & Chain Governance',
    outcomes: [
      '5-tier role access redacts commercial rates for Kitchen & Engineering',
      'Cashier shift handovers, Cash vs. UPI/Card split & Midnight Night Audit',
      'Multi-unit architecture scales smoothly across regional hotel groups',
    ],
  },
];

const TEAM_ROLES = [
  {
    role: 'Owners & Managing Directors',
    icon: Landmark,
    focus: 'Cloud Ownership & Leakproof Oversight',
    points: [
      'Live month-by-month visibility into Open Pipeline & Confirmed Bookings',
      'All records stored safely in cloud storage owned by the Business Owner',
      'Free Monthly Quality Audit checks staff readiness & follow-up discipline',
    ],
  },
  {
    role: 'Banquet Sales & Event Coordinators',
    icon: Users,
    focus: 'Fast Quoting & Zero Missed Callbacks',
    points: [
      'Check live 24-hour slots and issue branded Proforma PDFs in 2 minutes',
      'Action Priority Desk flags overdue callbacks and expiring quotes',
      'Clone commercial tariffs cleanly across multiple halls in one event',
    ],
  },
  {
    role: 'Cashiers, Front Desk & Accounts',
    icon: ShieldCheck,
    focus: 'Verified Advances & GST Compliance',
    points: [
      'Sequential REC- receipts keep holds tentative until Accounts verifies',
      'Separate Cash Counter vs. UPI/Card totals streamline daily Night Audit',
      'Post-event settlement reconciles actual pax into a locked Final Invoice',
    ],
  },
];

const SIX_OWNER_PILLARS = [
  { title: 'Zero-Overlap Operations', summary: '24-hour hall grids, MG thresholds, and Muhurtham tagging eliminate double bookings.' },
  { title: 'Fast Quoting & Follow-Up', summary: '3-step intake, G.Pax vs. Exp.Pax (+10%) math, and 48-hour expiry reminders.' },
  { title: 'Leakproof Revenue Control', summary: 'Verified advances, Cash vs. UPI/Card shift audits, and hard-locked Function Prospectuses.' },
  { title: 'Owner Cloud Sovereignty', summary: 'Dedicated owner-owned cloud storage, unit-code isolation, and 18 ERP masters.' },
  { title: 'Multi-Hall Scalability', summary: 'Forward month & lifetime BI dashboards tracking realized revenue and pax catered.' },
  { title: 'Hospitality Consultancy Backing', summary: 'On-site onboarding, refresher training, SOP refinement, and Free Monthly Quality Audits.' },
];

export const SolutionsPage: React.FC<SolutionsPageProps> = () => {
  const [activeTab, setActiveTab] = useState<SolutionsTab>('properties');

  return (
    <div className="bg-white">
      {/* Compact Header + Tab Toggle */}
      <section className="bg-[#f8fafc] border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-3xl">
              <p className="text-[14px] font-bold text-teal-700">
                Who VenuQ Is For · Tailored by Venue Scale &amp; Team Desk
              </p>
              <h1
                className="text-[26px] sm:text-[32px] font-extrabold tracking-tight text-slate-950 leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Venue Software for Marriage Halls, Hotels &amp; Convention Centres
              </h1>
            </div>

            <div className="inline-flex items-center gap-2 text-[14px] font-bold text-teal-800">
              <Cloud className="w-5 h-5" />
              <span>100% Business-Owner Cloud Ownership</span>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Solutions View"
            className="inline-flex flex-wrap gap-2 p-1.5 bg-slate-200/70 rounded-xl"
          >
            {(
              [
                ['properties', 'By Property Type'],
                ['roles', 'By Team Role'],
                ['pillars', 'Owner Value Pillars'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={activeTab === id}
                onClick={() => setActiveTab(id)}
                className={`px-4 py-2 rounded-lg text-[15px] font-bold transition-colors cursor-pointer ${
                  activeTab === id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Active Tab Content */}
      <section className="py-8">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8">
          {activeTab === 'properties' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {PROPERTY_TYPES.map((prop) => (
                <div
                  key={prop.title}
                  className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <h2 className="text-[21px] font-extrabold text-slate-950 leading-snug">{prop.title}</h2>
                    <p className="text-[15px] font-semibold text-slate-500">{prop.subtitle}</p>
                  </div>
                  <ul className="space-y-2.5 pt-4 border-t border-slate-100 text-[15px] text-slate-800">
                    {prop.outcomes.map((o) => (
                      <li key={o} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-teal-700 shrink-0 mt-1" />
                        <span>{o}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'roles' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {TEAM_ROLES.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.role} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5 text-teal-700" />
                      </div>
                      <div>
                        <h2 className="text-[19px] font-extrabold text-slate-950">{item.role}</h2>
                        <p className="text-[14px] text-slate-500 font-medium">{item.focus}</p>
                      </div>
                    </div>
                    <ul className="space-y-2.5 text-[15px] text-slate-800 pt-2 border-t border-slate-100">
                      {item.points.map((p) => (
                        <li key={p} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-teal-700 shrink-0 mt-1" />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'pillars' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {SIX_OWNER_PILLARS.map((pillar) => (
                <div key={pillar.title} className="border border-slate-200 rounded-2xl p-5 space-y-1.5 bg-[#f8fafc]">
                  <h2 className="text-[19px] font-extrabold text-slate-950">{pillar.title}</h2>
                  <p className="text-[15px] text-slate-700 leading-relaxed">{pillar.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
