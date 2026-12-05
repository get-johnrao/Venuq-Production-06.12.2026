import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useBEMS } from '../context/BEMSContext';
import {
  Enquiry,
  RateItem,
  BusinessSource,
  MenuCategory,
  RateBillingType,
  SeatingArrangement,
  PipelineStage,
  SecondaryHallBooking,
  EnquiryInclusionItem,
  BanquetMenuSpecification,
  FollowUpChannel,
  FollowUpItem,
  AdditionalMealSession,
  BrochureImageItem,
  BookedHallSpec,
} from '../types';
import {
  BUSINESS_SOURCES,
  MENU_CATEGORIES,
  RATE_BILLING_TYPES,
  INCLUSIONS_OPTIONS,
  SEATING_ARRANGEMENTS,
  SESSION_TIME_SLOTS,
  PIPELINE_STAGES,
  EVENT_TYPES_46,
} from '../data/initialData';
import {
  formatINR,
  addDaysToDate,
  generateRefNo,
  calculateFromInclusiveRate,
  formatDisplayDate,
} from '../utils/formatters';
import {
  calculateBookingLedger,
  calculateConcessionPercent,
  calculateNegotiatedRateFromConcession,
  createFreshHallSpec,
  createHallSpecWithCopiedPricing,
  applyCopiedPricingToHallSpec,
} from '../utils/bookingMath';
import { evaluateIntraEnquiryHallConflicts } from '../utils/conflictEngine';
import {
  CANONICAL_RATE_BILLING_TYPES,
  normalizeRateBillingType,
  isHallRentalBillingMode,
  cloneBanquetMenuSpec,
  lockMenuSpecForFP,
  loadMasterMenuPreset,
  countBanquetMenuDishes,
} from '../utils/banquetMenuBuilder';
import { getUnitMuhurthamInfo } from '../data/muhurthamData';
import { OpenChoiceTimeModal } from './OpenChoiceTimeModal';
import { CorporateClientMasterModal } from './masters/CorporateClientMasterModal';
import { QuotationSendHubModal } from './QuotationSendHubModal';
import { AdvancePaymentModal } from './AdvancePaymentModal';
import { BanquetMenuBuilder } from './BanquetMenuBuilder';
import { StackedHallCard } from './StackedHallCard';
import {
  ProformaPreviewModal,
  VerifyAdvanceModal,
  PostEventFinalInvoiceModal,
  AdminCredentialOverrideModal,
} from './LifecycleModals';
import { LifecyclePrintPreviewModal } from './LifecyclePrintPreviewModal';
import {
  calculateSuggestedExpectedPax,
  getMinimumGuaranteeWarning,
  getPrimaryLifecycleAction,
  getCompletedReprintItems,
  canEditAccountHandlerField,
  canEditPreFpBooking,
  isStrictViewOnlyShiftPlanner,
  isTier1OrTier2Governance,
  isSuperAdminUser,
  isTier3DailyOperator,
  ReprintDocumentType,
} from '../utils/lifecycleGovernance';
import { getPaymentCollectionContext } from '../utils/billingSettlement';
import { generateBanquetQuotationPdf } from '../utils/pdfQuotationGenerator';
import {
  canEditPipelineAndBookings,
  canUserReinstateBooking,
  canUserVoidTaxInvoice,
  canViewConfidentialData,
  isAdminOverrideActor,
  REDACTED_TEXT,
} from '../utils/rbacPolicy';
import {
  FOLLOW_UP_CHANNELS,
  FOLLOW_UP_CLIENT_RESPONSES,
  appendImmutableFollowUpEntry,
  buildFollowUpSyncPayload,
  formatFollowUpTimestamp,
  getActiveNextFollowUpDate,
  getFollowUpDueState,
  hydrateChronologicalFollowUps,
} from '../utils/followUpUtils';
import {
  X,
  Save,
  AlertCircle,
  Calculator,
  Clock,
  Lock,
  Calendar,
  Sparkles,
  ShieldAlert,
  Users,
  Edit2,
  CheckCircle,
  Plus,
  Trash2,
  FileDown,
  Send,
  Flame,
  Layers,
  Receipt,
  FileCheck,
  ChevronDown,
  ChevronRight,
  User,
  Building,
  Zap,
  Check,
  ShieldCheck,
  Key,
  Percent,
  UtensilsCrossed,
  Phone,
  MessageSquare,
  Mail,
  MapPin,
  Share2,
  ExternalLink,
  Image as ImageIcon,
  History,
  ChevronLeft,
  MessageCircle,
  BookOpen,
  Copy,
  Ban,
  RotateCcw,
} from 'lucide-react';
import {
  buildVenueShowcaseShareText,
  resolveEffectiveBrochureSections,
  resolveProformaActionState,
  validateVenueMgOverride,
} from '../utils/salesWorkflowEngine';
import { generateEnquirySummaryPdf } from '../utils/lifecyclePdfGenerator';

interface AddEditEnquiryModalProps {
  enquiryToEdit?: Enquiry | null;
  initialEnquiry?: Enquiry | null;
  initialDate?: string;
  initialHallId?: string;
  initialSlot?: { hallId?: string; date?: string; session?: string };
  onClose: () => void;
  onSaved?: (enquiry: Enquiry, refNo: string) => void;
}

export const AddEditEnquiryModal: React.FC<AddEditEnquiryModalProps> = ({
  enquiryToEdit,
  initialEnquiry,
  initialDate,
  initialHallId,
  initialSlot,
  onClose,
  onSaved,
}) => {
  const targetEnquiry = enquiryToEdit || initialEnquiry;
  const effectiveInitialDate = initialDate || initialSlot?.date;
  const effectiveInitialHallId = initialHallId || initialSlot?.hallId;
  const effectiveInitialSession = initialSlot?.session;

  const {
    currentUser,
    users,
    venues,
    enquiries,
    paymentReceipts,
    taxInvoices,
    addEnquiry,
    updateEnquiry,
    checkConflicts,
    acquireBookingSlotLock,
    menuPackages,
    inclusionsMaster,
    eventTypesMaster,
    corporateClients,
    leadSourcesMaster,
    accountHandlers,
    quotationSettings,
    recordQuotationSend,
    authorizeBTCBooking,
    publishFP,
    hasPermission,
    activeUnit,
    canEditActiveUnit,
    isDateFrozen,
    sessionSlotsConfig,
    dropdownClassifications,
    billingTariffRules,
    muhurthamDates,
    mealSessionTemplates,
    venueBrochureMaster,
    logShowcaseKitShare,
    voidTaxInvoice,
    reinstateEnquiry,
    executeStageTransition,
  } = useBEMS();

  const [createdBookingId, setCreatedBookingId] = useState<string | null>(null);
  const liveEnquiry = useMemo(() => {
    const id = createdBookingId || targetEnquiry?.id;
    if (!id) return null;
    return enquiries.find((e) => e.id === id) || targetEnquiry || null;
  }, [createdBookingId, targetEnquiry, enquiries]);

  const isStrictViewOnly = isStrictViewOnlyShiftPlanner(currentUser);
  const isCollaborator = isStrictViewOnly || currentUser?.role === 'Collaborator';
  const isCommenter = currentUser?.role === 'Commenter';
  const canPublishFP = hasPermission('canPublishFP');
  const canCollectDailyPayment = Boolean(
    (isSuperAdminUser(currentUser) || isTier3DailyOperator(currentUser)) && canEditActiveUnit
  );
  const paymentContext = useMemo(
    () => getPaymentCollectionContext(liveEnquiry, taxInvoices),
    [liveEnquiry, taxInvoices]
  );

  const todayStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`;
  }, []);

  const isPastEvent = Boolean(liveEnquiry && liveEnquiry.eventDate < todayStr);
  const isFrozen = Boolean(liveEnquiry && isDateFrozen(liveEnquiry.eventDate));
  const [adminOverrideUnlocked, setAdminOverrideUnlocked] = useState(false);
  const [adminOverrideActorName, setAdminOverrideActorName] = useState<string | null>(null);
  const [showAdminOverrideModal, setShowAdminOverrideModal] = useState(false);
  const [lifecycleNotice, setLifecycleNotice] = useState<string | null>(null);
  const [showProformaModal, setShowProformaModal] = useState(false);
  const [showVerifyAdvanceModal, setShowVerifyAdvanceModal] = useState(false);
  const [showFinalInvoiceModal, setShowFinalInvoiceModal] = useState(false);
  const [reprintPreviewDoc, setReprintPreviewDoc] = useState<ReprintDocumentType | null>(null);
  const [reprintProformaVersion, setReprintProformaVersion] = useState<number | undefined>(undefined);
  const [stage1ShareMenuOpen, setStage1ShareMenuOpen] = useState(false);
  const [tab3LightboxIdx, setTab3LightboxIdx] = useState<number | null>(null);

  const [isPreFpEditing, setIsPreFpEditing] = useState(false);
  const [isSavingPreFpEdits, setIsSavingPreFpEdits] = useState(false);

  // Management-delegated Governance Actions (Void Tax Invoice / Reinstate Cancelled Booking / Cancel Booking)
  const [governanceModal, setGovernanceModal] = useState<
    null | { type: 'void_invoice' | 'reinstate_booking' | 'cancel_booking' }
  >(null);
  const [governanceReason, setGovernanceReason] = useState('');
  const [governanceError, setGovernanceError] = useState<string | null>(null);

  const isCancelledBooking = Boolean(
    liveEnquiry && (liveEnquiry.status === 'Cancelled' || liveEnquiry.finalStatus === 'Cancelled')
  );
  const canVoidActiveInvoice = Boolean(
    canEditActiveUnit &&
      canUserVoidTaxInvoice(currentUser) &&
      paymentContext.hasFinalTaxInvoice &&
      paymentContext.latestTaxInvoice &&
      paymentContext.latestTaxInvoice.status !== 'Void'
  );
  const canReinstateThisBooking = Boolean(
    canEditActiveUnit && canUserReinstateBooking(currentUser) && isCancelledBooking
  );
  const canCancelThisBooking = Boolean(
    liveEnquiry &&
      canEditActiveUnit &&
      !isCancelledBooking &&
      !isFrozen &&
      liveEnquiry.finalStatus !== 'Closed' &&
      canEditPipelineAndBookings(currentUser?.role, canEditActiveUnit)
  );

  const isPublishedLocked = Boolean(
    liveEnquiry?.isFpPublished ||
      liveEnquiry?.fpReleased ||
      liveEnquiry?.finalStatus === 'Published' ||
      liveEnquiry?.finalStatus === 'Closed'
  );
  const canTogglePreFpEdit = canEditPreFpBooking(currentUser, liveEnquiry, {
    canEditUnit: canEditActiveUnit,
    isFrozen,
    isPastEvent,
  });
  const isPreFpReadLocked = Boolean(
    liveEnquiry &&
      !isPublishedLocked &&
      !isFrozen &&
      !isPastEvent &&
      !isPreFpEditing
  );
  const isFieldEditLocked = Boolean(
    isStrictViewOnly ||
      isCommenter ||
      isFrozen ||
      isPastEvent ||
      isPreFpReadLocked ||
      (isPublishedLocked && !adminOverrideUnlocked) ||
      liveEnquiry?.finalStatus === 'Closed'
  );

  const defaultTaxRate = billingTariffRules.defaultTaxPercent ?? 18.0;
  const minTaxRate = billingTariffRules.taxMinPercent ?? 5.0;
  const maxTaxRate = billingTariffRules.taxMaxPercent ?? 23.9;
  const activeTaxSlabs = useMemo(
    () => (billingTariffRules.taxSlabs || []).filter(s => s.isActive),
    [billingTariffRules.taxSlabs]
  );
  const expPaxBufferPct = billingTariffRules.expPaxBufferPercent ?? 10;
  const expPaxMultiplier = 1 + expPaxBufferPct / 100;
  const followUpIntervalDays = billingTariffRules.followUpIntervalDays ?? 2;
  const sameDayLeadMinutes = sessionSlotsConfig.sameDayLeadMinutes ?? 10;

  const activeEventTypes = useMemo(() => {
    const list = (eventTypesMaster || []).filter(e => e.status === 'Active').map(e => e.name);
    return list.length > 0 ? list : EVENT_TYPES_46;
  }, [eventTypesMaster]);

  const activeLeadSources = useMemo(() => {
    const list = (leadSourcesMaster || []).filter(s => s.status === 'Active').map(s => s.name);
    return list.length > 0 ? list : (BUSINESS_SOURCES as unknown as string[]);
  }, [leadSourcesMaster]);

  const activeCorporateClients = useMemo(() => {
    return (corporateClients || []).filter(c => c.status === 'Active');
  }, [corporateClients]);

  const activeMenuPackages = useMemo(() => {
    return (menuPackages || []).filter(p => p.status === 'Active');
  }, [menuPackages]);

  const activeMenuCategories = useMemo(() => {
    const list = (dropdownClassifications.menuCategories || []).filter(m => m.isActive);
    if (list.length > 0) return list;
    return MENU_CATEGORIES.map((name, idx) => ({
      id: `mc-fb-${idx}`,
      name,
      defaultRatePerPlate: name === 'Mixed Nonveg' ? 3800 : name === 'Jain(Hall Rent Only)' ? 0 : 3500,
      isHallRentOnly: name === 'Jain(Hall Rent Only)',
      isActive: true,
    }));
  }, [dropdownClassifications.menuCategories]);

  const activeSeatingStyles = useMemo(() => {
    const list = (dropdownClassifications.seatingStyles || []).filter(s => s.isActive).map(s => s.name);
    return list.length > 0 ? list : SEATING_ARRANGEMENTS;
  }, [dropdownClassifications.seatingStyles]);

  const activeRateBillingTypes = useMemo(() => {
    return CANONICAL_RATE_BILLING_TYPES;
  }, []);

  const fnbMenuCategoryOptions = useMemo(() => {
    const base = [
      { id: 'mc-veg', name: 'Veg', defaultRatePerPlate: 3500 },
      { id: 'mc-nonveg', name: 'Non-Veg', defaultRatePerPlate: 3950 },
      { id: 'mc-mixed', name: 'Mixed', defaultRatePerPlate: 3800 },
    ];
    const configured = (dropdownClassifications.menuCategories || []).filter(
      c => c.isActive && !c.isHallRentOnly
    );
    return base.map(item => {
      const matched = configured.find(
        c =>
          c.name.toLowerCase() === item.name.toLowerCase() ||
          (item.name === 'Mixed' && c.name.toLowerCase().includes('mixed'))
      );
      return {
        ...item,
        defaultRatePerPlate: matched?.defaultRatePerPlate || item.defaultRatePerPlate,
      };
    });
  }, [dropdownClassifications.menuCategories]);

  const activeSecondaryPurposeOptions = useMemo(() => {
    const list = (dropdownClassifications.secondaryPurposes || []).filter(
      p => p.isActive && !/^dining$/i.test(p.label.trim())
    );
    if (list.length > 0) return list;
    return [
      { id: 'purp-bridal-suite', label: 'Bridal Suite / Green Room', defaultChargeBasis: 'Complimentary' as const, isActive: true },
      { id: 'purp-breakout', label: 'Breakout / Syndicate Room', defaultChargeBasis: 'Hall Rent Only' as const, isActive: true },
      { id: 'purp-vip-lounge', label: 'VIP Lounge', defaultChargeBasis: 'Hall Rent Only' as const, isActive: true },
      { id: 'purp-prefunc', label: 'Pre-Function / Registration', defaultChargeBasis: 'Complimentary' as const, isActive: true },
      { id: 'purp-mandapam', label: 'Mandapam / Ceremony', defaultChargeBasis: 'Hall Rent Only' as const, isActive: true },
      { id: 'purp-backstage', label: 'Backstage / Storage', defaultChargeBasis: 'Complimentary' as const, isActive: true },
    ];
  }, [dropdownClassifications.secondaryPurposes]);

  const activeSecondaryPurposes = useMemo(
    () => activeSecondaryPurposeOptions.map(p => p.label),
    [activeSecondaryPurposeOptions]
  );

  const activeSessionSlots = useMemo(() => {
    const list = (sessionSlotsConfig.slots || []).filter(s => s.isActive).map(s => s.label);
    return list.length > 0 ? list : SESSION_TIME_SLOTS.filter(s => s !== 'Open Choice');
  }, [sessionSlotsConfig.slots]);

  const defaultSessionSlot = sessionSlotsConfig.defaultSessionSlot || activeSessionSlots[0] || '09:00-18:00';

  const availableInclusions = useMemo(() => {
    if (inclusionsMaster && inclusionsMaster.length > 0) {
      return inclusionsMaster.filter(i => i.status === 'Active');
    }
    return INCLUSIONS_OPTIONS.map(name => ({
      id: name,
      name,
      category: 'Amenities' as const,
      pricingType: 'Complimentary' as const,
      defaultRate: 0,
      description: '',
      status: 'Active' as const,
    }));
  }, [inclusionsMaster]);

  const [activeTab, setActiveTab] = useState<'client_venue' | 'menu_rates' | 'followups'>('client_venue');
  const [showSecondaryDrawer, setShowSecondaryDrawer] = useState<boolean>(() => {
    return Boolean(targetEnquiry?.secondaryHalls && targetEnquiry.secondaryHalls.length > 0);
  });
  const [showInclusionsDrawer, setShowInclusionsDrawer] = useState<boolean>(false);

  const [guestName, setGuestName] = useState(targetEnquiry?.guestName || '');
  const [companyName, setCompanyName] = useState(targetEnquiry?.companyName || '');
  const [isCompanyDropdownOpen, setIsCompanyDropdownOpen] = useState(false);
  const companyComboboxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (companyComboboxRef.current && !companyComboboxRef.current.contains(event.target as Node)) {
        setIsCompanyDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [businessSource, setBusinessSource] = useState<BusinessSource>(
    targetEnquiry?.businessSource || (activeLeadSources[0] as BusinessSource) || 'Sales Team'
  );
  // Default Account Handler to logged-in user ID & name on new inquiries; keep editable prior to Publish FP
  const [accountHandler, setAccountHandler] = useState(
    targetEnquiry?.accountHandler ||
      targetEnquiry?.firstContactPerson ||
      currentUser?.name ||
      accountHandlers[0]?.name ||
      ''
  );
  const [accountHandlerId, setAccountHandlerId] = useState<string>(
    targetEnquiry?.accountHandlerId ||
      currentUser?.id ||
      currentUser?.uid ||
      accountHandlers[0]?.id ||
      ''
  );

  const accountHandlerOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; role: string }>();
    // Include active logged-in user first so default selection always resolves cleanly
    if (currentUser && (currentUser.role === 'Editor' || currentUser.role === 'Admin' || currentUser.role === 'SuperAdmin')) {
      map.set(currentUser.name.toLowerCase(), {
        id: currentUser.id || currentUser.uid || currentUser.username,
        name: currentUser.name,
        role: currentUser.designation || currentUser.roleTemplateName || currentUser.role,
      });
    }
    // Include unit Tier 3 Sales / Banquet Manager users
    (users || []).forEach((u) => {
      if (u.role === 'Editor') {
        const key = u.name.toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            id: u.id || u.uid || u.username,
            name: u.name,
            role: u.designation || u.roleTemplateName || 'Sales Manager',
          });
        }
      }
    });
    (accountHandlers || []).forEach((ah) => {
      const key = ah.name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          id: ah.id,
          name: ah.name,
          role: ah.role || 'Sales Specialist',
        });
      }
    });
    if (accountHandler && !map.has(accountHandler.toLowerCase())) {
      map.set(accountHandler.toLowerCase(), {
        id: accountHandlerId || `handler-${accountHandler}`,
        name: accountHandler,
        role: 'Booking Owner',
      });
    }
    return Array.from(map.values());
  }, [currentUser, users, accountHandlers, accountHandler, accountHandlerId]);

  const isAccountHandlerEditable =
    !isFieldEditLocked && canEditAccountHandlerField(currentUser, isPublishedLocked && !adminOverrideUnlocked);

  const [guestMobileMain, setGuestMobileMain] = useState(targetEnquiry?.guestMobileMain || '');
  const [guestMobileBackup, setGuestMobileBackup] = useState(targetEnquiry?.guestMobileBackup || '');
  const [email, setEmail] = useState(targetEnquiry?.email || '');

  const [enquiryDate] = useState(targetEnquiry?.enquiryDate || todayStr);

  const [eventDate, setEventDate] = useState(() => {
    if (targetEnquiry?.eventDate) return targetEnquiry.eventDate;
    if (effectiveInitialDate) {
      return effectiveInitialDate >= todayStr ? effectiveInitialDate : todayStr;
    }
    return addDaysToDate(todayStr, 7);
  });

  const [eventType, setEventType] = useState(targetEnquiry?.eventType || activeEventTypes[0] || 'Wedding Reception');
  const [showOpenItemModal, setShowOpenItemModal] = useState(false);
  const [customEventInput, setCustomEventInput] = useState('');

  const activeVenues = useMemo(() => venues.filter(v => v.status === 'Active' || v.id === targetEnquiry?.hallId), [venues, targetEnquiry]);
  const [hallId, setHallId] = useState(targetEnquiry?.hallId || effectiveInitialHallId || activeVenues[0]?.id || 'hall-ballroom-1');
  const selectedVenue = useMemo(() => venues.find(v => v.id === hallId) || activeVenues[0], [venues, hallId, activeVenues]);

  const [seatingArrangement, setSeatingArrangement] = useState<SeatingArrangement>(
    targetEnquiry?.seatingArrangement || activeSeatingStyles[0] || 'Theatre'
  );

  const [secondaryHalls, setSecondaryHalls] = useState<SecondaryHallBooking[]>(targetEnquiry?.secondaryHalls || []);
  const [additionalSessions, setAdditionalSessions] = useState<AdditionalMealSession[]>(
    targetEnquiry?.additionalSessions || []
  );
  const [extraHallBookings, setExtraHallBookings] = useState<BookedHallSpec[]>(() =>
    (targetEnquiry?.hallBookings || []).slice(1)
  );
  const [expandedHallCardIds, setExpandedHallCardIds] = useState<Record<string, boolean>>({
    'hall-spec-primary': true,
  });
  const [showAddHallChooser, setShowAddHallChooser] = useState<boolean>(false);
  const [copySourceHallId, setCopySourceHallId] = useState<string>('hall-spec-primary');
  const [customTimeTargetHallSpecId, setCustomTimeTargetHallSpecId] = useState<string | null>(null);
  const [isPrimarySessionExpanded, setIsPrimarySessionExpanded] = useState<boolean>(true);
  const [expandedSessionCardIds, setExpandedSessionCardIds] = useState<Record<string, boolean>>({});
  const [expandedSessionMenuIds, setExpandedSessionMenuIds] = useState<Record<string, boolean>>({});
  const activeMealSessionTemplates = useMemo(
    () => (mealSessionTemplates || []).filter((t) => t.isActive),
    [mealSessionTemplates]
  );

  const muhurthamInfo = useMemo(() => getUnitMuhurthamInfo(eventDate, muhurthamDates), [eventDate, muhurthamDates]);

  const layoutMG = useMemo(() => {
    if (!selectedVenue) return 100;
    const layoutConfig = selectedVenue.layouts[seatingArrangement as keyof typeof selectedVenue.layouts];
    if (layoutConfig && layoutConfig.mg) {
      return layoutConfig.mg;
    }
    return selectedVenue.defaultMg || 100;
  }, [selectedVenue, seatingArrangement]);

  // Unblocked Guaranteed Pax string state (allows freely selecting, backspacing, clearing, and retyping)
  const [gPaxInput, setGPaxInput] = useState<string>(() => {
    if (targetEnquiry?.gPax !== undefined) return String(targetEnquiry.gPax);
    return String(layoutMG);
  });
  const [gPaxBlurredOrSaved, setGPaxBlurredOrSaved] = useState<boolean>(
    Boolean(targetEnquiry?.gPax !== undefined && targetEnquiry.gPax < layoutMG)
  );
  const gPax = useMemo(() => {
    const parsed = parseInt(gPaxInput, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [gPaxInput]);
  const [mgOverrideReason, setMgOverrideReason] = useState<string>(
    targetEnquiry?.mgOverrideReason || ''
  );

  // Expected Pax starts blank unless user explicitly entered a value; dynamic +10% placeholder hint only
  const [expPaxInput, setExpPaxInput] = useState<string>(() => {
    if (targetEnquiry?.expPax !== undefined && targetEnquiry.expPax > 0) {
      return String(targetEnquiry.expPax);
    }
    return '';
  });
  const mgWarningMessage = useMemo(
    () => (gPaxBlurredOrSaved ? getMinimumGuaranteeWarning(gPax, layoutMG) : null),
    [gPaxBlurredOrSaved, gPax, layoutMG]
  );
  const suggestedExpPax = useMemo(() => calculateSuggestedExpectedPax(gPax), [gPax]);

  const [session, setSession] = useState<string>(targetEnquiry?.session || effectiveInitialSession || defaultSessionSlot);
  const [showCustomTimeModal, setShowCustomTimeModal] = useState(false);

  const [boardToRead, setBoardToRead] = useState(
    targetEnquiry?.boardToRead || targetEnquiry?.functionBanner || ''
  );

  const [menu, setMenu] = useState<MenuCategory>(() => {
    const raw = targetEnquiry?.menu || 'Veg';
    if (raw === 'Mixed Nonveg') return 'Mixed';
    if (raw === 'Jain(Hall Rent Only)') return 'Veg';
    return raw;
  });
  const [rateBillingType, setRateBillingType] = useState<RateBillingType>(() => {
    if (targetEnquiry?.rateBillingType) {
      return normalizeRateBillingType(targetEnquiry.rateBillingType);
    }
    if (targetEnquiry?.menu === 'Jain(Hall Rent Only)') {
      return 'Hall Rental';
    }
    return 'F&B Fullstack';
  });
  const [banquetMenuSpec, setBanquetMenuSpec] = useState<BanquetMenuSpecification>(() =>
    cloneBanquetMenuSpec(
      targetEnquiry?.banquetMenuSpec ||
        targetEnquiry?.fpDetails?.banquetMenuSpec ||
        targetEnquiry?.beoDetails?.banquetMenuSpec
    )
  );
  const isPublishedMenuHardLocked = Boolean(
    isPublishedLocked ||
      liveEnquiry?.banquetMenuSpec?.lockedAtPublish
  );
  const canAdminOverrideMenu = isAdminOverrideActor(currentUser);
  const [inclusions, setInclusions] = useState<string[]>(
    targetEnquiry?.inclusions || []
  );

  const [detailedInclusions, setDetailedInclusions] = useState<EnquiryInclusionItem[]>(() => {
    if (targetEnquiry?.detailedInclusions && targetEnquiry.detailedInclusions.length > 0) {
      return targetEnquiry.detailedInclusions;
    }
    if (targetEnquiry?.inclusions && targetEnquiry.inclusions.length > 0) {
      return targetEnquiry.inclusions.map(name => {
        const found = (inclusionsMaster || []).find(i => i.name === name);
        const isFoc = (targetEnquiry.focInclusions || []).includes(name) || found?.pricingType === 'Complimentary';
        return {
          id: found?.id || name,
          name,
          standardRate: found?.defaultRate || 0,
          isFOC: isFoc,
        };
      });
    }
    return [];
  });

  const totalFocSavings = useMemo(() => {
    return detailedInclusions
      .filter(item => item.isFOC && item.standardRate > 0)
      .reduce((sum, item) => sum + item.standardRate, 0);
  }, [detailedInclusions]);

  const [status, setStatus] = useState<PipelineStage>(
    targetEnquiry?.status || 'Portfolio Created'
  );
  const [postponedDate, setPostponedDate] = useState<string>(
    targetEnquiry?.postponedDate || addDaysToDate(todayStr, 30)
  );
  const [isPostponedIndefinitely, setIsPostponedIndefinitely] = useState<boolean>(
    targetEnquiry?.postponedDate === 'Indefinitely'
  );

  // Tariff & Concession Structure State (Published Tariff <-> Concession % <-> Negotiated Net Rate)
  const isHallRentalBilling = useMemo(() => {
    return isHallRentalBillingMode(rateBillingType);
  }, [rateBillingType]);

  const masterHallTariff = useMemo(() => {
    if (selectedVenue?.baseRental && selectedVenue.baseRental > 0) {
      return selectedVenue.baseRental;
    }
    const hallCat = (dropdownClassifications.menuCategories || []).find(
      c => c.isHallRentOnly && c.defaultHallRentOnly && c.defaultHallRentOnly > 0
    );
    return hallCat?.defaultHallRentOnly || 75000;
  }, [selectedVenue?.baseRental, dropdownClassifications.menuCategories]);

  const resolvePerPlateTariff = (menuName: string): number => {
    const matchedOpt = fnbMenuCategoryOptions.find(
      c => c.name.toLowerCase() === menuName.toLowerCase()
    );
    const matchedPkg = activeMenuPackages.find(
      p => p.menuCategory === menuName || p.name === menuName
    );
    return matchedPkg?.baseRatePerPlate ?? matchedOpt?.defaultRatePerPlate ?? 3500;
  };

  const initialPublishedRate = useMemo(() => {
    if (isHallRentalBillingMode(targetEnquiry?.rateBillingType)) {
      return masterHallTariff;
    }
    return resolvePerPlateTariff(targetEnquiry?.menu || 'Veg');
  }, []);

  const [publishedRate, setPublishedRate] = useState<number>(initialPublishedRate);

  const [specialOfferedRatePerPlate, setSpecialOfferedRatePerPlate] = useState<number>(() => {
    if (targetEnquiry?.quotedBaseRate !== undefined && typeof targetEnquiry.quotedBaseRate === 'number') {
      return targetEnquiry.quotedBaseRate;
    }
    return initialPublishedRate;
  });

  const [discountPercent, setDiscountPercent] = useState<number>(() => {
    if (targetEnquiry?.quotedBaseRate !== undefined && typeof targetEnquiry.quotedBaseRate === 'number') {
      return calculateConcessionPercent(initialPublishedRate, targetEnquiry.quotedBaseRate);
    }
    return 0;
  });

  const [quotedBaseRate, setQuotedBaseRate] = useState<number | ''>(() => {
    if (targetEnquiry?.quotedBaseRate !== undefined) return targetEnquiry.quotedBaseRate;
    return initialPublishedRate;
  });

  const [taxRatePercent, setTaxRatePercent] = useState<number>(() => {
    if (targetEnquiry?.taxRatePercent !== undefined) return targetEnquiry.taxRatePercent;
    return defaultTaxRate;
  });

  const [isAllInclusiveRate, setIsAllInclusiveRate] = useState<boolean>(() => {
    if (isHallRentalBillingMode(targetEnquiry?.rateBillingType)) return false;
    if (targetEnquiry?.isAllInclusiveRate !== undefined) return targetEnquiry.isAllInclusiveRate;
    return Boolean(billingTariffRules.isAllInclusiveDefault);
  });

  const [allInclusiveRate, setAllInclusiveRate] = useState<number | ''>(() => {
    if (isHallRentalBillingMode(targetEnquiry?.rateBillingType)) return '';
    if (targetEnquiry?.allInclusiveRate !== undefined) return targetEnquiry.allInclusiveRate;
    return '';
  });

  const [isAdvanceModalOpen, setIsAdvanceModalOpen] = useState<boolean>(false);
  const [advanceModalEnquiry, setAdvanceModalEnquiry] = useState<Enquiry | null>(targetEnquiry || null);
  const [isLifecycleMenuOpen, setIsLifecycleMenuOpen] = useState<boolean>(false);
  const lifecycleMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isLifecycleMenuOpen) return;
    const handleOutside = (event: PointerEvent) => {
      if (lifecycleMenuRef.current && !lifecycleMenuRef.current.contains(event.target as Node)) {
        setIsLifecycleMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsLifecycleMenuOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isLifecycleMenuOpen]);

  // Single reactive source of truth for Guaranteed Pax
  const effectiveGPax = Math.max(0, Number(gPax) || 0);

  const handleDiscountPercentChange = (pct: number) => {
    const cleanPct = Math.max(0, Math.min(100, pct));
    setDiscountPercent(cleanPct);
    const newRate = calculateNegotiatedRateFromConcession(publishedRate, cleanPct);
    setSpecialOfferedRatePerPlate(newRate);
    setQuotedBaseRate(newRate);
    if (isAllInclusiveRate) {
      setAllInclusiveRate(Math.round(newRate * (1 + taxRatePercent / 100)));
    }
  };

  const handleSpecialRateChange = (targetRate: number) => {
    const cleanRate = Math.max(0, targetRate);
    setSpecialOfferedRatePerPlate(cleanRate);
    setQuotedBaseRate(cleanRate);
    if (isAllInclusiveRate) {
      setAllInclusiveRate(Math.round(cleanRate * (1 + taxRatePercent / 100)));
    }
    setDiscountPercent(calculateConcessionPercent(publishedRate, cleanRate));
  };

  const handleAllInclusiveRateChange = (valStr: string) => {
    if (valStr === '') {
      setAllInclusiveRate('');
      setQuotedBaseRate(0);
      setSpecialOfferedRatePerPlate(0);
      if (publishedRate > 0) setDiscountPercent(100);
      return;
    }
    const val = Math.max(0, parseFloat(valStr) || 0);
    setAllInclusiveRate(val);
    const { baseRate } = calculateFromInclusiveRate(val, taxRatePercent);
    setQuotedBaseRate(baseRate);
    setSpecialOfferedRatePerPlate(baseRate);
    if (publishedRate > 0) {
      const calcPct = ((publishedRate - baseRate) / publishedRate) * 100;
      setDiscountPercent(Math.max(0, Number(calcPct.toFixed(2))));
    }
  };

  const handleTaxRateChange = (newTaxRate: number) => {
    setTaxRatePercent(newTaxRate);
    if (isAllInclusiveRate && typeof allInclusiveRate === 'number' && allInclusiveRate > 0) {
      const { baseRate } = calculateFromInclusiveRate(allInclusiveRate, newTaxRate);
      setQuotedBaseRate(baseRate);
      setSpecialOfferedRatePerPlate(baseRate);
      if (publishedRate > 0) {
        const calcPct = ((publishedRate - baseRate) / publishedRate) * 100;
        setDiscountPercent(Math.max(0, Number(calcPct.toFixed(2))));
      }
    }
  };

  const handleToggleAllInclusive = (checked: boolean) => {
    setIsAllInclusiveRate(checked);
    if (checked) {
      const currentBase = typeof quotedBaseRate === 'number' && quotedBaseRate > 0 ? quotedBaseRate : specialOfferedRatePerPlate;
      if (currentBase > 0) {
        setAllInclusiveRate(Math.round(currentBase * (1 + taxRatePercent / 100)));
      }
    }
  };

  const defaultHallRentFallback = useMemo(() => {
    const hallCat = (dropdownClassifications.menuCategories || []).find(
      (c) => c.isHallRentOnly && c.defaultHallRentOnly && c.defaultHallRentOnly > 0
    );
    return hallCat?.defaultHallRentOnly || 75000;
  }, [dropdownClassifications.menuCategories]);

  // Hall #1 canonical representation — stays bidirectionally synced with Tab 1 ("Client & Venue")
  const primaryHallSpec = useMemo<BookedHallSpec>(
    () => ({
      id: 'hall-spec-primary',
      hallId: selectedVenue?.id || hallId,
      hallName: selectedVenue?.name || targetEnquiry?.hallName || 'Banquet Hall',
      eventDate,
      session,
      seatingArrangement,
      gPax: effectiveGPax,
      rateBillingType: normalizeRateBillingType(rateBillingType),
      menu: isHallRentalBilling ? 'Hall Rental' : menu,
      publishedRate,
      discountPercent,
      quotedBaseRate:
        typeof quotedBaseRate === 'number' ? quotedBaseRate : specialOfferedRatePerPlate,
      taxRatePercent,
      isAllInclusiveRate: isHallRentalBilling ? false : isAllInclusiveRate,
      allInclusiveRate: isHallRentalBilling ? '' : allInclusiveRate,
      banquetMenuSpec: isHallRentalBilling ? undefined : banquetMenuSpec,
      additionalSessions,
      secondaryHalls,
      inclusions,
      detailedInclusions,
    }),
    [
      selectedVenue?.id,
      selectedVenue?.name,
      hallId,
      targetEnquiry?.hallName,
      eventDate,
      session,
      seatingArrangement,
      effectiveGPax,
      rateBillingType,
      isHallRentalBilling,
      menu,
      publishedRate,
      discountPercent,
      quotedBaseRate,
      specialOfferedRatePerPlate,
      taxRatePercent,
      isAllInclusiveRate,
      allInclusiveRate,
      banquetMenuSpec,
      additionalSessions,
      secondaryHalls,
      inclusions,
      detailedInclusions,
    ]
  );

  const allHallBookings = useMemo<BookedHallSpec[]>(
    () => [primaryHallSpec, ...extraHallBookings],
    [primaryHallSpec, extraHallBookings]
  );

  const totalCombinedPax = useMemo(
    () =>
      effectiveGPax +
      extraHallBookings.reduce((sum, h) => sum + Math.max(0, Number(h.gPax) || 0), 0),
    [effectiveGPax, extraHallBookings]
  );

  const handleUpdateHall1 = (updater: (prev: BookedHallSpec) => BookedHallSpec) => {
    const next = updater(primaryHallSpec);
    if (next.hallId !== primaryHallSpec.hallId) setHallId(next.hallId);
    if (next.eventDate !== primaryHallSpec.eventDate) setEventDate(next.eventDate);
    if (next.session !== primaryHallSpec.session) setSession(next.session);
    if (next.seatingArrangement !== primaryHallSpec.seatingArrangement) {
      setSeatingArrangement(next.seatingArrangement);
    }
    if (next.gPax !== primaryHallSpec.gPax) {
      setGPaxInput(next.gPax > 0 ? String(next.gPax) : '');
      setGPaxBlurredOrSaved(false);
    }
    if (next.rateBillingType !== primaryHallSpec.rateBillingType) {
      setRateBillingType(normalizeRateBillingType(next.rateBillingType));
    }
    if (next.menu !== primaryHallSpec.menu && next.menu !== 'Hall Rental') {
      setMenu(next.menu);
    }
    if (next.publishedRate !== primaryHallSpec.publishedRate) {
      setPublishedRate(next.publishedRate);
    }
    if (next.discountPercent !== primaryHallSpec.discountPercent) {
      setDiscountPercent(next.discountPercent);
    }
    if (next.quotedBaseRate !== primaryHallSpec.quotedBaseRate) {
      setSpecialOfferedRatePerPlate(next.quotedBaseRate);
      setQuotedBaseRate(next.quotedBaseRate);
    }
    if (next.taxRatePercent !== primaryHallSpec.taxRatePercent) {
      setTaxRatePercent(next.taxRatePercent);
    }
    if (Boolean(next.isAllInclusiveRate) !== Boolean(primaryHallSpec.isAllInclusiveRate)) {
      setIsAllInclusiveRate(Boolean(next.isAllInclusiveRate));
    }
    if ((next.allInclusiveRate ?? '') !== (primaryHallSpec.allInclusiveRate ?? '')) {
      setAllInclusiveRate(next.allInclusiveRate ?? '');
    }
    if (next.banquetMenuSpec !== primaryHallSpec.banquetMenuSpec) {
      setBanquetMenuSpec(next.banquetMenuSpec || cloneBanquetMenuSpec());
    }
    if (next.additionalSessions !== primaryHallSpec.additionalSessions) {
      setAdditionalSessions(next.additionalSessions || []);
    }
    if (next.secondaryHalls !== primaryHallSpec.secondaryHalls) {
      setSecondaryHalls(next.secondaryHalls || []);
    }
    if (next.inclusions !== primaryHallSpec.inclusions) {
      setInclusions(next.inclusions || []);
    }
    if (next.detailedInclusions !== primaryHallSpec.detailedInclusions) {
      setDetailedInclusions(next.detailedInclusions || []);
    }
    setValidationError('');
  };

  const handleUpdateExtraHall = (
    hallSpecId: string,
    updater: (prev: BookedHallSpec) => BookedHallSpec
  ) => {
    setExtraHallBookings((prev) =>
      prev.map((h) => (h.id === hallSpecId ? updater(h) : h))
    );
    setValidationError('');
  };

  const pickNextAvailableVenue = () => {
    const usedIds = new Set(allHallBookings.map((h) => h.hallId));
    return activeVenues.find((v) => !usedIds.has(v.id)) || activeVenues[0];
  };

  const handleAddHallIndividually = () => {
    if (isFieldEditLocked || isPastEvent) return;
    const nextVenue = pickNextAvailableVenue();
    const defaultPerPlate = fnbMenuCategoryOptions[0]?.defaultRatePerPlate ?? 3500;
    const newHall = createFreshHallSpec({
      hallId: nextVenue?.id || hallId,
      hallName: nextVenue?.name || selectedVenue?.name || 'Banquet Hall',
      eventDate: eventDate || todayStr,
      session: session || defaultSessionSlot,
      seatingArrangement: seatingArrangement || activeSeatingStyles[0] || 'Theatre',
      gPax: nextVenue?.defaultMg || effectiveGPax || 100,
      taxRatePercent: defaultTaxRate,
      publishedRate: defaultPerPlate,
    });
    setExtraHallBookings((prev) => [...prev, newHall]);
    setExpandedHallCardIds((prev) => ({ ...prev, [newHall.id]: true }));
    setShowAddHallChooser(false);
  };

  const handleAddHallWithCopiedPricing = (sourceHall: BookedHallSpec) => {
    if (isFieldEditLocked || isPastEvent) return;
    const nextVenue = pickNextAvailableVenue();
    const newHall = createHallSpecWithCopiedPricing(sourceHall, {
      hallId: nextVenue?.id || hallId,
      hallName: nextVenue?.name || selectedVenue?.name || 'Banquet Hall',
      eventDate: eventDate || todayStr,
      session: session || defaultSessionSlot,
      seatingArrangement: seatingArrangement || activeSeatingStyles[0] || 'Theatre',
      gPax: nextVenue?.defaultMg || sourceHall.gPax || 100,
    });
    setExtraHallBookings((prev) => [...prev, newHall]);
    setExpandedHallCardIds((prev) => ({ ...prev, [newHall.id]: true }));
    setShowAddHallChooser(false);
  };

  const handleApplyPricingToExistingHall = (
    sourceHall: BookedHallSpec,
    targetHallSpecId: string
  ) => {
    if (isFieldEditLocked || isPastEvent) return;
    if (targetHallSpecId === primaryHallSpec.id) {
      handleUpdateHall1((prev) => applyCopiedPricingToHallSpec(prev, sourceHall));
      return;
    }
    handleUpdateExtraHall(targetHallSpecId, (prev) =>
      applyCopiedPricingToHallSpec(prev, sourceHall)
    );
  };

  const handleRemoveExtraHall = (hallSpecId: string) => {
    if (isFieldEditLocked || isPastEvent) return;
    setExtraHallBookings((prev) => prev.filter((h) => h.id !== hallSpecId));
    setExpandedHallCardIds((prev) => {
      const next = { ...prev };
      delete next[hallSpecId];
      return next;
    });
    if (copySourceHallId === hallSpecId) {
      setCopySourceHallId('hall-spec-primary');
    }
  };

  // Exact unified calculation via pure single-source-of-truth ledger engine (includes Additional Meal Sessions, Package Services, Stacked Halls & discounts — zero duplication)
  const ledgerComputation = useMemo(() => {
    return calculateBookingLedger({
      guaranteedPax: effectiveGPax,
      publishedTariff: publishedRate,
      negotiatedNetRate: specialOfferedRatePerPlate,
      isHallRentalBilling,
      taxRatePercent,
      secondaryHalls,
      additionalSessions,
      defaultTaxRate,
      detailedInclusions,
      inclusions,
      inclusionsMaster,
      extraHallBookings,
    });
  }, [
    effectiveGPax,
    publishedRate,
    specialOfferedRatePerPlate,
    isHallRentalBilling,
    taxRatePercent,
    secondaryHalls,
    additionalSessions,
    defaultTaxRate,
    detailedInclusions,
    inclusions,
    inclusionsMaster,
    extraHallBookings,
  ]);

  const {
    baseRateNumeric,
    baseSubtotal,
    additionalHallsSubtotal,
    additionalSessionsSubtotal,
    additionalSessionsDiscountTotal,
    additionalSessionsTax,
    resolvedAdditionalSessions,
    inclusionsSubtotal,
    inclusionsDiscountTotal,
    resolvedInclusions,
    primaryTaxAmount,
    additionalHallsTax,
    extraHallsPreTaxSubtotal,
    extraHallsFocSavings,
    extraHallLedgers,
    totalApplicableGst,
    computedFinalBillValue,
    discountAmount,
  } = ledgerComputation;

  const combinedFocSavings = totalFocSavings + extraHallsFocSavings;

  // On-demand Additional Meal Session handlers
  const handleAddAdditionalSession = (templateId?: string) => {
    if (isFieldEditLocked || isPastEvent) return;
    const tpl =
      activeMealSessionTemplates.find((t) => t.id === templateId) ||
      activeMealSessionTemplates[0];
    const defaultHall = selectedVenue || activeVenues[0];
    const newId = `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const loadedMenu = tpl?.defaultPresetId
      ? loadMasterMenuPreset(tpl.defaultPresetId, menuPackages.filter((p) => p.status === 'Active')) ||
        cloneBanquetMenuSpec()
      : cloneBanquetMenuSpec();
    const published = tpl?.defaultRatePerPlate ?? 350;
    const newSession: AdditionalMealSession = {
      id: newId,
      templateId: tpl?.id,
      sessionName: tpl?.name || `Meal Session #${additionalSessions.length + 2}`,
      eventDate: eventDate || todayStr,
      startTime: tpl?.defaultStartTime || '10:30',
      endTime: tpl?.defaultEndTime || '11:30',
      hallId: defaultHall?.id || hallId,
      hallName: defaultHall?.name || selectedVenue?.name || 'Banquet Hall',
      paxCount: effectiveGPax > 0 ? effectiveGPax : 50,
      menuCategory: tpl?.defaultMenuCategory || 'Veg Only',
      billingMode: tpl?.defaultBillingMode || 'Per Plate',
      publishedRate: published,
      discountPercent: 0,
      negotiatedRate: published,
      taxRatePercent: tpl?.defaultTaxRatePercent ?? taxRatePercent,
      menuSpec: loadedMenu,
      serviceNotes: tpl?.description || '',
    };
    setAdditionalSessions((prev) => [...prev, newSession]);
    setExpandedSessionCardIds((prev) => ({ ...prev, [newId]: true }));
  };

  const handleUpdateAdditionalSession = (
    id: string,
    updater: (prev: AdditionalMealSession) => AdditionalMealSession
  ) => {
    setAdditionalSessions((prev) => prev.map((s) => (s.id === id ? updater(s) : s)));
  };

  const handleApplySessionTemplate = (id: string, templateId: string) => {
    const tpl = activeMealSessionTemplates.find((t) => t.id === templateId);
    if (!tpl) {
      handleUpdateAdditionalSession(id, (s) => ({ ...s, templateId: undefined }));
      return;
    }
    const loadedMenu = tpl.defaultPresetId
      ? loadMasterMenuPreset(tpl.defaultPresetId, menuPackages.filter((p) => p.status === 'Active')) ||
        cloneBanquetMenuSpec()
      : cloneBanquetMenuSpec();
    handleUpdateAdditionalSession(id, (s) => {
      const nextPub = tpl.defaultRatePerPlate;
      const nextNet = calculateNegotiatedRateFromConcession(nextPub, s.discountPercent || 0);
      return {
        ...s,
        templateId: tpl.id,
        sessionName: tpl.name,
        startTime: tpl.defaultStartTime,
        endTime: tpl.defaultEndTime,
        menuCategory: tpl.defaultMenuCategory,
        billingMode: tpl.defaultBillingMode,
        publishedRate: nextPub,
        negotiatedRate: nextNet,
        taxRatePercent: tpl.defaultTaxRatePercent,
        menuSpec: loadedMenu,
        serviceNotes: tpl.description || s.serviceNotes,
      };
    });
  };

  const handleRemoveAdditionalSession = (id: string) => {
    setAdditionalSessions((prev) => prev.filter((s) => s.id !== id));
    setExpandedSessionCardIds((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    setExpandedSessionMenuIds((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  };

  const [rateItems] = useState<RateItem[]>(targetEnquiry?.rateItems || []);
  const [, setFinalBillValue] = useState<number>(
    targetEnquiry?.finalBillValue || computedFinalBillValue
  );

  useEffect(() => {
    setFinalBillValue(computedFinalBillValue);
  }, [computedFinalBillValue]);

  const handleMenuChange = (newMenu: MenuCategory) => {
    setMenu(newMenu);
    const rate = resolvePerPlateTariff(newMenu);
    setPublishedRate(rate);
    setDiscountPercent(0);
    if (isAllInclusiveRate) {
      handleAllInclusiveRateChange(String(Math.round(rate * (1 + taxRatePercent / 100))));
    } else {
      setQuotedBaseRate(rate);
      setSpecialOfferedRatePerPlate(rate);
    }
  };

  const handleRateBillingTypeChange = (nextType: RateBillingType) => {
    const normalized = normalizeRateBillingType(nextType);
    setRateBillingType(normalized);
    if (normalized === 'Hall Rental') {
      // Hide food, per-plate, and Tax-Inclusive mode; bind Published Hall Tariff from Master Settings
      setIsAllInclusiveRate(false);
      setAllInclusiveRate('');
      setPublishedRate(masterHallTariff);
      setDiscountPercent(0);
      setSpecialOfferedRatePerPlate(masterHallTariff);
      setQuotedBaseRate(masterHallTariff);
    } else {
      // Switch to F&B Fullstack per-plate mode
      const plateRate = resolvePerPlateTariff(menu || 'Veg');
      setPublishedRate(plateRate);
      setDiscountPercent(0);
      setSpecialOfferedRatePerPlate(plateRate);
      setQuotedBaseRate(plateRate);
      if (isAllInclusiveRate) {
        setAllInclusiveRate(Math.round(plateRate * (1 + taxRatePercent / 100)));
      }
    }
  };

  // Sync Published Hall Tariff live when switching Primary Hall in Hall Rental mode
  const prevHallIdRef = useRef<string>(hallId);
  useEffect(() => {
    if (prevHallIdRef.current !== hallId) {
      prevHallIdRef.current = hallId;
      if (isHallRentalBilling) {
        setPublishedRate(masterHallTariff);
        const nextNet = calculateNegotiatedRateFromConcession(masterHallTariff, discountPercent);
        setSpecialOfferedRatePerPlate(nextNet);
        setQuotedBaseRate(nextNet);
      }
    }
  }, [hallId, isHallRentalBilling, masterHallTariff, discountPercent]);

  const [remarks, setRemarks] = useState(targetEnquiry?.remarks || '');
  const [noFollowUpRequired, setNoFollowUpRequired] = useState<boolean>(
    targetEnquiry?.noFollowUpRequired || false
  );

  const [followUpList, setFollowUpList] = useState<FollowUpItem[]>(() =>
    hydrateChronologicalFollowUps(targetEnquiry)
  );

  const [activeNextFollowUpDate, setActiveNextFollowUpDate] = useState<string>(() => {
    if (targetEnquiry) {
      return getActiveNextFollowUpDate(targetEnquiry);
    }
    const defaultNext = addDaysToDate(todayStr, followUpIntervalDays);
    return defaultNext > eventDate ? eventDate : defaultNext;
  });

  const [newFollowUpChannel, setNewFollowUpChannel] = useState<FollowUpChannel>('Phone Call');
  const [newFollowUpResponse, setNewFollowUpResponse] = useState<string>(FOLLOW_UP_CLIENT_RESPONSES[0]);
  const [newFollowUpRemark, setNewFollowUpRemark] = useState<string>('');
  const [newFollowUpNextDate, setNewFollowUpNextDate] = useState<string>(() => {
    const suggested = addDaysToDate(todayStr, followUpIntervalDays);
    return eventDate >= todayStr && suggested > eventDate ? eventDate : suggested;
  });
  const [newFollowUpCloseCycle, setNewFollowUpCloseCycle] = useState<boolean>(false);
  const [followUpComposerError, setFollowUpComposerError] = useState<string>('');
  const [followUpSuccessNotice, setFollowUpSuccessNotice] = useState<string>('');

  const followUpDueState = useMemo(
    () => getFollowUpDueState(activeNextFollowUpDate, todayStr, noFollowUpRequired),
    [activeNextFollowUpDate, todayStr, noFollowUpRequired]
  );

  const canLogFollowUpEntry = Boolean(
    !isStrictViewOnly &&
      !isCommenter &&
      !isCollaborator &&
      !isFrozen &&
      !isPastEvent &&
      canEditActiveUnit &&
      liveEnquiry?.finalStatus !== 'Closed'
  );

  const handleToggleNoFollowUpRequired = (checked: boolean) => {
    setNoFollowUpRequired(checked);
    setFollowUpComposerError('');
    setFollowUpSuccessNotice('');
    let nextDateToUse = activeNextFollowUpDate;
    if (!checked && !nextDateToUse) {
      const suggested = addDaysToDate(todayStr, followUpIntervalDays);
      nextDateToUse = eventDate >= todayStr && suggested > eventDate ? eventDate : suggested;
      setActiveNextFollowUpDate(nextDateToUse);
    }
    if (liveEnquiry && canLogFollowUpEntry) {
      const syncPayload = buildFollowUpSyncPayload(followUpList, checked, checked ? '' : nextDateToUse);
      updateEnquiry({ ...liveEnquiry, ...syncPayload });
      setFollowUpSuccessNotice(
        checked
          ? 'Follow-up cycle closed for this booking.'
          : `Follow-up reminders re-enabled (Next due: ${nextDateToUse || 'Not set'}).`
      );
    }
  };

  const handleLogNextFollowUp = () => {
    setFollowUpComposerError('');
    setFollowUpSuccessNotice('');

    const result = appendImmutableFollowUpEntry(
      followUpList,
      {
        remark: newFollowUpRemark,
        channel: newFollowUpChannel,
        clientResponse: newFollowUpResponse,
        nextFollowUpDate: newFollowUpCloseCycle ? '' : newFollowUpNextDate,
        noFurtherFollowUp: newFollowUpCloseCycle,
      },
      currentUser
    );

    if ('error' in result) {
      setFollowUpComposerError(result.error);
      return;
    }

    const updatedNoFollowUp = newFollowUpCloseCycle;
    setFollowUpList(result.nextList);
    setActiveNextFollowUpDate(result.nextFollowUpDate);
    setNoFollowUpRequired(updatedNoFollowUp);
    setNewFollowUpRemark('');
    setNewFollowUpCloseCycle(false);
    const nextSuggested = addDaysToDate(
      result.nextFollowUpDate || todayStr,
      followUpIntervalDays
    );
    setNewFollowUpNextDate(
      eventDate >= todayStr && nextSuggested > eventDate ? eventDate : nextSuggested
    );

    if (liveEnquiry) {
      const syncPayload = buildFollowUpSyncPayload(
        result.nextList,
        updatedNoFollowUp,
        result.nextFollowUpDate
      );
      const merged: Enquiry = {
        ...liveEnquiry,
        ...syncPayload,
        remarks: liveEnquiry.remarks?.trim() ? liveEnquiry.remarks : result.entry.remark,
      };
      updateEnquiry(merged);
      setFollowUpSuccessNotice(
        updatedNoFollowUp
          ? `Follow-Up #${result.entry.index} logged and locked. Follow-up cycle closed.`
          : `Follow-Up #${result.entry.index} logged and locked. Next follow-up scheduled for ${formatDisplayDate(result.nextFollowUpDate)}.`
      );
    } else {
      setFollowUpSuccessNotice(
        `Follow-Up #${result.entry.index} staged in chronological log.`
      );
    }
  };

  const isFunctionConfirmedOrCompleted =
    status === 'Confirmed' ||
    status === 'Advance Paid (EXCLUSIVE LOCK)' ||
    status === 'Balance Paid' ||
    status === 'Function Completed' ||
    status === 'Function Completed and Gift Sent';

  const [secondarySelectHallId, setSecondarySelectHallId] = useState('');
  const [secondaryPurpose, setSecondaryPurpose] = useState<SecondaryHallBooking['purpose']>(
    activeSecondaryPurposeOptions[0]?.label || 'Bridal Suite / Green Room'
  );
  const [secondaryChargeMode, setSecondaryChargeMode] = useState<'Hall Rent Only' | 'Complimentary'>(
    activeSecondaryPurposeOptions[0]?.defaultChargeBasis || 'Hall Rent Only'
  );
  const [secondaryRate, setSecondaryRate] = useState<string>('');

  const [btcAuthorized, setBtcAuthorized] = useState<boolean>(Boolean(targetEnquiry?.btcAuthorized));
  const [btcAuthorizedBy, setBtcAuthorizedBy] = useState<string>(targetEnquiry?.btcAuthorizedBy || '');
  const [btcAuthorizedAt, setBtcAuthorizedAt] = useState<string>(targetEnquiry?.btcAuthorizedAt || '');
  const [btcAuthorizationNotes, setBtcAuthorizationNotes] = useState<string>(targetEnquiry?.btcAuthorizationNotes || '');
  const [showBtcAuthModal, setShowBtcAuthModal] = useState<boolean>(false);
  const [btcReasonInput, setBtcReasonInput] = useState<string>('');
  const [btcAuthError, setBtcAuthError] = useState<string | null>(null);

  const [editingCorporateClientId, setEditingCorporateClientId] = useState<string | null>(null);
  const [quotationSendModalEnquiry, setQuotationSendModalEnquiry] = useState<Enquiry | null>(null);
  const [validationError, setValidationError] = useState('');
  const [isAcquiringSlotLock, setIsAcquiringSlotLock] = useState(false);

  const handleSeatingChange = (newLayout: SeatingArrangement) => {
    setSeatingArrangement(newLayout);
    if (!liveEnquiry) {
      const config = selectedVenue?.layouts[newLayout as keyof typeof selectedVenue.layouts];
      const newMG = config?.mg || selectedVenue?.defaultMg || 100;
      setGPaxInput(String(newMG));
      setGPaxBlurredOrSaved(false);
    }
  };

  // Keep Additional Halls aligned to Primary Hall timing window and GST slab
  useEffect(() => {
    setSecondaryHalls(prev => {
      if (prev.length === 0) return prev;
      let changed = false;
      const next = prev.map(sh => {
        const nextSession = sh.timingType !== 'custom' ? session : sh.session;
        const nextTax = taxRatePercent;
        if (sh.session !== nextSession || sh.taxRatePercent !== nextTax) {
          changed = true;
          return { ...sh, session: nextSession, taxRatePercent: nextTax };
        }
        return sh;
      });
      return changed ? next : prev;
    });
  }, [session, taxRatePercent]);

  const effectiveCandidateStatus = liveEnquiry?.status || status || 'Portfolio Created';

  const conflictInfo = useMemo(() => {
    return checkConflicts(hallId, eventDate, session, liveEnquiry?.id, {
      secondaryHalls,
      additionalSessions,
      hallBookings: allHallBookings,
      status: effectiveCandidateStatus,
      finalStatus: liveEnquiry?.finalStatus,
      isFpPublished: liveEnquiry?.isFpPublished,
      fpReleased: liveEnquiry?.fpReleased,
    });
  }, [
    checkConflicts,
    hallId,
    eventDate,
    session,
    liveEnquiry,
    secondaryHalls,
    additionalSessions,
    allHallBookings,
    effectiveCandidateStatus,
  ]);

  const intraConflicts = useMemo(
    () => evaluateIntraEnquiryHallConflicts(allHallBookings, venues),
    [allHallBookings, venues]
  );

  const hasAnyHardConflict = Boolean(
    conflictInfo.hasHardConflict || intraConflicts.length > 0
  );

  // Free-typing Guaranteed Pax handler — zero keystroke blocking
  const handleGPaxInputChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    setGPaxInput(cleaned);
    setGPaxBlurredOrSaved(false);
  };

  const handleGPaxBlur = () => {
    setGPaxBlurredOrSaved(true);
  };

  const handleExpPaxInputChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    setExpPaxInput(cleaned);
  };

  const toggleInclusion = (
    name: string,
    defaultRate: number = 0,
    isComp: boolean = false,
    masterMeta?: Partial<EnquiryInclusionItem>
  ) => {
    if (inclusions.includes(name)) {
      setInclusions(prev => prev.filter(i => i !== name));
      setDetailedInclusions(prev => prev.filter(i => i.name !== name));
    } else {
      setInclusions(prev => [...prev, name]);
      setDetailedInclusions(prev => [
        ...prev,
        {
          id: masterMeta?.id || name,
          name,
          standardRate: defaultRate,
          isFOC: isComp,
          pricingType: isComp ? 'Complimentary' : 'Chargeable',
          quantity: 1,
          discountPercent: 0,
          discountAmount: 0,
          netAmount: isComp ? 0 : defaultRate,
          taxRatePercent: masterMeta?.taxRatePercent,
          sacCode: masterMeta?.sacCode,
          allowDiscount: masterMeta?.allowDiscount,
          maxDiscountPercent: masterMeta?.maxDiscountPercent,
        },
      ]);
    }
    setValidationError('');
  };

  const toggleFOC = (name: string, defaultRate: number = 0) => {
    const master = (inclusionsMaster || []).find(i => i.name === name);
    setDetailedInclusions(prev => {
      const exists = prev.find(i => i.name === name);
      if (exists) {
        const nextFoc = !exists.isFOC;
        const resolvedRate = exists.standardRate > 0 ? exists.standardRate : (defaultRate || master?.defaultRate || 0);
        return prev.map(i =>
          i.name === name
            ? {
                ...i,
                standardRate: resolvedRate,
                isFOC: nextFoc,
                pricingType: nextFoc ? 'Complimentary' : 'Chargeable',
                discountPercent: nextFoc ? 0 : (i.discountPercent || 0),
                discountAmount: nextFoc ? 0 : (i.discountAmount || 0),
                allowDiscount: i.allowDiscount !== undefined ? i.allowDiscount : master?.allowDiscount,
                maxDiscountPercent: i.maxDiscountPercent !== undefined ? i.maxDiscountPercent : master?.maxDiscountPercent,
                taxRatePercent: i.taxRatePercent !== undefined ? i.taxRatePercent : master?.taxRatePercent,
                sacCode: i.sacCode || master?.sacCode,
              }
            : i
        );
      }
      return [
        ...prev,
        {
          id: master?.id || name,
          name,
          standardRate: defaultRate || master?.defaultRate || 0,
          isFOC: false,
          pricingType: 'Chargeable',
          quantity: 1,
          discountPercent: 0,
          discountAmount: 0,
          allowDiscount: master?.allowDiscount,
          maxDiscountPercent: master?.maxDiscountPercent,
          taxRatePercent: master?.taxRatePercent,
          sacCode: master?.sacCode,
        },
      ];
    });
  };

  const updateInclusionServiceField = (
    name: string,
    patch: Partial<EnquiryInclusionItem> & { discountMode?: 'percent' | 'amount' }
  ) => {
    const master = (inclusionsMaster || []).find(i => i.name === name);
    const { discountMode, ...cleanPatch } = patch;
    setDetailedInclusions(prev =>
      prev.map(item => {
        if (item.name !== name) return item;
        const merged: EnquiryInclusionItem = { ...item, ...cleanPatch };
        const rate = Math.max(0, Number(merged.standardRate) || 0);
        const qty = Math.max(1, Math.round(Number(merged.quantity ?? 1) || 1));
        const gross = Math.round(rate * qty);
        const allowDisc =
          merged.allowDiscount !== undefined
            ? merged.allowDiscount
            : master?.allowDiscount !== undefined
            ? master.allowDiscount
            : true;
        const maxPct =
          merged.maxDiscountPercent !== undefined
            ? Math.max(0, Math.min(100, Number(merged.maxDiscountPercent)))
            : master?.maxDiscountPercent !== undefined
            ? Math.max(0, Math.min(100, Number(master.maxDiscountPercent)))
            : 100;

        let pct = 0;
        let discAmt = 0;

        if (!merged.isFOC && allowDisc && maxPct > 0 && gross > 0) {
          if (discountMode === 'amount') {
            const maxDiscAmt = Math.round(gross * (maxPct / 100));
            discAmt = Math.max(0, Math.min(maxDiscAmt, Math.round(Number(merged.discountAmount) || 0)));
            pct = Number(((discAmt / gross) * 100).toFixed(2));
          } else {
            pct = Math.max(0, Math.min(maxPct, Number(merged.discountPercent) || 0));
            discAmt = Math.min(gross, Math.round(gross * (pct / 100)));
          }
        }

        return {
          ...merged,
          standardRate: rate,
          quantity: qty,
          allowDiscount: allowDisc,
          maxDiscountPercent: maxPct,
          taxRatePercent: merged.taxRatePercent ?? master?.taxRatePercent,
          sacCode: merged.sacCode || master?.sacCode,
          discountPercent: pct,
          discountAmount: discAmt,
          netAmount: merged.isFOC ? 0 : Math.max(0, gross - discAmt),
        };
      })
    );
  };

  const validateSessionTiming = (sessionStr: string, dateStr: string): { valid: boolean; error?: string } => {
    if (dateStr !== todayStr) return { valid: true };

    const startPart = sessionStr.split('-')[0]?.trim();
    if (!startPart || !startPart.includes(':')) return { valid: true };

    const [hours, mins] = startPart.split(':').map(Number);
    if (isNaN(hours) || isNaN(mins)) return { valid: true };

    const now = new Date();
    const sessionStart = new Date();
    sessionStart.setHours(hours, mins, 0, 0);

    const diffMinutes = (sessionStart.getTime() - now.getTime()) / (1000 * 60);
    if (diffMinutes < sameDayLeadMinutes) {
      const currentClock = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
      return {
        valid: false,
        error: `Same-day walk-in rule: Session start time (${startPart}) must be at least ${sameDayLeadMinutes} minutes in advance of the current clock (${currentClock}). Please adjust hours or select an upcoming session.`,
      };
    }
    return { valid: true };
  };

  const primaryLifecycleAction = useMemo(
    () => getPrimaryLifecycleAction(liveEnquiry, currentUser),
    [liveEnquiry, currentUser]
  );

  const completedReprintState = useMemo(
    () => getCompletedReprintItems(liveEnquiry, currentUser),
    [liveEnquiry, currentUser]
  );
  const completedReprintItems = completedReprintState.items;

  const effectiveBrochure = useMemo(
    () => resolveEffectiveBrochureSections(venueBrochureMaster, selectedVenue?.id),
    [venueBrochureMaster, selectedVenue?.id]
  );

  const mgValidation = useMemo(
    () => validateVenueMgOverride(effectiveGPax, layoutMG, mgOverrideReason),
    [effectiveGPax, layoutMG, mgOverrideReason]
  );

  const liveDraftEnquiryForProforma = useMemo<Enquiry | null>(() => {
    if (!liveEnquiry) return null;
    const isHallRentalMode = isHallRentalBillingMode(rateBillingType);
    const currentNetRate = Number(quotedBaseRate || 0);
    return {
      ...liveEnquiry,
      hallId: selectedVenue?.id || liveEnquiry.hallId,
      hallName: selectedVenue?.name || liveEnquiry.hallName,
      eventDate,
      session,
      gPax: effectiveGPax,
      menu: isHallRentalMode ? 'Hall Rental' : menu,
      rateBillingType: normalizeRateBillingType(rateBillingType),
      quotedBaseRate: currentNetRate,
      hallRent: isHallRentalMode ? baseSubtotal : undefined,
      taxRatePercent,
      secondaryHalls: secondaryHalls.length > 0 ? secondaryHalls : undefined,
      additionalSessions: additionalSessions.length > 0 ? additionalSessions : undefined,
      hallBookings: allHallBookings.length > 1 ? allHallBookings : undefined,
      detailedInclusions,
      inclusions,
    };
  }, [
    liveEnquiry,
    rateBillingType,
    quotedBaseRate,
    selectedVenue?.id,
    selectedVenue?.name,
    eventDate,
    session,
    effectiveGPax,
    menu,
    baseSubtotal,
    taxRatePercent,
    secondaryHalls,
    additionalSessions,
    allHallBookings,
    detailedInclusions,
    inclusions,
  ]);

  const proformaActionState = useMemo(
    () => resolveProformaActionState(liveDraftEnquiryForProforma, inclusionsMaster),
    [liveDraftEnquiryForProforma, inclusionsMaster]
  );

  const stage1SharePayload = useMemo(() => {
    if (!liveEnquiry) return null;
    return buildVenueShowcaseShareText({
      enquiry: liveEnquiry,
      activeUnit,
      brochure: effectiveBrochure,
      includeBallpark:
        liveEnquiry.showcaseOptions?.includeIndicativeBallpark ??
        effectiveBrochure.defaultIncludeIndicativeBallpark,
      estimatedTotal: computedFinalBillValue,
      siteVisitScheduledAt: liveEnquiry.showcaseOptions?.siteVisitScheduledAt,
      siteVisitDate: liveEnquiry.showcaseOptions?.siteVisitDate,
      siteVisitTime: liveEnquiry.showcaseOptions?.siteVisitTime,
      siteVisitContact: liveEnquiry.showcaseOptions?.siteVisitContact,
    });
  }, [liveEnquiry, activeUnit, effectiveBrochure, computedFinalBillValue]);

  const handleDynamicProformaActionClick = async () => {
    if (!liveEnquiry) return;
    if (proformaActionState.state === 'REPRINT_CURRENT') {
      setReprintProformaVersion(proformaActionState.currentVersion);
      setReprintPreviewDoc('PROFORMA_INVOICE');
      return;
    }
    const saved = await persistBookingForm();
    if (saved) {
      setIsPreFpEditing(false);
      setShowProformaModal(true);
    }
  };

  const persistBookingForm = async (): Promise<Enquiry | null> => {
    setIsLifecycleMenuOpen(false);
    if (isAcquiringSlotLock) return null;
    setValidationError('');
    setGPaxBlurredOrSaved(true);

    if (isFrozen && currentUser?.role !== 'SuperAdmin') {
      setValidationError(`Date ${eventDate} has been audited and permanently sealed by Night Audit. Modifications are locked.`);
      return null;
    }

    if (isPublishedLocked && !adminOverrideUnlocked && !isPastEvent) {
      setValidationError('Function Prospectus is published and hard-locked. Emergency edits require Unit Admin credentials.');
      return null;
    }

    if (!guestName.trim()) {
      setValidationError('Client / Host Name is mandatory.');
      setActiveTab('client_venue');
      return null;
    }
    if (!selectedVenue?.id) {
      setValidationError('Primary Hall selection is mandatory.');
      setActiveTab('client_venue');
      return null;
    }
    if (!eventDate) {
      setValidationError('Event Date is mandatory.');
      setActiveTab('client_venue');
      return null;
    }
    if (!liveEnquiry && eventDate < todayStr) {
      setValidationError('Event Date cannot be in the past. Functions must be scheduled for today or future dates.');
      setActiveTab('client_venue');
      return null;
    }
    if (liveEnquiry && liveEnquiry.eventDate >= todayStr && eventDate < todayStr) {
      setValidationError('Event Date cannot be rescheduled to a past date.');
      setActiveTab('client_venue');
      return null;
    }
    if (eventDate === todayStr && !isPastEvent) {
      const timingCheck = validateSessionTiming(session, eventDate);
      if (!timingCheck.valid) {
        setValidationError(timingCheck.error || 'Invalid session timing for today.');
        setActiveTab('client_venue');
        return null;
      }
    }
    if (!session.trim()) {
      setValidationError('Event Timings / Session Slot is mandatory.');
      setActiveTab('client_venue');
      return null;
    }
    if (effectiveGPax <= 0) {
      setValidationError('Guaranteed Pax must be greater than 0.');
      setActiveTab('client_venue');
      return null;
    }
    if (mgValidation.isBelowMg && !mgValidation.isValid) {
      setValidationError(
        mgValidation.message ||
          `Guaranteed Pax is below the hall's Minimum Guarantee (${layoutMG} Pax). Provide an appropriate override reason to proceed.`
      );
      setActiveTab('client_venue');
      return null;
    }
    if (!isHallRentalBilling && (quotedBaseRate === '' || Number(quotedBaseRate) <= 0)) {
      setValidationError(`Negotiated Net Rate is mandatory for ${menu}.`);
      setActiveTab('menu_rates');
      return null;
    }
    if (isHallRentalBilling && baseSubtotal <= 0) {
      setValidationError('Negotiated Hall Tariff must be greater than ₹0.');
      setActiveTab('menu_rates');
      return null;
    }
    for (let i = 0; i < extraHallBookings.length; i++) {
      const eh = extraHallBookings[i];
      const cardLabel = `Hall #${i + 2} (${eh.hallName || 'Unnamed Hall'})`;
      if (!eh.hallId) {
        setValidationError(`${cardLabel}: Venue hall selection is mandatory.`);
        setExpandedHallCardIds((prev) => ({ ...prev, [eh.id]: true }));
        setActiveTab('menu_rates');
        return null;
      }
      if (!eh.eventDate) {
        setValidationError(`${cardLabel}: Event Date is mandatory.`);
        setExpandedHallCardIds((prev) => ({ ...prev, [eh.id]: true }));
        setActiveTab('menu_rates');
        return null;
      }
      if (!eh.session.trim()) {
        setValidationError(`${cardLabel}: Timing slot is mandatory.`);
        setExpandedHallCardIds((prev) => ({ ...prev, [eh.id]: true }));
        setActiveTab('menu_rates');
        return null;
      }
      if (!isHallRentalBillingMode(eh.rateBillingType) && (!eh.gPax || eh.gPax <= 0)) {
        setValidationError(`${cardLabel}: Guaranteed Pax must be greater than 0.`);
        setExpandedHallCardIds((prev) => ({ ...prev, [eh.id]: true }));
        setActiveTab('menu_rates');
        return null;
      }
      if (!eh.quotedBaseRate || eh.quotedBaseRate <= 0) {
        setValidationError(`${cardLabel}: Negotiated rate must be greater than ₹0.`);
        setExpandedHallCardIds((prev) => ({ ...prev, [eh.id]: true }));
        setActiveTab('menu_rates');
        return null;
      }
    }
    if (!isPastEvent && intraConflicts.length > 0) {
      setValidationError(intraConflicts[0].message);
      setActiveTab('menu_rates');
      return null;
    }
    if (!isPastEvent && conflictInfo.hasHardConflict) {
      setValidationError(
        conflictInfo.primaryErrorMessage ||
          'Double-booking conflict detected on selected hall or linked divisible partition.'
      );
      setActiveTab(allHallBookings.length > 1 ? 'menu_rates' : 'client_venue');
      return null;
    }

    const resolvedHandlerName =
      accountHandler.trim() || currentUser?.name || accountHandlers[0]?.name || 'Banquet Sales';
    const matchedOption = accountHandlerOptions.find((o) => o.name === resolvedHandlerName);
    const matchedMasterHandler = (accountHandlers || []).find((ah) => ah.name === resolvedHandlerName);
    const resolvedHandlerId =
      accountHandlerId || matchedOption?.id || matchedMasterHandler?.id || currentUser?.id;

    const parsedExpPax = expPaxInput.trim() ? parseInt(expPaxInput, 10) : undefined;
    const finalExpPax =
      parsedExpPax !== undefined && Number.isFinite(parsedExpPax) && parsedExpPax > 0
        ? parsedExpPax
        : undefined;

    const payload: any = {
      guestName: guestName.trim(),
      companyName: companyName.trim() || 'Individual / Private Patron',
      businessSource,
      accountHandler: resolvedHandlerName,
      accountHandlerId: resolvedHandlerId,
      accountHandlerMobile: matchedMasterHandler?.mobile || matchedMasterHandler?.phone,
      accountHandlerEmail: matchedMasterHandler?.email,
      firstContactPerson: resolvedHandlerName,
      enquiryDate,
      eventDate,
      eventType,
      functionBanner: boardToRead.trim() || guestName.trim(),
      hallId: selectedVenue.id,
      hallName: selectedVenue.name,
      seatingArrangement,
      gPax: effectiveGPax,
      expPax: finalExpPax,
      mgOverrideReason: mgValidation.isBelowMg ? mgOverrideReason.trim() : undefined,
      session,
      menu: isHallRentalBilling ? 'Hall Rental' : menu,
      boardToRead: boardToRead.trim() || guestName.trim(),
      rateBillingType: normalizeRateBillingType(rateBillingType),
      rateType: normalizeRateBillingType(rateBillingType),
      hallRent: isHallRentalBilling ? baseSubtotal : undefined,
      hallTariff: isHallRentalBilling ? baseSubtotal : undefined,
      negotiatedNetRate: baseRateNumeric,
      gstPercent: taxRatePercent,
      isTaxInclusive: isAllInclusiveRate,
      banquetMenuSpec: isHallRentalBilling
        ? undefined
        : banquetMenuSpec.categories.length > 0
        ? banquetMenuSpec
        : undefined,
      inclusions,
      detailedInclusions,
      totalFocSavings: combinedFocSavings,
      focInclusions: detailedInclusions.filter(i => i.isFOC).map(i => i.name),
      inclusionsDiscountTotal: combinedFocSavings,
      status: liveEnquiry?.status || 'Portfolio Created',
      finalStatus: liveEnquiry?.finalStatus || 'Tentative',
      postponedDate: status === 'Postponed' ? (isPostponedIndefinitely ? 'Indefinitely' : postponedDate) : undefined,
      secondaryHalls: secondaryHalls.length > 0 ? secondaryHalls : undefined,
      additionalSessions: additionalSessions.length > 0 ? additionalSessions : undefined,
      hallBookings: allHallBookings.length > 1 ? allHallBookings : undefined,
      isMuhurthamDate: Boolean(muhurthamInfo),
      muhurthamNotes: muhurthamInfo?.notes,
      btcAuthorized,
      btcAuthorizedBy: btcAuthorized ? btcAuthorizedBy : undefined,
      btcAuthorizedAt: btcAuthorized ? btcAuthorizedAt : undefined,
      btcAuthorizationNotes: btcAuthorized ? btcAuthorizationNotes : undefined,
      guestMobileMain: guestMobileMain.trim(),
      mobile: guestMobileMain.trim(),
      guestMobileBackup: guestMobileBackup.trim(),
      email: email.trim(),
      quotedBaseRate: baseRateNumeric,
      taxRatePercent,
      taxAmount: totalApplicableGst,
      isAllInclusiveRate,
      allInclusiveRate:
        typeof allInclusiveRate === 'number'
          ? allInclusiveRate
          : isAllInclusiveRate && baseRateNumeric > 0
          ? Math.round(baseRateNumeric * (1 + taxRatePercent / 100))
          : undefined,
      rateItems: [
              {
                id: '1',
                description: `${selectedVenue.name} - ${rateBillingType} (${menu})`,
                amount: baseSubtotal,
                taxRate: taxRatePercent,
                taxAmount: primaryTaxAmount,
                totalWithTax: baseSubtotal + primaryTaxAmount,
                isInclusive: isAllInclusiveRate,
              },
              ...secondaryHalls.map((sh, idx) => {
                const rate = sh.rate || 0;
                const pax = sh.paxCount || sh.allocatedPax || effectiveGPax;
                const sub = sh.billingType === 'Hall Rent Only' ? rate : Math.round(pax * rate);
                const taxRate = sh.taxRatePercent !== undefined ? sh.taxRatePercent : defaultTaxRate;
                const tax = Math.round(sub * (taxRate / 100));
                const timeDesc =
                  sh.timingType === 'custom'
                    ? sh.customTiming || `${sh.startTime}-${sh.endTime}`
                    : sh.session || session;
                return {
                  id: `sec-${idx + 2}`,
                  description: `${sh.hallName} (Additional Hall - ${sh.purpose || 'Auxiliary'}) [${timeDesc}] - ${sh.billingType || 'Per Plate'}`,
                  amount: sub,
                  taxRate,
                  taxAmount: tax,
                  totalWithTax: sub + tax,
                };
              }),
              ...resolvedAdditionalSessions.map((ms, idx) => ({
                id: `ms-${idx + 1}`,
                description: `${ms.sessionName} · ${ms.hallName} (${ms.eventDate} ${ms.startTime}-${ms.endTime}) - ${
                  ms.billingMode === 'Flat' ? 'Flat Package' : `${ms.paxCount} Pax`
                }`,
                amount: ms.netSubtotal,
                taxRate: ms.taxRatePercent,
                taxAmount: ms.taxAmount,
                totalWithTax: ms.totalWithTax,
                isInclusive: ms.isTaxInclusive,
              })),
              ...extraHallLedgers.map((hl, idx) => {
                const eh = extraHallBookings[idx];
                const billingLabel = eh ? normalizeRateBillingType(eh.rateBillingType) : 'F&B Fullstack';
                const menuLabel = eh && isHallRentalBillingMode(eh.rateBillingType) ? 'Hall Rental' : eh?.menu || 'Veg';
                return {
                  id: `hall-extra-${idx + 2}`,
                  description: `[Hall #${idx + 2}: ${hl.hallName}] ${billingLabel} (${menuLabel}) · ${eh?.eventDate || eventDate} ${eh?.session || ''}`,
                  amount: hl.preTaxSubtotal,
                  taxRate: eh?.taxRatePercent ?? defaultTaxRate,
                  taxAmount: hl.totalGst,
                  totalWithTax: hl.grandTotal,
                  isInclusive: eh?.isAllInclusiveRate,
                };
              }),
            ],
      finalBillValue: computedFinalBillValue,
      remarks: remarks.trim() || 'Initial event inquiry recorded',
      ...(() => {
        const effectiveNoFollowUp = isFunctionConfirmedOrCompleted ? true : noFollowUpRequired;
        let resolvedList = followUpList;
        let resolvedNextDate = effectiveNoFollowUp ? '' : activeNextFollowUpDate;

        // For brand-new enquiries, automatically stamp initial remarks + 1st follow-up date as immutable Entry #1
        if (!liveEnquiry && resolvedList.length === 0 && remarks.trim()) {
          const initialEntryRes = appendImmutableFollowUpEntry(
            [],
            {
              remark: remarks.trim(),
              channel: newFollowUpChannel,
              clientResponse: newFollowUpResponse,
              nextFollowUpDate: resolvedNextDate,
              noFurtherFollowUp: effectiveNoFollowUp || !resolvedNextDate,
            },
            currentUser
          );
          if (initialEntryRes.ok) {
            resolvedList = initialEntryRes.nextList;
            resolvedNextDate = effectiveNoFollowUp ? '' : initialEntryRes.nextFollowUpDate;
          }
        }

        return buildFollowUpSyncPayload(resolvedList, effectiveNoFollowUp, resolvedNextDate);
      })(),
    };

    if (!isPastEvent) {
      setIsAcquiringSlotLock(true);
      try {
        const lockBookingId = liveEnquiry?.id || `pending-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const lockRefNo = liveEnquiry?.refNo || generateRefNo(enquiries);
        const lockRes = await acquireBookingSlotLock({
          bookingId: lockBookingId,
          refNo: lockRefNo,
          guestName: guestName.trim(),
          id: liveEnquiry?.id,
          hallId: selectedVenue.id,
          hallName: selectedVenue.name,
          eventDate,
          session,
          secondaryHalls: secondaryHalls.length > 0 ? secondaryHalls : undefined,
          additionalSessions: additionalSessions.length > 0 ? additionalSessions : undefined,
          hallBookings: allHallBookings.length > 1 ? allHallBookings : undefined,
          status: payload.status,
          finalStatus: liveEnquiry?.finalStatus,
          isFpPublished: liveEnquiry?.isFpPublished,
          fpReleased: liveEnquiry?.fpReleased,
        });
        if (!lockRes.ok) {
          setValidationError(
            lockRes.conflict?.message ||
              lockRes.error ||
              'Slot reservation rejected: another executive just reserved an overlapping time window.'
          );
          setActiveTab('client_venue');
          return null;
        }
      } finally {
        setIsAcquiringSlotLock(false);
      }
    }

    if (liveEnquiry) {
      const merged: Enquiry = { ...liveEnquiry, ...payload };
      const res = updateEnquiry(merged);
      if (res && res.success === false) {
        setValidationError(res.message || res.conflicts?.[0] || 'Failed to update enquiry.');
        setActiveTab('client_venue');
        return null;
      }
      return merged;
    } else {
      const res = addEnquiry(payload);
      if (!res.success || !res.createdEnquiry) {
        setValidationError(res.conflicts?.[0] || 'Failed to save enquiry.');
        setActiveTab('client_venue');
        return null;
      }
      setCreatedBookingId(res.createdEnquiry.id);
      if (res.createdEnquiry.followUps && res.createdEnquiry.followUps.length > 0) {
        setFollowUpList(res.createdEnquiry.followUps);
      }
      if (res.createdEnquiry.nextFollowUpDate !== undefined) {
        setActiveNextFollowUpDate(res.createdEnquiry.nextFollowUpDate);
      }
      return res.createdEnquiry;
    }
  };

  const handlePrimaryLifecycleClick = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsLifecycleMenuOpen(false);
    setValidationError('');

    if (!primaryLifecycleAction.enabled) {
      if (primaryLifecycleAction.disabledTooltip) {
        setValidationError(primaryLifecycleAction.disabledTooltip);
      }
      return;
    }

    switch (primaryLifecycleAction.actionKey) {
      case 'save_enquiry': {
        const saved = await persistBookingForm();
        if (saved) {
          setLifecycleNotice(
            `Enquiry #${saved.refNo} saved in Tentative status (Owner: ${saved.accountHandler}). Next step: Send Proforma.`
          );
        }
        return;
      }
      case 'send_proforma': {
        const saved = await persistBookingForm();
        if (saved) {
          setIsPreFpEditing(false);
          setShowProformaModal(true);
        }
        return;
      }
      case 'collect_advance': {
        const saved = await persistBookingForm();
        if (saved) {
          setIsPreFpEditing(false);
          setAdvanceModalEnquiry(saved);
          setIsAdvanceModalOpen(true);
        }
        return;
      }
      case 'verify_advance': {
        if (liveEnquiry) {
          setIsPreFpEditing(false);
          setShowVerifyAdvanceModal(true);
        }
        return;
      }
      case 'publish_fp': {
        const saved = await persistBookingForm();
        if (!saved) return;
        const pubRes = publishFP(
          saved.id,
          'Published via Booking Workspace Lifecycle Action',
          saved
        );
        if (!pubRes.success) {
          setValidationError(pubRes.message);
          return;
        }
        setIsPreFpEditing(false);
        setAdminOverrideUnlocked(false);
        setLifecycleNotice(pubRes.message);
        return;
      }
      case 'generate_final_invoice': {
        if (liveEnquiry) {
          setShowFinalInvoiceModal(true);
        }
        return;
      }
      default:
        return;
    }
  };

  const handleAdminSaveEmergencyEdits = async () => {
    const saved = await persistBookingForm();
    if (saved) {
      setAdminOverrideUnlocked(false);
      setLifecycleNotice(
        `Emergency Admin edits saved by ${adminOverrideActorName || currentUser?.name} and FP re-locked.`
      );
    }
  };

  const handleTogglePreFpEditOrSave = async () => {
    if (!canTogglePreFpEdit) return;
    setValidationError('');

    // First click: Unlock fields and morph Edit -> Save Changes
    if (!isPreFpEditing) {
      setLifecycleNotice(null);
      setIsPreFpEditing(true);
      return;
    }

    // Second click: Validate, persist edits in place without advancing lifecycle stage, and morph back -> Edit
    setIsSavingPreFpEdits(true);
    try {
      const saved = await persistBookingForm();
      if (saved) {
        setIsPreFpEditing(false);
        setLifecycleNotice(`Changes saved to Booking #${saved.refNo}.`);
      }
    } finally {
      setIsSavingPreFpEdits(false);
    }
  };

  // Strict View-Only Shift Planners can open Published bookings (read-only + REDACTED); block draft inquiries
  if (isStrictViewOnly && !isPublishedLocked) {
    return null;
  }

  return (
    <div
      id="add-edit-enquiry-modal"
      className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-0 z-50"
    >
      <div className="w-[96vw] h-[96vh] bg-white border border-sky-200/90 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Compact Workspace Header Bar */}
        <div className="px-5 py-2.5 bg-sky-50/80 border-b border-sky-100 flex items-center justify-between shrink-0 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-1.5 bg-teal-50 border border-teal-200 rounded-xl text-teal-700 shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight whitespace-nowrap">
                  {liveEnquiry
                    ? `${isStrictViewOnly ? 'Published Event (View-Only)' : 'Booking Workspace'} · Ref #${liveEnquiry.refNo}`
                    : `New Event Inquiry · Ref #${generateRefNo(enquiries)}`}
                </h2>
                <span className="text-xs text-slate-400 hidden sm:inline">·</span>
                <span className="text-xs text-slate-600 font-medium truncate hidden sm:inline">
                  {activeUnit?.name || 'Property'} ({activeUnit?.code || 'TN01'})
                </span>
                <span className="text-xs text-slate-400 hidden md:inline">·</span>
                <span className="text-xs text-slate-500 font-mono tabular-nums hidden md:inline">
                  Intake {enquiryDate}
                </span>
                <span className="text-xs text-slate-400">·</span>
                <span className="text-xs font-bold text-teal-700 whitespace-nowrap" data-testid="workspace-status-label">
                  {liveEnquiry?.finalStatus || status}
                  {liveEnquiry?.advanceVerificationStatus === 'Pending Accounts Verification'
                    ? ' · Pending Accounts Verification'
                    : ''}
                </span>
                {isFrozen && (
                  <span className="text-[11px] font-bold text-indigo-800 flex items-center gap-1 whitespace-nowrap">
                    <Lock className="w-3 h-3 text-indigo-600" />
                    Sealed by Night Audit
                  </span>
                )}
                {!isFrozen && isPastEvent && (
                  <span className="text-[11px] font-bold text-amber-800 flex items-center gap-1 whitespace-nowrap">
                    <AlertCircle className="w-3 h-3 text-amber-600" />
                    Past Event (Settlement Only)
                  </span>
                )}
                {canTogglePreFpEdit && isPreFpEditing && (
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md flex items-center gap-1 whitespace-nowrap">
                    <Edit2 className="w-3 h-3 text-emerald-600" />
                    Editing Mode Active
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-sky-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Conditional Guardrail Banners (Crisp Single-Row Desktop) */}
        {isPublishedLocked && !isPastEvent && (
          <div className="px-5 py-2 bg-amber-50 border-b border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-3 shrink-0 flex-wrap md:flex-nowrap">
            <div className="flex items-center gap-2 min-w-0">
              <Lock className="w-3.5 h-3.5 shrink-0 text-amber-600" />
              <span className="truncate">
                {adminOverrideUnlocked ? (
                  <>
                    <strong>Unit Admin Override Active ({adminOverrideActorName}):</strong> Editing unlocked.
                  </>
                ) : (
                  <>
                    <strong>Published Function Prospectus (Hard-Locked):</strong> All fields locked after publication. Emergency edits require Unit Admin credentials.
                  </>
                )}
              </span>
            </div>
            {isTier1OrTier2Governance(currentUser) && liveEnquiry?.finalStatus !== 'Closed' && (
              <div className="flex items-center gap-2 shrink-0">
                {!adminOverrideUnlocked ? (
                  <button
                    type="button"
                    onClick={() => setShowAdminOverrideModal(true)}
                    className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                  >
                    Unit Admin Unlock
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleAdminSaveEmergencyEdits}
                    className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                  >
                    Save Override &amp; Re-Lock
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {isCancelledBooking && (
          <div className="px-5 py-2 bg-rose-50 border-b border-rose-200 text-rose-900 text-xs flex items-center justify-between gap-3 shrink-0 flex-wrap md:flex-nowrap">
            <div className="flex items-center gap-2 min-w-0">
              <Ban className="w-3.5 h-3.5 shrink-0 text-rose-600" />
              <span className="truncate">
                <strong>Cancelled Booking:</strong>{' '}
                {liveEnquiry?.cancellationReason || liveEnquiry?.cancelledReason
                  ? `Reason: ${liveEnquiry.cancellationReason || liveEnquiry.cancelledReason}`
                  : 'This reservation has been cancelled and released from the hall calendar.'}
              </span>
            </div>
            {canReinstateThisBooking && (
              <button
                type="button"
                data-testid="reinstate-booking-banner-btn"
                onClick={() => {
                  setGovernanceReason('');
                  setGovernanceError(null);
                  setGovernanceModal({ type: 'reinstate_booking' });
                }}
                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reinstate Booking</span>
              </button>
            )}
          </div>
        )}

        {lifecycleNotice && (
          <div className="px-5 py-1.5 bg-emerald-50 border-b border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-2 shrink-0">
            <span className="flex items-center gap-1.5 font-semibold">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>{lifecycleNotice}</span>
            </span>
            <button
              type="button"
              onClick={() => setLifecycleNotice(null)}
              className="text-emerald-700 hover:text-emerald-950 text-[11px] font-bold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {conflictInfo.hasHardConflict && !isPastEvent && (
          <div className="px-5 py-2 bg-rose-50 border-b border-rose-200 text-rose-900 text-xs space-y-0.5 shrink-0">
            <div className="flex items-center gap-2 font-bold text-rose-800">
              <Lock className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              <span>
                DOUBLE-BOOKING CONFLICT ({conflictInfo.hardConflicts.length}) — SAVE BLOCKED
              </span>
            </div>
            {conflictInfo.hardConflicts.slice(0, 2).map(c => (
              <div key={c.id} className="pl-5 text-[11px] text-rose-800">
                <span className="font-mono font-bold">Ref #{c.blockingRefNo}</span> · {c.blockingGuestName} ({c.blockingStatus}) ·{' '}
                <strong>{c.conflictingHallName}</strong> ({c.relationshipReason}) ·{' '}
                <span className="font-mono tabular-nums">{c.occupiedWindowLabel}</span>
              </div>
            ))}
          </div>
        )}

        {!conflictInfo.hasHardConflict && conflictInfo.shouldWaitlistTentative && !isPastEvent && (
          <div className="px-5 py-1.5 bg-amber-50 border-b border-amber-200 text-amber-950 text-xs flex items-center justify-between gap-2 shrink-0 flex-wrap">
            <div className="flex items-center gap-2 font-bold text-amber-900">
              <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>TENTATIVE HOLD ACTIVE — WILL SAVE AS WAITLISTED TENTATIVE</span>
            </div>
            {conflictInfo.tentativeAdvisories[0] && (
              <span className="text-[11px] text-amber-900 font-mono tabular-nums">
                Ref #{conflictInfo.tentativeAdvisories[0].blockingRefNo} · {conflictInfo.tentativeAdvisories[0].conflictingHallName} ({conflictInfo.tentativeAdvisories[0].occupiedWindowLabel})
              </span>
            )}
          </div>
        )}

        {validationError && (
          <div className="px-5 py-2 bg-rose-50 border-b border-rose-200 text-rose-700 text-xs flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="font-semibold">{validationError}</span>
          </div>
        )}

        {/* Three-Tab Navigation Strip */}
        <div className="flex items-center border-b border-sky-100 bg-white text-xs px-5 pt-1.5 gap-3 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('client_venue')}
            className={`pb-2 px-2.5 font-semibold transition-all flex items-center gap-1.5 border-b-2 cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'client_venue'
                ? 'border-teal-600 text-teal-800 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>01. Client &amp; Venue</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('menu_rates')}
            className={`pb-2 px-2.5 font-semibold transition-all flex items-center gap-1.5 border-b-2 cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'menu_rates'
                ? 'border-teal-600 text-teal-800 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>02. Menu, Rates &amp; Add-Ons</span>
            {allHallBookings.length > 1 && (
              <span className="text-[11px] font-mono tabular-nums text-teal-700 font-bold">
                ({allHallBookings.length} Halls)
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('followups')}
            className={`pb-2 px-2.5 font-semibold transition-all flex items-center gap-1.5 border-b-2 cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'followups'
                ? 'border-teal-600 text-teal-800 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>03. Communications &amp; Follow-Ups</span>
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              ({noFollowUpRequired ? 'Closed' : followUpList.length}
              {(liveEnquiry?.proformaRevisions?.length || 0) > 0
                ? ` · v${Math.max(...(liveEnquiry?.proformaRevisions || []).map((r) => r.version))}`
                : ''})
            </span>
            {!noFollowUpRequired && liveEnquiry && followUpDueState.status === 'OVERDUE' && (
              <span className="text-[11px] font-semibold text-rose-600">· Overdue</span>
            )}
            {!noFollowUpRequired && liveEnquiry && followUpDueState.status === 'DUE_TODAY' && (
              <span className="text-[11px] font-semibold text-amber-700">· Due Today</span>
            )}
          </button>
        </div>

        {/* Form Container: Scroll-Safe Body + Always-Pinned Sticky Footer */}
        <form onSubmit={handlePrimaryLifecycleClick} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-5 py-3.5 text-xs">
            {/* TAB 01: CLIENT & VENUE (Compact 2-Column Side-by-Side Zero-Scroll Grid) */}
            {activeTab === 'client_venue' && (
              <div className="space-y-3 animate-in fade-in duration-150">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                  {/* LEFT COLUMN: Client Profile & Contact Information */}
                  <section className="bg-slate-50/60 border border-slate-200/80 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slate-200/70 pb-1.5">
                      <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-teal-600" />
                        <span>Client Profile &amp; Contact Information</span>
                      </h3>
                      <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                        Intake: {enquiryDate}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Guest / Host Name *
                        </label>
                        <input
                          type="text"
                          value={guestName}
                          disabled={isFieldEditLocked}
                          onChange={e => setGuestName(e.target.value)}
                          placeholder="e.g. Dr. Arvind Swaminathan"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs font-semibold focus:outline-none focus:border-teal-600 transition-colors"
                          required
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-[11px] font-semibold text-slate-700">
                            Company / Account *
                          </label>
                          <button
                            type="button"
                            disabled={isFieldEditLocked}
                            onClick={() => {
                              setCompanyName('Individual / Private Patron');
                              setIsCompanyDropdownOpen(false);
                            }}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-all flex items-center gap-1 cursor-pointer ${
                              companyName === 'Individual / Private Patron'
                                ? 'bg-amber-600 text-white border-amber-700'
                                : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                            }`}
                          >
                            <Zap className="w-2.5 h-2.5" />
                            <span>Pvt Function</span>
                          </button>
                        </div>

                        <div className="relative" ref={companyComboboxRef}>
                          <div className="relative flex items-center">
                            <input
                              type="text"
                              value={companyName}
                              disabled={isFieldEditLocked}
                              onFocus={() => setIsCompanyDropdownOpen(true)}
                              onChange={e => {
                                const val = e.target.value;
                                setCompanyName(val);
                                setIsCompanyDropdownOpen(true);
                                const matchedClient = activeCorporateClients.find(
                                  c => c.companyName.toLowerCase() === val.toLowerCase()
                                );
                                if (matchedClient) {
                                  if (!guestName) setGuestName(matchedClient.contactPerson);
                                  if (!guestMobileMain) setGuestMobileMain(matchedClient.contactPhone);
                                  if (!email) setEmail(matchedClient.contactEmail);
                                }
                              }}
                              placeholder="e.g. Apollo Hospitals"
                              className="w-full px-3 py-2 pr-7 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs font-semibold focus:outline-none focus:border-teal-600 transition-colors"
                              required
                            />
                            <button
                              type="button"
                              disabled={isFieldEditLocked}
                              onClick={() => setIsCompanyDropdownOpen(prev => !prev)}
                              className="absolute right-1.5 p-1 text-slate-400 hover:text-teal-700 cursor-pointer"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {isCompanyDropdownOpen && !isCommenter && !isFrozen && (
                            <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-sky-200 rounded-xl shadow-xl max-h-52 overflow-y-auto p-1 divide-y divide-slate-100 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setCompanyName('Individual / Private Patron');
                                  setIsCompanyDropdownOpen(false);
                                }}
                                className="w-full p-2 rounded-lg text-left hover:bg-amber-50 text-amber-900 flex items-center justify-between cursor-pointer"
                              >
                                <span className="font-bold">Individual / Private Patron (Social)</span>
                                <span className="text-[10px] font-semibold text-amber-800">Private</span>
                              </button>
                              {activeCorporateClients.map(c => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => {
                                    setCompanyName(c.companyName);
                                    if (!guestName) setGuestName(c.contactPerson);
                                    if (!guestMobileMain) setGuestMobileMain(c.contactPhone);
                                    if (!email) setEmail(c.contactEmail);
                                    setIsCompanyDropdownOpen(false);
                                  }}
                                  className="w-full p-2 rounded-lg text-left hover:bg-slate-50 text-slate-800 flex items-center justify-between cursor-pointer"
                                >
                                  <div className="truncate">
                                    <span className="font-bold">{c.companyName}</span>
                                    <span className="text-[10px] text-slate-400 block">
                                      SPOC: {c.contactPerson} ({c.contactPhone})
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-teal-700 font-semibold">{c.clientTier}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {!isStrictViewOnly ? (
                        <>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Primary Guest Mobile *
                            </label>
                            <input
                              type="tel"
                              value={guestMobileMain}
                              disabled={isFieldEditLocked}
                              onChange={e => setGuestMobileMain(e.target.value)}
                              placeholder="+91 98400 12345"
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums text-slate-800 text-xs font-semibold focus:outline-none focus:border-teal-600"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Backup Mobile Number
                            </label>
                            <input
                              type="tel"
                              value={guestMobileBackup}
                              disabled={isFieldEditLocked}
                              onChange={e => setGuestMobileBackup(e.target.value)}
                              placeholder="+91 98400 54321"
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums text-slate-800 text-xs font-semibold focus:outline-none focus:border-teal-600"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Guest E-Mail Address
                            </label>
                            <input
                              type="email"
                              value={email}
                              disabled={isFieldEditLocked}
                              onChange={e => setEmail(e.target.value)}
                              placeholder="patron@company.com"
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono text-slate-800 text-xs font-semibold focus:outline-none focus:border-teal-600"
                            />
                          </div>
                        </>
                      ) : (
                        <>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Client Phone
                            </label>
                            <div className="w-full px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg font-mono text-amber-800 text-xs font-bold">
                              {REDACTED_TEXT}
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Client Email
                            </label>
                            <div className="w-full px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg font-mono text-amber-800 text-xs font-bold">
                              {REDACTED_TEXT}
                            </div>
                          </div>
                        </>
                      )}

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Account Handler (Booking Owner) *
                        </label>
                        <select
                          aria-label="Account Handler"
                          value={accountHandler}
                          disabled={!isAccountHandlerEditable}
                          onChange={e => {
                            const nextName = e.target.value;
                            setAccountHandler(nextName);
                            const found = accountHandlerOptions.find((o) => o.name === nextName);
                            setAccountHandlerId(found?.id || '');
                          }}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs font-semibold focus:outline-none focus:border-teal-600 cursor-pointer disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                          required
                        >
                          <option value="" disabled>Select Account Handler...</option>
                          {accountHandlerOptions.map(ah => (
                            <option key={ah.id} value={ah.name}>
                              {ah.name} ({ah.role})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Business Source *
                        </label>
                        <select
                          value={businessSource}
                          disabled={isFieldEditLocked}
                          onChange={e => setBusinessSource(e.target.value as BusinessSource)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs font-semibold focus:outline-none focus:border-teal-600 cursor-pointer"
                        >
                          {activeLeadSources.map(s => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Event Type *
                        </label>
                        <select
                          value={eventType}
                          disabled={isFieldEditLocked || isPastEvent}
                          onChange={e => {
                            const val = e.target.value;
                            if (val === '__OPEN_ITEM__') {
                              setCustomEventInput('');
                              setShowOpenItemModal(true);
                            } else {
                              setEventType(val);
                            }
                          }}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs font-semibold focus:outline-none focus:border-teal-600 cursor-pointer"
                        >
                          {activeEventTypes.map(t => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                          <option value="__OPEN_ITEM__">+ Custom Event Type...</option>
                        </select>
                      </div>
                    </div>
                  </section>

                  {/* RIGHT COLUMN: Venue Reservation & Guest Guarantees */}
                  <section className="bg-slate-50/60 border border-slate-200/80 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slate-200/70 pb-1.5">
                      <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Building className="w-3.5 h-3.5 text-teal-600" />
                        <span>Venue Reservation &amp; Guest Guarantees</span>
                      </h3>
                      <span className="text-[11px] font-mono tabular-nums text-teal-700 font-semibold">
                        Layout MG: {layoutMG} Pax
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Event Date *
                        </label>
                        <input
                          type="date"
                          value={eventDate}
                          min={todayStr}
                          disabled={isFieldEditLocked || isPastEvent}
                          onChange={e => {
                            const val = e.target.value;
                            if (!val) {
                              setEventDate('');
                              return;
                            }
                            if (val < todayStr) {
                              setEventDate(todayStr);
                              setValidationError('Past dates cannot be selected. Date clamped to Today.');
                              return;
                            }
                            setValidationError('');
                            setEventDate(val);
                          }}
                          className={`w-full px-3 py-2 bg-white border rounded-lg font-mono tabular-nums text-xs font-semibold focus:outline-none ${
                            isPastEvent ? 'bg-slate-100 text-slate-500 border-slate-300' : 'border-slate-200 focus:border-teal-600 text-slate-800'
                          }`}
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Session Time Slot *
                        </label>
                        <div className="flex gap-1.5">
                          <select
                            value={activeSessionSlots.includes(session) ? session : 'Open Choice'}
                            disabled={isFieldEditLocked || isPastEvent}
                            onChange={e => {
                              if (e.target.value === 'Open Choice') {
                                setShowCustomTimeModal(true);
                              } else {
                                setSession(e.target.value);
                              }
                            }}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-800 font-mono tabular-nums text-xs font-semibold focus:outline-none focus:border-teal-600 cursor-pointer"
                          >
                            {activeSessionSlots.map(slot => (
                              <option key={slot} value={slot}>
                                {slot}
                              </option>
                            ))}
                            <option value="Open Choice">
                              {!activeSessionSlots.includes(session) ? `Custom: ${session}` : 'Open Choice'}
                            </option>
                          </select>
                          <button
                            type="button"
                            disabled={isFieldEditLocked || isPastEvent}
                            onClick={() => setShowCustomTimeModal(true)}
                            className="px-2.5 bg-white hover:bg-slate-100 text-teal-700 rounded-lg border border-slate-200 transition-colors cursor-pointer shrink-0"
                            title="Set Custom Hours"
                          >
                            <Clock className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Primary Hall / Venue *
                        </label>
                        <select
                          aria-label="Primary Hall"
                          value={hallId}
                          disabled={isFieldEditLocked || isPastEvent}
                          onChange={e => {
                            setHallId(e.target.value);
                            const v = venues.find(x => x.id === e.target.value);
                            if (v && !liveEnquiry) {
                              const cfg = v.layouts[seatingArrangement as keyof typeof v.layouts];
                              const mg = cfg?.mg || v.defaultMg || 100;
                              setGPaxInput(String(mg));
                              setGPaxBlurredOrSaved(false);
                            }
                          }}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs font-semibold focus:outline-none focus:border-teal-600 cursor-pointer disabled:bg-slate-100 disabled:text-slate-500"
                        >
                          {activeVenues.map(v => (
                            <option key={v.id} value={v.id}>
                              {v.name}{v.areaSqFt ? ` (${v.areaSqFt} sq ft)` : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Seating Layout *
                        </label>
                        <select
                          aria-label="Seating Layout"
                          value={seatingArrangement}
                          disabled={isFieldEditLocked || isPastEvent}
                          onChange={e => handleSeatingChange(e.target.value as SeatingArrangement)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs font-semibold focus:outline-none focus:border-teal-600 cursor-pointer disabled:bg-slate-100 disabled:text-slate-500"
                        >
                          {activeSeatingStyles.map(sa => (
                            <option key={sa} value={sa}>{sa}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Guaranteed Pax (G.Pax) *
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label="Guaranteed Pax"
                          value={gPaxInput}
                          disabled={isFieldEditLocked || isPastEvent}
                          onChange={e => handleGPaxInputChange(e.target.value)}
                          onBlur={handleGPaxBlur}
                          placeholder={String(layoutMG)}
                          className={`w-full px-3 py-2 bg-white border rounded-lg text-slate-900 font-mono tabular-nums text-xs font-bold focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 ${
                            mgWarningMessage
                              ? 'border-amber-400 focus:border-amber-600'
                              : 'border-slate-200 focus:border-teal-600'
                          }`}
                        />
                        {mgWarningMessage && (
                          <div className="mt-1.5 space-y-1.5">
                            <p
                              className="text-[11px] font-medium text-amber-700 leading-snug"
                              data-testid="mg-warning-note"
                            >
                              {mgWarningMessage}
                            </p>
                            <div className="p-2 rounded-lg bg-amber-50/70 border border-amber-200 space-y-1">
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-amber-900">
                                MG Override Reason * (Required below {layoutMG} Pax)
                              </label>
                              <input
                                type="text"
                                value={mgOverrideReason}
                                disabled={isFieldEditLocked || isPastEvent}
                                onChange={(e) => setMgOverrideReason(e.target.value)}
                                placeholder="e.g. Repeat corporate patron / GM approved weekday exception"
                                className="w-full px-2.5 py-1.5 bg-white border border-amber-300 rounded-md text-slate-900 text-[11px] focus:outline-none focus:border-amber-600 disabled:bg-slate-100"
                              />
                              {mgValidation.isValid && mgOverrideReason.trim().length >= 5 && (
                                <p className="text-[10px] text-emerald-700 font-medium">
                                  Override reason recorded — booking can proceed.
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Expected Pax (Exp.Pax)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label="Expected Pax"
                          value={expPaxInput}
                          disabled={isFieldEditLocked || isPastEvent}
                          onChange={e => handleExpPaxInputChange(e.target.value)}
                          placeholder={`Suggested: ${suggestedExpPax} (+10%)`}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 placeholder:font-normal font-mono tabular-nums text-xs font-bold focus:outline-none focus:border-teal-600 disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Welcome Board Display
                        </label>
                        <input
                          type="text"
                          value={boardToRead}
                          disabled={isFieldEditLocked}
                          onChange={e => setBoardToRead(e.target.value)}
                          placeholder="e.g. Wedding Reception of Ananya & Vikram / Annual Corporate Gala 2026"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs font-semibold focus:outline-none focus:border-teal-600 disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </div>

                      {muhurthamInfo && (
                        <div className="sm:col-span-2 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 font-semibold">
                            <Flame className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>{muhurthamInfo.tamilMonth} Subha Muhurtham ({muhurthamInfo.peakYieldLevel})</span>
                          </span>
                          <span className="font-mono tabular-nums text-[10px] text-amber-800">
                            {muhurthamInfo.auspiciousTiming} · Min MG {muhurthamInfo.recommendedMinPax} Pax
                          </span>
                        </div>
                      )}
                    </div>
                  </section>
                </div>
              </div>
            )}

            {/* TAB 02: SELF-CONTAINED STACKED HALL CARDS */}
            {activeTab === 'menu_rates' && (
              <div className="space-y-3.5 animate-in fade-in duration-150">
                {isCollaborator ? (
                  <div className="p-6 text-center text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                    <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto mb-2" />
                    <p className="font-semibold text-slate-800">Financial Rates &amp; Pricing Redacted</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Collaborators view published Function Prospectuses only. Tariffs and billing values are masked as REDACTED.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Stacked Collapsible Hall Cards — Each Hall is Self-Contained */}
                    <div className="space-y-3" data-testid="stacked-hall-cards-list">
                      {allHallBookings.map((hallSpec, idx) => {
                        const isPrimary = idx === 0;
                        const isExpanded = Boolean(expandedHallCardIds[hallSpec.id]);
                        const hallRelatedIds = new Set<string>([
                          hallSpec.hallId,
                          ...(hallSpec.secondaryHalls || []).map((sh) => sh.hallId),
                          ...(hallSpec.additionalSessions || []).map((ms) => ms.hallId),
                        ]);
                        const matchingExternalConflicts = (conflictInfo?.allConflicts || []).filter(
                          (d) =>
                            hallRelatedIds.has(d.conflictingHallId) ||
                            (d.conflictingHallName &&
                              hallSpec.hallName &&
                              d.conflictingHallName
                                .toLowerCase()
                                .includes(hallSpec.hallName.toLowerCase()))
                        );
                        const matchingIntraMessages = (intraConflicts || [])
                          .filter((ic) => ic.hallIndexA === idx || ic.hallIndexB === idx)
                          .map((ic) => ic.message);

                        return (
                          <StackedHallCard
                            key={hallSpec.id}
                            hall={hallSpec}
                            hallIndex={idx}
                            allHalls={allHallBookings}
                            isExpanded={isExpanded}
                            onToggleExpand={() =>
                              setExpandedHallCardIds((prev) => ({
                                ...prev,
                                [hallSpec.id]: !prev[hallSpec.id],
                              }))
                            }
                            onUpdateHall={(updater) =>
                              isPrimary
                                ? handleUpdateHall1(updater)
                                : handleUpdateExtraHall(hallSpec.id, updater)
                            }
                            onRemoveHall={
                              isPrimary ? undefined : () => handleRemoveExtraHall(hallSpec.id)
                            }
                            onCopyPricingToNewHall={(source) =>
                              handleAddHallWithCopiedPricing(source)
                            }
                            onApplyPricingToExistingHall={(source, targetId) =>
                              handleApplyPricingToExistingHall(source, targetId)
                            }
                            onOpenCustomTimeModal={(targetHallSpecId) => {
                              setCustomTimeTargetHallSpecId(targetHallSpecId);
                              setShowCustomTimeModal(true);
                            }}
                            activeVenues={activeVenues}
                            allVenues={venues}
                            activeSessionSlots={activeSessionSlots}
                            activeSeatingStyles={activeSeatingStyles}
                            fnbMenuCategoryOptions={fnbMenuCategoryOptions}
                            activeMenuPackages={activeMenuPackages}
                            activeMealSessionTemplates={activeMealSessionTemplates}
                            activeSecondaryPurposeOptions={activeSecondaryPurposeOptions}
                            availableInclusions={availableInclusions}
                            inclusionsMaster={inclusionsMaster}
                            defaultHallRentFallback={defaultHallRentFallback}
                            defaultTaxRate={defaultTaxRate}
                            minTaxRate={minTaxRate}
                            maxTaxRate={maxTaxRate}
                            todayStr={todayStr}
                            eventTypeLabel={eventType}
                            isLocked={isFieldEditLocked || isPastEvent}
                            isPublishedMenuHardLocked={isPublishedMenuHardLocked}
                            canAdminOverrideMenu={canAdminOverrideMenu}
                            adminOverrideUnlocked={adminOverrideUnlocked}
                            onToggleAdminOverrideMenu={(next) => setAdminOverrideUnlocked(next)}
                            hallConflicts={matchingExternalConflicts}
                            intraConflictMessages={matchingIntraMessages}
                          />
                        );
                      })}
                    </div>

                    {/* Add Another Hall Action & Selective Copy Chooser */}
                    {!isFieldEditLocked && !isPastEvent && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Layers className="w-4 h-4 text-teal-600 shrink-0" />
                            <div>
                              <p className="text-xs font-bold text-slate-800">
                                Multi-Hall Banquet Configuration
                              </p>
                              <p className="text-[11px] text-slate-500">
                                Add another full banquet hall with its own tariff, menu, auxiliary rooms &amp; AV — rolled up into one unified Function Prospectus &amp; Tax Invoice.
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            data-testid="add-another-hall-btn"
                            onClick={() => setShowAddHallChooser((prev) => !prev)}
                            className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-lg text-xs inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>+ Add Another Hall</span>
                          </button>
                        </div>

                        {showAddHallChooser && (
                          <div
                            data-testid="add-hall-chooser-panel"
                            className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2.5 border-t border-slate-200"
                          >
                            {/* Option (a): Set Up Individually */}
                            <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-3">
                              <div>
                                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                                  <Plus className="w-3.5 h-3.5 text-teal-600" />
                                  <span>Set Up Individually</span>
                                </div>
                                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                                  Creates a fresh, completely independent Hall Card with default master tariff and blank Meal Sessions, Menu, Auxiliary Spaces &amp; AV Inclusions.
                                </p>
                              </div>
                              <button
                                type="button"
                                data-testid="add-hall-individually-btn"
                                onClick={handleAddHallIndividually}
                                className="w-full px-3 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold rounded-lg text-xs transition cursor-pointer"
                              >
                                Create Fresh Independent Hall
                              </button>
                            </div>

                            {/* Option (b): Copy Pricing & Tariff from Existing Hall */}
                            <div className="bg-white border border-teal-200 rounded-xl p-3.5 flex flex-col justify-between gap-3">
                              <div className="space-y-2">
                                <div className="flex items-center gap-1.5 text-xs font-bold text-teal-900">
                                  <Copy className="w-3.5 h-3.5 text-teal-600" />
                                  <span>Copy Pricing &amp; Tariff from Existing Hall</span>
                                </div>
                                <p className="text-[11px] text-slate-500 leading-relaxed">
                                  Clones <strong>only</strong> Billing Type, Menu Category, GST %, Published Tariff &amp; Concession %. Meal Sessions, Menu, Auxiliary Rooms &amp; AV remain blank and independent.
                                </p>
                                {allHallBookings.length > 1 && (
                                  <div>
                                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                                      Source Hall for Pricing &amp; Tariff
                                    </label>
                                    <select
                                      aria-label="Source Hall for Pricing and Tariff"
                                      value={copySourceHallId}
                                      onChange={(e) => setCopySourceHallId(e.target.value)}
                                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-teal-600 cursor-pointer"
                                    >
                                      {allHallBookings.map((h, i) => (
                                        <option key={h.id} value={h.id}>
                                          Hall #{i + 1}: {h.hallName} ({normalizeRateBillingType(h.rateBillingType)} · {formatINR(h.quotedBaseRate)})
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                data-testid="add-hall-copy-pricing-btn"
                                onClick={() => {
                                  const source =
                                    allHallBookings.find((h) => h.id === copySourceHallId) ||
                                    primaryHallSpec;
                                  handleAddHallWithCopiedPricing(source);
                                }}
                                className="w-full px-3 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-lg text-xs transition cursor-pointer"
                              >
                                {allHallBookings.length === 1
                                  ? `Clone Pricing & Tariff from ${primaryHallSpec.hallName}`
                                  : 'Add Hall with Copied Pricing & Tariff'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* TAB 03: CHRONOLOGICAL FOLLOW-UPS & REMARKS */}
            {activeTab === 'followups' && (
              <div className="space-y-4 animate-in fade-in duration-150">
                {/* Active Follow-Up Status Strip */}
                {!isCollaborator && (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <div>
                        <span className="text-[11px] font-semibold text-slate-500 block">Next Follow-Up Due</span>
                        <span className="font-mono tabular-nums font-bold text-slate-900">
                          {noFollowUpRequired
                            ? 'Closed'
                            : activeNextFollowUpDate
                            ? formatDisplayDate(activeNextFollowUpDate)
                            : 'Not Scheduled'}
                        </span>
                      </div>
                      <span className="text-slate-300 hidden sm:inline">|</span>
                      <div>
                        <span className="text-[11px] font-semibold text-slate-500 block">Follow-Up Status</span>
                        <span
                          className={`font-semibold ${
                            followUpDueState.status === 'OVERDUE'
                              ? 'text-rose-700'
                              : followUpDueState.status === 'DUE_TODAY'
                              ? 'text-amber-700'
                              : followUpDueState.status === 'UPCOMING'
                              ? 'text-emerald-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {followUpDueState.label}
                        </span>
                      </div>
                      <span className="text-slate-300 hidden sm:inline">|</span>
                      <div>
                        <span className="text-[11px] font-semibold text-slate-500 block">Logged Interactions</span>
                        <span className="font-mono tabular-nums font-bold text-slate-900">
                          {followUpList.length} {followUpList.length === 1 ? 'Entry' : 'Entries'}
                        </span>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={noFollowUpRequired}
                        disabled={liveEnquiry ? !canLogFollowUpEntry : isFieldEditLocked}
                        onChange={e => handleToggleNoFollowUpRequired(e.target.checked)}
                        className="rounded accent-teal-600"
                      />
                      <span>No Follow-Up Required</span>
                    </label>
                  </div>
                )}

                {/* NEW ENQUIRY MODE: Initial Remarks + 1st Follow-Up Setup (Creates Immutable Log #1 on Save) */}
                {!liveEnquiry ? (
                  <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <div>
                        <h3 className="text-xs font-bold text-slate-900">
                          Initial Call Summary &amp; First Follow-Up Schedule
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Logged as immutable Entry #1 stamped with your name and timestamp when the enquiry is saved.
                        </p>
                      </div>
                    </div>

                    {!isCollaborator && (
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="md:col-span-6">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Contact Channel
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {FOLLOW_UP_CHANNELS.map(ch => {
                              const active = newFollowUpChannel === ch;
                              return (
                                <button
                                  key={ch}
                                  type="button"
                                  disabled={isFieldEditLocked}
                                  onClick={() => setNewFollowUpChannel(ch)}
                                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-teal-600 border-teal-600 text-white'
                                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                                  }`}
                                >
                                  {ch === 'Phone Call' && <Phone className="w-3 h-3 shrink-0" />}
                                  {ch === 'WhatsApp' && <MessageSquare className="w-3 h-3 shrink-0" />}
                                  {ch === 'Email' && <Mail className="w-3 h-3 shrink-0" />}
                                  {ch === 'Site Visit' && <MapPin className="w-3 h-3 shrink-0" />}
                                  <span className="truncate">{ch}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="md:col-span-6">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Client Response Status
                          </label>
                          <select
                            value={newFollowUpResponse}
                            disabled={isFieldEditLocked}
                            onChange={e => setNewFollowUpResponse(e.target.value)}
                            className="w-full p-2 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs focus:border-teal-600 focus:outline-none"
                          >
                            {FOLLOW_UP_CLIENT_RESPONSES.map(resp => (
                              <option key={resp} value={resp}>
                                {resp}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-slate-800 font-bold text-xs mb-1">
                        Initial Enquiry Remarks *
                      </label>
                      <textarea
                        rows={3}
                        value={remarks}
                        disabled={isFieldEditLocked}
                        onChange={e => setRemarks(e.target.value)}
                        placeholder="Summarize client requirements, budget cues, dietary preferences, AV / stage needs, and discussion outcome..."
                        className="w-full p-2.5 bg-white border border-slate-200 rounded-lg text-slate-800 focus:border-teal-600 focus:outline-none text-xs"
                        required
                      />
                    </div>

                    {!isCollaborator && !noFollowUpRequired && (
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end pt-1">
                        <div className="sm:col-span-5">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            1st Follow-Up Date
                          </label>
                          <input
                            type="date"
                            min={todayStr}
                            max={eventDate}
                            value={activeNextFollowUpDate}
                            disabled={isFieldEditLocked || isPastEvent}
                            onChange={e => setActiveNextFollowUpDate(e.target.value)}
                            className="w-full p-2 bg-white border border-slate-200 rounded-lg text-slate-800 font-mono tabular-nums text-xs focus:border-teal-600 focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-7 text-[11px] text-slate-500 pb-2">
                          On this date, the booking will appear in the Follow-Up Command Center and Dashboard alerts to log Follow-Up #2.
                        </div>
                      </div>
                    )}
                  </section>
                ) : (
                  <>
                    {/* EXISTING BOOKING: Initial Operational Brief */}
                    <section className="bg-slate-50/70 border border-slate-200 rounded-xl p-3.5">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label className="text-slate-800 font-bold text-xs">
                          Operational Remarks (Initial Enquiry Brief)
                        </label>
                        {isFieldEditLocked && (
                          <span className="text-[11px] text-slate-500">Read-only unless Edit mode is active</span>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={remarks}
                        disabled={isFieldEditLocked}
                        onChange={e => setRemarks(e.target.value)}
                        placeholder="Client requirements, AV needs, dietary preferences, stage setup..."
                        className="w-full p-2.5 bg-white disabled:bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:border-teal-600 focus:outline-none text-xs"
                        required
                      />
                    </section>

                    {/* CLICKABLE VENUE BROCHURE MEDIA & ACTION LINKS */}
                    {!isCollaborator &&
                      (effectiveBrochure.allImages.length > 0 || effectiveBrochure.allLinks.length > 0) && (
                        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                            <div>
                              <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <BookOpen className="w-3.5 h-3.5 text-teal-600" />
                                <span>Venue Showcase Media &amp; Links ({selectedVenue?.name})</span>
                              </h3>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                Click any venue image to inspect full size or open property links shared with the guest.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setReprintProformaVersion(undefined);
                                setReprintPreviewDoc('ENQUIRY_SUMMARY');
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Share2 className="w-3 h-3" />
                              <span>Open Venue Showcase Kit</span>
                            </button>
                          </div>

                          {effectiveBrochure.allImages.length > 0 && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                              {effectiveBrochure.allImages.map((img: BrochureImageItem, idx: number) => (
                                <button
                                  key={img.id}
                                  type="button"
                                  onClick={() => setTab3LightboxIdx(idx)}
                                  className="group rounded-lg overflow-hidden border border-slate-200 bg-slate-50 text-left cursor-pointer hover:border-teal-300 transition-colors"
                                >
                                  <img
                                    src={img.url}
                                    alt={img.caption || 'Venue Photo'}
                                    className="w-full h-24 object-cover group-hover:scale-105 transition-transform duration-200"
                                  />
                                  <div className="px-2 py-1 bg-white border-t border-slate-100 flex items-center justify-between gap-1">
                                    <span className="text-[10px] font-medium text-slate-700 truncate">
                                      {img.caption || 'Venue Photo'}
                                    </span>
                                    <ImageIcon className="w-3 h-3 text-slate-400 shrink-0" />
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}

                          {effectiveBrochure.allLinks.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                              {effectiveBrochure.allLinks.map((lnk) => (
                                <a
                                  key={lnk.id}
                                  href={lnk.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-300 text-[11px] font-semibold text-teal-800 transition-colors"
                                >
                                  {lnk.kind === 'maps' ? (
                                    <MapPin className="w-3 h-3 text-teal-600" />
                                  ) : (
                                    <ExternalLink className="w-3 h-3 text-teal-600" />
                                  )}
                                  <span>{lnk.label}</span>
                                </a>
                              ))}
                            </div>
                          )}
                        </section>
                      )}

                    {/* PROFORMA INVOICE REVISION ARCHIVE (v1, v2, v3...) */}
                    {!isCollaborator && (liveEnquiry?.proformaRevisions?.length || 0) > 0 && (
                      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                            <History className="w-3.5 h-3.5 text-indigo-600" />
                            <span>
                              Proforma Revision Archive ({liveEnquiry!.proformaRevisions!.length})
                            </span>
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Click any version to preview or reprint exact quote snapshot
                          </span>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {[...(liveEnquiry!.proformaRevisions || [])]
                            .sort((a, b) => b.version - a.version)
                            .map((rev) => (
                              <button
                                key={rev.version}
                                type="button"
                                onClick={() => {
                                  setReprintProformaVersion(rev.version);
                                  setReprintPreviewDoc('PROFORMA_INVOICE');
                                }}
                                className="w-full px-4 py-2.5 text-left hover:bg-indigo-50/40 flex flex-wrap items-center justify-between gap-2 transition-colors cursor-pointer"
                              >
                                <div className="space-y-0.5 min-w-0">
                                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                                    <span className="font-mono font-bold text-indigo-700">
                                      v{rev.version}
                                    </span>
                                    <span className="text-slate-300">·</span>
                                    <span className="font-mono font-semibold text-slate-800">
                                      {rev.proformaNo}
                                    </span>
                                    <span className="text-slate-300">·</span>
                                    <span className="text-[11px] text-slate-600">
                                      {formatFollowUpTimestamp(rev.issuedAt)}
                                    </span>
                                    <span className="text-slate-300">·</span>
                                    <span className="text-[11px] text-slate-700 font-medium">
                                      {rev.issuedBy}
                                    </span>
                                    {rev.channel && (
                                      <>
                                        <span className="text-slate-300">·</span>
                                        <span className="text-[11px] text-slate-500">{rev.channel}</span>
                                      </>
                                    )}
                                  </div>
                                  {rev.revisionReason && (
                                    <p className="text-[11px] text-amber-800">{rev.revisionReason}</p>
                                  )}
                                </div>
                                <div className="text-right shrink-0">
                                  <span className="font-mono font-bold text-slate-900 tabular-nums text-xs block">
                                    {formatINR(rev.finalBillValue)}
                                  </span>
                                  {typeof rev.deltaFromPrevious === 'number' &&
                                    rev.deltaFromPrevious !== 0 && (
                                      <span
                                        className={`font-mono text-[10px] font-semibold tabular-nums ${
                                          rev.deltaFromPrevious > 0
                                            ? 'text-indigo-700'
                                            : 'text-emerald-700'
                                        }`}
                                      >
                                        {rev.deltaFromPrevious > 0 ? '+' : '-'}
                                        {formatINR(Math.abs(rev.deltaFromPrevious))} vs v
                                        {rev.version - 1}
                                      </span>
                                    )}
                                </div>
                              </button>
                            ))}
                        </div>
                      </section>
                    )}

                    {/* DISPATCH & COMMUNICATIONS HISTORY LOG */}
                    {!isCollaborator && (liveEnquiry?.communicationsLog?.length || 0) > 0 && (
                      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            Guest Communications &amp; Dispatch History ({liveEnquiry!.communicationsLog!.length})
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Chronological log of Venue Kits &amp; Proforma Invoices sent
                          </span>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {[...(liveEnquiry!.communicationsLog || [])]
                            .sort((a, b) => (b.sentAt || '').localeCompare(a.sentAt || ''))
                            .map((entry) => (
                              <div key={entry.id} className="px-4 py-2.5 space-y-1 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                  <div className="flex flex-wrap items-center gap-x-1.5 text-slate-700">
                                    <span className="font-bold text-teal-800">{entry.summary}</span>
                                    <span className="text-slate-300">·</span>
                                    <span className="font-medium text-slate-600">{entry.channel}</span>
                                    <span className="text-slate-300">·</span>
                                    <span className="text-slate-500">{entry.sentBy}</span>
                                  </div>
                                  <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                                    {formatFollowUpTimestamp(entry.sentAt)}
                                  </span>
                                </div>
                                {entry.notes && (
                                  <p className="text-[11px] text-slate-600">{entry.notes}</p>
                                )}
                                {entry.proformaVersion && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReprintProformaVersion(entry.proformaVersion);
                                      setReprintPreviewDoc('PROFORMA_INVOICE');
                                    }}
                                    className="text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                                  >
                                    View Archived Proforma v{entry.proformaVersion} →
                                  </button>
                                )}
                              </div>
                            ))}
                        </div>
                      </section>
                    )}

                    {/* LOG NEXT FOLLOW-UP COMPOSER */}
                    {!isCollaborator && canLogFollowUpEntry && (
                      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                          <div>
                            <h3 className="text-xs font-bold text-slate-900">
                              Log Follow-Up #{followUpList.length + 1}
                            </h3>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Record today&apos;s client discussion and set the next follow-up date. Saved entries are permanently locked.
                            </p>
                          </div>
                          <span className="text-[11px] text-slate-500">
                            Logging as <strong className="text-slate-800">{currentUser?.name || 'Sales Executive'}</strong>
                          </span>
                        </div>

                        {followUpComposerError && (
                          <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 font-medium flex items-center gap-2">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600" />
                            <span>{followUpComposerError}</span>
                          </div>
                        )}

                        {followUpSuccessNotice && (
                          <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 font-medium flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2">
                              <CheckCircle className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                              <span>{followUpSuccessNotice}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setFollowUpSuccessNotice('')}
                              className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-950 cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                          <div className="md:col-span-6">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Interaction Channel *
                            </label>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                              {FOLLOW_UP_CHANNELS.map(ch => {
                                const active = newFollowUpChannel === ch;
                                return (
                                  <button
                                    key={ch}
                                    type="button"
                                    onClick={() => setNewFollowUpChannel(ch)}
                                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                      active
                                        ? 'bg-teal-600 border-teal-600 text-white'
                                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                                    }`}
                                  >
                                    {ch === 'Phone Call' && <Phone className="w-3 h-3 shrink-0" />}
                                    {ch === 'WhatsApp' && <MessageSquare className="w-3 h-3 shrink-0" />}
                                    {ch === 'Email' && <Mail className="w-3 h-3 shrink-0" />}
                                    {ch === 'Site Visit' && <MapPin className="w-3 h-3 shrink-0" />}
                                    <span className="truncate">{ch}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="md:col-span-6">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Client Response Status *
                            </label>
                            <select
                              value={newFollowUpResponse}
                              onChange={e => setNewFollowUpResponse(e.target.value)}
                              className="w-full p-2 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs focus:border-teal-600 focus:outline-none"
                            >
                              {FOLLOW_UP_CLIENT_RESPONSES.map(resp => (
                                <option key={resp} value={resp}>
                                  {resp}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Follow-Up #{followUpList.length + 1} Remarks *
                          </label>
                          <textarea
                            rows={2}
                            value={newFollowUpRemark}
                            onChange={e => {
                              setNewFollowUpRemark(e.target.value);
                              if (followUpComposerError) setFollowUpComposerError('');
                            }}
                            placeholder={`Enter discussion summary, client feedback, rate negotiations, or next commitment for Follow-Up #${followUpList.length + 1}...`}
                            className="w-full p-2.5 bg-white border border-slate-200 rounded-lg text-slate-800 focus:border-teal-600 focus:outline-none text-xs"
                          />
                        </div>

                        <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
                          <div className="flex flex-wrap items-end gap-4">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Next Follow-Up Date {!newFollowUpCloseCycle && '*'}
                              </label>
                              <input
                                type="date"
                                min={todayStr}
                                max={eventDate}
                                value={newFollowUpCloseCycle ? '' : newFollowUpNextDate}
                                disabled={newFollowUpCloseCycle}
                                onChange={e => {
                                  setNewFollowUpNextDate(e.target.value);
                                  if (followUpComposerError) setFollowUpComposerError('');
                                }}
                                className="p-2 bg-white disabled:bg-slate-100 border border-slate-200 rounded-lg text-slate-800 font-mono tabular-nums text-xs focus:border-teal-600 focus:outline-none"
                              />
                            </div>

                            <label className="flex items-center gap-1.5 text-xs text-slate-600 pb-2 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={newFollowUpCloseCycle}
                                onChange={e => setNewFollowUpCloseCycle(e.target.checked)}
                                className="rounded accent-teal-600"
                              />
                              <span>Close follow-up cycle (no further follow-up needed)</span>
                            </label>
                          </div>

                          <button
                            type="button"
                            onClick={handleLogNextFollowUp}
                            className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Log Follow-Up #{followUpList.length + 1}</span>
                          </button>
                        </div>
                      </section>
                    )}

                    {/* IMMUTABLE CHRONOLOGICAL FOLLOW-UP HISTORY */}
                    {!isCollaborator && (
                      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-800">
                            Chronological Follow-Up History
                          </span>
                          <span className="text-[11px] text-slate-500 flex items-center gap-1">
                            <Lock className="w-3 h-3 text-slate-400" />
                            <span>Past entries are immutable &amp; audit-stamped</span>
                          </span>
                        </div>

                        {followUpList.length === 0 ? (
                          <div className="p-5 text-center text-xs text-slate-500">
                            No follow-up interactions logged yet. Use the composer above to record the first follow-up call and schedule the next date.
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-100">
                            {followUpList.map(item => (
                              <div key={item.id} className="px-4 py-3 space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-600">
                                    <span className="font-bold text-teal-800 font-mono tabular-nums">
                                      Log #{item.index}
                                    </span>
                                    <span className="text-slate-300">·</span>
                                    <span className="font-mono tabular-nums text-slate-700">
                                      {formatFollowUpTimestamp(item.loggedAt || item.date)}
                                    </span>
                                    {item.loggedBy && (
                                      <>
                                        <span className="text-slate-300">·</span>
                                        <span className="font-semibold text-slate-800">{item.loggedBy}</span>
                                      </>
                                    )}
                                    {item.channel && (
                                      <>
                                        <span className="text-slate-300">·</span>
                                        <span className="font-medium text-slate-700">{item.channel}</span>
                                      </>
                                    )}
                                    {item.clientResponse && (
                                      <>
                                        <span className="text-slate-300">·</span>
                                        <span className="text-slate-600">{item.clientResponse}</span>
                                      </>
                                    )}
                                  </div>

                                  <span className="text-[11px] text-slate-400 flex items-center gap-1 shrink-0">
                                    <Lock className="w-3 h-3" />
                                    <span>Locked</span>
                                  </span>
                                </div>

                                <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
                                  {item.remark}
                                </p>

                                <div className="text-[11px] text-slate-500">
                                  {item.nextFollowUpDate ? (
                                    <span>
                                      Next Follow-Up Set:{' '}
                                      <strong className="font-mono tabular-nums text-teal-800">
                                        {formatDisplayDate(item.nextFollowUpDate)}
                                      </strong>
                                    </span>
                                  ) : (
                                    <span className="text-slate-500">Follow-up cycle closed after this entry</span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* UNIFIED STICKY BOTTOM FOOTER BAR (Pinned Outside Scrollable Body) */}
          <div className="relative z-30 px-5 py-2.5 bg-slate-50 border-t border-sky-200/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
            {/* Left: Cancel + Morphing Edit <-> Save Changes Button (Pre-FP Tier 1-3) */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-xl border border-slate-200 bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel
              </button>

              {canTogglePreFpEdit && (
                <button
                  type="button"
                  data-testid="pre-fp-edit-save-btn"
                  disabled={
                    isSavingPreFpEdits ||
                    isAcquiringSlotLock ||
                    (isPreFpEditing && conflictInfo.hasHardConflict)
                  }
                  onClick={() => void handleTogglePreFpEditOrSave()}
                  title={
                    isPreFpEditing
                      ? conflictInfo.hasHardConflict
                        ? 'Resolve slot conflict before saving changes'
                        : 'Save changes without advancing lifecycle stage'
                      : 'Unlock fields to edit this booking'
                  }
                  className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    isPreFpEditing
                      ? 'bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 text-white shadow-sm shadow-emerald-600/20 cursor-pointer disabled:cursor-not-allowed'
                      : 'bg-white hover:bg-teal-50 text-teal-800 border border-teal-300 cursor-pointer'
                  }`}
                >
                  {isPreFpEditing ? (
                    <>
                      <Save className="w-3.5 h-3.5 shrink-0" />
                      <span>{isSavingPreFpEdits ? 'Saving...' : 'Save Changes'}</span>
                    </>
                  ) : (
                    <>
                      <Edit2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Edit</span>
                    </>
                  )}
                </button>
              )}

              {/* STAGE 1: Single Unified "Share Venue Showcase Kit" Dropdown Button */}
              {liveEnquiry &&
                !isCollaborator &&
                !isPublishedLocked &&
                primaryLifecycleAction.stage === 'STAGE_1_PROFORMA' && (
                  <div className="relative">
                    <button
                      type="button"
                      data-testid="stage1-share-kit-btn"
                      onClick={() => setStage1ShareMenuOpen((prev) => !prev)}
                      className="px-3.5 py-2 text-xs font-bold rounded-xl bg-white hover:bg-teal-50 text-teal-800 border border-teal-300 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Share2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span>Share Showcase Kit</span>
                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    </button>

                    {stage1ShareMenuOpen && stage1SharePayload && (
                      <div className="absolute left-0 bottom-full mb-2 w-60 rounded-xl bg-white border border-slate-200 shadow-2xl py-1.5 z-60 text-xs">
                        <a
                          href={`https://wa.me/${(() => {
                            const digits = (liveEnquiry.guestMobileMain || '').replace(/[^\d]/g, '');
                            return digits.length === 10 ? `91${digits}` : digits;
                          })()}?text=${encodeURIComponent(stage1SharePayload.body)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            logShowcaseKitShare(liveEnquiry.id, {
                              channel: 'WhatsApp',
                              includeIndicativeBallpark:
                                liveEnquiry.showcaseOptions?.includeIndicativeBallpark ??
                                effectiveBrochure.defaultIncludeIndicativeBallpark,
                              siteVisitScheduledAt: liveEnquiry.showcaseOptions?.siteVisitScheduledAt,
                              siteVisitDate: liveEnquiry.showcaseOptions?.siteVisitDate,
                              siteVisitTime: liveEnquiry.showcaseOptions?.siteVisitTime,
                              siteVisitContact: liveEnquiry.showcaseOptions?.siteVisitContact,
                              imagesShared: effectiveBrochure.allImages,
                              linksShared: effectiveBrochure.allLinks,
                            });
                            setStage1ShareMenuOpen(false);
                            setLifecycleNotice('Venue Showcase Kit shared via WhatsApp and logged.');
                          }}
                          className="w-full px-3.5 py-2 hover:bg-emerald-50 text-slate-800 flex items-center gap-2 font-medium"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Send via WhatsApp</span>
                        </a>
                        <a
                          href={`mailto:${encodeURIComponent(liveEnquiry.email || '')}?subject=${encodeURIComponent(
                            stage1SharePayload.subject
                          )}&body=${encodeURIComponent(stage1SharePayload.body)}`}
                          onClick={() => {
                            logShowcaseKitShare(liveEnquiry.id, {
                              channel: 'Email',
                              includeIndicativeBallpark:
                                liveEnquiry.showcaseOptions?.includeIndicativeBallpark ??
                                effectiveBrochure.defaultIncludeIndicativeBallpark,
                              siteVisitScheduledAt: liveEnquiry.showcaseOptions?.siteVisitScheduledAt,
                              siteVisitDate: liveEnquiry.showcaseOptions?.siteVisitDate,
                              siteVisitTime: liveEnquiry.showcaseOptions?.siteVisitTime,
                              siteVisitContact: liveEnquiry.showcaseOptions?.siteVisitContact,
                              imagesShared: effectiveBrochure.allImages,
                              linksShared: effectiveBrochure.allLinks,
                            });
                            setStage1ShareMenuOpen(false);
                            setLifecycleNotice('Venue Showcase Kit opened in Email composer and logged.');
                          }}
                          className="w-full px-3.5 py-2 hover:bg-sky-50 text-slate-800 flex items-center gap-2 font-medium"
                        >
                          <Mail className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                          <span>Send via Email</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            generateEnquirySummaryPdf(liveEnquiry, activeUnit, {
                              download: true,
                              inclusionsMaster,
                              brochure: effectiveBrochure,
                              includeIndicativeBallpark:
                                liveEnquiry.showcaseOptions?.includeIndicativeBallpark ??
                                effectiveBrochure.defaultIncludeIndicativeBallpark,
                              siteVisitScheduledAt: liveEnquiry.showcaseOptions?.siteVisitScheduledAt,
                              siteVisitDate: liveEnquiry.showcaseOptions?.siteVisitDate,
                              siteVisitTime: liveEnquiry.showcaseOptions?.siteVisitTime,
                              siteVisitContact: liveEnquiry.showcaseOptions?.siteVisitContact,
                            });
                            logShowcaseKitShare(liveEnquiry.id, {
                              channel: 'PDF',
                              includeIndicativeBallpark:
                                liveEnquiry.showcaseOptions?.includeIndicativeBallpark ??
                                effectiveBrochure.defaultIncludeIndicativeBallpark,
                              siteVisitScheduledAt: liveEnquiry.showcaseOptions?.siteVisitScheduledAt,
                              siteVisitDate: liveEnquiry.showcaseOptions?.siteVisitDate,
                              siteVisitTime: liveEnquiry.showcaseOptions?.siteVisitTime,
                              siteVisitContact: liveEnquiry.showcaseOptions?.siteVisitContact,
                              imagesShared: effectiveBrochure.allImages,
                              linksShared: effectiveBrochure.allLinks,
                            });
                            setStage1ShareMenuOpen(false);
                            setLifecycleNotice('Venue Showcase Kit PDF downloaded and logged.');
                          }}
                          className="w-full px-3.5 py-2 hover:bg-indigo-50 text-slate-800 flex items-center gap-2 font-medium text-left cursor-pointer"
                        >
                          <FileDown className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span>Download / Print PDF</span>
                        </button>
                        <div className="my-1 border-t border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            setStage1ShareMenuOpen(false);
                            setReprintProformaVersion(undefined);
                            setReprintPreviewDoc('ENQUIRY_SUMMARY');
                          }}
                          className="w-full px-3.5 py-2 hover:bg-slate-50 text-teal-800 flex items-center gap-2 font-semibold text-left cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span>Preview Full Brochure &amp; Options</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

              {/* STAGE 2+ PRE-FP: Surface Revised Proforma button ONLY when commercial terms were actually modified (unchanged Reprint lives solely in the Split Action menu) */}
              {liveEnquiry &&
                !isCollaborator &&
                !isPublishedLocked &&
                !isCancelledBooking &&
                !isFrozen &&
                !isPastEvent &&
                primaryLifecycleAction.stage !== 'STAGE_1_PROFORMA' &&
                proformaActionState.currentVersion >= 1 &&
                proformaActionState.state === 'SEND_REVISED' && (
                  <button
                    type="button"
                    data-testid="dynamic-proforma-btn"
                    onClick={() => void handleDynamicProformaActionClick()}
                    title={`Quote edited (${proformaActionState.deltaFromLatest >= 0 ? '+' : '-'}${formatINR(
                      Math.abs(proformaActionState.deltaFromLatest)
                    )} vs v${proformaActionState.currentVersion}) — Issue Revised Proforma v${
                      proformaActionState.nextVersion
                    }`}
                    className="px-3.5 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
                  >
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    <span>Send Revised Proforma (v{proformaActionState.nextVersion})</span>
                  </button>
                )}
            </div>

            {/* Center: Single Consolidated Ledger Strip (Crisp Single-Line Desktop, Zero Wrapping/Clipping) */}
            <div className="flex-1 flex items-center justify-center min-w-0 overflow-x-auto">
              {isCollaborator ? (
                <div className="flex items-center gap-2 text-xs whitespace-nowrap">
                  <span className="text-slate-500 font-semibold">Commercial Ledger:</span>
                  <span className="font-mono text-amber-800 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    REDACTED
                  </span>
                </div>
              ) : (
                <div className="flex flex-nowrap items-center justify-center gap-x-2.5 lg:gap-x-3.5 text-xs font-sans tabular-nums">
                  <div className="flex flex-col shrink-0 whitespace-nowrap">
                    <span className="text-[10px] font-semibold text-slate-500 leading-tight">
                      {allHallBookings.length > 1 ? `Total Pax (${allHallBookings.length} Halls)` : 'Guaranteed Pax'}
                    </span>
                    <span className="font-bold text-slate-900 leading-tight" data-testid="footer-total-pax">
                      {totalCombinedPax} Pax
                    </span>
                  </div>
                  <span className="text-slate-300 shrink-0">|</span>
                  <div className="flex flex-col shrink-0 whitespace-nowrap">
                    <span className="text-[10px] font-semibold text-slate-500 leading-tight">
                      {allHallBookings.length > 1 ? 'Hall #1 Base' : 'Base Subtotal'}
                    </span>
                    <span className="font-bold text-slate-900 leading-tight">{formatINR(baseSubtotal)}</span>
                  </div>
                  {extraHallsPreTaxSubtotal > 0 && (
                    <>
                      <span className="text-slate-300 shrink-0">|</span>
                      <div className="flex flex-col shrink-0 whitespace-nowrap">
                        <span className="text-[10px] font-semibold text-teal-700 leading-tight">
                          +{extraHallBookings.length} {extraHallBookings.length === 1 ? 'Hall' : 'Halls'}
                        </span>
                        <span className="font-bold text-teal-900 leading-tight" data-testid="footer-extra-halls-subtotal">
                          {formatINR(extraHallsPreTaxSubtotal)}
                        </span>
                      </div>
                    </>
                  )}
                  {additionalHallsSubtotal > 0 && (
                    <>
                      <span className="text-slate-300 shrink-0">|</span>
                      <div className="flex flex-col shrink-0 whitespace-nowrap">
                        <span className="text-[10px] font-semibold text-slate-500 leading-tight">Aux. Spaces</span>
                        <span className="font-bold text-slate-900 leading-tight">{formatINR(additionalHallsSubtotal)}</span>
                      </div>
                    </>
                  )}
                  {additionalSessionsSubtotal > 0 && (
                    <>
                      <span className="text-slate-300 shrink-0">|</span>
                      <div className="flex flex-col shrink-0 whitespace-nowrap">
                        <span className="text-[10px] font-semibold text-teal-700 leading-tight">
                          Addl. Sessions ({additionalSessions.length})
                        </span>
                        <span className="font-bold text-teal-900 leading-tight">
                          {formatINR(additionalSessionsSubtotal)}
                        </span>
                      </div>
                    </>
                  )}
                  {inclusionsSubtotal > 0 && (
                    <>
                      <span className="text-slate-300 shrink-0">|</span>
                      <div className="flex flex-col shrink-0 whitespace-nowrap">
                        <span className="text-[10px] font-semibold text-indigo-600 leading-tight">Add-Ons</span>
                        <span className="font-bold text-indigo-900 leading-tight">{formatINR(inclusionsSubtotal)}</span>
                      </div>
                    </>
                  )}
                  <span className="text-slate-300 shrink-0">|</span>
                  <div className="flex flex-col shrink-0 whitespace-nowrap">
                    <span className="text-[10px] font-semibold text-slate-500 leading-tight">
                      {allHallBookings.length > 1 ? 'Total GST' : `GST (${taxRatePercent}%)`}
                    </span>
                    <span className="font-bold text-amber-800 leading-tight" data-testid="footer-total-gst">
                      {formatINR(totalApplicableGst)}
                    </span>
                  </div>
                  <span className="text-slate-300 shrink-0">|</span>
                  <div className="flex flex-col shrink-0 whitespace-nowrap">
                    <span className="text-[10px] font-semibold text-teal-700 leading-tight">Final Billed Value</span>
                    <span className="font-extrabold text-teal-900 text-sm leading-tight" data-testid="footer-final-billed-value">
                      {formatINR(computedFinalBillValue)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Right: Balance-Aware Payment Action + 75% / 25% Split Dynamic Lifecycle Action Button */}
            <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
              {/* Zero-Balance Rule: Show non-clickable Paid in Full status when balance === 0; render Collect button ONLY when balanceDue > 0 with pending balance on the label */}
              {liveEnquiry &&
                !isCancelledBooking &&
                !isCollaborator &&
                paymentContext.isPaidInFull && (
                  <span
                    data-testid="workspace-paid-in-full-status"
                    className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap font-sans tabular-nums"
                    title={
                      paymentContext.excessCredit > 0
                        ? `Paid in full with ${formatINR(paymentContext.excessCredit)} excess credit on account`
                        : 'Entire billed amount paid — zero outstanding balance'
                    }
                  >
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      Paid in Full
                      {paymentContext.excessCredit > 0
                        ? ` · Credit ${formatINR(paymentContext.excessCredit)}`
                        : ''}
                    </span>
                  </span>
                )}

              {liveEnquiry &&
                canCollectDailyPayment &&
                paymentContext.canCollect &&
                !isFrozen &&
                !isCancelledBooking &&
                primaryLifecycleAction.actionKey !== 'collect_advance' &&
                primaryLifecycleAction.actionKey !== 'save_enquiry' && (
                  <button
                    type="button"
                    data-testid="workspace-payment-action-btn"
                    onClick={() => {
                      setAdvanceModalEnquiry(liveEnquiry);
                      setIsAdvanceModalOpen(true);
                    }}
                    className={`px-3 py-2.5 font-bold rounded-xl text-xs flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap tabular-nums ${
                      paymentContext.isPostInvoiceSettlement
                        ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-300'
                        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                    }`}
                    title={
                      paymentContext.isPostInvoiceSettlement
                        ? `Collect remaining invoice balance of ${formatINR(paymentContext.balanceDue)}`
                        : `Collect advance payment (Pending Balance: ${formatINR(paymentContext.balanceDue)})`
                    }
                  >
                    <Receipt className="w-3.5 h-3.5 shrink-0" />
                    <span>{paymentContext.actionLabelWithBalance}</span>
                  </button>
                )}

              {/* New Enquiry Tab Gate: Hide Save Enquiry completely on Tabs 01 & 02; show exclusively on Tab 03 (Communications & Follow-Ups) */}
              {(!liveEnquiry && activeTab !== 'followups') ? null : (
                <div className="relative shrink-0" ref={lifecycleMenuRef}>
                  {!liveEnquiry ? (
                    /* Stage 0 Unsaved Draft: Clean single Save Enquiry CTA without dead split chevron */
                    <button
                      type="button"
                      data-testid="lifecycle-primary-btn"
                      data-stage={primaryLifecycleAction.stage}
                      disabled={!primaryLifecycleAction.enabled || isAcquiringSlotLock || (!isPastEvent && hasAnyHardConflict)}
                      title={
                        !isPastEvent && hasAnyHardConflict
                          ? 'Resolve hall slot conflict before saving'
                          : primaryLifecycleAction.disabledTooltip || primaryLifecycleAction.label
                      }
                      onClick={() => void handlePrimaryLifecycleClick()}
                      className={`min-w-[200px] px-4 py-2.5 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md shadow-slate-900/10 transition whitespace-nowrap ${
                        !isPastEvent && hasAnyHardConflict
                          ? 'bg-rose-100 text-rose-700 border border-rose-300 cursor-not-allowed'
                          : !primaryLifecycleAction.enabled || isAcquiringSlotLock
                          ? 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed'
                          : 'bg-teal-600 hover:bg-teal-700 text-white cursor-pointer'
                      }`}
                    >
                      {!isPastEvent && hasAnyHardConflict ? (
                        <>
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>Slot Conflict — Blocked</span>
                        </>
                      ) : (
                        <>
                          <Zap className="w-3.5 h-3.5 shrink-0" />
                          <span>{isAcquiringSlotLock ? 'Validating Slot...' : primaryLifecycleAction.label}</span>
                        </>
                      )}
                    </button>
                  ) : (
                    (() => {
                      const hasGovernanceActions =
                        canVoidActiveInvoice || canReinstateThisBooking || canCancelThisBooking;
                      const hasSplitMenuActions =
                        completedReprintItems.length > 0 || hasGovernanceActions;

                      const primaryButtonLabel = isAcquiringSlotLock
                        ? 'Validating Slot...'
                        : primaryLifecycleAction.actionKey === 'send_proforma'
                        ? proformaActionState.label
                        : primaryLifecycleAction.actionKey === 'collect_advance' &&
                          paymentContext.balanceDue > 0
                        ? paymentContext.actionLabelWithBalance
                        : primaryLifecycleAction.label;

                      // Determine right-side chevron styling so it stays high-contrast and clickable across ALL existing booking states
                      const chevronToneClass =
                        !hasSplitMenuActions || isAcquiringSlotLock
                          ? 'bg-slate-200 text-slate-400 border-slate-300 cursor-not-allowed'
                          : isFrozen || (!isPastEvent && !isCancelledBooking && hasAnyHardConflict)
                          ? 'bg-slate-800 hover:bg-slate-900 text-white border-slate-700 cursor-pointer'
                          : isCancelledBooking
                          ? canReinstateThisBooking
                            ? 'bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-500/50 cursor-pointer'
                            : 'bg-slate-800 hover:bg-slate-900 text-white border-slate-700 cursor-pointer'
                          : primaryLifecycleAction.enabled
                          ? primaryLifecycleAction.tone === 'amber'
                            ? 'bg-amber-700 hover:bg-amber-800 text-white border-amber-500/50 cursor-pointer'
                            : primaryLifecycleAction.tone === 'emerald'
                            ? 'bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-500/50 cursor-pointer'
                            : primaryLifecycleAction.tone === 'indigo'
                            ? 'bg-indigo-700 hover:bg-indigo-800 text-white border-indigo-500/50 cursor-pointer'
                            : 'bg-teal-700 hover:bg-teal-800 text-white border-teal-500/50 cursor-pointer'
                          : 'bg-slate-800 hover:bg-slate-900 text-white border-slate-700 cursor-pointer';

                      return (
                        <div className="min-w-[240px] sm:min-w-[270px] flex items-stretch rounded-xl shadow-md shadow-slate-900/10">
                          {/* Left 75% Primary Action Segment */}
                          {isFrozen ? (
                            <button
                              type="button"
                              disabled
                              title="Sealed by Night Audit — Locked for all roles"
                              className="flex-1 px-3.5 py-2.5 bg-slate-200 text-slate-600 font-bold rounded-l-xl text-xs flex items-center justify-center gap-1.5 cursor-not-allowed border border-r-0 border-slate-300 whitespace-nowrap"
                            >
                              <Lock className="w-3.5 h-3.5 shrink-0" />
                              <span>Sealed by Night Audit</span>
                            </button>
                          ) : !isPastEvent && !isCancelledBooking && hasAnyHardConflict ? (
                            <button
                              type="button"
                              disabled
                              className="flex-1 px-3.5 py-2.5 bg-rose-100 text-rose-700 border border-r-0 border-rose-300 font-bold rounded-l-xl text-xs flex items-center justify-center gap-1.5 cursor-not-allowed whitespace-nowrap"
                            >
                              <Lock className="w-3.5 h-3.5 shrink-0" />
                              <span>Slot Conflict — Blocked</span>
                            </button>
                          ) : isCancelledBooking ? (
                            canReinstateThisBooking ? (
                              <button
                                type="button"
                                data-testid="workspace-reinstate-primary-btn"
                                onClick={() => {
                                  setIsLifecycleMenuOpen(false);
                                  setGovernanceReason('');
                                  setGovernanceError(null);
                                  setGovernanceModal({ type: 'reinstate_booking' });
                                }}
                                className="flex-1 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-l-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                              >
                                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                <span>Reinstate Booking</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="flex-1 px-3.5 py-2.5 bg-rose-50 text-rose-700 border border-r-0 border-rose-200 font-bold rounded-l-xl text-xs flex items-center justify-center gap-1.5 cursor-not-allowed whitespace-nowrap"
                              >
                                <Ban className="w-3.5 h-3.5 shrink-0" />
                                <span>Booking Cancelled</span>
                              </button>
                            )
                          ) : (
                            <button
                              type="button"
                              data-testid="lifecycle-primary-btn"
                              data-stage={primaryLifecycleAction.stage}
                              disabled={!primaryLifecycleAction.enabled || isAcquiringSlotLock}
                              title={primaryLifecycleAction.disabledTooltip || primaryButtonLabel}
                              onClick={() => void handlePrimaryLifecycleClick()}
                              className={`flex-1 px-3.5 py-2.5 font-bold text-xs flex items-center justify-center gap-1.5 transition rounded-l-xl whitespace-nowrap tabular-nums ${
                                !primaryLifecycleAction.enabled || isAcquiringSlotLock
                                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed border border-r-0 border-slate-300'
                                  : primaryLifecycleAction.tone === 'amber'
                                  ? 'bg-amber-600 hover:bg-amber-700 text-white cursor-pointer'
                                  : primaryLifecycleAction.tone === 'emerald'
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                                  : primaryLifecycleAction.tone === 'indigo'
                                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                                  : 'bg-teal-600 hover:bg-teal-700 text-white cursor-pointer'
                              }`}
                            >
                              {primaryLifecycleAction.actionKey === 'event_closed' ? (
                                <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                              ) : !primaryLifecycleAction.enabled ? (
                                <Lock className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <Zap className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span className="truncate">{primaryButtonLabel}</span>
                            </button>
                          )}

                          {/* Right 25% Nested History, Reprint & Governance Dropdown Trigger */}
                          <button
                            type="button"
                            data-testid="lifecycle-reprint-trigger"
                            disabled={!hasSplitMenuActions || isAcquiringSlotLock}
                            title={
                              !hasSplitMenuActions
                                ? completedReprintState.disabledTooltip || 'No completed actions available yet'
                                : 'Reprint documents & management actions'
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              setIsLifecycleMenuOpen(prev => !prev);
                            }}
                            aria-label="Reprint documents and actions"
                            aria-expanded={isLifecycleMenuOpen}
                            className={`w-12 px-2 py-2.5 border-l rounded-r-xl transition flex items-center justify-center gap-1 text-[11px] font-bold shrink-0 ${chevronToneClass}`}
                          >
                            <ChevronDown
                              className={`w-4 h-4 transition-transform ${isLifecycleMenuOpen ? 'rotate-180' : ''}`}
                            />
                          </button>
                        </div>
                      );
                    })()
                  )}

                  {/* Upward Completed Actions Reprint & Management Governance Dropdown */}
                  {isLifecycleMenuOpen &&
                    (completedReprintItems.length > 0 ||
                      canVoidActiveInvoice ||
                      canReinstateThisBooking ||
                      canCancelThisBooking) && (
                      <div
                        className="absolute right-0 bottom-full mb-2 w-80 max-w-[calc(100vw-2rem)] max-h-[65vh] overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-2xl p-1.5 z-[75] space-y-1"
                        data-testid="lifecycle-reprint-menu"
                      >
                        {completedReprintItems.length > 0 && (
                          <>
                            <div className="px-2.5 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 flex items-center justify-between">
                              <span>Completed Actions — Reprint</span>
                              <span className="font-mono text-slate-500">
                                {completedReprintItems.length} Available
                              </span>
                            </div>

                            {completedReprintItems.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  setIsLifecycleMenuOpen(false);
                                  setReprintProformaVersion(undefined);
                                  setReprintPreviewDoc(item.id);
                                }}
                                className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-50 flex items-start justify-between gap-2 transition-colors cursor-pointer"
                              >
                                <div className="flex items-start gap-2 min-w-0">
                                  <FileCheck className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                                  <div className="min-w-0">
                                    <span className="text-xs font-semibold text-slate-800 block truncate">
                                      {item.label}
                                    </span>
                                    <span className="text-[10px] text-slate-500 block truncate">
                                      {item.subtitle}
                                    </span>
                                  </div>
                                </div>
                                <span className="text-[10px] font-mono text-slate-400 shrink-0 mt-0.5">
                                  Stage {item.stageRequired}
                                </span>
                              </button>
                            ))}
                          </>
                        )}

                        {(canVoidActiveInvoice || canReinstateThisBooking || canCancelThisBooking) && (
                          <div className="pt-1 border-t border-slate-200 space-y-1">
                            <div className="px-2.5 py-1 text-[10px] font-bold text-rose-500 uppercase tracking-wider">
                              Management Governance (Reason Required)
                            </div>

                            {canVoidActiveInvoice && paymentContext.latestTaxInvoice && (
                              <button
                                type="button"
                                data-testid="workspace-void-invoice-menu-btn"
                                onClick={() => {
                                  setIsLifecycleMenuOpen(false);
                                  setGovernanceReason('');
                                  setGovernanceError(null);
                                  setGovernanceModal({ type: 'void_invoice' });
                                }}
                                className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-rose-50 flex items-start gap-2 transition-colors cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <span className="text-xs font-bold text-rose-800 block truncate">
                                    Void Tax Invoice
                                  </span>
                                  <span className="text-[10px] text-rose-600 block truncate font-mono">
                                    #{paymentContext.latestTaxInvoice.invoiceNo} · Archive as VOID &amp; unlock re-billing
                                  </span>
                                </div>
                              </button>
                            )}

                            {canReinstateThisBooking && (
                              <button
                                type="button"
                                data-testid="workspace-reinstate-menu-btn"
                                onClick={() => {
                                  setIsLifecycleMenuOpen(false);
                                  setGovernanceReason('');
                                  setGovernanceError(null);
                                  setGovernanceModal({ type: 'reinstate_booking' });
                                }}
                                className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-emerald-50 flex items-start gap-2 transition-colors cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <span className="text-xs font-bold text-emerald-800 block truncate">
                                    Reinstate Cancelled Booking
                                  </span>
                                  <span className="text-[10px] text-emerald-700 block truncate">
                                    Re-verify hall availability &amp; restore reservation
                                  </span>
                                </div>
                              </button>
                            )}

                            {canCancelThisBooking && (
                              <button
                                type="button"
                                data-testid="workspace-cancel-booking-menu-btn"
                                onClick={() => {
                                  setIsLifecycleMenuOpen(false);
                                  setGovernanceReason('');
                                  setGovernanceError(null);
                                  setGovernanceModal({ type: 'cancel_booking' });
                                }}
                                className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-rose-50 flex items-start gap-2 transition-colors cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <span className="text-xs font-bold text-rose-800 block truncate">
                                    Cancel Booking
                                  </span>
                                  <span className="text-[10px] text-rose-600 block truncate">
                                    Release hall slot &amp; archive reservation with reason
                                  </span>
                                </div>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                </div>
              )}
            </div>
          </div>
        </form>
      </div>

      {/* Management Governance Reason Confirmation Modal (Void Tax Invoice / Reinstate Booking / Cancel Booking) */}
      {governanceModal && liveEnquiry && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[80]">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
            <div
              className={`px-5 py-3.5 text-white flex items-center justify-between ${
                governanceModal.type === 'reinstate_booking'
                  ? 'bg-emerald-700'
                  : 'bg-rose-700'
              }`}
            >
              <div className="flex items-center gap-2">
                {governanceModal.type === 'reinstate_booking' ? (
                  <RotateCcw className="w-4 h-4" />
                ) : (
                  <Ban className="w-4 h-4" />
                )}
                <h4 className="font-bold text-sm">
                  {governanceModal.type === 'void_invoice'
                    ? `Void Tax Invoice #${paymentContext.latestTaxInvoice?.invoiceNo || ''}`
                    : governanceModal.type === 'cancel_booking'
                    ? `Cancel Booking #${liveEnquiry.refNo}`
                    : `Reinstate Booking #${liveEnquiry.refNo}`}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setGovernanceModal(null)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs text-slate-700">
              <p className="leading-relaxed">
                {governanceModal.type === 'void_invoice'
                  ? 'The existing Final GST Tax Invoice will be permanently marked VOID (preserved in GST audit history) and this booking will be unlocked so a corrected Final GST Tax Invoice can be issued.'
                  : governanceModal.type === 'cancel_booking'
                  ? `Ref #${liveEnquiry.refNo} (${liveEnquiry.hallName} on ${liveEnquiry.eventDate}) will be marked Cancelled and the hall slot will be released. Authorized management can reinstate it later if the slot remains free.`
                  : `Hall availability for ${liveEnquiry.hallName} on ${liveEnquiry.eventDate} (${liveEnquiry.session}) will be re-verified against live bookings before reinstating.`}
              </p>

              {governanceError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{governanceError}</span>
                </div>
              )}

              <div className="space-y-1">
                <label className="font-bold text-slate-800 block">
                  Mandatory Audit Reason <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={3}
                  autoFocus
                  value={governanceReason}
                  onChange={(e) => {
                    setGovernanceReason(e.target.value);
                    setGovernanceError(null);
                  }}
                  placeholder={
                    governanceModal.type === 'void_invoice'
                      ? 'e.g. Client GSTIN correction / revised extra plate count approved by GM'
                      : governanceModal.type === 'cancel_booking'
                      ? 'e.g. Client cancelled event due to date change — deposit adjustment initiated'
                      : 'e.g. Client resumed function after postponing — approved by Management'
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setGovernanceModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (governanceModal.type === 'void_invoice') {
                      const invId = paymentContext.latestTaxInvoice?.id;
                      if (!invId) {
                        setGovernanceError('No active Final Tax Invoice found to void.');
                        return;
                      }
                      const res = voidTaxInvoice(invId, governanceReason);
                      if (!res.success) {
                        setGovernanceError(res.message);
                        return;
                      }
                      setLifecycleNotice(res.message);
                      setGovernanceModal(null);
                      setGovernanceReason('');
                      setGovernanceError(null);
                    } else if (governanceModal.type === 'cancel_booking') {
                      const trimmed = governanceReason.trim();
                      if (trimmed.length < 5) {
                        setGovernanceError('A clear mandatory reason (at least 5 characters) is required to cancel a booking.');
                        return;
                      }
                      const res = executeStageTransition(liveEnquiry.id, 'Cancelled', trimmed);
                      if (!res.success) {
                        setGovernanceError(res.message || 'Unable to cancel booking.');
                        return;
                      }
                      setLifecycleNotice(res.message || `Booking #${liveEnquiry.refNo} cancelled.`);
                      setGovernanceModal(null);
                      setGovernanceReason('');
                      setGovernanceError(null);
                    } else {
                      const res = reinstateEnquiry(liveEnquiry.id, governanceReason);
                      if (!res.success) {
                        setGovernanceError(res.message);
                        return;
                      }
                      setLifecycleNotice(res.message);
                      setGovernanceModal(null);
                      setGovernanceReason('');
                      setGovernanceError(null);
                    }
                  }}
                  className={`px-4 py-2 rounded-xl text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs ${
                    governanceModal.type === 'reinstate_booking'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {governanceModal.type === 'void_invoice' ? (
                    <>
                      <Ban className="w-3.5 h-3.5" />
                      <span>Confirm Void Tax Invoice</span>
                    </>
                  ) : governanceModal.type === 'cancel_booking' ? (
                    <>
                      <Ban className="w-3.5 h-3.5" />
                      <span>Confirm Cancel Booking</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Confirm Reinstate Booking</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Modals */}
      {showOpenItemModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-60">
          <div className="bg-white border border-sky-200 rounded-2xl p-5 max-w-md w-full shadow-2xl">
            <h4 className="text-base font-bold text-slate-800 mb-2">Custom Event Type</h4>
            <input
              type="text"
              autoFocus
              value={customEventInput}
              onChange={e => setCustomEventInput(e.target.value)}
              placeholder="e.g., Global AI Summit & Gala Dinner"
              className="w-full p-2.5 bg-white border border-sky-200 rounded-xl text-slate-800 text-sm mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowOpenItemModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!customEventInput.trim()}
                onClick={() => {
                  if (customEventInput.trim()) {
                    setEventType(customEventInput.trim());
                    setShowOpenItemModal(false);
                  }
                }}
                className="px-5 py-2 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs"
              >
                Apply Event Type
              </button>
            </div>
          </div>
        </div>
      )}

      {showProformaModal && liveEnquiry && (
        <ProformaPreviewModal
          isOpen={showProformaModal}
          enquiry={liveEnquiry}
          activeUnit={activeUnit}
          onClose={() => setShowProformaModal(false)}
          onMarkedSent={(updated) => {
            setShowProformaModal(false);
            setLifecycleNotice(
              `Proforma Invoice marked sent for #${updated.refNo}. Next step: Collect Advance.`
            );
          }}
        />
      )}

      {showVerifyAdvanceModal && liveEnquiry && (
        <VerifyAdvanceModal
          isOpen={showVerifyAdvanceModal}
          enquiry={liveEnquiry}
          receipts={paymentReceipts}
          onClose={() => setShowVerifyAdvanceModal(false)}
          onVerified={(updated) => {
            setShowVerifyAdvanceModal(false);
            setLifecycleNotice(
              `Advance funds verified by Accounts Manager. Booking #${updated.refNo} is now Confirmed.`
            );
          }}
        />
      )}

      {showFinalInvoiceModal && liveEnquiry && (
        <PostEventFinalInvoiceModal
          isOpen={showFinalInvoiceModal}
          enquiry={liveEnquiry}
          onClose={() => setShowFinalInvoiceModal(false)}
          onGenerated={(inv, updated) => {
            setShowFinalInvoiceModal(false);
            setLifecycleNotice(
              `Final GST Tax Invoice #${inv.invoiceNo} generated. Booking #${updated.refNo} is now Closed.`
            );
            setReprintProformaVersion(undefined);
            setReprintPreviewDoc('FINAL_TAX_INVOICE');
          }}
        />
      )}

      {showAdminOverrideModal && liveEnquiry && (
        <AdminCredentialOverrideModal
          isOpen={showAdminOverrideModal}
          refNo={liveEnquiry.refNo}
          onClose={() => setShowAdminOverrideModal(false)}
          onAuthorized={(actorName) => {
            setShowAdminOverrideModal(false);
            setAdminOverrideUnlocked(true);
            setAdminOverrideActorName(actorName);
            setLifecycleNotice(`Published FP unlocked via primary Admin credentials (${actorName}).`);
          }}
        />
      )}

      {reprintPreviewDoc && liveEnquiry && (
        <LifecyclePrintPreviewModal
          isOpen={Boolean(reprintPreviewDoc)}
          documentType={reprintPreviewDoc}
          enquiry={liveEnquiry}
          activeUnit={activeUnit}
          currentUser={currentUser}
          receipts={paymentReceipts}
          invoices={taxInvoices}
          initialProformaVersion={reprintProformaVersion}
          onDirectSendProforma={
            !isPublishedLocked && !isFrozen && !isPastEvent && !isCollaborator
              ? () => {
                  setReprintPreviewDoc(null);
                  setShowProformaModal(true);
                }
              : undefined
          }
          onClose={() => {
            setReprintPreviewDoc(null);
            setReprintProformaVersion(undefined);
          }}
        />
      )}

      {/* Tab 03 Clickable Venue Media Lightbox */}
      {tab3LightboxIdx !== null && effectiveBrochure.allImages[tab3LightboxIdx] && (
        <div
          className="fixed inset-0 bg-slate-950/90 z-[80] flex items-center justify-center p-4"
          onClick={() => setTab3LightboxIdx(null)}
        >
          <div
            className="relative max-w-4xl w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setTab3LightboxIdx(null)}
              aria-label="Close photo preview"
              className="self-end p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="relative w-full flex items-center justify-center">
              {effectiveBrochure.allImages.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setTab3LightboxIdx(
                      (tab3LightboxIdx - 1 + effectiveBrochure.allImages.length) %
                        effectiveBrochure.allImages.length
                    )
                  }
                  aria-label="Previous photo"
                  className="absolute left-2 p-2 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              <img
                src={effectiveBrochure.allImages[tab3LightboxIdx].url}
                alt={effectiveBrochure.allImages[tab3LightboxIdx].caption || 'Banquet Hall Venue Gallery Photo'}
                className="max-h-[75vh] max-w-full rounded-xl object-contain border border-white/15 shadow-2xl"
              />
              {effectiveBrochure.allImages.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setTab3LightboxIdx((tab3LightboxIdx + 1) % effectiveBrochure.allImages.length)
                  }
                  aria-label="Next photo"
                  className="absolute right-2 p-2 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>
            <p className="text-xs font-medium text-slate-200 text-center">
              {effectiveBrochure.allImages[tab3LightboxIdx].caption} ({tab3LightboxIdx + 1} /{' '}
              {effectiveBrochure.allImages.length})
            </p>
          </div>
        </div>
      )}

      {showCustomTimeModal && (
        <OpenChoiceTimeModal
          initialTime={(() => {
            if (!customTimeTargetHallSpecId || customTimeTargetHallSpecId === 'hall-spec-primary') {
              return session.includes('-') ? session : '10:00-16:00';
            }
            const target = extraHallBookings.find((h) => h.id === customTimeTargetHallSpecId);
            return target?.session?.includes('-') ? target.session : '10:00-16:00';
          })()}
          onSelect={customTime => {
            if (customTimeTargetHallSpecId && customTimeTargetHallSpecId !== 'hall-spec-primary') {
              handleUpdateExtraHall(customTimeTargetHallSpecId, (prev) => ({
                ...prev,
                session: customTime,
                secondaryHalls: (prev.secondaryHalls || []).map((sh) =>
                  sh.timingType !== 'custom' ? { ...sh, session: customTime } : sh
                ),
              }));
            } else {
              setSession(customTime);
            }
            setCustomTimeTargetHallSpecId(null);
            setShowCustomTimeModal(false);
          }}
          onClose={() => {
            setCustomTimeTargetHallSpecId(null);
            setShowCustomTimeModal(false);
          }}
        />
      )}

      {editingCorporateClientId && (
        <CorporateClientMasterModal
          initialClientIdToEdit={editingCorporateClientId}
          onClose={() => setEditingCorporateClientId(null)}
        />
      )}

      {quotationSendModalEnquiry && (
        <QuotationSendHubModal
          enquiry={quotationSendModalEnquiry}
          onClose={() => {
            const finishedEnquiry = quotationSendModalEnquiry;
            setQuotationSendModalEnquiry(null);
            if (finishedEnquiry && onSaved) {
              onSaved(finishedEnquiry, finishedEnquiry.refNo);
            } else {
              onClose();
            }
          }}
        />
      )}

      {isAdvanceModalOpen && (advanceModalEnquiry || liveEnquiry) && (
        <AdvancePaymentModal
          isOpen={isAdvanceModalOpen}
          onClose={() => {
            setIsAdvanceModalOpen(false);
          }}
          onSuccess={() => {
            setLifecycleNotice(
              paymentContext.isPostInvoiceSettlement
                ? 'Final Settlement receipt posted & linked to the Cashier & Shift Desk.'
                : 'Advance receipt posted & linked to the Cashier & Shift Desk.'
            );
          }}
          enquiry={
            enquiries.find(e => e.id === (advanceModalEnquiry || liveEnquiry)?.id) ||
            (advanceModalEnquiry || liveEnquiry)!
          }
        />
      )}

      {showBtcAuthModal && (
        <div className="fixed inset-0 z-[80] overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-amber-300 w-full max-w-md p-6">
            <div className="flex items-center justify-between pb-3 border-b border-amber-100 mb-4">
              <div className="flex items-center gap-2 text-amber-800">
                <ShieldCheck className="w-5 h-5 text-amber-700" />
                <h3 className="font-bold text-sm text-slate-800">BTC Credit Authorization</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBtcAuthModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {btcAuthError && (
              <div className="mb-3 p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
                {btcAuthError}
              </div>
            )}

            <form
              onSubmit={e => {
                e.preventDefault();
                const isAuthorizedRole = Boolean(
                  currentUser &&
                    (currentUser.role === 'SuperAdmin' ||
                      currentUser.role === 'Admin' ||
                      currentUser.role === 'Editor' ||
                      currentUser.department === 'ACCOUNTS')
                );
                if (!currentUser || !isAuthorizedRole) {
                  setBtcAuthError(
                    'Active session role lacks Corporate BTC authorization clearance (requires Tier 1–3 or Accounts Manager).'
                  );
                  return;
                }

                const authorizerLabel = `${currentUser.name} (${currentUser.role})`;
                setBtcAuthError(null);
                setBtcAuthorized(true);
                setBtcAuthorizedBy(authorizerLabel);
                setBtcAuthorizedAt(new Date().toISOString());
                setBtcAuthorizationNotes(btcReasonInput.trim() || 'Authorized Corporate BTC Credit');
                setShowBtcAuthModal(false);

                if (targetEnquiry) {
                  authorizeBTCBooking(
                    targetEnquiry.id,
                    authorizerLabel,
                    btcReasonInput.trim() || 'Authorized Corporate BTC Credit'
                  );
                }
              }}
              className="space-y-3"
            >
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-xs space-y-1">
                <div className="font-bold text-amber-900">Session Authorization Attribution</div>
                <div className="text-slate-700">
                  Authorizing as{' '}
                  <strong className="text-slate-900">{currentUser?.name || 'Active User'}</strong>{' '}
                  (<span className="font-mono font-semibold text-teal-800">{currentUser?.role}</span>)
                </div>
                <div className="text-[11px] text-slate-500">
                  Permissions are verified directly against your active session role tier — no secondary PIN required.
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Authorization Notes / PO Ref</label>
                <input
                  type="text"
                  placeholder="e.g. Approved under Corporate PO #CORP-2026-99"
                  value={btcReasonInput}
                  onChange={e => setBtcReasonInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white text-slate-800"
                  autoFocus
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowBtcAuthModal(false)}
                  className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl cursor-pointer"
                >
                  Authorize &amp; Unlock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};