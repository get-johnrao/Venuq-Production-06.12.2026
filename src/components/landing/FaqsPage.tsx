import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  ChevronDown,
  ExternalLink,
  HelpCircle,
  Phone,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  buildFaqPageJsonLd,
  FAQ_CATEGORIES,
  FaqCategory,
  HOTQUBE_DISPLAY_DOMAIN,
  HOTQUBE_URL,
  VENUQ_FAQS,
} from '../../data/faqs';
import {
  CALL_PHONE_DISPLAY,
  CALL_PHONE_HREF,
  LandingPageRoute,
} from './VenuqLandingSite';

interface FaqsPageProps {
  onNavigate: (route: LandingPageRoute) => void;
}

const FAQ_JSONLD_SCRIPT_ID = 'venuq-faq-jsonld';

function renderAnswerWithHotqubeLinks(text: string): React.ReactNode {
  const parts = text.split(/(www\.HotqubeHospitality\.com)/g);
  return parts.map((part, idx) =>
    part === HOTQUBE_DISPLAY_DOMAIN ? (
      <a
        key={idx}
        href={HOTQUBE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-teal-700 hover:text-teal-900 underline decoration-teal-500/60 underline-offset-2 transition-colors"
      >
        {HOTQUBE_DISPLAY_DOMAIN}
      </a>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const FaqsPage: React.FC<FaqsPageProps> = ({ onNavigate }) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | FaqCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(['faq-01', 'faq-21']));

  // Inject Schema.org FAQPage structured data for rich Google FAQ indexing
  useEffect(() => {
    if (typeof document === 'undefined') return;
    let scriptEl = document.getElementById(FAQ_JSONLD_SCRIPT_ID) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = FAQ_JSONLD_SCRIPT_ID;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify(buildFaqPageJsonLd(VENUQ_FAQS));

    return () => {
      const existing = document.getElementById(FAQ_JSONLD_SCRIPT_ID);
      if (existing) {
        existing.remove();
      }
    };
  }, []);

  const categoryCounts = useMemo(() => {
    const counts: Record<'all' | FaqCategory, number> = {
      all: VENUQ_FAQS.length,
      operations: 0,
      billing: 0,
      cloud: 0,
      hotqube: 0,
    };
    for (const faq of VENUQ_FAQS) {
      counts[faq.category] += 1;
    }
    return counts;
  }, []);

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return VENUQ_FAQS.filter((faq) => {
      if (selectedCategory !== 'all' && faq.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        faq.question.toLowerCase().includes(q) ||
        faq.answer.toLowerCase().includes(q) ||
        String(faq.number) === q
      );
    });
  }, [selectedCategory, searchQuery]);

  const toggleItem = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const allVisibleOpen =
    filteredFaqs.length > 0 && filteredFaqs.every((faq) => openIds.has(faq.id));

  const handleToggleAllVisible = () => {
    if (allVisibleOpen) {
      setOpenIds(new Set());
    } else {
      setOpenIds(new Set(filteredFaqs.map((faq) => faq.id)));
    }
  };

  return (
    <div className="bg-white">
      {/* Compact Hero + Search & Category Controls */}
      <section className="border-b border-slate-200 bg-[#f8fafc]">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-7 lg:py-8 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-end">
            <div className="lg:col-span-8 space-y-2">
              <p className="text-[14px] font-bold tracking-wide text-teal-700 inline-flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 shrink-0" />
                <span>Knowledge Base · {VENUQ_FAQS.length} Frequently Asked Questions</span>
              </p>
              <h1
                className="text-[26px] sm:text-[32px] font-extrabold tracking-tight text-slate-950 leading-tight"
                style={{ textWrap: 'balance' }}
              >
                VenuQ Venue Software &amp; HotQube Hospitality FAQs
              </h1>
              <p className="text-[16px] text-slate-600 leading-snug max-w-3xl">
                Everything banquet owners, general managers, and accounts teams ask about 24-hour hall grids,
                owner-owned cloud security, Function Prospectuses, and hospitality advisory from{' '}
                <a
                  href={HOTQUBE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-teal-700 hover:text-teal-900 underline underline-offset-2"
                >
                  {HOTQUBE_DISPLAY_DOMAIN}
                </a>
                .
              </p>
            </div>

            <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search FAQs (e.g. Muhurtham, HotQube, GST, cloud)..."
                  aria-label="Search frequently asked questions"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-300 text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="text-slate-500 font-medium">
                  Showing <strong className="text-slate-900">{filteredFaqs.length}</strong> of{' '}
                  {VENUQ_FAQS.length} FAQs
                </span>
                <button
                  type="button"
                  onClick={handleToggleAllVisible}
                  className="font-bold text-teal-700 hover:text-teal-950 cursor-pointer"
                >
                  {allVisibleOpen ? 'Collapse All' : 'Expand All'}
                </button>
              </div>
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div
            role="tablist"
            aria-label="FAQ Categories"
            className="flex flex-wrap items-center gap-2"
          >
            {FAQ_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3.5 py-2 rounded-xl text-[14px] font-bold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-950 text-white border-slate-950'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:text-slate-950'
                  }`}
                >
                  {cat.id === 'hotqube' && (
                    <Sparkles className={`w-3.5 h-3.5 ${active ? 'text-teal-400' : 'text-teal-600'}`} />
                  )}
                  <span>{cat.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[12px] font-extrabold ${
                      active ? 'bg-teal-500/20 text-teal-300' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {categoryCounts[cat.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Compact 2-Column Accordion Grid (Space-Optimized) */}
      <section className="max-w-[1440px] mx-auto px-5 sm:px-8 py-7 lg:py-9">
        {filteredFaqs.length === 0 ? (
          <div className="p-8 rounded-2xl border border-slate-200 bg-[#f8fafc] text-center space-y-2">
            <p className="text-[17px] font-bold text-slate-900">
              No FAQs matched &ldquo;{searchQuery}&rdquo;.
            </p>
            <p className="text-[14px] text-slate-600">
              Try searching for terms like Muhurtham, Function Prospectus, Cloud, GST, or HotQube.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              className="mt-2 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[14px] font-bold cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
            {filteredFaqs.map((faq) => {
              const isOpen = openIds.has(faq.id);
              return (
                <article
                  key={faq.id}
                  data-testid={`faq-item-${faq.number}`}
                  data-hotqube={faq.hotqubePromoted ? 'true' : 'false'}
                  className={`rounded-xl border transition-colors ${
                    faq.hotqubePromoted
                      ? isOpen
                        ? 'border-teal-500/60 bg-teal-50/40'
                        : 'border-teal-200/80 bg-white hover:border-teal-400'
                      : isOpen
                        ? 'border-slate-300 bg-[#f8fafc]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleItem(faq.id)}
                    aria-expanded={isOpen}
                    aria-controls={`${faq.id}-panel`}
                    className="w-full px-4 py-3.5 text-left flex items-start justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-full text-[12px] font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 ${
                          faq.hotqubePromoted
                            ? 'bg-teal-700 text-white'
                            : 'bg-slate-900 text-white'
                        }`}
                      >
                        {faq.number}
                      </span>
                      <div className="space-y-1 min-w-0">
                        <h2 className="text-[15px] sm:text-[16px] font-bold text-slate-950 leading-snug">
                          {faq.question}
                        </h2>
                        {faq.hotqubePromoted && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-800">
                            <Building2 className="w-3 h-3 shrink-0" />
                            <span>HotQube Hospitality Consultancy</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-5 h-5 text-slate-500 shrink-0 mt-0.5 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-teal-700' : ''
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div
                      id={`${faq.id}-panel`}
                      className="px-4 pb-4 pl-[50px] space-y-2.5 text-[14.5px] text-slate-700 leading-relaxed"
                    >
                      <p>{renderAnswerWithHotqubeLinks(faq.answer)}</p>
                      {faq.hotqubePromoted && (
                        <div className="pt-1">
                          <a
                            href={HOTQUBE_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-[13.5px] font-bold text-teal-700 hover:text-teal-950 underline decoration-teal-500/60 underline-offset-2 transition-colors"
                          >
                            <span>{faq.hotqubeLinkLabel || `Visit ${HOTQUBE_DISPLAY_DOMAIN}`}</span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* HotQube Hospitality Consultancy Dedicated Promotion & Direct Helpline Strip */}
      <section className="bg-slate-950 text-white border-t border-slate-800">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-2">
            <p className="text-[13px] font-bold tracking-wide text-teal-400">
              Powered by HotQube Hospitality Consultancy · {HOTQUBE_DISPLAY_DOMAIN}
            </p>
            <h2 className="text-[22px] sm:text-[26px] font-extrabold leading-tight">
              Need end-to-end hospitality consulting, SOP setup, or a live VenuQ walkthrough?
            </h2>
            <p className="text-[15px] text-slate-300 leading-relaxed max-w-2xl">
              Explore pre-opening advisory, F&amp;B profitability audits, on-site staff training, and monthly
              quality audits directly at{' '}
              <a
                href={HOTQUBE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-teal-400 hover:text-teal-300 font-bold underline underline-offset-2"
              >
                {HOTQUBE_DISPLAY_DOMAIN}
              </a>
              .
            </p>
          </div>
          <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-2.5">
            <a
              href={HOTQUBE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <span>Visit www.HotqubeHospitality.com</span>
              <ArrowUpRight className="w-4 h-4 shrink-0" />
            </a>
            <div className="flex items-center gap-2">
              <a
                href={CALL_PHONE_HREF}
                className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white text-[14px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Phone className="w-4 h-4 text-teal-400 shrink-0" />
                <span>{CALL_PHONE_DISPLAY}</span>
              </a>
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="flex-1 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-[14px] font-bold inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
              >
                Book Live Demo
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
