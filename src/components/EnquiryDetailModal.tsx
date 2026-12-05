import React, { useState, useEffect } from 'react';
import { useBEMS } from '../context/BEMSContext';
import { Enquiry, PipelineStage } from '../types';
import { PIPELINE_STAGES } from '../data/initialData';
import {
  formatINR,
  formatDisplayDate,
  formatIndianNumber,
} from '../utils/formatters';
import {
  X,
  Calendar,
  Building2,
  Users,
  Clock,
  Calculator,
  Lock,
  Edit,
  ShieldCheck,
  CheckCircle,
  FileText,
  Phone,
  Mail,
  Tag,
  Plus,
  Trash2,
  Save,
  Send,
  FileDown,
  Share2,
  History,
  ChevronLeft,
  ChevronRight,
  Gift,
  Receipt,
  FileCheck,
  Check,
  CreditCard,
  AlertTriangle,
  Printer,
} from 'lucide-react';
import { QuotationSendHubModal } from './QuotationSendHubModal';
import { BEOModal } from './BEOModal';
import { AdvancePaymentModal } from './AdvancePaymentModal';
import { TaxInvoiceModal } from './TaxInvoiceModal';
import { generateBanquetQuotationPdf } from '../utils/pdfQuotationGenerator';
import { useToast } from '../context/ToastContext';
import {
  canEditPipelineAndBookings,
  canManageBillingAndReceipts,
  canViewConfidentialData,
  REDACTED_TEXT,
} from '../utils/rbacPolicy';
import {
  isSuperAdminUser,
  isStrictViewOnlyShiftPlanner,
  isTier3DailyOperator,
  isTier3BanquetManager,
  isAssignedBookingOwner,
  isAccountsManager,
  evaluateFinalInvoiceEligibility,
} from '../utils/lifecycleGovernance';
import { getPaymentCollectionContext } from '../utils/billingSettlement';

interface EnquiryDetailModalProps {
  enquiry: Enquiry;
  onEdit: (enquiry: Enquiry) => void;
  onClose: () => void;
}

export const EnquiryDetailModal: React.FC<EnquiryDetailModalProps> = ({
  enquiry,
  onEdit,
  onClose,
}) => {
  const {
    enquiries,
    currentUser,
    updateEnquiry,
    venues,
    quotationSettings,
    recordQuotationSend,
    auditLogs,
    submitChangeRequest,
    approveChangeRequest,
    rejectChangeRequest,
    publishFP,
    canEditActiveUnit,
    hasPermission,
    activeUnit,
    taxInvoices,
  } = useBEMS();
  const { showToast } = useToast();
  const [isSendHubOpen, setIsSendHubOpen] = useState(false);
  const [isBEOOpen, setIsBEOOpen] = useState(false);
  const [isAdvanceModalOpen, setIsAdvanceModalOpen] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [showDiscardWarning, setShowDiscardWarning] = useState(false);
  const [showChangeRequestModal, setShowChangeRequestModal] = useState(false);
  const [changeReason, setChangeReason] = useState('');
  const [isSubmittingChange, setIsSubmittingChange] = useState(false);
  const [currentEnquiryState, setCurrentEnquiryState] = useState<Enquiry>(enquiry);
  const [hasViewedFP, setHasViewedFP] = useState<boolean>(() => {
    return Boolean(
      enquiry.fpDetails ||
      (enquiry.fpSendHistory && enquiry.fpSendHistory.length > 0) ||
      enquiry.beoDetails ||
      (enquiry.beoSendHistory && enquiry.beoSendHistory.length > 0)
    );
  });
  const isStrictViewOnly = isStrictViewOnlyShiftPlanner(currentUser);
  const isCollaborator = isStrictViewOnly || currentUser?.role === 'Collaborator';
  const canSeeFinancials = canViewConfidentialData(currentUser) && !isStrictViewOnly;
  const canEditPipeline = !isStrictViewOnly && canEditPipelineAndBookings(currentUser?.role, canEditActiveUnit);
  const isSuperAdmin = isSuperAdminUser(currentUser);
  const isAccountsActor = isAccountsManager(currentUser);
  const canOpenWorkspace = (canEditPipeline || isAccountsActor) && canEditActiveUnit;
  const canCollectDailyAdvance = (isSuperAdmin || isTier3DailyOperator(currentUser)) && canEditActiveUnit;
  const canGenerateFinalTaxInvoice = (isSuperAdmin || isTier3BanquetManager(currentUser)) && canEditActiveUnit;
  const canPublishOwnerFP = (isSuperAdmin || isAssignedBookingOwner(currentUser, currentEnquiryState)) && canEditActiveUnit;
  const salesOwnerLabel = currentEnquiryState.accountHandler || currentEnquiryState.firstContactPerson || 'Banquet Sales Desk';

  useEffect(() => {
    const fresh = enquiries.find(e => e.id === enquiry.id);
    if (fresh) {
      setCurrentEnquiryState(fresh);
    }
  }, [enquiries, enquiry.id]);

  const venue = venues.find(v => v.id === currentEnquiryState.hallId);
  const paymentContext = getPaymentCollectionContext(currentEnquiryState, taxInvoices);
  const activeFinalInvoice =
    paymentContext.latestTaxInvoice ||
    currentEnquiryState.invoices?.find(inv => inv.invoiceType === 'Tax Invoice') ||
    currentEnquiryState.invoices?.[0];

  // 5-Stage Milestone Progression Specification
  const MILESTONES = [
    { id: 'created', label: 'Portfolio Created' },
    { id: 'quote', label: 'Quote Shared' },
    { id: 'negotiation', label: 'Negotiation' },
    { id: 'confirmed', label: 'Confirmed' },
    { id: 'completed', label: 'Completed' },
  ];

  const getMilestoneIndex = (enq: Enquiry): number => {
    const status = enq.status;
    if (status === 'Function Completed' || status === 'Function Completed and Gift Sent') {
      return 4;
    }
    if (
      status === 'Confirmed' ||
      status === 'Advance Paid (EXCLUSIVE LOCK)' ||
      status === 'Balance Paid' ||
      (enq.advancePaidAmount && enq.advancePaidAmount > 0) ||
      (enq.paymentReceipts && enq.paymentReceipts.length > 0)
    ) {
      return 3;
    }
    if (status === 'Negotiation') {
      return 2;
    }
    if (
      status === 'Quote Shared' ||
      (enq.quotationSendHistory && enq.quotationSendHistory.length > 0)
    ) {
      return 1;
    }
    return 0;
  };

  const isFpPublished = Boolean(currentEnquiryState.isFpPublished);
  const isManager = currentUser?.role === 'Admin' || currentUser?.role === 'SuperAdmin';
  const changeRequest = currentEnquiryState.changeRequest;
  const isChangeApproved = changeRequest?.status === 'Approved';
  const isChangePending = changeRequest?.status === 'Pending';
  const canDirectlyEdit = !isFpPublished || isManager || isChangeApproved;

  const currentMilestoneIdx = getMilestoneIndex(currentEnquiryState);

  const enquiryLogs = (auditLogs || []).filter(log => log.refNo === currentEnquiryState.refNo);

  const formatMilestoneDate = (isoOrDateStr: string | null | undefined): string => {
    if (!isoOrDateStr) return '';
    try {
      const d = new Date(isoOrDateStr);
      if (isNaN(d.getTime())) {
        return isoOrDateStr.substring(0, 10);
      }
      return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return isoOrDateStr.substring(0, 10);
    }
  };

  const isSettledCompleted = Boolean(
    (paymentContext.hasFinalTaxInvoice || activeFinalInvoice) &&
      (currentEnquiryState.status === 'Function Completed' ||
        currentEnquiryState.status === 'Function Completed and Gift Sent' ||
        activeFinalInvoice?.status === 'Settled' ||
        Boolean(activeFinalInvoice?.settledAt) ||
        (activeFinalInvoice && activeFinalInvoice.netPayable <= 0) ||
        Boolean(currentEnquiryState.finalSettlement?.settledAt) ||
        (typeof currentEnquiryState.balanceDueAmount === 'number' &&
          currentEnquiryState.balanceDueAmount <= 0))
  );

  const formatUserDisplayName = (user: string | null | undefined): string => {
    if (!user) return '';
    if (/john\s*\(\s*superadmin\s*\)/i.test(user)) return 'Corporate Admin';
    if (user.includes('@')) return user.split('@')[0];
    return user;
  };

  const getMilestoneInfo = (index: number) => {
    if (index === 0) {
      const log = enquiryLogs.find(l => l.actionType === 'CREATE');
      const dateStr = log?.systemTimestamp || currentEnquiryState.createdAt || currentEnquiryState.enquiryDate;
      const user = log?.userId || currentEnquiryState.createdBy || currentEnquiryState.accountHandler || 'Operations';
      return {
        date: formatMilestoneDate(dateStr),
        user: formatUserDisplayName(user),
      };
    }
    if (index === 1) {
      const quoteSend = currentEnquiryState.quotationSendHistory?.[0];
      const log = enquiryLogs.find(
        l => l.newValue === 'Quote Shared' || l.fieldModified?.toLowerCase().includes('quote')
      );
      const dateStr = quoteSend?.timestamp || log?.systemTimestamp || (currentMilestoneIdx >= 1 ? currentEnquiryState.updatedAt : null);
      const user = quoteSend?.sentBy || log?.userId || (currentMilestoneIdx >= 1 ? currentEnquiryState.updatedBy || currentEnquiryState.accountHandler : null);
      return {
        date: dateStr ? formatMilestoneDate(dateStr) : 'Pending',
        user: user ? formatUserDisplayName(user) : '',
      };
    }
    if (index === 2) {
      const log = enquiryLogs.find(l => l.newValue === 'Negotiation');
      const dateStr = log?.systemTimestamp || (currentMilestoneIdx >= 2 ? currentEnquiryState.updatedAt : null);
      const user = log?.userId || (currentMilestoneIdx >= 2 ? currentEnquiryState.updatedBy || currentEnquiryState.accountHandler : null);
      return {
        date: dateStr ? formatMilestoneDate(dateStr) : 'Pending',
        user: user ? formatUserDisplayName(user) : '',
      };
    }
    if (index === 3) {
      const receipt = currentEnquiryState.paymentReceipts?.[0];
      const log = enquiryLogs.find(
        l => l.newValue?.includes('Advance') || l.newValue?.includes('Confirmed') || l.actionType === 'LOCK_ACQUIRED'
      );
      const dateStr = receipt?.timestamp || currentEnquiryState.advancePaidDate || log?.systemTimestamp || (currentMilestoneIdx >= 3 ? currentEnquiryState.updatedAt : null);
      const user = receipt?.receivedBy || log?.userId || (currentMilestoneIdx >= 3 ? currentEnquiryState.updatedBy || currentEnquiryState.accountHandler : null);
      return {
        date: dateStr ? formatMilestoneDate(dateStr) : 'Pending',
        user: user ? formatUserDisplayName(user) : '',
      };
    }
    if (index === 4) {
      const log = enquiryLogs.find(l => l.newValue?.toLowerCase().includes('completed'));
      const dateStr = currentEnquiryState.giftDeliveredDate || log?.systemTimestamp || (currentMilestoneIdx >= 4 ? currentEnquiryState.updatedAt : null);
      const user = log?.userId || (currentMilestoneIdx >= 4 ? currentEnquiryState.updatedBy || currentEnquiryState.accountHandler : null);
      return {
        date: dateStr ? formatMilestoneDate(dateStr) : 'Pending',
        user: user ? formatUserDisplayName(user) : '',
      };
    }
    return { date: 'Pending', user: '' };
  };

  // Payment, FP and invoice progression tracking
  const hasPayment = Boolean(
    (currentEnquiryState.paymentReceipts && currentEnquiryState.paymentReceipts.length > 0) ||
    (currentEnquiryState.advancePaidAmount && currentEnquiryState.advancePaidAmount > 0) ||
    (currentEnquiryState.advanceAmount && currentEnquiryState.advanceAmount > 0) ||
    currentEnquiryState.btcAuthorized ||
    currentEnquiryState.status === 'Advance Paid (EXCLUSIVE LOCK)' ||
    currentEnquiryState.status === 'Confirmed' ||
    currentEnquiryState.status === 'Balance Paid' ||
    currentEnquiryState.status === 'Function Completed' ||
    currentEnquiryState.status === 'Function Completed and Gift Sent'
  );

  const isFpUsed = hasViewedFP || Boolean(
    currentEnquiryState.fpReleased ||
    (currentEnquiryState.fpSendHistory && currentEnquiryState.fpSendHistory.length > 0) ||
    (currentEnquiryState.beoSendHistory && currentEnquiryState.beoSendHistory.length > 0)
  );

  const currentStageIdx = PIPELINE_STAGES.indexOf(currentEnquiryState.status);

  const handleDownloadPdf = () => {
    generateBanquetQuotationPdf(currentEnquiryState, venue, quotationSettings, { download: true, activeUnit });
    const record = recordQuotationSend(currentEnquiryState.id, {
      channel: 'PDF Download',
      recipient: currentEnquiryState.guestMobileMain || currentEnquiryState.guestName,
      status: 'Downloaded',
      notes: 'Downloaded from Enquiry Details Modal',
    });
    setCurrentEnquiryState(prev => ({
      ...prev,
      quotationSendHistory: [record, ...(prev.quotationSendHistory || [])],
    }));
  };

  // Remarks & Follow-ups editable state
  const [initialRemark, setInitialRemark] = useState(enquiry.remarks || '');
  const [isEditingRemarks, setIsEditingRemarks] = useState(false);
  const [detailFollowUps, setDetailFollowUps] = useState<Array<{ id: string; index: number; date: string; remark: string }>>(() => {
    if (enquiry.followUps && enquiry.followUps.length > 0) {
      return enquiry.followUps.map((fu, idx) => ({
        id: fu.id || `fu-${idx + 1}`,
        index: idx + 1,
        date: fu.date || '',
        remark: fu.remark || '',
      }));
    }
    const list: Array<{ id: string; index: number; date: string; remark: string }> = [];
    if (enquiry.followUp1Date || enquiry.remarks1) {
      list.push({
        id: 'fu-1',
        index: 1,
        date: enquiry.followUp1Date || '',
        remark: enquiry.remarks1 || '',
      });
    }
    if (enquiry.followUp2Date || enquiry.remarks2) {
      list.push({
        id: 'fu-2',
        index: 2,
        date: enquiry.followUp2Date || '',
        remark: enquiry.remarks2 || '',
      });
    }
    if (enquiry.followUp3Date || enquiry.remarks3) {
      list.push({
        id: 'fu-3',
        index: 3,
        date: enquiry.followUp3Date || '',
        remark: enquiry.remarks3 || '',
      });
    }
    if (list.length === 0) {
      list.push({
        id: 'fu-1',
        index: 1,
        date: enquiry.followUp1Date || '',
        remark: enquiry.remarks1 || '',
      });
    }
    return list;
  });

  // Keep state synchronized with enquiry updates
  useEffect(() => {
    setInitialRemark(enquiry.remarks || '');
    if (enquiry.followUps && enquiry.followUps.length > 0) {
      setDetailFollowUps(
        enquiry.followUps.map((fu, idx) => ({
          id: fu.id || `fu-${idx + 1}`,
          index: idx + 1,
          date: fu.date || '',
          remark: fu.remark || '',
        }))
      );
    } else {
      const list: Array<{ id: string; index: number; date: string; remark: string }> = [];
      if (enquiry.followUp1Date || enquiry.remarks1) {
        list.push({
          id: 'fu-1',
          index: 1,
          date: enquiry.followUp1Date || '',
          remark: enquiry.remarks1 || '',
        });
      }
      if (enquiry.followUp2Date || enquiry.remarks2) {
        list.push({
          id: 'fu-2',
          index: 2,
          date: enquiry.followUp2Date || '',
          remark: enquiry.remarks2 || '',
        });
      }
      if (enquiry.followUp3Date || enquiry.remarks3) {
        list.push({
          id: 'fu-3',
          index: 3,
          date: enquiry.followUp3Date || '',
          remark: enquiry.remarks3 || '',
        });
      }
      if (list.length === 0) {
        list.push({
          id: 'fu-1',
          index: 1,
          date: enquiry.followUp1Date || '',
          remark: enquiry.remarks1 || '',
        });
      }
      setDetailFollowUps(list);
    }
  }, [enquiry]);

  const [isSaved, setIsSaved] = useState(false);

  const handleUpdateDetailFollowUp = (id: string, field: 'date' | 'remark', value: string) => {
    setDetailFollowUps(prev =>
      prev.map(item => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleAddDetailFollowUp = () => {
    const nextIndex = detailFollowUps.length + 1;
    setDetailFollowUps(prev => [
      ...prev,
      {
        id: 'fu-' + Math.random().toString(36).substring(2, 9),
        index: nextIndex,
        date: new Date().toISOString().split('T')[0],
        remark: '',
      },
    ]);
  };

  const handleRemoveDetailFollowUp = (id: string) => {
    if (detailFollowUps.length <= 1) return;
    setDetailFollowUps(prev =>
      prev.filter(item => item.id !== id).map((item, idx) => ({ ...item, index: idx + 1 }))
    );
  };

  // Check if active edits are unsaved
  const isDirty = React.useMemo(() => {
    if (isEditingRemarks) {
      if (initialRemark.trim() !== (enquiry.remarks || '').trim()) return true;
      const origFollowUps = enquiry.followUps || [];
      if (detailFollowUps.length !== (origFollowUps.length || 1)) return true;
      for (let i = 0; i < detailFollowUps.length; i++) {
        if (detailFollowUps[i].date !== (origFollowUps[i]?.date || '')) return true;
        if (detailFollowUps[i].remark.trim() !== (origFollowUps[i]?.remark || '').trim()) return true;
      }
    }
    return false;
  }, [isEditingRemarks, initialRemark, detailFollowUps, enquiry]);

  const handleRequestClose = () => {
    if (isDirty) {
      setShowDiscardWarning(true);
    } else {
      onClose();
    }
  };

  const handleSaveRemarks = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateEnquiry({
      ...currentEnquiryState,
      remarks: initialRemark.trim(),
      remarks1: (detailFollowUps[0]?.remark || '').trim(),
      remarks2: (detailFollowUps[1]?.remark || '').trim(),
      remarks3: (detailFollowUps[2]?.remark || '').trim(),
      followUps: detailFollowUps.map(item => ({
        ...item,
        remark: item.remark.trim(),
      })),
      followUp1Date: detailFollowUps[0]?.date || '',
      followUp2Date: detailFollowUps[1]?.date || '',
      followUp3Date: detailFollowUps[2]?.date || '',
    });
    if (!res.success) {
      showToast(res.message || 'Unable to update operational remarks.', 'error');
      return;
    }
    setIsSaved(true);
    setIsEditingRemarks(false);
    showToast(`Enquiry #${currentEnquiryState.refNo} remarks & schedule saved successfully`, 'success');
    setTimeout(() => setIsSaved(false), 2500);
  };

  return (
    <div
      id="enquiry-detail-modal"
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 z-50 overflow-y-auto animate-in fade-in duration-200"
      onClick={e => {
        if (e.target === e.currentTarget) handleRequestClose();
      }}
    >
      <div className="w-[95vw] max-w-6xl bg-white border border-sky-200 rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-200">
        {/* Header - Unified operational command bar */}
        <div className="px-6 py-4 bg-sky-50/80 border-b border-sky-100 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-teal-50 border border-teal-200 rounded-xl text-teal-700">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-800">
                  Enquiry Record Ref #{currentEnquiryState.refNo}
                </h2>
                <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 font-bold border border-teal-200">
                  {currentEnquiryState.status}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Created on {formatDisplayDate(currentEnquiryState.enquiryDate)} by {formatUserDisplayName(currentEnquiryState.createdBy) || 'Operations'} • {currentEnquiryState.hallName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Strict Read-Only Preview Header: Open Workspace + Print Only */}
            {canOpenWorkspace && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(currentEnquiryState);
                }}
                className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer whitespace-nowrap shrink-0"
                title="Open Booking Workspace to manage enquiry lifecycle, quotations, payments, and billing"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Open Workspace</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer whitespace-nowrap shrink-0"
              title="Print read-only booking preview"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span>Print</span>
            </button>

            {/* Close Button with Warning Check */}
            <button
              onClick={handleRequestClose}
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-sky-100/50 transition-colors cursor-pointer ml-1"
              title="Close Record (Checks for unsaved changes)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Change Request Notification Banner */}
        {isChangePending && (
          <div className="mx-6 mt-3 p-3 bg-amber-50 border border-amber-300 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <div>
                <span className="font-bold text-amber-900">
                  Change Request Pending ({changeRequest?.requestedBy}):
                </span>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  &ldquo;{changeRequest?.reason}&rdquo;
                </p>
              </div>
            </div>
            {isManager ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    approveChangeRequest(currentEnquiryState.id);
                    showToast('Change request approved. Enquiry is unlocked for editing.', 'success');
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition shadow-xs cursor-pointer"
                >
                  Approve &amp; Unlock
                </button>
                <button
                  onClick={() => {
                    rejectChangeRequest(currentEnquiryState.id, 'Declined by Unit Manager');
                    showToast('Change request rejected.', 'error');
                  }}
                  className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold rounded-lg text-xs transition cursor-pointer"
                >
                  Reject
                </button>
              </div>
            ) : (
              <span className="px-2.5 py-1 rounded-md bg-amber-200 text-amber-900 font-bold text-[10px] uppercase tracking-wider">
                Awaiting Unit Manager Approval
              </span>
            )}
          </div>
        )}

        {/* Unlocked for Modification Banner */}
        {isChangeApproved && isFpPublished && (
          <div className="mx-6 mt-3 p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between gap-2 text-xs text-emerald-900">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                <strong>Unlocked for Modification:</strong> Unit Manager ({changeRequest?.approvedBy}) approved edit session.
              </span>
            </div>
            <button
              onClick={() => {
                onClose();
                onEdit(currentEnquiryState);
              }}
              className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-md text-[11px] transition shadow-2xs cursor-pointer"
            >
              Open Edit Form
            </button>
          </div>
        )}

        {/* Compact Horizontal Milestone Status Progress Line */}
        <div className="bg-slate-50/90 px-4 py-2 border-b border-sky-100 shadow-2xs shrink-0">
          <div className="max-w-lg mx-auto relative">
            {/* Background & Filled Connecting Line */}
            <div className="absolute top-[25px] left-10 sm:left-11 right-10 sm:right-11 h-0.5 bg-slate-200 z-0">
              <div
                className={`h-full bg-gradient-to-r from-teal-500 to-emerald-600 transition-all duration-300 ${
                  currentMilestoneIdx === 0
                    ? 'w-0'
                    : currentMilestoneIdx === 1
                    ? 'w-1/4'
                    : currentMilestoneIdx === 2
                    ? 'w-1/2'
                    : currentMilestoneIdx === 3
                    ? 'w-3/4'
                    : 'w-full'
                }`}
              />
            </div>

            {/* Milestones Container */}
            <div className="relative z-10 flex items-start justify-between">
              {MILESTONES.map((m, idx) => {
                const isCompleted = idx < currentMilestoneIdx;
                const isCurrent = idx === currentMilestoneIdx;
                const info = getMilestoneInfo(idx);

                return (
                  <div key={m.id} className="flex flex-col items-center text-center w-20 sm:w-22">
                    {/* Milestone Label ON TOP of the dot */}
                    <span
                      className={`h-3.5 flex items-end justify-center text-[9.5px] leading-none mb-1 whitespace-nowrap transition-colors ${
                        isCurrent
                          ? 'text-teal-900 font-extrabold'
                          : isCompleted
                          ? 'text-slate-800 font-bold'
                          : 'text-slate-400 font-medium'
                      }`}
                    >
                      {m.label}
                    </span>

                    {/* Compact Milestone Dot */}
                    <div className="flex items-center justify-center h-4">
                      {isCompleted ? (
                        <div
                          className="w-3.5 h-3.5 rounded-full bg-teal-600 text-white flex items-center justify-center shadow-2xs ring-2 ring-slate-50"
                          title={`Completed: ${info.date} by ${info.user}`}
                        >
                          <Check className="w-2.5 h-2.5 stroke-[2.5]" />
                        </div>
                      ) : isCurrent ? (
                        <div
                          className="w-4 h-4 rounded-full bg-white border-2 border-teal-600 text-teal-700 flex items-center justify-center shadow-xs ring-2 ring-teal-100"
                          title={`Current Active Stage: ${m.label}`}
                        >
                          <div className="w-1.5 h-1.5 rounded-full bg-teal-600" />
                        </div>
                      ) : (
                        <div
                          className="w-3.5 h-3.5 rounded-full bg-white border border-slate-300 text-slate-300 flex items-center justify-center ring-2 ring-slate-50"
                          title={`Pending: ${m.label}`}
                        >
                          <div className="w-1 h-1 rounded-full bg-slate-300" />
                        </div>
                      )}
                    </div>

                    {/* Date and Username UNDER the line */}
                    <div className="mt-1 text-center leading-tight">
                      {isCompleted || isCurrent ? (
                        <>
                          <span className="text-[9px] font-semibold text-slate-700 block font-mono tabular-nums">
                            {info.date || 'Active'}
                          </span>
                          {info.user ? (
                            <span
                              className="text-[8.5px] text-slate-500 block truncate max-w-[78px] mx-auto"
                              title={`By ${info.user}`}
                            >
                              by {info.user}
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-[9px] text-slate-400 font-normal block">
                          Pending
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Notice tag for Special status if Cancelled or Postponed */}
          {(currentEnquiryState.status === 'Cancelled' || currentEnquiryState.status === 'Postponed') && (
            <div className="mt-1.5 text-center">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                Status: {currentEnquiryState.status}
                {currentEnquiryState.postponedDate && ` • Reschedule: ${currentEnquiryState.postponedDate}`}
              </span>
            </div>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1">
          {/* Main 2-Column Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Left: Client & Event */}
            <div className="p-4 bg-sky-50/30 border border-sky-100 rounded-xl space-y-3">
              <h3 className="text-xs font-bold text-teal-700 uppercase tracking-wider flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>Client & Event Profile</span>
              </h3>

              <div className="space-y-2">
                <div className="flex justify-between border-b border-sky-100 pb-1.5">
                  <span className="text-slate-500">Guest / Host Name:</span>
                  <strong className="text-slate-900 text-sm">{currentEnquiryState.guestName}</strong>
                </div>

                <div className="flex justify-between border-b border-sky-100 pb-1.5">
                  <span className="text-slate-500">Company / Family:</span>
                  <span className="text-slate-800 font-medium">{currentEnquiryState.companyName}</span>
                </div>

                <div className="flex justify-between border-b border-sky-100 pb-1.5">
                  <span className="text-slate-500">Event Category:</span>
                  <span className="text-teal-700 font-semibold">{currentEnquiryState.eventType}</span>
                </div>

                <div className="flex justify-between border-b border-sky-100 pb-1.5">
                  <span className="text-slate-500">Business Source:</span>
                  <span className="text-slate-700">{currentEnquiryState.businessSource}</span>
                </div>

                <div className="flex justify-between border-b border-sky-100 pb-1.5">
                  <span className="text-slate-500">Account Handler:</span>
                  <span className="text-slate-800 font-semibold flex items-center gap-1.5">
                    <span className="bg-teal-50 text-teal-800 px-2 py-0.5 rounded border border-teal-200">
                      👤 {currentEnquiryState.accountHandler || currentEnquiryState.firstContactPerson || 'Staff'}
                    </span>
                    {currentEnquiryState.accountHandlerMobile && (
                      <span className="text-[10px] text-teal-700 font-mono">
                        {currentEnquiryState.accountHandlerMobile}
                      </span>
                    )}
                  </span>
                </div>

                <div className="pt-1">
                  <span className="text-slate-500 block mb-1">Welcome Board Display:</span>
                  <p className="p-2.5 bg-white rounded-lg text-slate-800 font-mono text-[11px] border border-sky-200 shadow-2xs font-medium">
                    {currentEnquiryState.boardToRead || currentEnquiryState.functionBanner || '—'}
                  </p>
                </div>
              </div>
            </div>

            {/* Right: Venue & Operational Setup */}
            <div className="p-4 bg-sky-50/30 border border-sky-100 rounded-xl space-y-3">
              <h3 className="text-xs font-bold text-teal-700 uppercase tracking-wider flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                <span>Venue Setup & Logistics</span>
              </h3>

              <div className="space-y-2">
                <div className="flex justify-between border-b border-sky-100 pb-1.5">
                  <span className="text-slate-500">Venue Hall:</span>
                  <strong className="text-teal-800 text-sm">{currentEnquiryState.hallName}</strong>
                </div>

                <div className="flex justify-between border-b border-sky-100 pb-1.5">
                  <span className="text-slate-500">Event Date:</span>
                  <strong className="text-slate-800 font-mono">{formatDisplayDate(currentEnquiryState.eventDate)}</strong>
                </div>

                <div className="flex justify-between border-b border-sky-100 pb-1.5">
                  <span className="text-slate-500">Session Time Slot:</span>
                  <span className="text-teal-700 font-mono font-bold">{currentEnquiryState.session}</span>
                </div>

                <div className="flex justify-between border-b border-sky-100 pb-1.5">
                  <span className="text-slate-500">Seating Arrangement:</span>
                  <span className="text-slate-800 font-medium">{currentEnquiryState.seatingArrangement}</span>
                </div>

                <div className="flex justify-between border-b border-sky-100 pb-1.5">
                  <span className="text-slate-500">Headcounts (G.Pax / Exp):</span>
                  <span className="text-slate-800 font-mono font-bold">
                    {formatIndianNumber(currentEnquiryState.gPax)} Guaranteed / {formatIndianNumber(currentEnquiryState.expPax)} Expected
                  </span>
                </div>

                <div className="flex justify-between border-b border-sky-100 pb-1.5">
                  <span className="text-slate-500">Menu & Billing:</span>
                  <span className="text-slate-700">{currentEnquiryState.menu} Menu • {currentEnquiryState.rateBillingType}</span>
                </div>

                <div className="pt-2 border-t border-sky-100">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-slate-500 font-medium">Package Inclusions &amp; Amenities:</span>
                    {canSeeFinancials && (currentEnquiryState.totalFocSavings || 0) > 0 ? (
                      <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 px-2 py-0.5 rounded flex items-center gap-1">
                        <Gift className="w-3 h-3 text-emerald-600" />
                        <span>FOC Savings: {formatINR(currentEnquiryState.totalFocSavings || 0)}</span>
                      </span>
                    ) : !canSeeFinancials ? (
                      <span className="text-[10px] font-bold font-mono text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                        Rates / Discounts: {REDACTED_TEXT}
                      </span>
                    ) : null}
                  </div>

                  {currentEnquiryState.detailedInclusions && currentEnquiryState.detailedInclusions.length > 0 ? (
                    <div className="space-y-1.5">
                      {currentEnquiryState.detailedInclusions.map(inc => (
                        <div
                          key={inc.id || inc.name}
                          className="flex items-center justify-between p-2 bg-white rounded-lg border border-sky-100 text-xs shadow-2xs"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="text-teal-600 font-bold">✓</span>
                            <span className="text-slate-800 font-medium">{inc.name}</span>
                          </div>
                          <div className="flex items-center gap-2 font-mono">
                            {inc.isFOC ? (
                              <>
                                {canSeeFinancials && (
                                  <span className="line-through text-slate-400 text-[11px]">
                                    {formatINR(inc.standardRate)}
                                  </span>
                                )}
                                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold text-[10px] rounded border border-emerald-300">
                                  FOC (Complimentary)
                                </span>
                              </>
                            ) : (
                              <span className={`text-[11px] font-semibold ${canSeeFinancials ? 'text-slate-700' : 'text-rose-700'}`}>
                                {canSeeFinancials
                                  ? (inc.standardRate > 0 ? formatINR(inc.standardRate) : 'Included')
                                  : REDACTED_TEXT}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : currentEnquiryState.inclusions && currentEnquiryState.inclusions.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {currentEnquiryState.inclusions.map(inc => {
                        const isFoc = (currentEnquiryState.focInclusions || []).includes(inc);
                        return (
                          <span
                            key={inc}
                            className={`px-2 py-0.5 rounded border text-[10px] font-medium flex items-center gap-1 ${
                              isFoc
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-white text-teal-800 border-sky-200 shadow-2xs'
                            }`}
                          >
                            <span>✓ {inc}</span>
                            {isFoc && (
                              <span className="font-bold text-[9px] bg-emerald-200 text-emerald-900 px-1 rounded">
                                FOC
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <span className="text-slate-400 italic">No inclusions specified</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Commercial & Guest Contact Section (Financials & Client Contact strictly REDACTED for restricted roles) */}
          <div className="p-4 bg-sky-50/40 border border-sky-100 rounded-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-teal-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Calculator className="w-3.5 h-3.5" />
                  <span>{canSeeFinancials ? 'Financial Billing & Contact Info' : 'Confidential Commercials & Client Contact (REDACTED)'}</span>
                </h3>
                {canSeeFinancials && canEditPipeline && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsSendHubOpen(true)}
                      className="px-3 py-1 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-300 font-bold rounded-lg text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                      title="Preview banquet quotation and dispatch via WhatsApp, Email, or Print PDF"
                    >
                      <Share2 className="w-3.5 h-3.5 text-teal-700" />
                      <span>Preview &amp; Send Quote</span>
                    </button>
                  </div>
                )}
              </div>

              {canSeeFinancials ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                  <div className="p-3 bg-white rounded-xl border border-sky-100 shadow-2xs">
                    <span className="text-slate-500 text-[11px] block">
                      {currentEnquiryState.isAllInclusiveRate ? 'Quoted Base Rate (Derived):' : 'Quoted Base Rate:'}
                    </span>
                    <strong className="text-slate-800 font-mono text-base">{formatINR(currentEnquiryState.quotedBaseRate)}</strong>
                    {currentEnquiryState.isAllInclusiveRate && currentEnquiryState.allInclusiveRate && (
                      <span className="text-[10px] text-teal-700 font-mono block mt-0.5">
                        Tax-Inclusive Tariff: ₹{currentEnquiryState.allInclusiveRate.toLocaleString('en-IN')}/pax
                      </span>
                    )}
                  </div>

                  <div className="p-3 bg-teal-50/50 rounded-xl border border-teal-200 shadow-2xs">
                    <span className="text-teal-700 text-[11px] block font-medium">Final Billed Value (with Tax):</span>
                    <strong className="text-teal-900 font-mono text-base">{formatINR(currentEnquiryState.finalBillValue)}</strong>
                    {currentEnquiryState.taxRatePercent && (
                      <span className="text-[10px] text-teal-700 font-mono block mt-0.5">
                        Incl. {currentEnquiryState.taxRatePercent}% Tax ({formatINR(currentEnquiryState.taxAmount || Math.round((currentEnquiryState.finalBillValue || 0) - (currentEnquiryState.quotedBaseRate || 0) * (currentEnquiryState.gPax || 1)))})
                      </span>
                    )}
                  </div>

                  <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-200 shadow-2xs">
                    <span className="text-emerald-800 text-[11px] block font-medium">FOC Privileges Value:</span>
                    <strong className="text-emerald-950 font-mono text-base">
                      {formatINR(currentEnquiryState.totalFocSavings || 0)}
                    </strong>
                    <span className="text-[10px] text-emerald-700 block mt-0.5 font-medium">
                      {(currentEnquiryState.focInclusions?.length || 0)} complimentary inclusion{(currentEnquiryState.focInclusions?.length || 0) === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-sky-100 shadow-2xs">
                    <span className="text-slate-500 text-[11px] block">Primary Guest Contact:</span>
                    <strong className="text-slate-800 font-mono">{currentEnquiryState.guestMobileMain || '—'}</strong>
                    {currentEnquiryState.guestMobileBackup && (
                      <span className="text-[10px] text-slate-500 font-mono block">Alt: {currentEnquiryState.guestMobileBackup}</span>
                    )}
                    <span className="text-[10px] text-slate-500 block truncate">{currentEnquiryState.email}</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 bg-white rounded-xl border border-rose-100 shadow-2xs">
                      <span className="text-slate-500 text-[10px] uppercase font-semibold block">Per-Plate / Hall Rate</span>
                      <strong className="text-rose-700 font-mono text-sm">{REDACTED_TEXT}</strong>
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-rose-100 shadow-2xs">
                      <span className="text-slate-500 text-[10px] uppercase font-semibold block">GST / Tax &amp; Total Value</span>
                      <strong className="text-rose-700 font-mono text-sm">{REDACTED_TEXT}</strong>
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-rose-100 shadow-2xs">
                      <span className="text-slate-500 text-[10px] uppercase font-semibold block">Advance / Pending Balance</span>
                      <strong className="text-rose-700 font-mono text-sm">{REDACTED_TEXT}</strong>
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-rose-100 shadow-2xs">
                      <span className="text-slate-500 text-[10px] uppercase font-semibold block">Discounts / Extra-Pax Rate</span>
                      <strong className="text-rose-700 font-mono text-sm">{REDACTED_TEXT}</strong>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 bg-white rounded-xl border border-rose-100 shadow-2xs">
                      <span className="text-slate-500 text-[10px] uppercase font-semibold block">Client Contact Phone(s)</span>
                      <strong className="text-rose-700 font-mono text-sm">{REDACTED_TEXT}</strong>
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-rose-100 shadow-2xs">
                      <span className="text-slate-500 text-[10px] uppercase font-semibold block">Client Email &amp; Billing GSTIN</span>
                      <strong className="text-rose-700 font-mono text-sm">{REDACTED_TEXT}</strong>
                    </div>
                    <div className="p-3 bg-teal-50/70 rounded-xl border border-teal-200 shadow-2xs">
                      <span className="text-teal-800 text-[10px] uppercase font-bold block">Internal Sales Owner Escalation</span>
                      <strong className="text-teal-950 text-xs block mt-0.5">{salesOwnerLabel}</strong>
                      <span className="text-[10px] text-teal-700 block mt-0.5">
                        {currentEnquiryState.accountHandlerMobile
                          ? `Internal Contact: ${currentEnquiryState.accountHandlerMobile}`
                          : 'Route all event-day client coordination via Booking Owner'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Advance Deposits & Settlement Ledger (Accounts / Financials only) */}
              {canSeeFinancials && (
                <div className="p-3.5 bg-gradient-to-br from-emerald-50/90 to-teal-50/70 border border-emerald-200 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-emerald-600 text-white">
                        <Receipt className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="font-bold text-xs text-emerald-950 uppercase tracking-wide">
                          Advance Deposits &amp; Settlement Ledger
                        </h4>
                        <p className="text-[10px] text-emerald-800">
                          {paymentContext.isPostInvoiceSettlement ? 'Total Logged Payments:' : 'Total Logged Advance:'}{' '}
                          <strong className="font-mono text-emerald-900">
                            {formatINR(currentEnquiryState.advancePaidAmount || currentEnquiryState.advanceAmount || 0)}
                          </strong>{' '}
                          • Balance Remaining:{' '}
                          <strong className="font-mono text-amber-800">
                            {formatINR(
                              paymentContext.latestTaxInvoice
                                ? paymentContext.latestTaxInvoice.netPayable
                                : currentEnquiryState.balanceDueAmount ??
                                  Math.max(0, (currentEnquiryState.finalBillValue || 0) - (currentEnquiryState.advancePaidAmount || 0))
                            )}
                          </strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {paymentContext.isPaidInFull && (
                        <span className="px-2.5 py-1 bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold rounded-lg text-[11px] flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-700" />
                          <span>
                            Paid in Full
                            {paymentContext.excessCredit > 0
                              ? ` · Credit ${formatINR(paymentContext.excessCredit)}`
                              : ''}
                          </span>
                        </span>
                      )}
                      {activeFinalInvoice && activeFinalInvoice.status !== 'Void' && (
                        <span className="px-2.5 py-1 bg-teal-100 text-teal-900 border border-teal-300 font-mono font-bold rounded-lg text-[11px] flex items-center gap-1.5">
                          <FileCheck className="w-3.5 h-3.5 text-teal-700" />
                          <span>Tax Invoice #{activeFinalInvoice.invoiceNo}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Receipts list */}
                  {currentEnquiryState.paymentReceipts && currentEnquiryState.paymentReceipts.length > 0 ? (
                    <div className="space-y-1.5 pt-1 border-t border-emerald-200">
                      <span className="text-[10px] uppercase font-bold text-emerald-900 tracking-wider block">
                        Captured Advance &amp; Settlement Receipts:
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {currentEnquiryState.paymentReceipts.map(rcp => {
                          const isSettlementReceipt = (rcp.paymentType || '').toLowerCase().includes('settlement');
                          return (
                            <div key={rcp.id} className="p-2 bg-white rounded-lg border border-emerald-200 flex items-center justify-between text-[11px] font-mono shadow-2xs gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-slate-800">{rcp.receiptNo}</span>
                                  <span
                                    className={`font-sans text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                                      isSettlementReceipt
                                        ? 'bg-indigo-100 text-indigo-800'
                                        : 'bg-emerald-100 text-emerald-800'
                                    }`}
                                  >
                                    {rcp.paymentType || 'Advance'}
                                  </span>
                                </div>
                                <span className="text-[10px] text-slate-500 block">{rcp.settlementMode} • {rcp.timestamp}</span>
                                {rcp.transactionRef && (
                                  <span className="text-[9px] text-slate-400 block truncate">Ref: {rcp.transactionRef}</span>
                                )}
                              </div>
                              <span className={`font-bold text-xs shrink-0 ${isSettlementReceipt ? 'text-indigo-700' : 'text-emerald-700'}`}>
                                {formatINR(rcp.amount)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="p-2.5 bg-white/70 rounded-lg border border-emerald-100 text-xs text-slate-500 italic">
                      No advance or settlement receipts logged yet. Open Workspace to collect advance deposits.
                    </div>
                  )}
                </div>
              )}

              {/* Follow-up Tracking Dates */}
              {enquiry.status === 'Confirmed' ||
              enquiry.status === 'Advance Paid (EXCLUSIVE LOCK)' ||
              enquiry.status === 'Balance Paid' ||
              enquiry.status === 'Function Completed' ||
              enquiry.status === 'Function Completed and Gift Sent' ||
              enquiry.finalStatus === 'Confirmed' ||
              enquiry.finalStatus === 'Exclusive Lock' ||
              enquiry.finalStatus === 'Completed' ||
              enquiry.finalStatus === 'Archived' ? (
                <div className="p-3 bg-emerald-50/70 rounded-xl border border-emerald-200 shadow-2xs">
                  <h4 className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Follow-Up Status</span>
                  </h4>
                  <p className="text-xs text-emerald-700">
                    Function is confirmed – no sales follow-up required.
                  </p>
                </div>
              ) : null}

              {/* Follow-up Tracking Dates & Operational Remarks */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-teal-600" />
                    <span>Follow-Up Schedule & Operational Remarks</span>
                  </h4>
                  {!isEditingRemarks && !isCollaborator && canEditActiveUnit && (
                    <button
                      type="button"
                      onClick={() => setIsEditingRemarks(true)}
                      className="px-2.5 py-1 text-teal-700 hover:text-teal-900 bg-white hover:bg-teal-50 border border-teal-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer shadow-2xs"
                    >
                      <Edit className="w-3 h-3" />
                      <span>Edit Remarks</span>
                    </button>
                  )}
                </div>

                {isEditingRemarks ? (
                  /* Form for editing all remarks with Update button */
                  <form onSubmit={handleSaveRemarks} className="p-4 bg-sky-50/70 border border-teal-200 rounded-xl space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-sky-200/60">
                      <div>
                        <strong className="text-slate-800 text-xs block">
                          Edit Follow-Up Remarks & Dates
                        </strong>
                        <span className="text-[11px] text-slate-500">
                          Every entry is editable. You can add unlimited follow-up milestones.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddDetailFollowUp}
                        className="px-2.5 py-1 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ Add Follow-Up Remark</span>
                      </button>
                    </div>

                    {/* Initial Remarks */}
                    <div>
                      <label className="block text-slate-700 font-semibold text-[11px] mb-1">
                        Initial Remarks / Client Preferences:
                      </label>
                      <textarea
                        rows={2}
                        value={initialRemark}
                        onChange={e => setInitialRemark(e.target.value)}
                        placeholder="Initial intake remarks..."
                        className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 text-xs shadow-2xs focus:border-teal-500 focus:outline-none"
                      />
                    </div>

                    {/* Unrestricted Follow-up Entries */}
                    <div className="space-y-3">
                      {detailFollowUps.map((item, idx) => (
                        <div
                          key={item.id}
                          className="p-3 bg-white rounded-lg border border-sky-200 space-y-2 shadow-2xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-teal-800">
                              Follow-Up {item.index}
                            </span>
                            {detailFollowUps.length > 1 && idx > 0 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveDetailFollowUp(item.id)}
                                className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50"
                                title="Remove this follow-up"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                            <div className="sm:col-span-4">
                              <label className="block text-[10px] text-slate-500 font-semibold mb-0.5">
                                Milestone Date:
                              </label>
                              <input
                                type="date"
                                value={item.date}
                                onChange={e => handleUpdateDetailFollowUp(item.id, 'date', e.target.value)}
                                className="w-full p-1.5 bg-slate-50 border border-sky-200 rounded text-slate-800 font-mono text-xs"
                              />
                            </div>
                            <div className="sm:col-span-8">
                              <label className="block text-[10px] text-slate-500 font-semibold mb-0.5">
                                Remarks.{item.index} Notes:
                              </label>
                              <input
                                type="text"
                                value={item.remark}
                                onChange={e => handleUpdateDetailFollowUp(item.id, 'remark', e.target.value)}
                                placeholder={`Enter discussion points for Follow-Up #${item.index}...`}
                                className="w-full p-1.5 bg-slate-50 border border-sky-200 rounded text-slate-800 text-xs"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-sky-200/60">
                      <button
                        type="button"
                        onClick={handleAddDetailFollowUp}
                        className="text-teal-700 hover:text-teal-900 text-xs font-semibold flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Follow-Up (No limit)</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsEditingRemarks(false)}
                          className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-800 font-medium"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-5 py-2 bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Update</span>
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  /* Display Mode */
                  <div className="space-y-3">
                    {/* Follow-up dates card */}
                    <div className="p-3 bg-white rounded-xl border border-sky-100 shadow-2xs">
                      <h4 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2">
                        Follow-Up Schedule ({detailFollowUps.length} Milestones)
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 font-mono text-xs">
                        {detailFollowUps.map(item => (
                          <div key={item.id} className="p-2 bg-sky-50/50 rounded-lg border border-sky-100">
                            <span className="text-slate-500 block text-[10px]">Follow-Up {item.index}:</span>
                            <strong className={item.date ? 'text-teal-700' : 'text-slate-400'}>
                              {item.date ? formatDisplayDate(item.date) : 'Not scheduled'}
                            </strong>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Remarks notes */}
                    <div className="space-y-2">
                      <div className="p-2.5 bg-white rounded-lg border border-sky-100 text-[11px]">
                        <span className="text-slate-600 font-bold block mb-0.5">Initial Remarks:</span>
                        <p className="text-slate-700 whitespace-pre-wrap">{enquiry.remarks || '—'}</p>
                      </div>

                      {detailFollowUps.map(item => (
                        item.remark ? (
                          <div key={item.id} className="p-2.5 bg-white rounded-lg border border-teal-100 text-[11px]">
                            <span className="text-teal-700 font-bold block mb-0.5">
                              Remarks.{item.index} (Follow-Up {item.index} Note {item.date ? `• ${formatDisplayDate(item.date)}` : ''}):
                            </span>
                            <p className="text-slate-700 whitespace-pre-wrap">{item.remark}</p>
                          </div>
                        ) : null
                      ))}
                    </div>

                    {isSaved && (
                      <div className="p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1.5">
                        <CheckCircle className="w-4 h-4 text-emerald-600" />
                        <span>Remarks updated successfully!</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

          {/* Quotation & Multi-Send History Card (Commercials only) */}
          {canSeeFinancials && (
            <div className="p-4 bg-teal-50/40 border border-teal-200/80 rounded-2xl space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-teal-200/60">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-teal-700" />
                  <h3 className="text-xs font-bold text-teal-900 uppercase tracking-wider">
                    Quotation Dispatch Audit History
                  </h3>
                </div>
              </div>

              {(!currentEnquiryState.quotationSendHistory || currentEnquiryState.quotationSendHistory.length === 0) ? (
                <p className="text-xs text-slate-500 italic py-1">
                  No quotations have been dispatched yet for Ref #{currentEnquiryState.refNo}.
                </p>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-teal-800 font-semibold mb-1">
                    <span>Dispatched {currentEnquiryState.quotationSendHistory.length} times to guest</span>
                    <span>Latest: {currentEnquiryState.quotationSendHistory[0].timestamp}</span>
                  </div>
                  {currentEnquiryState.quotationSendHistory.map(record => (
                    <div
                      key={record.id}
                      className="p-2.5 bg-white border border-teal-100 rounded-xl flex items-center justify-between text-xs shadow-2xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                            record.channel === 'WhatsApp'
                              ? 'bg-emerald-100 text-emerald-800'
                              : record.channel === 'Gmail'
                              ? 'bg-rose-100 text-rose-800'
                              : record.channel === 'Telegram'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-teal-100 text-teal-800'
                          }`}
                        >
                          {record.channel}
                        </span>
                        <span className="text-slate-700">To: <strong>{record.recipient}</strong></span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-500">By: {record.sentBy}</span>
                        {record.notes && (
                          <span className="text-slate-500 italic text-[11px]">({record.notes})</span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono">{record.timestamp}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-sky-50/80 border-t border-sky-100 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-slate-500">
            All modifications and payments are permanently registered to this record.
          </span>
          <button
            onClick={handleRequestClose}
            className="px-5 py-2 bg-white hover:bg-sky-100 border border-sky-200 text-slate-700 rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>

      {/* Unsaved Changes Confirmation Warning Modal */}
      {showDiscardWarning && (
        <div
          id="discard-changes-warning-overlay"
          className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-amber-300 max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Discard Unsaved Changes?</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  You have unsaved changes in this booking record. Are you sure you want to close without saving your updates?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowDiscardWarning(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDiscardWarning(false);
                  onClose();
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
              >
                Discard &amp; Close
              </button>
            </div>
          </div>
        </div>
      )}

      {isSendHubOpen && (
        <QuotationSendHubModal
          enquiry={currentEnquiryState}
          onClose={() => setIsSendHubOpen(false)}
          onQuotationUpdated={updated => {
            setCurrentEnquiryState(updated);
            showToast(`Quotation prepared & recorded for #${currentEnquiryState.refNo}`, 'success');
          }}
        />
      )}

      {isBEOOpen && (
        <BEOModal
          isOpen={isBEOOpen}
          onClose={() => setIsBEOOpen(false)}
          enquiry={currentEnquiryState}
          venue={venue}
        />
      )}

      {isAdvanceModalOpen && (
        <AdvancePaymentModal
          isOpen={isAdvanceModalOpen}
          onClose={() => setIsAdvanceModalOpen(false)}
          enquiry={currentEnquiryState}
          onSuccess={() => {
            showToast(
              paymentContext.isPostInvoiceSettlement
                ? `Final settlement recorded & linked to Cashier & Shift Desk for #${currentEnquiryState.refNo}`
                : `Advance payment recorded & receipt issued for #${currentEnquiryState.refNo}`,
              'success'
            );
          }}
        />
      )}

      {isInvoiceModalOpen && (
        <TaxInvoiceModal
          isOpen={isInvoiceModalOpen}
          onClose={() => setIsInvoiceModalOpen(false)}
          enquiry={currentEnquiryState}
          onSuccess={() => {
            showToast(`Final Tax Invoice raised for #${currentEnquiryState.refNo}`, 'success');
          }}
        />
      )}

      {/* Submit Change Request Modal */}
      {showChangeRequestModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-sky-200 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-700 font-bold text-sm">
                <Lock className="w-4 h-4" />
                <span>Unit Manager Approval Required</span>
              </div>
              <button
                onClick={() => setShowChangeRequestModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              The Function Prospectus (FP) has already been published to hotel departments. To protect kitchen and floor operations, modifications require <strong>Unit Manager approval</strong>.
            </p>

            {isChangePending ? (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                <span className="font-bold block">Change Request Already Pending:</span>
                <p className="mt-1 text-[11px]">&ldquo;{changeRequest?.reason}&rdquo;</p>
                <span className="text-[10px] text-amber-700 mt-2 block font-medium">
                  Submitted by {changeRequest?.requestedBy} • Awaiting Unit Manager sign-off.
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  Reason for Modification Request <span className="text-rose-500">*</span>:
                </label>
                <textarea
                  value={changeReason}
                  onChange={e => setChangeReason(e.target.value)}
                  placeholder="e.g. Guest requested 25 additional pax and revised cocktail timing from 7:00 PM to 8:00 PM"
                  rows={3}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-teal-500 focus:outline-none"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowChangeRequestModal(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg font-medium cursor-pointer"
              >
                Close
              </button>
              {!isChangePending && (
                <button
                  type="button"
                  disabled={!changeReason.trim() || isSubmittingChange}
                  onClick={() => {
                    setIsSubmittingChange(true);
                    const res = submitChangeRequest(currentEnquiryState.id, changeReason.trim());
                    setIsSubmittingChange(false);
                    if (res.success) {
                      showToast('Change request submitted to Unit Manager for approval.', 'info');
                      setShowChangeRequestModal(false);
                      setChangeReason('');
                    }
                  }}
                  className="px-4 py-1.5 text-xs bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-bold rounded-lg transition shadow-xs cursor-pointer"
                >
                  Submit Change Request
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
