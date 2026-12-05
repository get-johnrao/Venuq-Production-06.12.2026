import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Copy,
  Check,
  Download,
  Sliders,
  Plus,
  Send,
  Save,
  Trash2,
  X,
  RefreshCw,
} from 'lucide-react';
import type {
  HotQubeBillingPeriodMonths,
  HotQubeEnquiry,
  HotQubePlanTierConfig,
  HotQubePlanTierKey,
  HotQubePricingMode,
  HotQubeQuotation,
  HotQubeQuotationStatus,
  HotQubeWorkspaceConfig,
} from '../../types/hotqubeCrm';
import {
  buildQuotationSummaryText,
  calculateQuotationCommercials,
  generateNextQuotationRef,
  recommendTierForHallCount,
} from '../../utils/hotqubeCrmEngine';
import { generateHotQubeQuotationPdf } from '../../utils/hotqubeQuotationPdf';
import { formatINR } from '../../utils/formatters';

interface Props {
  enquiries: HotQubeEnquiry[];
  quotations: HotQubeQuotation[];
  config: HotQubeWorkspaceConfig;
  prefillEnquiry: HotQubeEnquiry | null;
  onClearPrefill: () => void;
  onSaveQuotation: (
    draft: Omit<HotQubeQuotation, 'id' | 'refNo' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      refNo?: string;
      createdAt?: string;
    },
    options?: { bumpRevision?: boolean }
  ) => HotQubeQuotation;
  onUpdateQuotationStatus: (quotationId: string, status: HotQubeQuotationStatus) => void;
  onDeleteQuotation: (quotationId: string) => void;
  onUpdateWorkspaceConfig: (
    updater: (prev: HotQubeWorkspaceConfig) => HotQubeWorkspaceConfig
  ) => void;
}

const PLAN_TIERS: HotQubePlanTierKey[] = ['Starter', 'Growth', 'Enterprise'];


function defaultValidUntilIso(days = 15): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

export const HotQubeQuotationStudio: React.FC<Props> = ({
  enquiries,
  quotations,
  config,
  prefillEnquiry,
  onClearPrefill,
  onSaveQuotation,
  onUpdateQuotationStatus,
  onDeleteQuotation,
  onUpdateWorkspaceConfig,
}) => {
  const [activeTab, setActiveTab] = useState<'studio' | 'register'>('studio');
  const [editingQuoteId, setEditingQuoteId] = useState<string | undefined>(undefined);
  const [editingRefNo, setEditingRefNo] = useState<string | undefined>(undefined);
  const [revision, setRevision] = useState(1);
  const [status, setStatus] = useState<HotQubeQuotationStatus>('Draft');

  const [linkedEnquiryId, setLinkedEnquiryId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [organisationName, setOrganisationName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [city, setCity] = useState('');
  const [propertyCount, setPropertyCount] = useState(1);

  const [tier, setTier] = useState<HotQubePlanTierKey>('Growth');
  const [pricingMode, setPricingMode] = useState<HotQubePricingMode>(
    config.plans.Growth.pricingMode
  );
  const [hallCount, setHallCount] = useState(4);
  const [maxBaseHalls, setMaxBaseHalls] = useState(config.plans.Growth.maxBaseHalls);
  const [baseMonthlyRate, setBaseMonthlyRate] = useState(config.plans.Growth.baseMonthlyRate);
  const [perHallMonthlyRate, setPerHallMonthlyRate] = useState(
    config.plans.Growth.perHallMonthlyRate
  );
  const [departments, setDepartments] = useState(6);
  const [includedUsernames, setIncludedUsernames] = useState(
    config.plans.Growth.includedUsernames
  );
  const [additionalUsernames, setAdditionalUsernames] = useState(0);
  const [additionalUserMonthlyRate, setAdditionalUserMonthlyRate] = useState(
    config.plans.Growth.additionalUserMonthlyRate
  );
  const [billingPeriodMonths, setBillingPeriodMonths] = useState<HotQubeBillingPeriodMonths>(3);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [implementationCharge, setImplementationCharge] = useState(
    config.plans.Growth.defaultImplementationFee
  );
  const [includeGst, setIncludeGst] = useState(false);
  const [gstPercent, setGstPercent] = useState(18);
  const [freeTrialDays, setFreeTrialDays] = useState(30);
  const [validUntil, setValidUntil] = useState(defaultValidUntilIso(15));
  const [commercialNotes, setCommercialNotes] = useState(
    'Includes 30-day complimentary onboarding trial, property & hall master configuration, and guided team walkthrough.'
  );

  const [copiedSummary, setCopiedSummary] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [planDefaultsModalOpen, setPlanDefaultsModalOpen] = useState(false);
  const [planDefaultsDraft, setPlanDefaultsDraft] = useState(config);

  const applyTierPreset = (nextTier: HotQubePlanTierKey) => {
    const plan = config.plans[nextTier];
    setTier(nextTier);
    setPricingMode(plan.pricingMode);
    setMaxBaseHalls(plan.maxBaseHalls);
    setBaseMonthlyRate(plan.baseMonthlyRate);
    setPerHallMonthlyRate(plan.perHallMonthlyRate);
    setIncludedUsernames(plan.includedUsernames);
    setAdditionalUserMonthlyRate(plan.additionalUserMonthlyRate);
    setImplementationCharge(plan.defaultImplementationFee);
  };

  const populateFromEnquiry = (enq: HotQubeEnquiry) => {
    const recTier = recommendTierForHallCount(enq.hallCount);
    const plan = config.plans[recTier];
    setEditingQuoteId(undefined);
    setEditingRefNo(undefined);
    setRevision(1);
    setStatus('Draft');
    setLinkedEnquiryId(enq.id);
    setCustomerName(enq.propertyName);
    setOrganisationName(enq.organisationName || '');
    setContactPerson(enq.contactPerson || '');
    setContactEmail(enq.contactEmail || '');
    setContactPhone(enq.contactMobile || '');
    setCity(enq.city || '');
    setPropertyCount(enq.propertyCount || 1);
    setTier(recTier);
    setPricingMode(plan.pricingMode);
    setHallCount(enq.hallCount || 1);
    setMaxBaseHalls(plan.maxBaseHalls);
    setBaseMonthlyRate(plan.baseMonthlyRate);
    setPerHallMonthlyRate(plan.perHallMonthlyRate);
    setDepartments(enq.departmentCount || 4);
    setIncludedUsernames(plan.includedUsernames);
    setAdditionalUsernames(Math.max(0, (enq.userCount || 0) - plan.includedUsernames));
    setAdditionalUserMonthlyRate(plan.additionalUserMonthlyRate);
    setImplementationCharge(plan.defaultImplementationFee);
    setBillingPeriodMonths(3);
    setDiscountPercent(0);
    setFreeTrialDays(30);
    setValidUntil(defaultValidUntilIso(15));
    setActiveTab('studio');
  };

  useEffect(() => {
    if (prefillEnquiry) {
      populateFromEnquiry(prefillEnquiry);
      onClearPrefill();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillEnquiry]);

  const summary = useMemo(
    () =>
      calculateQuotationCommercials({
        tier,
        pricingMode,
        hallCount,
        maxBaseHalls,
        baseMonthlyRate,
        perHallMonthlyRate,
        departments,
        includedUsernames,
        additionalUsernames,
        additionalUserMonthlyRate,
        billingPeriodMonths,
        discountPercent,
        implementationCharge,
        includeGst,
        gstPercent,
        freeTrialDays,
      }),
    [
      tier,
      pricingMode,
      hallCount,
      maxBaseHalls,
      baseMonthlyRate,
      perHallMonthlyRate,
      departments,
      includedUsernames,
      additionalUsernames,
      additionalUserMonthlyRate,
      billingPeriodMonths,
      discountPercent,
      implementationCharge,
      includeGst,
      gstPercent,
      freeTrialDays,
    ]
  );

  const previewRefNo = editingRefNo || generateNextQuotationRef(quotations);

  const buildCurrentQuotationPayload = (
    overrideStatus: HotQubeQuotationStatus = status
  ): HotQubeQuotation => {
    const linkedEnq = enquiries.find((e) => e.id === linkedEnquiryId);
    const nowIso = new Date().toISOString();
    return {
      id: editingQuoteId || 'preview',
      refNo: previewRefNo,
      revision,
      status: overrideStatus,
      enquiryId: linkedEnq?.id,
      enquiryRefNo: linkedEnq?.refNo,
      customerName: customerName.trim() || 'Prospective Venue',
      organisationName: organisationName.trim(),
      contactPerson: contactPerson.trim(),
      contactEmail: contactEmail.trim(),
      contactPhone: contactPhone.trim(),
      city: city.trim(),
      propertyCount,
      tier,
      pricingMode,
      hallCount,
      maxBaseHalls,
      baseMonthlyRate,
      perHallMonthlyRate,
      departments,
      includedUsernames,
      additionalUsernames,
      additionalUserMonthlyRate,
      billingPeriodMonths,
      discountPercent,
      implementationCharge,
      includeGst,
      gstPercent,
      freeTrialDays,
      enabledModules: config.plans[tier].enabledModules,
      validUntil,
      commercialNotes,
      summary,
      totalQuotationValue: summary.totalQuotationValue,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const handleSave = (nextStatus: HotQubeQuotationStatus, bumpRevision = false) => {
    const payload = buildCurrentQuotationPayload(nextStatus);
    const saved = onSaveQuotation(
      {
        ...payload,
        id: editingQuoteId,
        refNo: editingRefNo,
      },
      { bumpRevision }
    );
    setEditingQuoteId(saved.id);
    setEditingRefNo(saved.refNo);
    setRevision(saved.revision);
    setStatus(saved.status);
    showToast(
      bumpRevision
        ? `Saved ${saved.refNo} Rev ${saved.revision}`
        : `Saved ${saved.refNo} (${saved.status})`
    );
  };

  const handleCopySummary = async () => {
    const text = buildQuotationSummaryText(buildCurrentQuotationPayload(), config);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      showToast('Clipboard permission unavailable in this browser context.');
    }
  };

  const handleDownloadPdf = () => {
    generateHotQubeQuotationPdf(buildCurrentQuotationPayload(), config);
  };

  const loadExistingQuoteIntoStudio = (q: HotQubeQuotation) => {
    setEditingQuoteId(q.id);
    setEditingRefNo(q.refNo);
    setRevision(q.revision);
    setStatus(q.status);
    setLinkedEnquiryId(q.enquiryId || '');
    setCustomerName(q.customerName);
    setOrganisationName(q.organisationName || '');
    setContactPerson(q.contactPerson || '');
    setContactEmail(q.contactEmail || '');
    setContactPhone(q.contactPhone || '');
    setCity(q.city || '');
    setPropertyCount(q.propertyCount || 1);
    setTier(q.tier);
    setPricingMode(q.pricingMode);
    setHallCount(q.hallCount);
    setMaxBaseHalls(q.maxBaseHalls);
    setBaseMonthlyRate(q.baseMonthlyRate);
    setPerHallMonthlyRate(q.perHallMonthlyRate);
    setDepartments(q.departments);
    setIncludedUsernames(q.includedUsernames);
    setAdditionalUsernames(q.additionalUsernames);
    setAdditionalUserMonthlyRate(q.additionalUserMonthlyRate);
    setBillingPeriodMonths(q.billingPeriodMonths);
    setDiscountPercent(q.discountPercent);
    setImplementationCharge(q.implementationCharge);
    setIncludeGst(q.includeGst);
    setGstPercent(q.gstPercent);
    setFreeTrialDays(q.freeTrialDays);
    setValidUntil(q.validUntil || defaultValidUntilIso(15));
    setCommercialNotes(q.commercialNotes || '');
    setActiveTab('studio');
  };

  const handleStartFreshQuote = () => {
    setEditingQuoteId(undefined);
    setEditingRefNo(undefined);
    setRevision(1);
    setStatus('Draft');
    setLinkedEnquiryId('');
    setCustomerName('');
    setOrganisationName('');
    setContactPerson('');
    setContactEmail('');
    setContactPhone('');
    setCity('');
    setPropertyCount(1);
    applyTierPreset('Growth');
    setHallCount(4);
    setDepartments(6);
    setAdditionalUsernames(0);
    setBillingPeriodMonths(3);
    setDiscountPercent(0);
    setIncludeGst(false);
    setFreeTrialDays(30);
    setValidUntil(defaultValidUntilIso(15));
    setActiveTab('studio');
  };

  const updatePlanDefaultField = (
    planKey: HotQubePlanTierKey,
    field: keyof HotQubePlanTierConfig,
    value: unknown
  ) => {
    setPlanDefaultsDraft((prev) => ({
      ...prev,
      plans: {
        ...prev.plans,
        [planKey]: {
          ...prev.plans[planKey],
          [field]: value,
        },
      },
    }));
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Quotation Management &amp; Pricing Studio
          </h1>
          <p className="text-sm text-slate-500">
            Pre-fill from any CRM enquiry, tailor Starter / Growth / Enterprise pricing live, and
            export branded HotQube / VenuQ commercial PDFs.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setPlanDefaultsDraft(config);
              setPlanDefaultsModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Sliders className="h-3.5 w-3.5 text-slate-600" />
            Plan Defaults &amp; Branding
          </button>
          <button
            type="button"
            onClick={handleStartFreshQuote}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Blank Quotation
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {toastMsg}
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div className="flex items-center justify-between border-b border-slate-200">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'studio'
                ? 'border-teal-600 text-teal-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Interactive Quotation Studio ({previewRefNo} · Rev {revision})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('register')}
            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'register'
                ? 'border-teal-600 text-teal-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Saved Quotations Register ({quotations.length})
          </button>
        </div>
      </div>

      {/* TAB 1: INTERACTIVE QUOTATION STUDIO */}
      {activeTab === 'studio' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Calculator Inputs */}
          <div className="xl:col-span-7 space-y-5">
            {/* Auto-populate from CRM Enquiry */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-mono font-semibold text-teal-700">
                    {previewRefNo} · Rev {revision} · {status}
                  </div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Customer &amp; Enquiry Link
                  </h2>
                </div>
                <select
                  value={linkedEnquiryId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setLinkedEnquiryId(id);
                    const found = enquiries.find((x) => x.id === id);
                    if (found) populateFromEnquiry(found);
                  }}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 max-w-xs"
                >
                  <option value="">Auto-fill from CRM Enquiry...</option>
                  {enquiries.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.refNo} — {e.propertyName} ({e.hallCount} halls)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Customer / Property Name
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Property name"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Organisation</label>
                  <input
                    type="text"
                    value={organisationName}
                    onChange={(e) => setOrganisationName(e.target.value)}
                    placeholder="Optional parent organisation"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Phone</label>
                    <input
                      type="text"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Valid Until</label>
                    <input
                      type="date"
                      value={validUntil}
                      onChange={(e) => setValidUntil(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Editable Tiered Plan Selector */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">
                  Select Plan Tier (Editable Per Quote)
                </h2>
                <span className="text-[11px] text-slate-500">
                  Clicking a tier loads defaults; adjust any field below freely.
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {PLAN_TIERS.map((planKey) => {
                  const p = config.plans[planKey];
                  const active = tier === planKey;
                  return (
                    <button
                      key={planKey}
                      type="button"
                      onClick={() => applyTierPreset(planKey)}
                      className={`text-left rounded-xl border p-3.5 transition-all ${
                        active
                          ? 'border-teal-600 bg-teal-50/50 ring-1 ring-teal-600'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900">{p.name}</span>
                        <span className="text-xs font-mono font-semibold text-teal-700">
                          {p.pricingMode === 'flat_base'
                            ? `${formatINR(p.baseMonthlyRate)}/mo`
                            : `${formatINR(p.perHallMonthlyRate)}/hall`}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 leading-snug">{p.tagline}</p>
                      <div className="mt-2 text-[11px] font-mono text-slate-600">
                        {p.includedUsernames} users incl. · +{formatINR(p.additionalUserMonthlyRate)}
                        /extra
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Per-Quote Commercial Parameters */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 pt-2 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Pricing Model</label>
                  <select
                    value={pricingMode}
                    onChange={(e) => setPricingMode(e.target.value as HotQubePricingMode)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="per_hall">Per-Hall Rate</option>
                    <option value="flat_base">Flat Base + Extra Halls</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Number of Halls</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={hallCount}
                    onChange={(e) => setHallCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {pricingMode === 'flat_base'
                      ? `Base Rate (up to ${maxBaseHalls} halls) ₹`
                      : 'Per-Hall Monthly Rate (₹)'}
                  </label>
                  {pricingMode === 'flat_base' ? (
                    <input
                      type="number"
                      min={0}
                      value={baseMonthlyRate}
                      onChange={(e) => setBaseMonthlyRate(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  ) : (
                    <input
                      type="number"
                      min={0}
                      value={perHallMonthlyRate}
                      onChange={(e) =>
                        setPerHallMonthlyRate(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Departments</label>
                  <input
                    type="number"
                    min={0}
                    value={departments}
                    onChange={(e) => setDepartments(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Included Usernames
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={includedUsernames}
                    onChange={(e) => setIncludedUsernames(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Additional Usernames ({formatINR(additionalUserMonthlyRate)}/mo)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={additionalUsernames}
                    onChange={(e) =>
                      setAdditionalUsernames(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Subscription Period Buttons */}
              <div className="pt-2 space-y-2">
                <label className="block text-xs font-medium text-slate-700">
                  Subscription Period
                </label>
                <input aria-label="Billing cycle in months" type="range" min={1} max={12} step={1} value={billingPeriodMonths} onChange={e => setBillingPeriodMonths(Number(e.target.value) as HotQubeBillingPeriodMonths)} className="w-full accent-teal-600" />
                <div className="flex justify-between text-xs"><span>Monthly</span><strong>{billingPeriodMonths} month(s)</strong><span>Yearly</span></div>
                <div className="flex gap-2 flex-wrap">{([1,3,6,12] as const).map(m => <button key={m} type="button" onClick={() => setBillingPeriodMonths(m)} className="border rounded px-3 py-1">{m}M</button>)}</div>
              </div>

              {/* Discount, Implementation, Trial & GST */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 pt-2 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Property Licence Discount (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={discountPercent}
                    onChange={(e) =>
                      setDiscountPercent(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    One-Time Implementation (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={implementationCharge}
                    onChange={(e) =>
                      setImplementationCharge(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Free Trial (Days)</label>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={freeTrialDays}
                    onChange={(e) => setFreeTrialDays(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeGst}
                    onChange={(e) => setIncludeGst(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  Include illustrative GST ({gstPercent}%), if applicable
                </label>
                {includeGst && (
                  <input
                    type="number"
                    min={0}
                    max={28}
                    value={gstPercent}
                    onChange={(e) => setGstPercent(Math.max(0, Number(e.target.value) || 0))}
                    className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-right"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Commercial Notes &amp; Onboarding Terms
                </label>
                <textarea
                  rows={2}
                  value={commercialNotes}
                  onChange={(e) => setCommercialNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                />
              </div>
            </div>
          </div>

          {/* Right 5 cols: Live Commercial Summary Panel */}
          <div className="xl:col-span-5 xl:sticky xl:top-6">
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="bg-slate-900 px-5 py-4 text-white">
                <div className="flex items-center justify-between text-xs font-mono text-teal-300">
                  <span>COMMERCIAL SUMMARY</span>
                  <span>{tier.toUpperCase()} PLAN</span>
                </div>
                <div className="mt-1 text-base font-bold truncate">
                  {customerName || 'Prospective Venue'}
                </div>
                <div className="text-xs text-slate-300 font-mono">
                  {previewRefNo} · Rev {revision} · {hallCount} halls · {departments} depts
                </div>
              </div>

              <div className="p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Property licence / month</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatINR(summary.propertyLicenceMonthly)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Included usernames</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {summary.includedUsernames}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">
                    Additional user fees / month ({additionalUsernames})
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatINR(summary.additionalUserFeesMonthly)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">
                    Monthly recurring discount ({discountPercent}%)
                  </span>
                  <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                    {summary.monthlyRecurringDiscount > 0
                      ? `-${formatINR(summary.monthlyRecurringDiscount)}`
                      : formatINR(0)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Free trial</span>
                  <span className="font-mono font-semibold text-teal-700 tabular-nums">
                    {summary.freeTrialDays} days
                  </span>
                </div>

                <div className="border-t border-slate-200 pt-3 flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-800">
                    Effective monthly subscription
                  </span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatINR(summary.effectiveMonthlySubscription)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-600">
                    Subscription period ({billingPeriodMonths} month{billingPeriodMonths > 1 ? 's' : ''})
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatINR(summary.periodSubscriptionSubtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">One-time implementation</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatINR(summary.implementationCharge)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">
                    GST {includeGst ? `(${gstPercent}%)` : '(Excluded)'}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatINR(summary.gstAmount)}
                  </span>
                </div>

                <div className="mt-2 rounded-xl bg-teal-50 border border-teal-200 p-4 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-800">
                      Total Quotation Value
                    </div>
                    <div className="text-[11px] text-teal-700">
                      {billingPeriodMonths}M licence + implementation
                    </div>
                  </div>
                  <div className="text-2xl font-bold text-teal-900 font-mono tabular-nums">
                    {formatINR(summary.totalQuotationValue)}
                  </div>
                </div>

                {/* Primary Actions */}
                <div className="pt-2 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleSave('Draft', false)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Draft
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSave('Sent', false)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Save &amp; Mark Sent
                    </button>
                  </div>

                  {editingQuoteId && (
                    <button
                      type="button"
                      onClick={() => handleSave('Revised', true)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Save as Next Revision (Rev {revision + 1})
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      {copiedSummary ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedSummary ? 'Copied!' : 'Copy Summary'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPdf}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download PDF
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SAVED QUOTATIONS REGISTER */}
      {activeTab === 'register' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 font-semibold">Quotation Ref</th>
                  <th className="px-4 py-3 font-semibold">Customer / Property</th>
                  <th className="px-4 py-3 font-semibold">Plan &amp; Scope</th>
                  <th className="px-4 py-3 font-semibold text-right">Monthly</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Value</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {quotations.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono">
                      <div className="font-semibold text-slate-900">{q.refNo}</div>
                      <div className="text-[11px] text-slate-500">
                        Rev {q.revision} · Valid {q.validUntil}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{q.customerName}</div>
                      <div className="text-[11px] text-slate-500">
                        {q.contactPerson || '—'} {q.enquiryRefNo ? `· ${q.enquiryRefNo}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">
                      {q.tier} · {q.hallCount}h · {q.billingPeriodMonths}M
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                      {formatINR(q.summary.effectiveMonthlySubscription)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {formatINR(q.totalQuotationValue)}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={q.status}
                        onChange={(e) =>
                          onUpdateQuotationStatus(q.id, e.target.value as HotQubeQuotationStatus)
                        }
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                      >
                        {(['Draft', 'Sent', 'Revised', 'Accepted', 'Expired'] as const).map(
                          (st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          )
                        )}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => loadExistingQuoteIntoStudio(q)}
                          className="rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Open / Revise
                        </button>
                        <button
                          type="button"
                          onClick={() => generateHotQubeQuotationPdf(q, config)}
                          className="rounded bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                        >
                          PDF
                        </button>
                        {q.status === 'Draft' && (
                          <button
                            type="button"
                            onClick={() => onDeleteQuotation(q.id)}
                            className="rounded p-1 text-slate-400 hover:text-rose-600"
                            title="Remove draft quotation"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {quotations.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      <FileText className="mx-auto h-6 w-6 text-slate-300 mb-2" />
                      No saved quotations yet. Build one in the Quotation Studio.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PLAN DEFAULTS & BRANDING MODAL */}
      {planDefaultsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-3xl max-h-[90vh] rounded-xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
              <div>
                <h2 className="text-base font-semibold">
                  HotQube Default Plan Pricing &amp; Quotation Header
                </h2>
                <p className="text-xs text-slate-300">
                  Update your default Starter / Growth / Enterprise plan rates and PDF header
                  branding.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlanDefaultsModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {/* Company Branding */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Company Name</label>
                  <input
                    type="text"
                    value={planDefaultsDraft.companyName}
                    onChange={(e) =>
                      setPlanDefaultsDraft({ ...planDefaultsDraft, companyName: e.target.value })
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={planDefaultsDraft.companyPhone}
                    onChange={(e) =>
                      setPlanDefaultsDraft({ ...planDefaultsDraft, companyPhone: e.target.value })
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="text"
                    value={planDefaultsDraft.companyEmail}
                    onChange={(e) =>
                      setPlanDefaultsDraft({ ...planDefaultsDraft, companyEmail: e.target.value })
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Website</label>
                  <input
                    type="text"
                    value={planDefaultsDraft.companyWebsite}
                    onChange={(e) =>
                      setPlanDefaultsDraft({
                        ...planDefaultsDraft,
                        companyWebsite: e.target.value,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">GSTIN (optional)</label>
                  <input
                    type="text"
                    value={planDefaultsDraft.companyGstin}
                    onChange={(e) =>
                      setPlanDefaultsDraft({ ...planDefaultsDraft, companyGstin: e.target.value })
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>

              {/* Tier Cards */}
              {PLAN_TIERS.map((pk) => {
                const p = planDefaultsDraft.plans[pk];
                return (
                  <div key={pk} className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                    <div className="font-bold text-slate-900">{p.name} Plan Defaults</div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">Mode</label>
                        <select
                          value={p.pricingMode}
                          onChange={(e) =>
                            updatePlanDefaultField(pk, 'pricingMode', e.target.value)
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                        >
                          <option value="flat_base">Flat Base</option>
                          <option value="per_hall">Per Hall</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">Base ₹/mo</label>
                        <input
                          type="number"
                          value={p.baseMonthlyRate}
                          onChange={(e) =>
                            updatePlanDefaultField(
                              pk,
                              'baseMonthlyRate',
                              Number(e.target.value) || 0
                            )
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">Per Hall ₹</label>
                        <input
                          type="number"
                          value={p.perHallMonthlyRate}
                          onChange={(e) =>
                            updatePlanDefaultField(
                              pk,
                              'perHallMonthlyRate',
                              Number(e.target.value) || 0
                            )
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">Incl. Users</label>
                        <input
                          type="number"
                          value={p.includedUsernames}
                          onChange={(e) =>
                            updatePlanDefaultField(
                              pk,
                              'includedUsernames',
                              Number(e.target.value) || 1
                            )
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">Extra User ₹</label>
                        <input
                          type="number"
                          value={p.additionalUserMonthlyRate}
                          onChange={(e) =>
                            updatePlanDefaultField(
                              pk,
                              'additionalUserMonthlyRate',
                              Number(e.target.value) || 0
                            )
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setPlanDefaultsModalOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateWorkspaceConfig(() => planDefaultsDraft);
                  setPlanDefaultsModalOpen(false);
                  showToast('Saved default plan pricing and HotQube branding.');
                }}
                className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Save Defaults
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
