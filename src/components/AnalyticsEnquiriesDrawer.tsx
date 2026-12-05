import React, { useState, useMemo } from 'react';
import { Enquiry, PipelineStage } from '../types';
import {
  formatINR,
  formatDisplayDate,
  formatIndianNumber,
} from '../utils/formatters';
import {
  X,
  Search,
  Calendar,
  Building2,
  Users,
  ChevronRight,
  AlertCircle,
  Layers,
  Phone,
  ArrowUpDown,
} from 'lucide-react';
import { useBEMS } from '../context/BEMSContext';
import { canViewConfidentialData, REDACTED_TEXT } from '../utils/rbacPolicy';

interface AnalyticsEnquiriesDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  filterStage?: PipelineStage | 'ALL';
  filterHallId?: string | 'ALL';
  customFilteredEnquiries?: Enquiry[];
  onSelectEnquiry: (enquiry: Enquiry) => void;
  onOpenBEO?: (enquiry: Enquiry) => void;
  onEditEnquiry?: (enquiry: Enquiry) => void;
}

export const AnalyticsEnquiriesDrawer: React.FC<AnalyticsEnquiriesDrawerProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  filterStage = 'ALL',
  filterHallId = 'ALL',
  customFilteredEnquiries,
  onSelectEnquiry,
}) => {
  const { currentUser, enquiries } = useBEMS();
  const canSeeConfidential = canViewConfidentialData(currentUser);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStageFilter, setSelectedStageFilter] = useState<string>(filterStage);
  const [sortBy, setSortBy] = useState<'date' | 'revenue'>('date');

  // Sync props when opening
  React.useEffect(() => {
    setSelectedStageFilter(filterStage);
    setSearchQuery('');
  }, [filterStage, isOpen]);

  // Base list of enquiries (fall back to active unit enquiries when caller passes filterStage/filterHallId only)
  const baseList = useMemo(() => {
    const source = customFilteredEnquiries !== undefined ? customFilteredEnquiries : enquiries;
    if (filterHallId && filterHallId !== 'ALL') {
      return source.filter(e => e.hallId === filterHallId);
    }
    return source;
  }, [customFilteredEnquiries, enquiries, filterHallId]);

  // Extract distinct stages present in baseList for one-click filter chips
  const availableStages = useMemo(() => {
    const stageCounts: Record<string, number> = {};
    baseList.forEach(e => {
      const stage = e.status;
      stageCounts[stage] = (stageCounts[stage] || 0) + 1;
    });
    return stageCounts;
  }, [baseList]);

  const matchesStageFilter = (e: Enquiry, stageFilter: string): boolean => {
    if (stageFilter === 'ALL') return true;
    if (e.status === stageFilter) return true;
    if (stageFilter === 'Cancelled') return e.finalStatus === 'Cancelled';
    if (stageFilter === 'Postponed') return e.finalStatus === 'Postponed';
    if (stageFilter === 'Confirmed') {
      return (
        e.status === 'Advance Paid (EXCLUSIVE LOCK)' ||
        e.status === 'Balance Paid' ||
        e.status === 'Function Completed' ||
        e.status === 'Function Completed and Gift Sent' ||
        e.finalStatus === 'Confirmed' ||
        e.finalStatus === 'Exclusive Lock' ||
        e.finalStatus === 'Published' ||
        e.finalStatus === 'Completed' ||
        e.finalStatus === 'Closed'
      );
    }
    return false;
  };

  // Filtered & sorted list
  const filteredList = useMemo(() => {
    return baseList
      .filter(e => {
        if (!matchesStageFilter(e, selectedStageFilter)) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchesRef = e.refNo.toLowerCase().includes(q);
          const matchesName = e.guestName.toLowerCase().includes(q);
          const matchesCompany = (e.companyName || '').toLowerCase().includes(q);
          const matchesPhone = canSeeConfidential && (e.guestMobileMain || '').toLowerCase().includes(q);
          const matchesHall = (e.hallName || '').toLowerCase().includes(q);
          if (!matchesRef && !matchesName && !matchesCompany && !matchesPhone && !matchesHall) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'date' || !canSeeConfidential) {
          return (a.eventDate || '').localeCompare(b.eventDate || '');
        }
        const revA = a.finalBillValue || a.quotedBaseRate || 0;
        const revB = b.finalBillValue || b.quotedBaseRate || 0;
        return revB - revA;
      });
  }, [baseList, selectedStageFilter, searchQuery, sortBy, canSeeConfidential]);

  // Aggregate metrics for this view: Total Pipeline Value, Count, and Average Deal Size
  const drawerStats = useMemo(() => {
    let totalRevenue = 0;
    let totalPax = 0;

    filteredList.forEach(e => {
      totalRevenue += e.finalBillValue || e.quotedBaseRate || 0;
      totalPax += e.gPax || e.expPax || 0;
    });

    const count = filteredList.length;
    const avgDealSize = count > 0 ? Math.round(totalRevenue / count) : 0;

    return {
      count,
      totalRevenue,
      totalPax,
      avgDealSize,
    };
  }, [filteredList]);

  const getStageBadgeClass = (status: string) => {
    switch (status) {
      case 'Negotiation':
        return 'bg-amber-50 text-amber-800 border-amber-300';
      case 'Quote Shared':
        return 'bg-sky-50 text-sky-800 border-sky-300';
      case 'Portfolio Created':
      case 'Portfolio Creation':
        return 'bg-indigo-50 text-indigo-800 border-indigo-300';
      case 'Confirmed':
      case 'Advance Paid (EXCLUSIVE LOCK)':
      case 'Balance Paid':
        return 'bg-emerald-50 text-emerald-800 border-emerald-300';
      case 'Cancelled':
        return 'bg-rose-50 text-rose-800 border-rose-300';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-300';
    }
  };

  if (!isOpen) return null;

  return (
    <div
      id="analytics-enquiries-modal-overlay"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-200"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-sky-200 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="p-5 border-b border-sky-200/80 bg-gradient-to-r from-teal-900 via-cyan-900 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-400/40 flex items-center justify-center text-teal-300 shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-base tracking-tight text-white">{title}</h2>
                <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-teal-500/30 text-teal-200 border border-teal-400/30 font-bold">
                  {drawerStats.count} {drawerStats.count === 1 ? 'Proposal' : 'Proposals'}
                </span>
              </div>
              <p className="text-xs text-sky-200/80 mt-0.5">
                {subtitle || 'Click any proposal to navigate to Calendar Month View and inspect the full enquiry record.'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-sky-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Close view"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Aggregate Stats Bar: Total Pipeline Value, Active Proposals & Average Deal Size */}
        <div className="bg-sky-50/70 border-b border-sky-200/80 px-5 py-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs shrink-0">
          <div className="bg-white/85 p-2.5 rounded-xl border border-sky-100 shadow-2xs">
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
              Total Pipeline Value
            </span>
            <span className={`font-mono font-extrabold text-base ${canSeeConfidential ? 'text-teal-800' : 'text-rose-700'}`}>
              {canSeeConfidential ? formatINR(drawerStats.totalRevenue) : REDACTED_TEXT}
            </span>
          </div>

          <div className="bg-white/85 p-2.5 rounded-xl border border-sky-100 shadow-2xs">
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
              Active Proposals
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono font-bold text-slate-800 text-base">
                {drawerStats.count}
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                ({formatIndianNumber(drawerStats.totalPax)} projected pax)
              </span>
            </div>
          </div>

          <div className="bg-white/85 p-2.5 rounded-xl border border-sky-100 shadow-2xs">
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
              Average Deal Size
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className={`font-mono font-extrabold text-base ${canSeeConfidential ? 'text-indigo-700' : 'text-rose-700'}`}>
                {canSeeConfidential ? formatINR(drawerStats.avgDealSize) : REDACTED_TEXT}
              </span>
              {canSeeConfidential && <span className="text-[11px] text-slate-500 font-medium">/ banquet</span>}
            </div>
          </div>
        </div>

        {/* Filter & Live Search Toolbar */}
        <div className="p-3.5 border-b border-sky-100 bg-white space-y-2.5 text-xs shrink-0">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* Live Search Input */}
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder={
                  canSeeConfidential
                    ? 'Filter by guest, ref #, company, hall, or phone...'
                    : 'Filter by guest, ref #, company, or hall...'
                }
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-teal-500 text-xs text-slate-800 placeholder-slate-400"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Quick Sort Toggle */}
            {canSeeConfidential && (
              <button
                onClick={() => setSortBy(prev => prev === 'date' ? 'revenue' : 'date')}
                className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer transition-colors shrink-0"
                title="Toggle sort order"
              >
                <ArrowUpDown className="w-3 h-3 text-slate-500" />
                <span>Sort: {sortBy === 'date' ? 'Date (Upcoming)' : 'Highest Value'}</span>
              </button>
            )}
          </div>

          {/* Quick Stage Filter Chips */}
          {Object.keys(availableStages).length > 1 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              <span className="text-[10px] font-bold text-slate-400 mr-1 uppercase tracking-wider">
                Stage:
              </span>
              <button
                onClick={() => setSelectedStageFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  selectedStageFilter === 'ALL'
                    ? 'bg-teal-700 text-white shadow-2xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200'
                }`}
              >
                All Active ({baseList.length})
              </button>

              {Object.entries(availableStages).map(([stage, count]) => {
                const isSelected = selectedStageFilter === stage;
                return (
                  <button
                    key={stage}
                    onClick={() => setSelectedStageFilter(isSelected ? 'ALL' : stage)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200'
                    }`}
                  >
                    <span>{stage}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-white text-slate-700 border border-slate-200'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Clean, Non-Redundant Proposals List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[#f8fbfe]">
          {filteredList.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-2xl border border-sky-100 p-8 shadow-xs">
              <AlertCircle className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <h3 className="font-bold text-slate-700 text-sm">No proposals match this filter</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                Try clearing your search query or clicking "All Active" from the stage filter chips above.
              </p>
            </div>
          ) : (
            filteredList.map(enquiry => {
              const revenue = enquiry.finalBillValue || enquiry.quotedBaseRate || 0;

              return (
                <div
                  key={enquiry.id}
                  onClick={() => {
                    onClose();
                    onSelectEnquiry(enquiry);
                  }}
                  className="bg-white border border-sky-200/80 hover:border-teal-400 rounded-xl p-3.5 shadow-2xs hover:shadow-md transition-all cursor-pointer group flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  title="Click to view in Calendar Month View and inspect full proposal"
                >
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-extrabold text-teal-800 text-xs bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                        #{enquiry.refNo}
                      </span>
                      <h4 className="font-bold text-slate-800 text-sm group-hover:text-teal-700 transition-colors truncate">
                        {enquiry.guestName}
                      </h4>
                      {enquiry.companyName && (
                        <span className="text-xs text-slate-500 font-medium truncate">
                          • {enquiry.companyName}
                        </span>
                      )}
                      <span
                        className={`ml-auto sm:ml-0 px-2 py-0.5 rounded-md text-[10px] font-bold border ${getStageBadgeClass(
                          enquiry.status
                        )}`}
                      >
                        {enquiry.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="flex items-center gap-1 font-mono text-slate-700 font-semibold">
                        <Calendar className="w-3.5 h-3.5 text-teal-600" />
                        {formatDisplayDate(enquiry.eventDate)} ({enquiry.session})
                      </span>

                      <span className="flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5 text-teal-600" />
                        {enquiry.hallName}
                      </span>

                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-teal-600" />
                        {enquiry.gPax || enquiry.expPax || 0} Pax
                      </span>

                      <span className="flex items-center gap-1 font-mono">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span className={canSeeConfidential ? 'text-slate-500' : 'text-rose-700 font-bold'}>
                          {canSeeConfidential ? (enquiry.guestMobileMain || '—') : REDACTED_TEXT}
                        </span>
                      </span>

                      <span className="text-[11px] text-teal-700 font-semibold">
                        Owner: {enquiry.accountHandler || enquiry.firstContactPerson || 'Banquet Sales'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                    <div className="text-left sm:text-right">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block sm:hidden">
                        Quoted Value
                      </span>
                      <span className={`font-mono font-extrabold text-base ${canSeeConfidential ? 'text-slate-900' : 'text-rose-700'}`}>
                        {canSeeConfidential ? formatINR(revenue) : REDACTED_TEXT}
                      </span>
                      <span className="hidden sm:block text-[10px] uppercase font-bold tracking-wider text-slate-400">
                        Quoted Value
                      </span>
                    </div>

                    <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
