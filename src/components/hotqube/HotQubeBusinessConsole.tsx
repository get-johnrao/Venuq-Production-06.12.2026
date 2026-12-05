import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  FileText,
  CreditCard,
  Building2,
  ClipboardCheck,
  ReceiptIndianRupee,
  LifeBuoy,
  Megaphone,
  BarChart3,
  ArrowLeft,
  Menu,
  X,
  Layers,
} from 'lucide-react';
import { useBEMS } from '../../context/BEMSContext';
import { useHotQubeCrm } from '../../hooks/useHotQubeCrm';
import type { HotQubeEnquiry } from '../../types/hotqubeCrm';
import { ALL_LICENSED_MODULE_KEYS } from '../../utils/propertyLicensing';
import { SuperAdminBillingConsole } from '../SuperAdminBillingConsole';
import { HotQubeExecutiveDashboard } from './HotQubeExecutiveDashboard';
import { HotQubeSalesCrm } from './HotQubeSalesCrm';
import { HotQubeQuotationStudio } from './HotQubeQuotationStudio';

type Phase1ModuleKey = 'dashboard' | 'crm' | 'quotations' | 'subscriptions';
type Phase2ModuleKey =
  | 'customers'
  | 'implementation'
  | 'finance'
  | 'support'
  | 'marketing'
  | 'reports';
type ConsoleModuleKey = Phase1ModuleKey | Phase2ModuleKey;

interface Props {
  onExit: () => void;
}

const PHASE1_NAV: {
  key: Phase1ModuleKey;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: 'dashboard',
    label: 'Executive Dashboard',
    subtitle: 'Business performance',
    icon: LayoutDashboard,
  },
  {
    key: 'crm',
    label: 'Sales CRM',
    subtitle: 'Enquiries & prospects',
    icon: Users,
  },
  {
    key: 'quotations',
    label: 'Quotations',
    subtitle: 'Commercial proposals',
    icon: FileText,
  },
  {
    key: 'subscriptions',
    label: 'Subscriptions',
    subtitle: 'Licences & renewals',
    icon: CreditCard,
  },
];

const PHASE2_NAV: {
  key: Phase2ModuleKey;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  roadmapSummary: string;
  plannedItems: string[];
}[] = [
  {
    key: 'customers',
    label: 'Customer Master',
    subtitle: 'Customer relationships',
    icon: Building2,
    roadmapSummary:
      'Unified directory linking converted CRM accounts to live VenuQ properties, expansion requests, and key contacts.',
    plannedItems: [
      'Property group hierarchy & decision-maker contacts',
      'Additional hall & username expansion history',
      'Customer health score & renewal relationship log',
    ],
  },
  {
    key: 'implementation',
    label: 'Implementation',
    subtitle: 'Onboarding & training',
    icon: ClipboardCheck,
    roadmapSummary:
      'Structured onboarding checklists from master data collection through staff training and 30-day trial activation.',
    plannedItems: [
      'Hall, menu, and staff master import tracker',
      'Departmental training session sign-offs',
      'Day-7, Day-14, and Day-25 trial activation milestones',
    ],
  },
  {
    key: 'finance',
    label: 'Finance',
    subtitle: 'Invoices & collections',
    icon: ReceiptIndianRupee,
    roadmapSummary:
      'HotQube SaaS billing ledger, GST subscription invoices, UPI/NEFT collections, and aging receivables.',
    plannedItems: [
      'Automated recurring invoice generation on conversion & renewal',
      'Collection ledger with UPI / bank reference reconciliation',
      'Monthly MRR, ARR, and tax summary export',
    ],
  },
  {
    key: 'support',
    label: 'Customer Support',
    subtitle: 'Tickets & requests',
    icon: LifeBuoy,
    roadmapSummary:
      'Direct proprietor support desk to log property issues, feature enhancements, and resolution SLAs.',
    plannedItems: [
      'Property-linked ticket register with priority & status',
      'Feature request backlog voted by active venues',
      'Resolution notes & WhatsApp response templates',
    ],
  },
  {
    key: 'marketing',
    label: 'Marketing',
    subtitle: 'Campaigns & referrals',
    icon: Megaphone,
    roadmapSummary:
      'Track WhatsApp outreach, LinkedIn campaigns, exhibition leads, and happy-customer referral rewards.',
    plannedItems: [
      'Campaign attribution linked directly to Sales CRM enquiries',
      'Customer referral tracker and incentive credits',
      'Brochure & demo deck share log',
    ],
  },
  {
    key: 'reports',
    label: 'Reports & Analytics',
    subtitle: 'Sales & revenue intelligence',
    icon: BarChart3,
    roadmapSummary:
      'Conversion funnel velocity, win/loss analytics, lead source ROI, and SaaS revenue forecasting.',
    plannedItems: [
      'Stage-to-stage conversion rates and average sales cycle days',
      'Lead source ROI across Direct Visit, WhatsApp, Referral & LinkedIn',
      '12-month SaaS MRR & renewal revenue projection',
    ],
  },
];

export const HotQubeBusinessConsole: React.FC<Props> = ({ onExit }) => {
  const { currentUser, units, propertySubscriptions, upsertPropertyBillingInvoice, updatePropertySubscriptionAccess } = useBEMS();
  const crm = useHotQubeCrm(currentUser?.name || 'HotQube Proprietor');

  const [billingLeadId, setBillingLeadId] = useState<string | null>(null);
  const [billingMessage, setBillingMessage] = useState('');
  const [billingUnit, setBillingUnit] = useState('');
  const [activeModule, setActiveModule] = useState<ConsoleModuleKey>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedEnquiryId, setSelectedEnquiryId] = useState<string | null>(null);
  const [openCreateModalSignal, setOpenCreateModalSignal] = useState(0);
  const [prefillQuoteEnquiry, setPrefillQuoteEnquiry] = useState<HotQubeEnquiry | null>(null);

  const propertyNamesByUnitCode = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of units) {
      map[p.code] = p.name;
    }
    return map;
  }, [units]);

  const subscriptionList = useMemo(
    () => Object.values(propertySubscriptions || {}),
    [propertySubscriptions]
  );

  const handleOpenNewEnquiry = () => {
    setActiveModule('crm');
    setOpenCreateModalSignal((n) => n + 1);
  };

  const handleSelectEnquiry = (enquiry: HotQubeEnquiry) => {
    setSelectedEnquiryId(enquiry.id);
    setActiveModule('crm');
  };

  const handleGenerateQuoteForEnquiry = (enquiry: HotQubeEnquiry) => {
    setPrefillQuoteEnquiry(enquiry);
    setSelectedEnquiryId(null);
    setActiveModule('quotations');
  };

  const activePhase2Meta = PHASE2_NAV.find((m) => m.key === activeModule);
  const activePhase1Meta = PHASE1_NAV.find((m) => m.key === activeModule);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-200">
      {/* Brand Lockup */}
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-sm font-black tracking-tight text-white">
            VQ
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-white truncate">
              VenuQ Business Console
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              HotQube Hospitality · SuperAdmin
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div className="space-y-1">
          <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Core ERP Workspace
          </div>
          {PHASE1_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveModule(item.key);
                  setMobileNavOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{item.label}</div>
                  <div
                    className={`text-[11px] truncate ${
                      active ? 'text-teal-100' : 'text-slate-400'
                    }`}
                  >
                    {item.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="space-y-1 border-t border-slate-800 pt-4">
          <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Phase 2 Roadmap
          </div>
          {PHASE2_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveModule(item.key);
                  setMobileNavOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                  active
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 text-slate-500" />
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{item.label}</div>
                  <div className="text-[10px] text-slate-500 truncate">{item.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sidebar Footer: Data Isolation & Exit */}
      <div className="border-t border-slate-800 p-3 space-y-2">

        <button
          type="button"
          onClick={onExit}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Return to Property Ops
        </button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex bg-slate-50 text-slate-900 overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-62 shrink-0 border-r border-slate-200">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0 h-full shadow-2xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/50"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Utility Header */}
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 h-14 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
              <span className="font-semibold text-slate-900 truncate">
                {activePhase1Meta?.label || activePhase2Meta?.label}
              </span>
              <span className="hidden sm:inline">·</span>
              <span className="hidden sm:inline truncate">
                Strictly isolated HotQube SaaS ERP data
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">

            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Property Ops</span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Body */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-7xl">
            {activeModule === 'dashboard' && (
              <HotQubeExecutiveDashboard
                enquiries={crm.enquiries}
                quotations={crm.quotations}
                subscriptions={subscriptionList}
                propertyNamesByUnitCode={propertyNamesByUnitCode}
                onOpenNewEnquiry={handleOpenNewEnquiry}
                onSelectEnquiry={handleSelectEnquiry}
                onGenerateQuoteForEnquiry={handleGenerateQuoteForEnquiry}
                onNavigateModule={(mod) => setActiveModule(mod)}
              />
            )}

            {activeModule === 'crm' && (
              <HotQubeSalesCrm
                enquiries={crm.enquiries}
                quotations={crm.quotations}
                selectedEnquiryId={selectedEnquiryId}
                onSelectEnquiryId={setSelectedEnquiryId}
                openCreateModalSignal={openCreateModalSignal}
                onCreateEnquiry={crm.createEnquiry}
                onUpdateEnquiry={crm.updateEnquiry}
                onChangeStage={crm.changeEnquiryStage}
                onLogActivity={crm.logEnquiryActivity}
                onGenerateQuoteForEnquiry={handleGenerateQuoteForEnquiry}
                onOpenBilling={lead=>{setBillingLeadId(lead.id);setBillingUnit(lead.linkedUnitCode || '');setActiveModule('subscriptions');}}
              />
            )}

            {activeModule === 'quotations' && (
              <HotQubeQuotationStudio
                enquiries={crm.enquiries}
                quotations={crm.quotations}
                config={crm.config}
                prefillEnquiry={prefillQuoteEnquiry}
                onClearPrefill={() => setPrefillQuoteEnquiry(null)}
                onSaveQuotation={crm.saveQuotation}
                onUpdateQuotationStatus={crm.updateQuotationStatus}
                onDeleteQuotation={crm.deleteQuotation}
                onUpdateWorkspaceConfig={crm.updateWorkspaceConfig}
              />
            )}

            {activeModule === 'subscriptions' && (
              <div className="space-y-4">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-slate-900">
                    Property Subscriptions &amp; Licensing
                  </h1>
                  <p className="text-sm text-slate-500">
                    Manage active VenuQ customer licences, enabled modules, 72h renewal alerts,
                    grace extensions, and subscription billing.
                  </p>
                </div>
                {billingLeadId && (()=>{const lead=crm.enquiries.find(e=>e.id===billingLeadId); if(!lead)return null; const quote=crm.quotations.filter(q=>q.enquiryId===lead.id && q.status==='Accepted').sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0]; return <section className="border rounded-xl bg-white p-4 space-y-3"><h2 className="font-bold">CRM billing handoff — {lead.propertyName}</h2><select className="border rounded p-2" value={billingUnit} onChange={e=>setBillingUnit(e.target.value)}><option value="">Select existing property</option>{units.filter(u=>u.code.toUpperCase()!=='IN00').map(u=><option key={u.code} value={u.code}>{u.name} ({u.code})</option>)}</select><button className="border rounded p-2 ml-2" disabled={!billingUnit} onClick={()=>crm.updateEnquiry({...lead,linkedUnitCode:billingUnit})}>Save property link</button><p>Linked property: {lead.linkedUnitCode || 'Not linked'}</p>{quote ? <div className="text-sm">Accepted quote {quote.refNo} R{quote.revision} · {quote.billingPeriodMonths} months · ₹{quote.summary.effectiveMonthlySubscription}/month · first invoice ₹{quote.totalQuotationValue}. Use the existing ledger below to issue and record payment. Confirm trial and expiry in Licensing.</div>:<p className="text-sm">No accepted quotation. Use Licensing below to configure trial access after property setup.</p>}{billingUnit && lead.linkedUnitCode===billingUnit && propertySubscriptions[billingUnit.toUpperCase()] && <div className="flex flex-wrap gap-2"><button className="border rounded p-2" disabled={!!lead.trialStartDate || propertySubscriptions[billingUnit.toUpperCase()].invoices.some(i=>i.amountPaid>0)} onClick={()=>{if(!window.confirm('Set actual property licence to 30 days from now? This replaces the current expiry.'))return; const now=new Date();const end=new Date(now.getTime()+30*86400000);const result=updatePropertySubscriptionAccess(billingUnit,{expiresAt:end.toISOString(),isPerpetual:false});setBillingMessage(result.message);if(result.success)crm.updateEnquiry({...lead,stage:'Trial Active',trialStartDate:now.toISOString().slice(0,10),trialEndDate:end.toISOString().slice(0,10),nextFollowUpDate:new Date(end.getTime()-5*86400000).toISOString().slice(0,10),nextFollowUpAction:'Trial conversion follow-up'});}}>Activate 30-day trial</button>{quote && <button className="border rounded p-2" onClick={()=>{const id='crm-'+quote.id;const sub=propertySubscriptions[billingUnit.toUpperCase()];if(sub.invoices.some(i=>i.id===id)){setBillingMessage('Invoice already exists in billing ledger.');return;}if(!window.confirm('Issue pending invoice from accepted quotation?'))return;const today=new Date().toISOString().slice(0,10);const result=upsertPropertyBillingInvoice(billingUnit,{id,invoiceNo:quote.refNo.replace('/QTN/','/INV/')+'-R'+quote.revision,billingPeriodLabel:quote.billingPeriodMonths+' months',modulesCovered:[...ALL_LICENSED_MODULE_KEYS],invoiceDate:today,dueDate:today,amountInvoiced:quote.totalQuotationValue,amountPaid:0,status:'Pending',remarks:'CRM quotation '+quote.refNo+' revision '+quote.revision});setBillingMessage(result.message);}}>Issue first invoice in billing ledger</button>}</div>}<p role="status">{billingMessage}</p><button className="underline" onClick={()=>{setSelectedEnquiryId(lead.id);setActiveModule('crm');}}>Back to lead</button></section>;})()}
                <SuperAdminBillingConsole key={billingUnit || 'default'} initialUnitCode={billingUnit || undefined} />
              </div>
            )}

            {activePhase2Meta && (
              <div className="mx-auto max-w-2xl py-10">
                <div className="rounded-xl border border-slate-200 bg-white p-8 space-y-5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                      <Layers className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                        Phase 2 Roadmap Module
                      </div>
                      <h1 className="text-xl font-bold text-slate-900">
                        {activePhase2Meta.label}
                      </h1>
                    </div>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {activePhase2Meta.roadmapSummary}
                  </p>
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                    <div className="text-xs font-semibold text-slate-800">
                      Scheduled Capabilities
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-600">
                      {activePhase2Meta.plannedItems.map((item) => (
                        <li key={item}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveModule('dashboard')}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Back to Executive Dashboard
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveModule('crm')}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Open Sales CRM
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

    </div>
  );
};
