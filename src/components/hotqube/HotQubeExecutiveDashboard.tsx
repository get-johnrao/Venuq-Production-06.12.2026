import React from 'react';
import {
  TrendingUp,
  Users,
  Clock,
  AlertCircle,
  FileText,
  ArrowRight,
  Plus,
  Flame,
  CalendarClock,
  ShieldAlert,
} from 'lucide-react';
import type { PropertySubscriptionRecord } from '../../types';
import type { HotQubeEnquiry, HotQubeQuotation } from '../../types/hotqubeCrm';
import { computeExecutiveDashboardMetrics } from '../../utils/hotqubeCrmEngine';
import { formatINR } from '../../utils/formatters';

interface Props {
  enquiries: HotQubeEnquiry[];
  quotations: HotQubeQuotation[];
  subscriptions: PropertySubscriptionRecord[];
  propertyNamesByUnitCode: Record<string, string>;
  onOpenNewEnquiry: () => void;
  onSelectEnquiry: (enquiry: HotQubeEnquiry) => void;
  onGenerateQuoteForEnquiry: (enquiry: HotQubeEnquiry) => void;
  onNavigateModule: (moduleKey: 'crm' | 'quotations' | 'subscriptions') => void;
}

function getTodayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const HotQubeExecutiveDashboard: React.FC<Props> = ({
  enquiries,
  quotations,
  subscriptions,
  propertyNamesByUnitCode,
  onOpenNewEnquiry,
  onSelectEnquiry,
  onGenerateQuoteForEnquiry,
  onNavigateModule,
}) => {
  const todayIso = getTodayIso();
  const metrics = computeExecutiveDashboardMetrics({
    enquiries,
    quotations,
    subscriptions,
    todayIso,
  });

  const maxFunnelCount = Math.max(1, ...metrics.stageFunnel.map((s) => s.count));

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Executive Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Daily business command centre — ensuring no enquiry, quotation, follow-up, or renewal is
            missed.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateModule('quotations')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5 text-teal-600" />
            New Quotation
          </button>
          <button
            type="button"
            onClick={onOpenNewEnquiry}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Register Enquiry
          </button>
        </div>
      </div>

      {/* 4-Column Tabular KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Pipeline MRR</span>
            <TrendingUp className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {formatINR(metrics.activePipelineMrr)}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {metrics.activePipelineCount} open prospects · {metrics.convertedCount} converted
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Follow-Ups Requiring Action</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {metrics.overdueFollowUps.length + metrics.todayFollowUps.length}
            </span>
            {metrics.overdueFollowUps.length > 0 && (
              <span className="text-xs font-semibold text-rose-600 font-mono tabular-nums">
                {metrics.overdueFollowUps.length} overdue
              </span>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {metrics.todayFollowUps.length} due today · {metrics.upcomingWeekFollowUps.length} next
            7d
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Open Quotations</span>
            <FileText className="h-4 w-4 text-slate-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {formatINR(metrics.openQuotationsValue)}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {metrics.openQuotationsCount} active proposals · {metrics.hotLeadsAwaitingQuote.length}{' '}
            hot leads unquoted
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Linked accepted-quote MRR</span>
            <Users className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {formatINR(metrics.liveSubscriptionsMrr)}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {metrics.expiringOrLockedSubscriptions.length > 0 ? (
              <span className="text-rose-600 font-medium">
                {metrics.expiringOrLockedSubscriptions.length} renewals/grace alerts
              </span>
            ) : (
              'All active licences healthy'
            )}
          </div>
        </div>
      </div>

      {/* Main Action Queues: Follow-ups + Hot Leads & Renewal Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 cols: Overdue & Today's Follow-ups */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-teal-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Follow-Up Action Queue
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateModule('crm')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
            >
              Open Pipeline
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {[...metrics.overdueFollowUps, ...metrics.todayFollowUps, ...metrics.upcomingWeekFollowUps]
              .length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                All scheduled follow-ups are up to date.
              </div>
            ) : (
              [
                ...metrics.overdueFollowUps.map((e) => ({ enquiry: e, bucket: 'Overdue' as const })),
                ...metrics.todayFollowUps.map((e) => ({ enquiry: e, bucket: 'Today' as const })),
                ...metrics.upcomingWeekFollowUps
                  .slice(0, 4)
                  .map((e) => ({ enquiry: e, bucket: 'Upcoming' as const })),
              ].map(({ enquiry, bucket }) => (
                <div
                  key={enquiry.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <button
                        type="button"
                        onClick={() => onSelectEnquiry(enquiry)}
                        className="hover:text-teal-700 text-left truncate"
                      >
                        {enquiry.propertyName}
                      </button>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          bucket === 'Overdue'
                            ? 'text-rose-600'
                            : bucket === 'Today'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }`}
                      >
                        · {bucket}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 truncate">
                      {enquiry.nextFollowUpAction || `Follow up on ${enquiry.stage}`}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                      {enquiry.nextFollowUpDate}
                      {enquiry.nextFollowUpTime ? ` ${enquiry.nextFollowUpTime}` : ''} ·{' '}
                      {enquiry.contactPerson || 'Contact N/A'} · {enquiry.stage}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-semibold text-slate-800 font-mono tabular-nums">
                      {formatINR(enquiry.estimatedMonthlyValue)}/mo
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectEnquiry(enquiry)}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                    >
                      Open
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right 5 cols: Hot Leads Awaiting Quotation + Expiring Subscriptions */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-rose-600" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Hot Leads Awaiting Quotation
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {metrics.hotLeadsAwaitingQuote.length}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {metrics.hotLeadsAwaitingQuote.length === 0 ? (
                <div className="p-5 text-xs text-slate-500">
                  Every active hot lead already has a commercial quotation.
                </div>
              ) : (
                metrics.hotLeadsAwaitingQuote.map((lead) => (
                  <div
                    key={lead.id}
                    className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {lead.propertyName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        {lead.city || 'India'} · {lead.hallCount} halls ·{' '}
                        {formatINR(lead.estimatedMonthlyValue)}/mo
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onGenerateQuoteForEnquiry(lead)}
                      className="rounded-md bg-teal-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
                    >
                      Generate Quote
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-600" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Subscription &amp; Renewal Alerts
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateModule('subscriptions')}
                className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                Manage All
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {metrics.expiringOrLockedSubscriptions.length === 0 ? (
                <div className="p-5 text-xs text-slate-500 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>No properties are currently in 72h warning, grace period, or locked.</span>
                </div>
              ) : (
                metrics.expiringOrLockedSubscriptions.map((item) => (
                  <div
                    key={item.subscription.unitCode}
                    className="flex items-center justify-between gap-3 px-5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {propertyNamesByUnitCode[item.subscription.unitCode] ||
                          item.subscription.unitCode}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        Unit {item.subscription.unitCode} ·{' '}
                        {item.subscription.isPerpetual
                          ? 'Perpetual'
                          : `Exp ${(item.subscription.expiresAt || '').slice(0, 10)}`}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold font-mono shrink-0 ${
                        item.status === 'locked' ? 'text-rose-600' : 'text-amber-700'
                      }`}
                    >
                      {item.remainingLabel}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 10-Stage Customer Lifecycle Funnel */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              10-Stage Customer Lifecycle Distribution
            </h2>
            <p className="text-xs text-slate-500">
              Stages are flexible — prospects can skip directly from Enquiry or Demo to 30-Day Free
              Trial.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateModule('crm')}
            className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
          >
            View Kanban Board
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {metrics.stageFunnel.map((item, idx) => {
            const widthPct = item.count > 0 ? Math.max(14, Math.round((item.count / maxFunnelCount) * 100)) : 0;
            return (
              <div
                key={item.stage}
                className="rounded-lg border border-slate-200/90 bg-slate-50/50 p-3 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-500">
                  <span className="truncate">
                    {idx + 1}. {item.stage}
                  </span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {item.count}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-teal-600 transition-all"
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
                <div className="mt-1.5 text-[11px] font-mono text-slate-600 tabular-nums">
                  {formatINR(item.monthlyValue)}/mo
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
