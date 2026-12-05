import React from 'react';
import { Award, Check, Cloud, Headphones, ShieldCheck } from 'lucide-react';
import { StaffSignInPreview } from './AuthenticAppPreviews';
import type { LandingPageRoute } from './VenuqLandingSite';

interface AboutPageProps {
  onNavigate: (route: LandingPageRoute) => void;
}

export const AboutPage: React.FC<AboutPageProps> = () => {
  return (
    <div className="bg-white">
      {/* Compact Origin & Preview Split */}
      <section className="py-8 lg:py-10 border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-2">
              <p className="text-[14px] font-bold text-teal-700">
                About VenuQ · Powered by HotQube Hospitality Consultancy
              </p>
              <h1
                className="text-[26px] sm:text-[32px] font-extrabold tracking-tight text-slate-950 leading-tight"
                style={{ textWrap: 'balance' }}
              >
                About VenuQ &amp; HotQube Hospitality Consultancy
              </h1>
              <p className="text-[17px] text-slate-600 leading-relaxed">
                Conceived inside active Indian banquet divisions, VenuQ translates decades of hospitality
                consulting into daily operational guardrails — covering Muhurtham yield control, Minimum
                Guarantee math, verified advances, and hard-locked Function Prospectuses.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  icon: Cloud,
                  title: 'Business-Owner Cloud Ownership',
                  text: 'All enquiries, guest contacts, and financial records stay safely inside cloud storage owned by your business itself.',
                },
                {
                  icon: Award,
                  title: 'Free Monthly Quality Audits',
                  text: 'HotQube reviews staff readiness and follow-up quality every month to maximize revenue turnover.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Unit-Coded Access Governance',
                  text: 'Property Unit Code + Username + Password enforces 5-tier access and commercial redaction.',
                },
                {
                  icon: Headphones,
                  title: 'On-Site Training & 24×7 Support',
                  text: 'Full hall migration, on-site onboarding, periodic refresher training, and 24×7 helpline support.',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div key={card.title} className="p-4 rounded-xl border border-slate-200 bg-[#f8fafc] space-y-1.5">
                    <div className="flex items-center gap-2.5">
                      <Icon className="w-5 h-5 text-teal-700 shrink-0" />
                      <h2 className="text-[16px] font-extrabold text-slate-950">{card.title}</h2>
                    </div>
                    <p className="text-[14px] text-slate-600 leading-snug">{card.text}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-2.5">
            <p className="text-[14px] font-bold text-slate-600 text-center">
              Property Unit-Code Access Security Preview
            </p>
            <StaffSignInPreview />
          </div>
        </div>
      </section>

      {/* Compact Partnership Strip (No Redundant Call Buttons) */}
      <section className="py-8 bg-[#f8fafc]">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 lg:p-7 space-y-3">
            <h2 className="text-[22px] sm:text-[26px] font-extrabold text-slate-950">
              Hands-on hospitality partnership long after day-one installation.
            </h2>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-slate-700 font-medium">
              {[
                'Full data migration from registers & Excel',
                'On-site training across all desks',
                'Periodic staff refresher sessions',
                'SOP improvement workshops',
                'Free Monthly Quality Audits',
              ].map((item) => (
                <span key={item} className="inline-flex items-center gap-2">
                  <Check className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>{item}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
