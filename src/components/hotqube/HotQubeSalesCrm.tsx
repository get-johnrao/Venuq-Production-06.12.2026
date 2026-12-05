import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  LayoutGrid,
  Table2,
  CalendarDays,
  Phone,
  Mail,
  MapPin,
  Building2,
  FileText,
  X,
  Clock,
  CheckCircle2,
  Paperclip,
  Edit3,
  MessageSquarePlus,
  Archive,
} from 'lucide-react';
import type {
  HotQubeActivityType,
  HotQubeAttachmentMeta,
  HotQubeEnquiry,
  HotQubeExistingSystem,
  HotQubeLeadSource,
  HotQubeLeadTemperature,
  HotQubeLifecycleStage,
  HotQubeQuotation,
} from '../../types/hotqubeCrm';
import {
  ALL_HOTQUBE_STAGES,
  HOTQUBE_HOLD_AND_ARCHIVE_STAGES,
  KANBAN_VISIBLE_STAGES,
} from '../../utils/hotqubeCrmEngine';
import { formatINR } from '../../utils/formatters';

interface Props {
  enquiries: HotQubeEnquiry[];
  quotations: HotQubeQuotation[];
  selectedEnquiryId: string | null;
  onSelectEnquiryId: (id: string | null) => void;
  openCreateModalSignal: number;
  onCreateEnquiry: (
    draft: Omit<
      HotQubeEnquiry,
      'id' | 'refNo' | 'activities' | 'quotationIds' | 'createdAt' | 'updatedAt'
    >
  ) => HotQubeEnquiry;
  onUpdateEnquiry: (enquiry: HotQubeEnquiry) => void;
  onChangeStage: (enquiryId: string, stage: HotQubeLifecycleStage, note?: string) => void;
  onLogActivity: (
    enquiryId: string,
    payload: {
      type: HotQubeActivityType;
      title: string;
      notes?: string;
      nextFollowUpDate?: string;
      nextFollowUpTime?: string;
      nextFollowUpAction?: string;
      demoDate?: string;
    }
  ) => void;
  onGenerateQuoteForEnquiry: (enquiry: HotQubeEnquiry) => void;
  onOpenBilling?: (enquiry: HotQubeEnquiry) => void;
}

type CrmViewMode = 'kanban' | 'register' | 'calendar';

const PROPERTY_CATEGORIES = [
  'Convention Centre',
  'Marriage Hall',
  'Star Hotel',
  'Hotel & Banquets',
  'Resort',
  'Banquet Hall',
  'Club / Lawn',
  'Other',
];

const LEAD_SOURCES: HotQubeLeadSource[] = [
  'Google Maps',
  'Google Search',
  'Website',
  'WhatsApp',
  'Phone',
  'Referral',
  'Direct Visit',
  'LinkedIn',
  'Exhibition',
  'Other',
];

const EXISTING_SYSTEMS: HotQubeExistingSystem[] = [
  'Manual Registers',
  'Excel / Spreadsheets',
  'Competing Software',
  'None / New Venue',
];

function getTodayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function createBlankEnquiryDraft(): Omit<
  HotQubeEnquiry,
  'id' | 'refNo' | 'activities' | 'quotationIds' | 'createdAt' | 'updatedAt'
> {
  return {
    propertyName: '',
    organisationName: '',
    propertyCategory: 'Convention Centre',
    contactPerson: '',
    contactDesignation: '',
    contactMobile: '',
    contactEmail: '',
    address: '',
    city: '',
    district: '',
    state: '',
    pinCode: '',
    propertyCount: 1,
    hallCount: 2,
    departmentCount: 4,
    userCount: 6,
    seatingCapacity: 500,
    estimatedMonthlyEvents: 12,
    existingSystem: 'Manual Registers',
    existingSystemNotes: '',
    requirementsSummary: '',
    operationalChallenges: '',
    leadSource: 'Google Maps',
    referredBy: '',
    estimatedMonthlyValue: 999,
    clientBudgetNotes: '',
    lastContactDate: undefined,
    nextFollowUpDate: getTodayIso(),
    nextFollowUpTime: '11:00',
    nextFollowUpAction: 'Initial qualification call',
    demoDate: '',
    trialStartDate: '',
    trialEndDate: '',
    stage: 'Enquiry Received',
    temperature: 'Warm',
    lostOrHoldReason: '',
    attachments: [],
    internalNotes: '',
    linkedUnitCode: '',
  };
}

function getTempColor(temp: HotQubeLeadTemperature): string {
  if (temp === 'Hot') return 'text-rose-600';
  if (temp === 'Warm') return 'text-amber-700';
  return 'text-slate-500';
}

export const HotQubeSalesCrm: React.FC<Props> = ({
  enquiries,
  quotations,
  selectedEnquiryId,
  onSelectEnquiryId,
  openCreateModalSignal,
  onCreateEnquiry,
  onUpdateEnquiry,
  onChangeStage,
  onLogActivity,
  onGenerateQuoteForEnquiry,
  onOpenBilling,
}) => {
  const [viewMode, setViewMode] = useState<CrmViewMode>('register');
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [tempFilter, setTempFilter] = useState<string>('ALL');
  const [showArchivedInRegister, setShowArchivedInRegister] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEnquiry, setEditingEnquiry] = useState<HotQubeEnquiry | null>(null);
  const [formDraft, setFormDraft] = useState(createBlankEnquiryDraft());
  const [newAttachmentLabel, setNewAttachmentLabel] = useState('');
  const [newAttachmentCategory, setNewAttachmentCategory] =
    useState<HotQubeAttachmentMeta['category']>('Visiting Card');
  const [newAttachmentNote, setNewAttachmentNote] = useState('');

  // Quick activity log state in drawer
  const [activityType, setActivityType] = useState<HotQubeActivityType>('CALL');
  const [activityTitle, setActivityTitle] = useState('');
  const [activityNotes, setActivityNotes] = useState('');
  const [activityNextDate, setActivityNextDate] = useState('');
  const [activityNextTime, setActivityNextTime] = useState('');
  const [activityNextAction, setActivityNextAction] = useState('');
  const [stageChangeNote, setStageChangeNote] = useState('');
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickCity, setQuickCity] = useState('');
  const [quickMaps, setQuickMaps] = useState('');
  const [callResult, setCallResult] = useState('No answer');
  const [callDate, setCallDate] = useState('');
  const [callNote, setCallNote] = useState('');

  React.useEffect(() => {
    if (openCreateModalSignal > 0) {
      setEditingEnquiry(null);
      setFormDraft(createBlankEnquiryDraft());
      setFormOpen(true);
    }
  }, [openCreateModalSignal]);

  const todayIso = getTodayIso();
  const archiveStageSet = useMemo(
    () => new Set<HotQubeLifecycleStage>(HOTQUBE_HOLD_AND_ARCHIVE_STAGES),
    []
  );

  const filteredEnquiries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enquiries.filter((e) => {
      if (stageFilter !== 'ALL' && e.stage !== stageFilter) return false;
      if (tempFilter !== 'ALL' && e.temperature !== tempFilter) return false;
      if (viewMode === 'register' && !showArchivedInRegister && archiveStageSet.has(e.stage)) {
        return false;
      }
      if (!q) return true;
      return (
        e.propertyName.toLowerCase().includes(q) ||
        e.refNo.toLowerCase().includes(q) ||
        (e.organisationName || '').toLowerCase().includes(q) ||
        (e.contactPerson || '').toLowerCase().includes(q) ||
        (e.city || '').toLowerCase().includes(q) ||
        (e.contactMobile || '').toLowerCase().includes(q)
      );
    });
  }, [enquiries, searchQuery, stageFilter, tempFilter, viewMode, showArchivedInRegister, archiveStageSet]);

  const selectedEnquiry = useMemo(
    () => enquiries.find((e) => e.id === selectedEnquiryId) || null,
    [enquiries, selectedEnquiryId]
  );

  const archivedCount = useMemo(
    () => enquiries.filter((e) => archiveStageSet.has(e.stage)).length,
    [enquiries, archiveStageSet]
  );

  const openNewEnquiryModal = () => {
    setEditingEnquiry(null);
    setFormDraft(createBlankEnquiryDraft());
    setFormOpen(true);
  };

  const openEditEnquiryModal = (enq: HotQubeEnquiry) => {
    setEditingEnquiry(enq);
    const {
      id: _id,
      refNo: _ref,
      activities: _acts,
      quotationIds: _qids,
      createdAt: _ca,
      updatedAt: _ua,
      ...rest
    } = enq;
    setFormDraft(rest);
    setFormOpen(true);
  };

  const handleAddAttachmentToDraft = () => {
    if (!newAttachmentLabel.trim()) return;
    const nextAtt: HotQubeAttachmentMeta = {
      id: `att-${Date.now()}`,
      label: newAttachmentLabel.trim(),
      category: newAttachmentCategory,
      urlOrNote: newAttachmentNote.trim() || 'Reference recorded',
      addedAt: new Date().toISOString(),
    };
    setFormDraft((prev) => ({
      ...prev,
      attachments: [...(prev.attachments || []), nextAtt],
    }));
    setNewAttachmentLabel('');
    setNewAttachmentNote('');
  };

  const handleSaveEnquiryForm = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!formDraft.propertyName.trim()) return;
    if (editingEnquiry) {
      onUpdateEnquiry({
        ...editingEnquiry,
        ...formDraft,
      });
      onSelectEnquiryId(editingEnquiry.id);
    } else {
      const created = onCreateEnquiry(formDraft);
      onSelectEnquiryId(created.id);
    }
    setFormOpen(false);
  };

  const handleLogActivitySubmit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!selectedEnquiry || !activityTitle.trim()) return;
    onLogActivity(selectedEnquiry.id, {
      type: activityType,
      title: activityTitle.trim(),
      notes: activityNotes.trim() || undefined,
      nextFollowUpDate: activityNextDate || undefined,
      nextFollowUpTime: activityNextTime || undefined,
      nextFollowUpAction: activityNextAction.trim() || undefined,
    });
    setActivityTitle('');
    setActivityNotes('');
    setActivityNextDate('');
    setActivityNextTime('');
    setActivityNextAction('');
  };

  // Follow-up calendar grouped by date
  const calendarGroups = useMemo(() => {
    const map = new Map<string, HotQubeEnquiry[]>();
    filteredEnquiries
      .filter((e) => Boolean(e.nextFollowUpDate))
      .sort((a, b) => (a.nextFollowUpDate || '').localeCompare(b.nextFollowUpDate || ''))
      .forEach((e) => {
        const key = e.nextFollowUpDate || 'Unscheduled';
        const list = map.get(key) || [];
        list.push(e);
        map.set(key, list);
      });
    return Array.from(map.entries());
  }, [filteredEnquiries]);

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Sales CRM &amp; Enquiry Pipeline
          </h1>
          <p className="text-sm text-slate-500">
            Track every venue prospect from first enquiry to conversion and renewal. Lost leads are
            archived permanently for future re-engagement.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewEnquiryModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          New Enquiry
        </button>
      </div>

      <section className="rounded-xl border bg-white p-4 space-y-3">
        <h2 className="font-bold">Solo founder — quick prospect & calling desk</h2>
        <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); if (!quickName.trim()) return; const phone = quickPhone.replace(/\D/g,'').slice(-10); if (phone && enquiries.some(x => x.contactMobile.replace(/\D/g,'').slice(-10) === phone) && !window.confirm('Phone already exists. Add another property?')) return; const lead = onCreateEnquiry({...createBlankEnquiryDraft(), propertyName:quickName.trim(), contactMobile:quickPhone, city:quickCity, mapsUrl:quickMaps, estimatedMonthlyValue:0}); onSelectEnquiryId(lead.id); setQuickName('');setQuickPhone('');setQuickCity('');setQuickMaps(''); }}>
          <input required placeholder="Property name" value={quickName} onChange={e=>setQuickName(e.target.value)} className="border rounded p-2" />
          <input placeholder="Business phone" value={quickPhone} onChange={e=>setQuickPhone(e.target.value)} className="border rounded p-2" />
          <input placeholder="Area / city" value={quickCity} onChange={e=>setQuickCity(e.target.value)} className="border rounded p-2" />
          <input placeholder="Google Maps URL" value={quickMaps} onChange={e=>setQuickMaps(e.target.value)} className="border rounded p-2" />
          <button className="bg-teal-700 text-white rounded px-3">Add prospect</button>
        </form>
        {(() => { const queue = enquiries.filter(e=>!e.doNotContact && !archiveStageSet.has(e.stage) && e.stage !== 'Converted' && e.stage !== 'Renewal' && (!e.lastContactDate || (!!e.nextFollowUpDate && e.nextFollowUpDate <= todayIso))).sort((a,b)=>(a.nextFollowUpDate || '').localeCompare(b.nextFollowUpDate || '')); const lead = queue[0]; return <div className="space-y-2"><p>{queue.length} calls / follow-ups due</p>{lead && <><strong>{lead.propertyName} · {lead.city}</strong><div className="flex flex-wrap gap-2">{lead.contactMobile && <a className="underline" href={'tel:'+lead.contactMobile.replace(/[^+0-9]/g,'')}>Call {lead.contactMobile}</a>}<button onClick={()=>onSelectEnquiryId(lead.id)} className="underline">Open lead</button></div><div className="flex flex-wrap gap-2"><select className="border rounded p-2" value={callResult} onChange={e=>setCallResult(e.target.value)}>{['No answer','Busy','Interested','Appointment fixed','Demo requested','Demo completed','Quotation requested','Not interested','Do not contact'].map(x=><option key={x}>{x}</option>)}</select><input type="date" aria-label="Next follow-up or appointment" value={callDate} onChange={e=>setCallDate(e.target.value)} className="border rounded p-2"/><input placeholder="Call notes / appointment time" value={callNote} onChange={e=>setCallNote(e.target.value)} className="border rounded p-2"/><button className="bg-teal-700 text-white rounded px-3" onClick={()=>{if (!['Not interested','Do not contact'].includes(callResult) && (!callDate || callDate<=todayIso)) {window.alert('Choose a future follow-up date.');return;} const stage = callResult==='Not interested'||callResult==='Do not contact'?'Not Interested':callResult==='Demo completed'||callResult==='Demo requested'?'Demonstration':callResult==='Interested'||callResult==='Appointment fixed'?'Lead Qualification':lead.stage; onUpdateEnquiry({...lead,stage,doNotContact:callResult==='Do not contact',lastContactDate:todayIso,nextFollowUpDate:callDate||undefined,nextFollowUpAction:callResult, demoDate:callResult==='Demo requested'?callDate:lead.demoDate,activities:[...lead.activities,{id:crypto.randomUUID(),timestamp:new Date().toISOString(),type:'CALL',title:callResult,notes:callNote,actor:'SuperAdmin'}]});setCallNote('');setCallDate('');setCallResult('No answer');}}>Save & next</button></div></>}</div>; })()}
      </section>
      {/* View Switcher + Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex items-center rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'kanban'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Kanban Board
          </button>
          <button
            type="button"
            onClick={() => setViewMode('register')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'register'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Detailed Register
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'calendar'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Follow-Up Calendar
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
          <div className="relative min-w-[200px] max-w-xs flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search property, ref, city, contact..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-hidden"
            />
          </div>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-hidden"
          >
            <option value="ALL">All Stages ({enquiries.length})</option>
            {ALL_HOTQUBE_STAGES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={tempFilter}
            onChange={(e) => setTempFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-hidden"
          >
            <option value="ALL">All Temperatures</option>
            <option value="Hot">Hot Leads</option>
            <option value="Warm">Warm Leads</option>
            <option value="Cold">Cold Leads</option>
          </select>
        </div>
      </div>

      {/* VIEW 1: HORIZONTAL KANBAN BOARD */}
      {viewMode === 'kanban' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Swipe or scroll horizontally across all 10 active customer lifecycle stages.</span>
            {archivedCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setViewMode('register');
                  setShowArchivedInRegister(true);
                }}
                className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-teal-700"
              >
                <Archive className="h-3.5 w-3.5" />
                {archivedCount} On Hold / Lost / Future Prospect archived in Register
              </button>
            )}
          </div>

          <div className="flex gap-3.5 overflow-x-auto pb-4">
            {KANBAN_VISIBLE_STAGES.map((stage) => {
              const items = filteredEnquiries.filter((e) => e.stage === stage);
              const stageMrr = items.reduce((s, e) => s + (Number(e.estimatedMonthlyValue) || 0), 0);
              return (
                <div
                  key={stage}
                  className="w-72 shrink-0 rounded-xl border border-slate-200 bg-slate-100/70 flex flex-col max-h-[68vh]"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 bg-white/90 px-3.5 py-2.5 rounded-t-xl">
                    <span className="text-xs font-bold text-slate-800 truncate">{stage}</span>
                    <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums shrink-0">
                      <span className="text-slate-500">{formatINR(stageMrr)}</span>
                      <span className="font-bold text-teal-700">{items.length}</span>
                    </div>
                  </div>
                  <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                    {items.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-300/80 py-6 text-center text-[11px] text-slate-400">
                        No prospects
                      </div>
                    ) : (
                      items.map((enq) => {
                        const isOverdue =
                          Boolean(enq.nextFollowUpDate) && (enq.nextFollowUpDate || '') < todayIso;
                        return (
                          <button
                            key={enq.id}
                            type="button"
                            onClick={() => onSelectEnquiryId(enq.id)}
                            className={`w-full text-left rounded-lg border bg-white p-3 shadow-2xs hover:border-teal-500 transition-colors ${
                              selectedEnquiryId === enq.id
                                ? 'border-teal-600 ring-1 ring-teal-600'
                                : 'border-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
                              <span>{enq.refNo}</span>
                              <span className={`font-semibold ${getTempColor(enq.temperature)}`}>
                                {enq.temperature}
                              </span>
                            </div>
                            <div className="mt-1 text-sm font-semibold text-slate-900 truncate">
                              {enq.propertyName}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500 truncate">
                              {enq.city || 'India'} · {enq.hallCount} halls · {enq.leadSource}
                            </div>
                            <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                              <span className="font-bold text-slate-900 font-mono tabular-nums">
                                {formatINR(enq.estimatedMonthlyValue)}/mo
                              </span>
                              {enq.nextFollowUpDate && (
                                <span
                                  className={`text-[11px] font-mono tabular-nums ${
                                    isOverdue ? 'text-rose-600 font-semibold' : 'text-slate-500'
                                  }`}
                                >
                                  {isOverdue ? 'Overdue ' : 'Next '}
                                  {enq.nextFollowUpDate.slice(5)}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 2: DETAILED REGISTER TABLE */}
      {viewMode === 'register' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 bg-slate-50/70">
            <span className="text-xs font-semibold text-slate-700 font-mono tabular-nums">
              Showing {filteredEnquiries.length} of {enquiries.length} enquiries
            </span>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={showArchivedInRegister}
                onChange={(e) => setShowArchivedInRegister(e.target.checked)}
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              Include On Hold, Lost, Not Interested &amp; Future Prospect ({archivedCount})
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 font-semibold">Ref / Property</th>
                  <th className="px-4 py-3 font-semibold">Contact &amp; City</th>
                  <th className="px-4 py-3 font-semibold">Profile</th>
                  <th className="px-4 py-3 font-semibold">Stage &amp; Temp</th>
                  <th className="px-4 py-3 font-semibold text-right">Est. MRR</th>
                  <th className="px-4 py-3 font-semibold">Next Follow-Up</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEnquiries.map((enq) => {
                  const isOverdue =
                    Boolean(enq.nextFollowUpDate) &&
                    !archiveStageSet.has(enq.stage) &&
                    (enq.nextFollowUpDate || '') < todayIso;
                  return (
                    <tr
                      key={enq.id}
                      className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                      onClick={() => onSelectEnquiryId(enq.id)}
                    >
                      <td className="px-4 py-3">
                        <div className="font-mono text-[11px] text-slate-500">{enq.refNo}</div>
                        <div className="font-semibold text-slate-900">{enq.propertyName}</div>
                        <div className="text-[11px] text-slate-500">{enq.propertyCategory}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">{enq.contactPerson || '—'}</div>
                        <div className="text-slate-500 font-mono">{enq.contactMobile || '—'}</div>
                        <div className="text-[11px] text-slate-500">{enq.city || '—'}</div>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-700">
                        <div>{enq.hallCount} halls · {enq.userCount} users</div>
                        <div className="text-[11px] text-slate-500 font-sans">
                          {enq.leadSource} · {enq.existingSystem}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{enq.stage}</div>
                        <div className={`text-[11px] font-semibold ${getTempColor(enq.temperature)}`}>
                          {enq.temperature} Lead
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {formatINR(enq.estimatedMonthlyValue)}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums">
                        {enq.nextFollowUpDate ? (
                          <div>
                            <div className={isOverdue ? 'text-rose-600 font-semibold' : 'text-slate-800'}>
                              {enq.nextFollowUpDate} {enq.nextFollowUpTime || ''}
                            </div>
                            <div className="text-[11px] font-sans text-slate-500 truncate max-w-[180px]">
                              {enq.nextFollowUpAction || ''}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">Not scheduled</span>
                        )}
                      </td>
                      <td
                        className="px-4 py-3 text-right whitespace-nowrap"
                        onClick={(ev) => ev.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onGenerateQuoteForEnquiry(enq)}
                            className="rounded-md bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-700"
                          >
                            Quote
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditEnquiryModal(enq)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredEnquiries.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      No enquiries match your current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: FOLLOW-UP CALENDAR */}
      {viewMode === 'calendar' && (
        <div className="space-y-4">
          {calendarGroups.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No scheduled follow-up dates found. Open any enquiry to schedule its next follow-up.
            </div>
          ) : (
            calendarGroups.map(([dateStr, items]) => {
              const isOverdue = dateStr < todayIso;
              const isToday = dateStr === todayIso;
              return (
                <div
                  key={dateStr}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                >
                  <div
                    className={`flex items-center justify-between border-b px-5 py-2.5 text-xs font-semibold ${
                      isOverdue
                        ? 'border-rose-200 bg-rose-50 text-rose-800'
                        : isToday
                        ? 'border-amber-200 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    <span className="font-mono">
                      {dateStr} {isOverdue ? '· OVERDUE' : isToday ? '· TODAY' : ''}
                    </span>
                    <span className="font-mono tabular-nums">{items.length} follow-up(s)</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {items.map((enq) => (
                      <div
                        key={enq.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <button
                              type="button"
                              onClick={() => onSelectEnquiryId(enq.id)}
                              className="hover:text-teal-700 text-left truncate"
                            >
                              {enq.propertyName}
                            </button>
                            <span className="text-xs font-mono text-slate-500">
                              · {enq.nextFollowUpTime || 'Anytime'}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-slate-600">
                            {enq.nextFollowUpAction || 'Scheduled follow-up'}
                          </div>
                          <div className="mt-1 text-xs text-slate-500 font-mono">
                            {enq.contactPerson} · {enq.contactMobile} · {enq.stage}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectEnquiryId(enq.id)}
                            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                          >
                            Log Outcome
                          </button>
                          <button
                            type="button"
                            onClick={() => onGenerateQuoteForEnquiry(enq)}
                            className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap"
                          >
                            Generate Quote
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ENQUIRY DETAIL & ACTIVITY HISTORY DRAWER */}
      {selectedEnquiry && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]">
          <div className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-mono text-teal-300">
                  <span>{selectedEnquiry.refNo}</span>
                  <span>·</span>
                  <span>{selectedEnquiry.temperature} Lead</span>
                </div>
                <h2 className="mt-1 text-lg font-bold tracking-tight truncate">
                  {selectedEnquiry.propertyName}
                </h2>
                <p className="text-xs text-slate-300">
                  {selectedEnquiry.city || 'India'} · {selectedEnquiry.propertyCategory}
                  {selectedEnquiry.organisationName ? ` · ${selectedEnquiry.organisationName}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditEnquiryModal(selectedEnquiry)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit Record
                </button>
                <button
                  type="button"
                  onClick={() => onSelectEnquiryId(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  aria-label="Close detail drawer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Drawer Scroll Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Primary Key Metrics Grid (Matches Sample Enquiry Record Layout) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <div className="text-[11px] font-medium text-slate-500">Bookable Halls</div>
                  <div className="mt-1 text-lg font-bold text-slate-900 font-mono tabular-nums">
                    {selectedEnquiry.hallCount}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <div className="text-[11px] font-medium text-slate-500">Potential MRR</div>
                  <div className="mt-1 text-lg font-bold text-teal-700 font-mono tabular-nums">
                    {formatINR(selectedEnquiry.estimatedMonthlyValue)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <div className="text-[11px] font-medium text-slate-500">Lead Source</div>
                  <div className="mt-1 text-sm font-semibold text-slate-900">
                    {selectedEnquiry.leadSource}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <div className="text-[11px] font-medium text-slate-500">Users / Depts</div>
                  <div className="mt-1 text-sm font-bold text-slate-900 font-mono tabular-nums">
                    {selectedEnquiry.userCount}u · {selectedEnquiry.departmentCount}d
                  </div>
                </div>
              </div>

              {/* Action Bar: Stage Jump (Skippable Lifecycle) + Generate Quotation */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-[220px]">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Lifecycle Stage (Skip or Re-open Anytime)
                    </label>
                    <select
                      value={selectedEnquiry.stage}
                      onChange={(e) => {
                        onChangeStage(
                          selectedEnquiry.id,
                          e.target.value as HotQubeLifecycleStage,
                          stageChangeNote.trim() || undefined
                        );
                        setStageChangeNote('');
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-teal-600 focus:outline-hidden"
                    >
                      <optgroup label="10-Stage Customer Lifecycle">
                        {KANBAN_VISIBLE_STAGES.map((st, i) => (
                          <option key={st} value={st}>
                            {i + 1}. {st}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Hold & Archive (Never Deleted)">
                        {HOTQUBE_HOLD_AND_ARCHIVE_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => onGenerateQuoteForEnquiry(selectedEnquiry)}
                    className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0 self-end"
                  >
                    <FileText className="h-4 w-4" />
                    Generate Quotation
                  </button>
                </div>

                <input
                  type="text"
                  value={stageChangeNote}
                  onChange={(e) => setStageChangeNote(e.target.value)}
                  placeholder="Optional stage note / reason (recorded automatically if you change stage above)"
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-hidden"
                />
              </div>

              {/* Contact, Property Profile & Requirements Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Contact &amp; Location
                  </div>
                  <div className="font-semibold text-slate-900">
                    {selectedEnquiry.contactPerson || '—'}{' '}
                    {selectedEnquiry.contactDesignation && (
                      <span className="font-normal text-slate-500">
                        · {selectedEnquiry.contactDesignation}
                      </span>
                    )}
                  </div>
                  {onOpenBilling && <button className="text-teal-700 underline" onClick={()=>onOpenBilling(selectedEnquiry)}>Link property / open billing</button>}
                  {selectedEnquiry.contactMobile && (
                    <div className="flex items-center gap-1.5 text-slate-700 font-mono">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      {selectedEnquiry.contactMobile}
                    </div>
                  )}
                  {selectedEnquiry.contactEmail && (
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      {selectedEnquiry.contactEmail}
                    </div>
                  )}
                  <div className="flex items-start gap-1.5 text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 mt-0.5 shrink-0" />
                    <span>
                      {[
                        selectedEnquiry.address,
                        selectedEnquiry.city,
                        selectedEnquiry.state,
                        selectedEnquiry.pinCode,
                      ]
                        .filter(Boolean)
                        .join(', ') || 'Location not entered'}
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Venue Profile &amp; Existing System
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-800">
                    <Building2 className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      {selectedEnquiry.propertyCount} property · Seating{' '}
                      {selectedEnquiry.seatingCapacity.toLocaleString('en-IN')} · ~
                      {selectedEnquiry.estimatedMonthlyEvents} events/mo
                    </span>
                  </div>
                  <div className="text-slate-700">
                    Current System: <strong>{selectedEnquiry.existingSystem}</strong>
                  </div>
                  {selectedEnquiry.nextFollowUpDate && (
                    <div className="flex items-center gap-1.5 text-teal-800 font-mono">
                      <Clock className="h-3.5 w-3.5 text-teal-600" />
                      Next Follow-Up: {selectedEnquiry.nextFollowUpDate}{' '}
                      {selectedEnquiry.nextFollowUpTime || ''}
                    </div>
                  )}
                  {selectedEnquiry.nextFollowUpAction && (
                    <div className="text-slate-600">{selectedEnquiry.nextFollowUpAction}</div>
                  )}
                </div>
              </div>

              {(selectedEnquiry.requirementsSummary ||
                selectedEnquiry.operationalChallenges ||
                selectedEnquiry.internalNotes) && (
                <div className="rounded-lg border border-slate-200 p-4 space-y-2.5 text-xs">
                  {selectedEnquiry.requirementsSummary && (
                    <div>
                      <span className="font-semibold text-slate-700">Requirements: </span>
                      <span className="text-slate-600">{selectedEnquiry.requirementsSummary}</span>
                    </div>
                  )}
                  {selectedEnquiry.operationalChallenges && (
                    <div>
                      <span className="font-semibold text-slate-700">Challenges: </span>
                      <span className="text-slate-600">{selectedEnquiry.operationalChallenges}</span>
                    </div>
                  )}
                  {selectedEnquiry.internalNotes && (
                    <div className="rounded-md bg-amber-50/70 border border-amber-200/80 px-3 py-2 text-amber-950">
                      <span className="font-semibold">Confidential Internal Notes: </span>
                      {selectedEnquiry.internalNotes}
                    </div>
                  )}
                </div>
              )}

              {/* Linked Quotations */}
              {quotations.filter((q) => q.enquiryId === selectedEnquiry.id).length > 0 && (
                <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Linked Quotations
                  </div>
                  <div className="divide-y divide-slate-100">
                    {quotations
                      .filter((q) => q.enquiryId === selectedEnquiry.id)
                      .map((q) => (
                        <div
                          key={q.id}
                          className="flex items-center justify-between py-2 text-xs font-mono"
                        >
                          <div>
                            <span className="font-semibold text-slate-900">
                              {q.refNo} (Rev {q.revision})
                            </span>
                            <span className="text-slate-500 font-sans ml-2">
                              {q.tier} · {q.billingPeriodMonths}M · {q.status}
                            </span>
                          </div>
                          <span className="font-bold text-teal-700">
                            {formatINR(q.totalQuotationValue)}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Attachments */}
              {selectedEnquiry.attachments.length > 0 && (
                <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Attachments &amp; Correspondence
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {selectedEnquiry.attachments.map((att) => (
                      <div key={att.id} className="flex items-center gap-2 text-slate-700">
                        <Paperclip className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="font-medium text-slate-900">{att.label}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">{att.category}</span>
                        {att.urlOrNote && (
                          <span className="text-slate-500 truncate">— {att.urlOrNote}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Log New Activity Form */}
              <form
                onSubmit={handleLogActivitySubmit}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <MessageSquarePlus className="h-4 w-4 text-teal-600" />
                  Log Call, Demo, Follow-Up, or Note
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value as HotQubeActivityType)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-600 focus:outline-hidden"
                  >
                    <option value="CALL">Phone / WhatsApp Call</option>
                    <option value="DEMO">Live Demonstration</option>
                    <option value="FOLLOW_UP">Follow-Up Scheduled</option>
                    <option value="NOTE">Internal Note</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={activityTitle}
                    onChange={(e) => setActivityTitle(e.target.value)}
                    placeholder="Summary (e.g. Spoke with Managing Partner)"
                    className="sm:col-span-2 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-hidden"
                  />
                </div>
                <textarea
                  rows={2}
                  value={activityNotes}
                  onChange={(e) => setActivityNotes(e.target.value)}
                  placeholder="Key discussion points, objections, or decision maker feedback..."
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-hidden"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="date"
                    value={activityNextDate}
                    onChange={(e) => setActivityNextDate(e.target.value)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                    title="Optional next follow-up date"
                  />
                  <input
                    type="time"
                    value={activityNextTime}
                    onChange={(e) => setActivityNextTime(e.target.value)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                    title="Optional next follow-up time"
                  />
                  <input
                    type="text"
                    value={activityNextAction}
                    onChange={(e) => setActivityNextAction(e.target.value)}
                    placeholder="Next action reminder"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Record Activity
                  </button>
                </div>
              </form>

              {/* Chronological Activity History */}
              <div className="space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Chronological Activity History ({selectedEnquiry.activities.length})
                </div>
                <ol className="relative border-l border-slate-200 ml-2 space-y-4">
                  {[...selectedEnquiry.activities].reverse().map((act) => (
                    <li key={act.id} className="ml-5">
                      <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-white bg-teal-600" />
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900">{act.title}</span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {new Date(act.timestamp).toLocaleString()}
                        </span>
                      </div>
                      {act.notes && (
                        <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{act.notes}</p>
                      )}
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {act.type} · {act.actor}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 13-SECTION ADD / EDIT ENQUIRY MODAL */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSaveEnquiryForm}
            className="w-full max-w-4xl max-h-[90vh] rounded-xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
              <div>
                <h2 className="text-base font-semibold">
                  {editingEnquiry
                    ? `Edit Enquiry · ${editingEnquiry.refNo}`
                    : 'Register New VenuQ Prospect Enquiry'}
                </h2>
                <p className="text-xs text-slate-300">
                  13-section enquiry master capturing business profile, commercial potential, and
                  sales activity.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
              {/* 1. Business Details */}
              <section className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700">
                  1. Business Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Property Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formDraft.propertyName}
                      onChange={(e) => setFormDraft({ ...formDraft, propertyName: e.target.value })}
                      placeholder="e.g. Sri Lakshmi Convention Centre"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Organisation</label>
                    <input
                      type="text"
                      value={formDraft.organisationName}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, organisationName: e.target.value })
                      }
                      placeholder="Legal entity or trust name"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Property Category
                    </label>
                    <select
                      value={formDraft.propertyCategory}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, propertyCategory: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white"
                    >
                      {PROPERTY_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              {/* 2. Contact Details */}
              <section className="space-y-3 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700">
                  2. Contact Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Contact Person</label>
                    <input
                      type="text"
                      value={formDraft.contactPerson}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, contactPerson: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Designation</label>
                    <input
                      type="text"
                      value={formDraft.contactDesignation}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, contactDesignation: e.target.value })
                      }
                      placeholder="Owner / GM / Director"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Mobile</label>
                    <input
                      type="text"
                      value={formDraft.contactMobile}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, contactMobile: e.target.value })
                      }
                      placeholder="+91 98..."
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Email</label>
                    <input
                      type="email"
                      value={formDraft.contactEmail}
                      onChange={(e) => setFormDraft({ ...formDraft, contactEmail: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </section>

              {/* 3. Location */}
              <section className="space-y-3 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700">
                  3. Location
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-slate-700 mb-1">Address</label>
                    <input
                      type="text"
                      value={formDraft.address}
                      onChange={(e) => setFormDraft({ ...formDraft, address: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">City</label>
                    <input
                      type="text"
                      value={formDraft.city}
                      onChange={(e) => setFormDraft({ ...formDraft, city: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">State</label>
                    <input
                      type="text"
                      value={formDraft.state}
                      onChange={(e) => setFormDraft({ ...formDraft, state: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">PIN Code</label>
                    <input
                      type="text"
                      value={formDraft.pinCode}
                      onChange={(e) => setFormDraft({ ...formDraft, pinCode: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
              </section>

              {/* 4 & 5. Property Profile & Business Potential */}
              <section className="space-y-3 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700">
                  4 &amp; 5. Property Profile &amp; Business Potential
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Properties</label>
                    <input
                      type="number"
                      min={1}
                      value={formDraft.propertyCount}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, propertyCount: Number(e.target.value) || 1 })
                      }
                      className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Halls</label>
                    <input
                      type="number"
                      min={1}
                      value={formDraft.hallCount}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, hallCount: Number(e.target.value) || 1 })
                      }
                      className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Departments</label>
                    <input
                      type="number"
                      min={0}
                      value={formDraft.departmentCount}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, departmentCount: Number(e.target.value) || 0 })
                      }
                      className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Users</label>
                    <input
                      type="number"
                      min={1}
                      value={formDraft.userCount}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, userCount: Number(e.target.value) || 1 })
                      }
                      className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Seating Cap.</label>
                    <input
                      type="number"
                      min={0}
                      value={formDraft.seatingCapacity}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, seatingCapacity: Number(e.target.value) || 0 })
                      }
                      className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Events / Mo</label>
                    <input
                      type="number"
                      min={0}
                      value={formDraft.estimatedMonthlyEvents}
                      onChange={(e) =>
                        setFormDraft({
                          ...formDraft,
                          estimatedMonthlyEvents: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
              </section>

              {/* 6, 7 & 8. Existing System, Requirements, Lead Source */}
              <section className="space-y-3 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700">
                  6, 7 &amp; 8. Existing System, Requirements &amp; Lead Source
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Existing System</label>
                    <select
                      value={formDraft.existingSystem}
                      onChange={(e) =>
                        setFormDraft({
                          ...formDraft,
                          existingSystem: e.target.value as HotQubeExistingSystem,
                        })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs bg-white"
                    >
                      {EXISTING_SYSTEMS.map((sys) => (
                        <option key={sys} value={sys}>
                          {sys}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Lead Source</label>
                    <select
                      value={formDraft.leadSource}
                      onChange={(e) =>
                        setFormDraft({
                          ...formDraft,
                          leadSource: e.target.value as HotQubeLeadSource,
                        })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs bg-white"
                    >
                      {LEAD_SOURCES.map((src) => (
                        <option key={src} value={src}>
                          {src}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Referred By (optional)
                    </label>
                    <input
                      type="text"
                      value={formDraft.referredBy || ''}
                      onChange={(e) => setFormDraft({ ...formDraft, referredBy: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Features Required
                    </label>
                    <textarea
                      rows={2}
                      value={formDraft.requirementsSummary}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, requirementsSummary: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Operational Challenges
                    </label>
                    <textarea
                      rows={2}
                      value={formDraft.operationalChallenges || ''}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, operationalChallenges: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </section>

              {/* 9, 10 & 11. Commercial, Sales Activity & Classification */}
              <section className="space-y-3 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700">
                  9, 10 &amp; 11. Commercial Value, Sales Activity &amp; Classification
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Est. Monthly Value (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={formDraft.estimatedMonthlyValue}
                      onChange={(e) =>
                        setFormDraft({
                          ...formDraft,
                          estimatedMonthlyValue: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Sales Stage</label>
                    <select
                      value={formDraft.stage}
                      onChange={(e) =>
                        setFormDraft({
                          ...formDraft,
                          stage: e.target.value as HotQubeLifecycleStage,
                        })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs bg-white"
                    >
                      {ALL_HOTQUBE_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Classification</label>
                    <select
                      value={formDraft.temperature}
                      onChange={(e) =>
                        setFormDraft({
                          ...formDraft,
                          temperature: e.target.value as HotQubeLeadTemperature,
                        })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs bg-white"
                    >
                      <option value="Hot">Hot</option>
                      <option value="Warm">Warm</option>
                      <option value="Cold">Cold</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Demo Date</label>
                    <input
                      type="date"
                      value={formDraft.demoDate || ''}
                      onChange={(e) => setFormDraft({ ...formDraft, demoDate: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Next Follow-Up Date
                    </label>
                    <input
                      type="date"
                      value={formDraft.nextFollowUpDate || ''}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, nextFollowUpDate: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Follow-Up Time</label>
                    <input
                      type="time"
                      value={formDraft.nextFollowUpTime || ''}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, nextFollowUpTime: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Next Follow-Up Action
                    </label>
                    <input
                      type="text"
                      value={formDraft.nextFollowUpAction || ''}
                      onChange={(e) =>
                        setFormDraft({ ...formDraft, nextFollowUpAction: e.target.value })
                      }
                      placeholder="e.g. Send revised annual quote"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </section>

              {/* 12 & 13. Attachments & Confidential Internal Notes */}
              <section className="space-y-3 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700">
                  12 &amp; 13. Attachments &amp; Confidential Internal Notes
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={newAttachmentLabel}
                    onChange={(e) => setNewAttachmentLabel(e.target.value)}
                    placeholder="Attachment title (e.g. Visiting Card)"
                    className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <select
                    value={newAttachmentCategory}
                    onChange={(e) =>
                      setNewAttachmentCategory(e.target.value as HotQubeAttachmentMeta['category'])
                    }
                    className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="Visiting Card">Visiting Card</option>
                    <option value="Requirement Doc">Requirement Doc</option>
                    <option value="Correspondence">Correspondence</option>
                    <option value="Other">Other</option>
                  </select>
                  <input
                    type="text"
                    value={newAttachmentNote}
                    onChange={(e) => setNewAttachmentNote(e.target.value)}
                    placeholder="Drive URL or short reference"
                    className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddAttachmentToDraft}
                    className="rounded-md border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                  >
                    + Add Attachment
                  </button>
                </div>
                {formDraft.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {formDraft.attachments.map((a) => (
                      <span
                        key={a.id}
                        className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700"
                      >
                        {a.label} ({a.category})
                        <button
                          type="button"
                          onClick={() =>
                            setFormDraft((prev) => ({
                              ...prev,
                              attachments: prev.attachments.filter((x) => x.id !== a.id),
                            }))
                          }
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Confidential Internal Notes (Visible only to HotQube SuperAdmin)
                  </label>
                  <textarea
                    rows={3}
                    value={formDraft.internalNotes}
                    onChange={(e) => setFormDraft({ ...formDraft, internalNotes: e.target.value })}
                    placeholder="Decision maker psychology, competitor pricing mentioned, negotiation levers..."
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </section>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                {editingEnquiry ? 'Save Enquiry Changes' : 'Register Enquiry'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
