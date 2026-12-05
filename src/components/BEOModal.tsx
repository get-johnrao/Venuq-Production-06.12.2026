import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  FileText,
  Download,
  Share2,
  Clock,
  UtensilsCrossed,
  Tv,
  CheckCircle2,
  Calendar,
  Building2,
  Users,
  MessageCircle,
  Mail,
  Send,
  Sparkles,
  Layers,
  ChefHat,
  Volume2,
  Printer,
  AlertTriangle,
  ShieldCheck,
  Lock,
  Unlock,
  Eye,
  CheckSquare,
  FileCheck,
  ChevronDown,
} from 'lucide-react';
import { Enquiry, VenueHall, BEODetails, BEODepartment, BanquetMenuSpecification } from '../types';
import { generateBEOPdf } from '../utils/beoPdfGenerator';
import { useBEMS } from '../context/BEMSContext';
import { useToast } from '../context/ToastContext';
import {
  canEditPipelineAndBookings,
  canViewConfidentialData,
  isAdminOverrideActor,
  REDACTED_TEXT,
} from '../utils/rbacPolicy';
import {
  isSuperAdminUser,
  isStrictViewOnlyShiftPlanner,
  canDownloadCommercialPdf,
  isAssignedBookingOwner,
} from '../utils/lifecycleGovernance';
import { AdminCredentialOverrideModal } from './LifecycleModals';
import { formatINR } from '../utils/formatters';
import {
  cloneBanquetMenuSpec,
  countBanquetMenuDishes,
  flattenMenuSpecToStrings,
  isHallRentalBillingMode,
  lockMenuSpecForFP,
} from '../utils/banquetMenuBuilder';
import { BanquetMenuBuilder } from './BanquetMenuBuilder';
import {
  buildFPUnifiedStatusSummary,
  evaluateFPReleaseGate,
  resolveFPHeaderExportMode,
  resolveFPPublishActionState,
} from '../utils/fpSheetControls';

interface BEOModalProps {
  isOpen: boolean;
  onClose: () => void;
  enquiry: Enquiry;
  venue?: VenueHall;
}

type BEOTab = 'all' | 'kitchen' | 'housekeeping' | 'engineering' | 'dispatch';

export const BEOModal: React.FC<BEOModalProps> = ({
  isOpen,
  onClose,
  enquiry,
  venue,
}) => {
  const {
    enquiries,
    updateEnquiry,
    quotationSettings,
    currentUser,
    recordBEOSend,
    activeUnit,
    markFPReleased,
    publishFP,
    beoPresets,
    billingTariffRules,
    canEditActiveUnit,
  } = useBEMS();
  const { showToast } = useToast();
  const liveEnquiry = enquiries.find((e) => e.id === enquiry.id) || enquiry;
  const isStrictViewOnly = isStrictViewOnlyShiftPlanner(currentUser);
  const allowDownloadPdf = canDownloadCommercialPdf(currentUser) && !isStrictViewOnly;
  const canSeeConfidential = canViewConfidentialData(currentUser) && !isStrictViewOnly;
  const canEditSpecs = !isStrictViewOnly && canEditPipelineAndBookings(currentUser?.role, canEditActiveUnit);
  const canPublishAsOwner = isSuperAdminUser(currentUser) || isAssignedBookingOwner(currentUser, liveEnquiry);
  const isAdminActor = isAdminOverrideActor(currentUser);
  const isAlreadyPublished = Boolean(liveEnquiry.isFpPublished || liveEnquiry.fpReleased);
  const freezeHoursPrior = billingTariffRules.beoFreezeHoursPrior ?? 48;
  const salesOwnerLabel = liveEnquiry.accountHandler || liveEnquiry.firstContactPerson || 'Banquet Sales Desk';

  // Active navigation tab
  const [activeTab, setActiveTab] = useState<BEOTab>('all');

  // Form State initialized from enquiry.fpDetails / enquiry.beoDetails, falling back to unit BEO Presets Master
  const [beoData, setBeoData] = useState<BEODetails>({
    hallAccessTime: enquiry.fpDetails?.hallAccessTime || enquiry.beoDetails?.hallAccessTime || beoPresets.defaultHallAccessTime || '2 Hours Prior',
    guestArrivalTime: enquiry.fpDetails?.guestArrivalTime || enquiry.beoDetails?.guestArrivalTime || enquiry.session?.split('-')[0] || '11:00',
    starterServiceTime: enquiry.fpDetails?.starterServiceTime || enquiry.beoDetails?.starterServiceTime || '11:30',
    buffetOpeningTime: enquiry.fpDetails?.buffetOpeningTime || enquiry.beoDetails?.buffetOpeningTime || '12:45',
    dessertClearanceTime: enquiry.fpDetails?.dessertClearanceTime || enquiry.beoDetails?.dessertClearanceTime || '15:00',
    liquorServiceStartTime: enquiry.fpDetails?.liquorServiceStartTime || enquiry.beoDetails?.liquorServiceStartTime || '',
    liquorServiceEndTime: enquiry.fpDetails?.liquorServiceEndTime || enquiry.beoDetails?.liquorServiceEndTime || '',

    spicinessLevel: (enquiry.fpDetails?.spicinessLevel || enquiry.beoDetails?.spicinessLevel || beoPresets.spicinessLevels?.[1] || beoPresets.spicinessLevels?.[0] || 'Medium') as any,
    specialDietary: enquiry.fpDetails?.specialDietary || enquiry.beoDetails?.specialDietary || '',
    liveCounters: enquiry.fpDetails?.liveCounters || enquiry.beoDetails?.liveCounters || [],
    chefNotes: enquiry.fpDetails?.chefNotes || enquiry.beoDetails?.chefNotes || '',

    stageDimensions: enquiry.fpDetails?.stageDimensions || enquiry.beoDetails?.stageDimensions || beoPresets.defaultStageDimensions || '16 ft x 8 ft x 1.5 ft',
    podiumRequired: enquiry.fpDetails?.podiumRequired ?? enquiry.beoDetails?.podiumRequired ?? beoPresets.defaultPodiumRequired ?? true,
    registrationDesk: enquiry.fpDetails?.registrationDesk ?? enquiry.beoDetails?.registrationDesk ?? beoPresets.defaultRegistrationDesk ?? true,
    tableClothColor: enquiry.fpDetails?.tableClothColor || enquiry.beoDetails?.tableClothColor || beoPresets.defaultTableClothColor || 'Ivory / Beige',
    airConditionPreCoolTime: enquiry.fpDetails?.airConditionPreCoolTime || enquiry.beoDetails?.airConditionPreCoolTime || beoPresets.defaultAcPreCoolTime || '60 Mins Prior',

    cordlessMicsCount: enquiry.fpDetails?.cordlessMicsCount ?? enquiry.beoDetails?.cordlessMicsCount ?? beoPresets.defaultCordlessMicsCount ?? 2,
    collarMicsCount: enquiry.fpDetails?.collarMicsCount ?? enquiry.beoDetails?.collarMicsCount ?? beoPresets.defaultCollarMicsCount ?? 1,
    projectorScreensCount: enquiry.fpDetails?.projectorScreensCount ?? enquiry.beoDetails?.projectorScreensCount ?? beoPresets.defaultProjectorScreensCount ?? 1,
    laptopAudioPatch: enquiry.fpDetails?.laptopAudioPatch ?? enquiry.beoDetails?.laptopAudioPatch ?? beoPresets.defaultLaptopAudioPatch ?? true,
    djMusicArrangement: (enquiry.fpDetails?.djMusicArrangement || enquiry.beoDetails?.djMusicArrangement || beoPresets.djMusicOptions?.[0] || 'Hotel Playlist') as any,

    banquetManagerSign: enquiry.fpDetails?.banquetManagerSign || enquiry.beoDetails?.banquetManagerSign || beoPresets.defaultBanquetManagerSign || currentUser?.name || '',
    executiveChefSign: enquiry.fpDetails?.executiveChefSign || enquiry.beoDetails?.executiveChefSign || beoPresets.defaultExecutiveChefSign || '',
    beverageManagerSign: enquiry.fpDetails?.beverageManagerSign || enquiry.beoDetails?.beverageManagerSign || beoPresets.defaultBeverageManagerSign || '',
    engineeringAvSign: enquiry.fpDetails?.engineeringAvSign || enquiry.beoDetails?.engineeringAvSign || beoPresets.defaultEngineeringAvSign || '',

    revisionNumber: enquiry.fpDetails?.revisionNumber || enquiry.beoDetails?.revisionNumber || 1,
    lastRevisedAt: enquiry.fpDetails?.lastRevisedAt || enquiry.beoDetails?.lastRevisedAt || '',
    lastRevisedBy: enquiry.fpDetails?.lastRevisedBy || enquiry.beoDetails?.lastRevisedBy || '',
    revisionNotes: enquiry.fpDetails?.revisionNotes || enquiry.beoDetails?.revisionNotes || '',
    departmentAcknowledgements: enquiry.fpDetails?.departmentAcknowledgements || enquiry.beoDetails?.departmentAcknowledgements || {},
    banquetMenuSpec: cloneBanquetMenuSpec(
      enquiry.fpDetails?.banquetMenuSpec ||
        enquiry.beoDetails?.banquetMenuSpec ||
        enquiry.banquetMenuSpec
    ),
  });

  const isHallRentalEvent = isHallRentalBillingMode(liveEnquiry.rateBillingType);
  const activeMenuSpec: BanquetMenuSpecification =
    beoData.banquetMenuSpec ||
    liveEnquiry.fpDetails?.banquetMenuSpec ||
    liveEnquiry.beoDetails?.banquetMenuSpec ||
    liveEnquiry.banquetMenuSpec || { categories: [] };
  const activeMenuDishCount = countBanquetMenuDishes(activeMenuSpec).totalDishes;

  // Release Gate: evaluated against liveEnquiry so recent advance/BTC updates unlock immediately
  const releaseGate = evaluateFPReleaseGate(liveEnquiry);
  const canReleaseFP = releaseGate.canReleaseFP;

  // Calculate Master-Configured Operational Freeze Window (default 48 hours)
  const sessionStartTime = liveEnquiry.session?.split('-')[0] || '10:00';
  const eventDateTime = new Date(
    `${liveEnquiry.eventDate}T${sessionStartTime.length === 5 ? sessionStartTime : '10:00'}:00`
  );
  const now = new Date();
  const diffHours = Math.round((eventDateTime.getTime() - now.getTime()) / (1000 * 3600));
  const isWithinFreezeWindow = diffHours <= freezeHoursPrior && diffHours >= -24;
  const isPastEvent = diffHours < -24;

  const publishActionState = resolveFPPublishActionState({
    isAlreadyPublished,
    canPublishAsOwner,
    canReleaseFP,
    lockedReason: releaseGate.lockedReason,
    publishedBy: liveEnquiry.fpPublishedBy || liveEnquiry.fpReleasedBy || 'Staff',
  });
  const headerExportMode = resolveFPHeaderExportMode(allowDownloadPdf);
  const unifiedStatus = buildFPUnifiedStatusSummary({
    isAlreadyPublished,
    isWithinFreezeWindow,
    isPastEvent,
    diffHours,
    freezeHoursPrior,
    eventDate: liveEnquiry.eventDate,
    canReleaseFP,
  });

  // Manager Override state for Operational Freeze / Published FP unlock via primary Admin login credentials
  const [managerOverrideActive, setManagerOverrideActive] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [showOverrideInput, setShowOverrideInput] = useState(false);
  const [showAdminCredModal, setShowAdminCredModal] = useState(false);

  // Compact Header Export dropdown state
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isExportMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isExportMenuOpen]);

  // Soft lock is active if:
  // - actor cannot edit specs (Tier 4/5)
  // - OR FP is already Published and Admin (GM / IT_OPS / SuperAdmin) has not activated Admin Override
  // - OR inside operational freeze window without override
  const canAdminOverridePublished = isAlreadyPublished && isAdminActor && canEditActiveUnit;
  const isSoftLocked =
    !canEditSpecs ||
    (isAlreadyPublished && (!isAdminActor || !managerOverrideActive)) ||
    (!isAlreadyPublished && isWithinFreezeWindow && !managerOverrideActive);

  const [liveCounterInput, setLiveCounterInput] = useState('');
  const [isSavedToast, setIsSavedToast] = useState(false);

  // Dispatch state
  const [targetDept, setTargetDept] = useState<BEODepartment>('All Departments');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [dispatchSuccess, setDispatchSuccess] = useState<string | null>(null);

  if (!isOpen) return null;

  const handlePublishFP = () => {
    if (publishActionState.mode !== 'ready') return;
    const lockedSpec = lockMenuSpecForFP(activeMenuSpec, currentUser?.name || 'Banquet Sales');
    const res = publishFP(liveEnquiry.id, 'Published from Function Prospectus Sheet', {
      ...liveEnquiry,
      banquetMenuSpec: lockedSpec,
      fpDetails: { ...beoData, banquetMenuSpec: lockedSpec },
      beoDetails: { ...beoData, banquetMenuSpec: lockedSpec },
    });
    if (res.success) {
      setBeoData(prev => ({
        ...prev,
        banquetMenuSpec: lockedSpec,
        menuItemsSelected: flattenMenuSpecToStrings(lockedSpec),
      }));
      showToast(res.message, 'success');
      setIsSavedToast(true);
      setTimeout(() => setIsSavedToast(false), 2500);
    } else {
      showToast(res.message, 'error');
    }
  };

  const handleSaveBEO = () => {
    let nextRevision = beoData.revisionNumber || 1;
    let nextNotes = beoData.revisionNotes;
    let nextRevisedBy = beoData.lastRevisedBy;
    let nextRevisedAt = beoData.lastRevisedAt;

    if ((isAlreadyPublished || isWithinFreezeWindow) && managerOverrideActive) {
      nextRevision += 1;
      nextNotes = overrideReason.trim() || 'Post-publish Admin override specification update';
      nextRevisedBy = currentUser?.name || 'Unit Admin';
      nextRevisedAt = new Date().toISOString();
    }

    const updatedMenuSpec = beoData.banquetMenuSpec
      ? isAlreadyPublished
        ? lockMenuSpecForFP(beoData.banquetMenuSpec, currentUser?.name || 'Unit Admin')
        : cloneBanquetMenuSpec(beoData.banquetMenuSpec)
      : undefined;

    const updatedBeoData: BEODetails = {
      ...beoData,
      banquetMenuSpec: updatedMenuSpec,
      menuItemsSelected: updatedMenuSpec ? flattenMenuSpecToStrings(updatedMenuSpec) : beoData.menuItemsSelected,
      revisionNumber: nextRevision,
      revisionNotes: nextNotes,
      lastRevisedBy: nextRevisedBy,
      lastRevisedAt: nextRevisedAt,
    };

    const updated: Enquiry = {
      ...liveEnquiry,
      banquetMenuSpec: updatedMenuSpec,
      beoDetails: updatedBeoData,
      fpDetails: updatedBeoData,
      fpReleased: isAlreadyPublished ? true : liveEnquiry.fpReleased,
      fpReleasedAt: liveEnquiry.fpReleasedAt,
      fpReleasedBy: liveEnquiry.fpReleasedBy,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser?.username || 'admin',
    };

    const res = updateEnquiry(updated);
    if (!res.success) {
      showToast(res.message || 'Unable to save Function Prospectus specifications.', 'error');
      return;
    }
    if (isAlreadyPublished) {
      showToast(
        'Published FP revised. Updated operational information is available.',
        'warning'
      );
    } else if (canReleaseFP && markFPReleased && liveEnquiry.isFpPublished) {
      markFPReleased(liveEnquiry.id, currentUser?.name || 'Banquet Office');
    }
    setBeoData(updatedBeoData);
    setShowOverrideInput(false);
    setManagerOverrideActive(false);
    setOverrideReason('');
    setIsSavedToast(true);
    setTimeout(() => setIsSavedToast(false), 2500);
  };

  const handleDownloadPDF = () => {
    const updated: Enquiry = {
      ...liveEnquiry,
      banquetMenuSpec: activeMenuSpec,
      beoDetails: { ...beoData, banquetMenuSpec: activeMenuSpec },
      fpDetails: { ...beoData, banquetMenuSpec: activeMenuSpec },
    };
    generateBEOPdf(updated, venue, quotationSettings, {
      download: true,
      beoPresets,
      activeUnit,
      canViewConfidential: canSeeConfidential,
    });
    if (recordBEOSend) {
      recordBEOSend(enquiry.id, {
        department: targetDept,
        channel: 'PDF Download',
        recipient: 'Internal Department Printing',
        status: 'Downloaded',
        notes: `BEO PDF (Rev ${beoData.revisionNumber || 1}) generated by ${currentUser?.name || 'Staff'}`
      });
    }
  };

  const handlePrintClipboard = () => {
    // Print layout
    window.print();
  };

  // Build department-specific dispatch text
  const generateBEOText = (dept: BEODepartment): string => {
    const dateFormatted = enquiry.eventDate;
    const hallTitle = enquiry.hallName || venue?.name || 'Grand Ballroom';
    const secondaryStr = enquiry.secondaryHalls && enquiry.secondaryHalls.length > 0
      ? ` + Composite: ${enquiry.secondaryHalls.map(h => h.hallName).join(', ')}`
      : '';

    let text = `📋 *${activeUnit.name.toUpperCase()} - FUNCTION PROSPECTUS (BEO/FP)*\n`;
    text += `*Ref:* #${enquiry.refNo} | *Rev:* ${beoData.revisionNumber || 1} | *Date:* ${dateFormatted} (${enquiry.session})\n`;
    text += `*Hall:* ${hallTitle}${secondaryStr}\n`;
    text += `*Host:* ${enquiry.guestName} (${enquiry.companyName || 'Private'})\n`;
    text += `*Booking Owner (Sales):* ${salesOwnerLabel}${enquiry.accountHandlerMobile ? ` (${enquiry.accountHandlerMobile})` : ''}\n`;
    text += `*Client Phone:* ${canSeeConfidential ? (enquiry.guestMobileMain || 'N/A') : REDACTED_TEXT} | *Client Email:* ${canSeeConfidential ? (enquiry.email || 'N/A') : REDACTED_TEXT}\n`;
    text += `*Board:* ${enquiry.boardToRead || enquiry.guestName}\n`;
    text += `*Pax:* Guaranteed ${enquiry.gPax} Pax (Exp: ${enquiry.expPax || enquiry.gPax} Pax)\n`;
    if (!canSeeConfidential) {
      text += `*Commercials / Rates / Totals:* ${REDACTED_TEXT}\n`;
    }
    text += `------------------------------------\n`;

    const formatStructuredMenuForText = (): string => {
      if (isHallRentalEvent) {
        return `• Billing Mode: Hall Rental Only (No F&B Catering Menu)\n`;
      }
      if (!activeMenuSpec.categories || activeMenuSpec.categories.length === 0) {
        return `• Menu Category: ${enquiry.menu || 'F&B Fullstack'} (Custom courses pending)\n`;
      }
      let menuStr = activeMenuSpec.presetName
        ? `• Package Basis: ${activeMenuSpec.presetName}\n`
        : '';
      activeMenuSpec.categories.forEach((cat) => {
        const itemsText =
          cat.items.length > 0
            ? cat.items.map((it) => `${it.name || 'Unnamed Dish'} [${it.dietary}]`).join(', ')
            : 'No dishes listed';
        menuStr += `  - ${cat.categoryName}: ${itemsText}\n`;
      });
      return menuStr;
    };

    if (dept === 'Kitchen' || dept === 'All Departments') {
      text += `👨‍🍳 *SECTION 4A — KITCHEN & CULINARY (KFS):*\n`;
      text += `• Menu Category: ${isHallRentalEvent ? 'Hall Rental Only' : enquiry.menu}\n`;
      text += formatStructuredMenuForText();
      text += `• Spice Level: ${beoData.spicinessLevel}\n`;
      if (beoData.specialDietary) text += `• Special Dietary/Jain: ${beoData.specialDietary}\n`;
      if (beoData.liveCounters && beoData.liveCounters.length > 0) text += `• Live Counters: ${beoData.liveCounters.join(', ')}\n`;
      text += `• Starter Service Time: ${beoData.starterServiceTime}\n`;
      text += `• Buffet Opening Time: ${beoData.buffetOpeningTime}\n`;
      if (beoData.chefNotes) text += `• Chef Remarks: ${beoData.chefNotes}\n`;
      text += `------------------------------------\n`;
    }

    if (dept === 'Banquet Service' || dept === 'All Departments') {
      text += `🛎️ *SECTION 4B — F&B SERVICE & HALL SETUP:*\n`;
      text += `• Seating Arrangement: ${enquiry.seatingArrangement}\n`;
      text += `• Hall Access: ${beoData.hallAccessTime} | Arrival: ${beoData.guestArrivalTime}\n`;
      text += `• AC Pre-Cooling: ${beoData.airConditionPreCoolTime}\n`;
      text += `• Stage: ${beoData.stageDimensions} | Linen: ${beoData.tableClothColor}\n`;
      text += `• Podium: ${beoData.podiumRequired ? 'YES' : 'NO'} | Reg Desk: ${beoData.registrationDesk ? 'YES' : 'NO'}\n`;
      if (beoData.liquorServiceStartTime) {
        text += `• Bar Service: ${beoData.liquorServiceStartTime} to ${beoData.liquorServiceEndTime || 'End'}\n`;
      }
      if (!isHallRentalEvent && activeMenuSpec.categories.length > 0) {
        text += `• F&B Service Menu Spread (${activeMenuDishCount} Dishes):\n`;
        text += formatStructuredMenuForText();
      }
      text += `------------------------------------\n`;
    }

    if (dept === 'Engineering & AV' || dept === 'All Departments') {
      text += `🎙️ *AV & ENGINEERING TECHNICAL SPECS:*\n`;
      text += `• Cordless Mics: ${beoData.cordlessMicsCount} | Collar Mics: ${beoData.collarMicsCount}\n`;
      text += `• Projector/Screens: ${beoData.projectorScreensCount} (HDMI Patch: ${beoData.laptopAudioPatch ? 'Yes' : 'No'})\n`;
      text += `• Sound/Music: ${beoData.djMusicArrangement}\n`;
      text += `------------------------------------\n`;
    }

    text += `*BEO Issued By:* ${beoData.banquetManagerSign || currentUser?.name || 'Banquet Office'}\n`;
    text += `_Readiness required 30 minutes prior to guest access._`;
    return text;
  };

  const openExternalHref = (url: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSendWhatsApp = () => {
    const text = generateBEOText(targetDept);
    const cleanPhone = staffPhone.replace(/[^0-9]/g, '');
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;

    if (recordBEOSend) {
      recordBEOSend(enquiry.id, {
        department: targetDept,
        channel: 'WhatsApp',
        recipient: cleanPhone || 'Staff Group',
        status: 'Sent',
        notes: `Dispatched BEO Rev ${beoData.revisionNumber || 1} to ${targetDept} via WhatsApp`
      });
    }

    openExternalHref(url);
    setDispatchSuccess(`BEO dispatched to ${targetDept} via WhatsApp.`);
    setTimeout(() => setDispatchSuccess(null), 3000);
  };

  const handleSendEmail = () => {
    const text = generateBEOText(targetDept);
    const subject = `BEO #${enquiry.refNo} (Rev ${beoData.revisionNumber || 1}) - ${enquiry.eventDate} - ${enquiry.hallName} (${targetDept})`;
    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(staffEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;

    if (recordBEOSend) {
      recordBEOSend(enquiry.id, {
        department: targetDept,
        channel: 'Gmail',
        recipient: staffEmail || 'Department Distribution List',
        status: 'Sent',
        notes: `Dispatched BEO Rev ${beoData.revisionNumber || 1} to ${targetDept} via Gmail`
      });
    }

    openExternalHref(url);
    setDispatchSuccess(`BEO draft opened in Gmail for ${targetDept}.`);
    setTimeout(() => setDispatchSuccess(null), 3000);
  };

  const handleSendTelegram = () => {
    const text = generateBEOText(targetDept);
    const url = `https://t.me/share/url?url=${encodeURIComponent(window.location.origin)}&text=${encodeURIComponent(text)}`;

    if (recordBEOSend) {
      recordBEOSend(enquiry.id, {
        department: targetDept,
        channel: 'Telegram',
        recipient: 'Staff Channel',
        status: 'Sent',
        notes: `Dispatched BEO Rev ${beoData.revisionNumber || 1} to ${targetDept} via Telegram`
      });
    }

    openExternalHref(url);
    setDispatchSuccess(`BEO shared via Telegram.`);
    setTimeout(() => setDispatchSuccess(null), 3000);
  };

  const addLiveCounter = () => {
    if (!liveCounterInput.trim()) return;
    setBeoData(prev => ({
      ...prev,
      liveCounters: [...(prev.liveCounters || []), liveCounterInput.trim()]
    }));
    setLiveCounterInput('');
  };

  const removeLiveCounter = (index: number) => {
    setBeoData(prev => ({
      ...prev,
      liveCounters: (prev.liveCounters || []).filter((_, i) => i !== index)
    }));
  };


  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-sky-200 w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden">
        
        {/* Header Bar — Single Row, Zero Wrapping, Compact Export Menu */}
        <div className="bg-gradient-to-r from-teal-800 via-teal-900 to-slate-900 text-white px-5 py-3.5 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-300 shrink-0">
              <FileText className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums flex-wrap">
                <span className="uppercase tracking-wider text-teal-300 font-bold">
                  FP REF #{liveEnquiry.refNo}
                </span>
                <span className="text-white/35" aria-hidden="true">·</span>
                <span className="text-amber-300 font-semibold">
                  Rev {beoData.revisionNumber || 1}
                </span>
                <span className="text-white/35" aria-hidden="true">·</span>
                <span className="text-teal-100 font-medium">
                  {liveEnquiry.eventDate} ({liveEnquiry.session})
                </span>
              </div>
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
                Banquet Function Prospectus (FP Sheet)
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerExportMode === 'dropdown' ? (
              <div className="relative" ref={exportMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsExportMenuOpen(prev => !prev)}
                  aria-haspopup="menu"
                  aria-expanded={isExportMenuOpen}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Export</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                      isExportMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isExportMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Export Function Prospectus"
                    className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 z-50 text-slate-800"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsExportMenuOpen(false);
                        handleDownloadPDF();
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-teal-50 hover:text-teal-900 flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                      <span>Download FP PDF</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsExportMenuOpen(false);
                        handlePrintClipboard();
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      <span>Print Hall Setup Sheet</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={handlePrintClipboard}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Print Function Prospectus / Hall Setup Sheet"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>Print</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Function Prospectus"
              className="p-2 rounded-lg text-teal-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              title="Close Function Prospectus"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Unified Operational Status Strip (Merges Freeze Window + Inter-Department Release Gate) */}
        <div
          className={`px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-3 text-xs shrink-0 ${
            unifiedStatus.tone === 'sky'
              ? 'bg-sky-50 border-sky-200 text-slate-800'
              : unifiedStatus.tone === 'amber'
              ? 'bg-amber-50/90 border-amber-200 text-amber-950'
              : unifiedStatus.tone === 'slate'
              ? 'bg-slate-100 border-slate-200 text-slate-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Clock className="w-3.5 h-3.5 shrink-0 text-teal-700" />
              <span>{unifiedStatus.primaryLabel}</span>
            </span>

            {unifiedStatus.showReleaseGateNote ? (
              <>
                <span className="text-amber-400 hidden sm:inline" aria-hidden="true">|</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-900">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <strong className="font-semibold">{unifiedStatus.releaseGateShortLabel}:</strong>
                  <span>{unifiedStatus.secondaryNote}</span>
                </span>
              </>
            ) : (
              <span className="text-[11px] text-slate-600 hidden md:inline">
                · {unifiedStatus.secondaryNote}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {(canAdminOverridePublished || (!isAlreadyPublished && isWithinFreezeWindow && canEditSpecs)) && (
              <>
                {isSoftLocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (isAlreadyPublished) {
                        setShowAdminCredModal(true);
                      } else {
                        setShowOverrideInput(true);
                        setManagerOverrideActive(true);
                      }
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5 shrink-0" />
                    <span>{isAlreadyPublished ? 'Admin Credential Override' : 'Manager Override to Revise'}</span>
                  </button>
                ) : (
                  <span className="flex items-center gap-1.5 text-emerald-800 font-semibold text-[11px] whitespace-nowrap">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Override Active{isAlreadyPublished ? ' (Saving publishes revision)' : ''}</span>
                  </span>
                )}
              </>
            )}

            {beoData.lastRevisedAt && (
              <span className="text-[11px] text-slate-500 font-mono tabular-nums whitespace-nowrap">
                Last Rev: {new Date(beoData.lastRevisedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })} by {beoData.lastRevisedBy}
              </span>
            )}
          </div>
        </div>

        {/* Admin Override Revision Note Drawer */}
        {showOverrideInput && (
          <div className="bg-amber-50 px-5 py-3 border-b border-amber-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <div className="flex-1">
              <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                {isAlreadyPublished
                  ? 'Admin Override Reason (recorded in revision history):'
                  : 'Manager Override Reason (logged with revision history for within-window edits):'}
              </label>
              <input
                type="text"
                value={overrideReason}
                onChange={e => setOverrideReason(e.target.value)}
                placeholder="e.g. Guest increased pax to 450, updated AV screen count & dinner timing"
                className="w-full text-xs px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-slate-900 focus:outline-none focus:border-amber-600"
              />
            </div>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  setShowOverrideInput(false);
                  setManagerOverrideActive(false);
                }}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-white cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel Override
              </button>
            </div>
          </div>
        )}

        {/* Navigation Tabs (Single Dispatch Entry Point) */}
        <div className="px-5 py-2.5 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto p-1 bg-slate-200/80 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-white text-teal-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              All Specifications
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('kitchen')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'kitchen'
                  ? 'bg-white text-amber-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ChefHat className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              Kitchen ID View
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('housekeeping')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'housekeeping'
                  ? 'bg-white text-teal-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              Banquet &amp; HK ID View
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('engineering')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'engineering'
                  ? 'bg-white text-blue-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              Engineering &amp; AV ID View
            </button>
            {!isStrictViewOnly && (
              <button
                type="button"
                onClick={() => setActiveTab('dispatch')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'dispatch'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Share2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                Staff Dispatch Hub
              </button>
            )}
          </div>

          {isSavedToast && (
            <div className="text-xs text-emerald-700 font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 animate-in fade-in">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>FP updated &amp; synchronized</span>
            </div>
          )}
        </div>

        {/* Modal Scroll Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6 text-sm text-slate-700">
          
          {/* Top Banquet Card (Section 2: Host, Client Contact & Floor Escalation) */}
          <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Host / Client</span>
                <span className="font-bold text-slate-900 text-sm">{enquiry.guestName}</span>
                <span className="text-xs text-slate-500 block truncate">{enquiry.companyName || 'Private Patron'}</span>
                <div className="mt-1 space-y-0.5 text-[10px] font-mono">
                  <div className="text-slate-600">
                    Phone:{' '}
                    <span className={canSeeConfidential ? 'text-slate-700' : 'font-bold text-rose-700 bg-rose-50 px-1 py-0.5 rounded border border-rose-200'}>
                      {canSeeConfidential ? (enquiry.guestMobileMain || 'N/A') : REDACTED_TEXT}
                    </span>
                  </div>
                  <div className="text-slate-600 truncate">
                    Email:{' '}
                    <span className={canSeeConfidential ? 'text-slate-700' : 'font-bold text-rose-700 bg-rose-50 px-1 py-0.5 rounded border border-rose-200'}>
                      {canSeeConfidential ? (enquiry.email || 'N/A') : REDACTED_TEXT}
                    </span>
                  </div>
                </div>
              </div>
              <div>
                <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Primary Hall</span>
                <span className="font-bold text-teal-800 text-sm">{enquiry.hallName || venue?.name}</span>
                <span className="text-xs text-slate-500 block">{enquiry.seatingArrangement} layout</span>
              </div>
              <div>
                <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Guaranteed Pax</span>
                <span className="font-bold text-slate-900 font-mono tabular-nums text-sm">{enquiry.gPax} Pax</span>
                <span className="text-xs text-slate-500 block font-mono">Exp: {enquiry.expPax || enquiry.gPax} Pax</span>
              </div>
              <div>
                <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Booking Owner (Sales)</span>
                <span className="font-bold text-teal-900 text-xs block">{salesOwnerLabel}</span>
                {enquiry.accountHandlerMobile && (
                  <span className="text-[10px] text-teal-700 font-mono block">Internal: {enquiry.accountHandlerMobile}</span>
                )}
                <span className="text-[10px] text-slate-500 block mt-0.5 truncate">Board: {enquiry.boardToRead || enquiry.guestName}</span>
                <span className="text-[11px] text-teal-700 font-medium block">{enquiry.eventType}</span>
              </div>
            </div>

            {!canSeeConfidential && (
              <div className="pt-2 border-t border-sky-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-700 font-medium">
                  Floor Escalation Path: For any client coordination on event day, contact Booking Owner <strong className="text-teal-900">{salesOwnerLabel}</strong>.
                </span>
                <span className="font-mono text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                  Financials &amp; Client Contact: {REDACTED_TEXT}
                </span>
              </div>
            )}

            {(liveEnquiry.hallBookings?.length || 0) > 1 && (
              <div className="pt-3 border-t border-sky-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-teal-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-teal-600" />
                    Multi-Hall Operational Schedule ({liveEnquiry.hallBookings!.length} Halls)
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {liveEnquiry.hallBookings!.map((hb, idx) => {
                    const hbIsRent = isHallRentalBillingMode(hb.rateBillingType);
                    const hbDishCounts = countBanquetMenuDishes(hb.banquetMenuSpec);
                    return (
                      <div
                        key={hb.id || `fp-hb-${idx}`}
                        className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">
                            Hall #{idx + 1}: {hb.hallName}
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            {hb.rateBillingType}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                          {hb.eventDate} · {hb.session} · {hb.seatingArrangement} · {hb.gPax} Pax
                        </div>
                        {!hbIsRent && (
                          <div className="text-[11px] text-slate-600">
                            Menu: <strong className="text-slate-800">{hb.menu}</strong>
                            {hbDishCounts.totalDishes > 0 ? ` (${hbDishCounts.totalDishes} dishes)` : ''}
                            {(hb.additionalSessions?.length || 0) > 0
                              ? ` · +${hb.additionalSessions!.length} meal session${hb.additionalSessions!.length > 1 ? 's' : ''}`
                              : ''}
                          </div>
                        )}
                        {(hb.secondaryHalls?.length || 0) > 0 && (
                          <div className="text-[11px] text-slate-600">
                            Aux Spaces: {hb.secondaryHalls!.map((sh) => sh.hallName).join(', ')}
                          </div>
                        )}
                        {(hb.inclusions?.length || 0) > 0 && (
                          <div className="text-[11px] text-slate-600">
                            AV / Inclusions: {hb.inclusions!.join(', ')}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Section 5 Commercial Snapshot (Strict REDACTED for restricted roles) */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
            <div>
              <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block">Per-Plate / Base Rate</span>
              <span className={`font-mono font-bold ${canSeeConfidential ? 'text-slate-900' : 'text-rose-700'}`}>
                {canSeeConfidential ? formatINR(enquiry.quotedBaseRate) : REDACTED_TEXT}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block">Hall Rent</span>
              <span className={`font-mono font-bold ${canSeeConfidential ? 'text-slate-900' : 'text-rose-700'}`}>
                {canSeeConfidential ? formatINR(enquiry.hallRent || 0) : REDACTED_TEXT}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block">GST / Tax</span>
              <span className={`font-mono font-bold ${canSeeConfidential ? 'text-slate-900' : 'text-rose-700'}`}>
                {canSeeConfidential ? formatINR(enquiry.taxAmount || 0) : REDACTED_TEXT}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block">Advance / Balance</span>
              <span className={`font-mono font-bold ${canSeeConfidential ? 'text-emerald-800' : 'text-rose-700'}`}>
                {canSeeConfidential
                  ? `${formatINR(enquiry.advancePaidAmount || enquiry.advanceAmount || 0)} / ${formatINR(enquiry.balanceDueAmount ?? enquiry.balanceAmount ?? 0)}`
                  : REDACTED_TEXT}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block">Total Contract Value</span>
              <span className={`font-mono font-bold ${canSeeConfidential ? 'text-teal-900' : 'text-rose-700'}`}>
                {canSeeConfidential ? formatINR(enquiry.finalBillValue) : REDACTED_TEXT}
              </span>
            </div>
          </div>

          {/* Composite Hall Bookings if any */}
          {enquiry.secondaryHalls && enquiry.secondaryHalls.length > 0 && (
            <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3 flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-700 shrink-0" />
              <span className="text-xs font-semibold text-amber-900">Composite Hall Bookings:</span>
              <div className="flex flex-wrap gap-2">
                {enquiry.secondaryHalls.map((sh, idx) => (
                  <span key={idx} className="text-xs bg-white text-amber-800 px-2 py-0.5 rounded border border-amber-300 font-medium">
                    {sh.hallName} ({sh.purpose || 'Auxiliary'}, {sh.allocatedPax || 'All'} Pax)
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Section: Operational Specs (All or filtered by Dept) */}
          {(activeTab === 'all' || activeTab === 'housekeeping') && (
            <div className="border border-slate-200 rounded-xl p-4 bg-white shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-teal-600" />
                  1. Timelines & Service Sequence
                </h3>
                <span className="text-[11px] text-slate-400 font-mono">Banquet Service & HK</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Hall Access for Setup</label>
                  <input
                    type="text"
                    disabled={isSoftLocked}
                    value={beoData.hallAccessTime}
                    onChange={e => setBeoData({ ...beoData, hallAccessTime: e.target.value })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Guest Arrival Time</label>
                  <input
                    type="text"
                    disabled={isSoftLocked}
                    value={beoData.guestArrivalTime}
                    onChange={e => setBeoData({ ...beoData, guestArrivalTime: e.target.value })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">AC Pre-Cool Time</label>
                  <input
                    type="text"
                    disabled={isSoftLocked}
                    value={beoData.airConditionPreCoolTime}
                    onChange={e => setBeoData({ ...beoData, airConditionPreCoolTime: e.target.value })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Stage Dimensions</label>
                  <input
                    type="text"
                    disabled={isSoftLocked}
                    value={beoData.stageDimensions}
                    onChange={e => setBeoData({ ...beoData, stageDimensions: e.target.value })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Table Linen Color Theme</label>
                  <input
                    type="text"
                    list="beo-linen-color-options"
                    disabled={isSoftLocked}
                    value={beoData.tableClothColor}
                    onChange={e => setBeoData({ ...beoData, tableClothColor: e.target.value })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                  <datalist id="beo-linen-color-options">
                    {(beoPresets.tableClothColorOptions || []).map(color => (
                      <option key={color} value={color} />
                    ))}
                  </datalist>
                </div>
                <div className="flex items-center gap-4 pt-5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={isSoftLocked}
                      checked={beoData.podiumRequired}
                      onChange={e => setBeoData({ ...beoData, podiumRequired: e.target.checked })}
                      className="rounded text-teal-600"
                    />
                    Podium Required
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={isSoftLocked}
                      checked={beoData.registrationDesk}
                      onChange={e => setBeoData({ ...beoData, registrationDesk: e.target.checked })}
                      className="rounded text-teal-600"
                    />
                    Registration Desk
                  </label>
                </div>
              </div>

              {/* Section 4B: F&B Service Banquet Menu Spread (Synced directly on Publish FP) */}
              <div
                data-testid="fp-section-4b-fb-service"
                className="pt-3 border-t border-teal-100 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-teal-900 flex items-center gap-2">
                    <UtensilsCrossed className="w-3.5 h-3.5 text-teal-600" />
                    Banquet F&amp;B Service — Course Sequence &amp; Buffet Spread
                  </h4>
                  <div className="flex items-center gap-2 text-[11px]">
                    {!isHallRentalEvent && (
                      <span className="font-mono text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded font-semibold">
                        {activeMenuSpec.categories.length} Courses · {activeMenuDishCount} Dishes
                      </span>
                    )}
                    {isAlreadyPublished && (
                      <span className="flex items-center gap-1 text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded font-semibold">
                        <Lock className="w-3 h-3" />
                        <span>Locked on Publish</span>
                      </span>
                    )}
                  </div>
                </div>

                {isHallRentalEvent ? (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-600">
                    Hall Rental Only — No F&amp;B banquet catering spread scheduled for this booking.
                  </div>
                ) : activeMenuSpec.categories.length === 0 ? (
                  <div className="bg-slate-50 border border-dashed border-slate-300 rounded-lg px-3 py-2.5 text-xs text-slate-500">
                    No banquet menu courses assigned yet. Configure courses in Tab 02 (Menu, Rates &amp; Add-Ons) or Culinary Production (Kitchen) below before publishing.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {activeMenuSpec.categories.map((cat, idx) => (
                      <div
                        key={cat.id}
                        className="bg-teal-50/40 border border-teal-200/80 rounded-lg p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-teal-100 pb-1">
                          <span className="text-[11px] font-bold text-teal-950 uppercase tracking-wide">
                            {idx + 1}. {cat.categoryName}
                          </span>
                          <span className="text-[10px] font-mono text-teal-700">
                            {cat.items.length} {cat.items.length === 1 ? 'item' : 'items'}
                          </span>
                        </div>
                        <ul className="space-y-1">
                          {cat.items.map((dish) => (
                            <li
                              key={dish.id}
                              className="flex items-center justify-between gap-2 text-xs text-slate-800 bg-white px-2 py-1 rounded border border-teal-100"
                            >
                              <span className="font-medium truncate">{dish.name || 'Unnamed Dish'}</span>
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                                  dish.dietary === 'Veg'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                    : 'bg-rose-50 text-rose-800 border-rose-300'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    dish.dietary === 'Veg' ? 'bg-emerald-600' : 'bg-rose-600'
                                  }`}
                                />
                                {dish.dietary}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Section: Kitchen Specifications (Section 4A — Kitchen & Culinary) */}
          {(activeTab === 'all' || activeTab === 'kitchen') && (
            <div
              data-testid="fp-section-4a-kitchen"
              className="border border-amber-200 rounded-xl p-4 bg-amber-50/20 shadow-xs space-y-4"
            >
              <div className="flex items-center justify-between border-b border-amber-100 pb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-2">
                  <ChefHat className="w-4 h-4 text-amber-600" />
                  Culinary Production (Kitchen) — Kitchen Function Sheet &amp; Menu Specification
                </h3>
                <span className="text-[11px] text-amber-700 font-mono">Executive Chef ID View</span>
              </div>

              {/* Structured Banquet Menu Specification transferred directly from Tab 02 */}
              {isHallRentalEvent ? (
                <div className="bg-white border border-amber-200/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-600">
                  Hall Rental Only — No Kitchen F&amp;B production menu attached for this event.
                </div>
              ) : (
                <BanquetMenuBuilder
                  value={activeMenuSpec}
                  onChange={(nextSpec) =>
                    setBeoData((prev) => ({
                      ...prev,
                      banquetMenuSpec: nextSpec,
                      menuItemsSelected: flattenMenuSpecToStrings(nextSpec),
                    }))
                  }
                  isLocked={isSoftLocked}
                  canAdminOverride={canAdminOverridePublished && !managerOverrideActive}
                  adminOverrideActive={managerOverrideActive}
                  onToggleAdminOverride={() => {
                    if (managerOverrideActive) {
                      setShowOverrideInput(false);
                      setManagerOverrideActive(false);
                    } else {
                      setShowOverrideInput(true);
                      setManagerOverrideActive(true);
                    }
                  }}
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Starter Service Time</label>
                  <input
                    type="text"
                    disabled={isSoftLocked}
                    value={beoData.starterServiceTime}
                    onChange={e => setBeoData({ ...beoData, starterServiceTime: e.target.value })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Buffet Opening Time</label>
                  <input
                    type="text"
                    disabled={isSoftLocked}
                    value={beoData.buffetOpeningTime}
                    onChange={e => setBeoData({ ...beoData, buffetOpeningTime: e.target.value })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Dessert Clearance Time</label>
                  <input
                    type="text"
                    disabled={isSoftLocked}
                    value={beoData.dessertClearanceTime}
                    onChange={e => setBeoData({ ...beoData, dessertClearanceTime: e.target.value })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Spiciness Level Preference</label>
                  <select
                    disabled={isSoftLocked}
                    value={beoData.spicinessLevel}
                    onChange={e => setBeoData({ ...beoData, spicinessLevel: e.target.value as any })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  >
                    {(beoPresets.spicinessLevels && beoPresets.spicinessLevels.length > 0
                      ? beoPresets.spicinessLevels
                      : ['Mild', 'Medium', 'Authentic Chettinad/Spicy']
                    ).map(lvl => (
                      <option key={lvl} value={lvl}>{lvl}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Special Dietary / Jain Count</label>
                  <input
                    type="text"
                    disabled={isSoftLocked}
                    value={beoData.specialDietary}
                    onChange={e => setBeoData({ ...beoData, specialDietary: e.target.value })}
                    placeholder="e.g. 20 Jain Meals without onion/garlic, 5 Vegan"
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                  {!isSoftLocked && beoPresets.dietaryTagSuggestions && beoPresets.dietaryTagSuggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {beoPresets.dietaryTagSuggestions.map(tag => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setBeoData(prev => ({
                              ...prev,
                              specialDietary: prev.specialDietary
                                ? `${prev.specialDietary}, ${tag}`
                                : tag,
                            }))
                          }
                          className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 cursor-pointer"
                        >
                          + {tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Live Counters */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Live Counters Setup</label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    disabled={isSoftLocked}
                    value={liveCounterInput}
                    onChange={e => setLiveCounterInput(e.target.value)}
                    placeholder="e.g. Live Dosa Counter, Chaat Corner, Pasta Station"
                    className="flex-1 text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    disabled={isSoftLocked}
                    onClick={addLiveCounter}
                    className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                  >
                    Add Counter
                  </button>
                </div>
                {!isSoftLocked && beoPresets.liveCounterSuggestions && beoPresets.liveCounterSuggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {beoPresets.liveCounterSuggestions
                      .filter(s => !(beoData.liveCounters || []).includes(s))
                      .map(suggestion => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() =>
                            setBeoData(prev => ({
                              ...prev,
                              liveCounters: [...(prev.liveCounters || []), suggestion],
                            }))
                          }
                          className="text-[10px] px-2 py-0.5 rounded bg-white hover:bg-amber-50 text-amber-800 border border-amber-200 cursor-pointer"
                        >
                          + {suggestion}
                        </button>
                      ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {beoData.liveCounters?.map((counter, idx) => (
                    <span key={idx} className="bg-amber-100 text-amber-900 border border-amber-300 text-xs px-2.5 py-1 rounded-full flex items-center gap-1 font-medium">
                      {counter}
                      {!isSoftLocked && (
                        <button type="button" onClick={() => removeLiveCounter(idx)} className="hover:text-red-700">
                          ×
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              {/* Chef Notes */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Executive Chef Instructions</label>
                <textarea
                  disabled={isSoftLocked}
                  rows={2}
                  value={beoData.chefNotes}
                  onChange={e => setBeoData({ ...beoData, chefNotes: e.target.value })}
                  placeholder="Special garnishes, welcome drink timing, replenishment schedule"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                />
              </div>
            </div>
          )}

          {/* Section: Audio Visual & Engineering */}
          {(activeTab === 'all' || activeTab === 'engineering') && (
            <div className="border border-blue-200 rounded-xl p-4 bg-blue-50/20 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-blue-100 pb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-blue-900 flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-blue-600" />
                  3. Audio-Visual & Technical Specifications
                </h3>
                <span className="text-[11px] text-blue-700 font-mono">AV & Engineering ID View</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Cordless Mics</label>
                  <input
                    type="number"
                    disabled={isSoftLocked}
                    value={beoData.cordlessMicsCount}
                    onChange={e => setBeoData({ ...beoData, cordlessMicsCount: Number(e.target.value) })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Collar Mics</label>
                  <input
                    type="number"
                    disabled={isSoftLocked}
                    value={beoData.collarMicsCount}
                    onChange={e => setBeoData({ ...beoData, collarMicsCount: Number(e.target.value) })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Projector Screens</label>
                  <input
                    type="number"
                    disabled={isSoftLocked}
                    value={beoData.projectorScreensCount}
                    onChange={e => setBeoData({ ...beoData, projectorScreensCount: Number(e.target.value) })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">DJ / Audio Plan</label>
                  <select
                    disabled={isSoftLocked}
                    value={beoData.djMusicArrangement}
                    onChange={e => setBeoData({ ...beoData, djMusicArrangement: e.target.value as any })}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
                  >
                    {(beoPresets.djMusicOptions && beoPresets.djMusicOptions.length > 0
                      ? beoPresets.djMusicOptions
                      : ['Hotel Playlist', 'Client DJ', 'Live Band', 'None']
                    ).map(opt => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center gap-4">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={isSoftLocked}
                    checked={beoData.laptopAudioPatch}
                    onChange={e => setBeoData({ ...beoData, laptopAudioPatch: e.target.checked })}
                    className="rounded text-blue-600"
                  />
                  Laptop 3.5mm / HDMI Audio Patch to Main PA
                </label>
              </div>
            </div>
          )}

          {/* Tab: Staff Dispatch Hub */}
          {activeTab === 'dispatch' && (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                  Select Destination Department for Dispatch:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['All Departments', 'Kitchen', 'Banquet Service', 'Engineering & AV'] as BEODepartment[]).map(dept => (
                    <button
                      key={dept}
                      type="button"
                      onClick={() => setTargetDept(dept)}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition text-left ${
                        targetDept === dept
                          ? 'bg-teal-800 text-white border-teal-800 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="block">{dept}</span>
                      <span className="text-[10px] font-normal opacity-75">
                        {dept === 'Kitchen' ? 'KFS & Dietary' : dept === 'Engineering & AV' ? 'Mics & Screens' : dept === 'Banquet Service' ? 'Timelines & Layout' : 'Full Sheet'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Recipient inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Staff Phone / WhatsApp (Optional):
                  </label>
                  <input
                    type="text"
                    value={staffPhone}
                    onChange={e => setStaffPhone(e.target.value)}
                    placeholder="e.g. +91 98401 23456 or leave blank for contact picker"
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Staff Email / Dept Group (Optional):
                  </label>
                  <input
                    type="text"
                    value={staffEmail}
                    onChange={e => setStaffEmail(e.target.value)}
                    placeholder={`e.g. kitchen.banquet@${(activeUnit.email || 'hotel.com').split('@')[1] || 'hotel.com'}`}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleSendWhatsApp}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition"
                >
                  <MessageCircle className="w-4 h-4" />
                  Dispatch via WhatsApp
                </button>
                <button
                  type="button"
                  onClick={handleSendEmail}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 bg-sky-700 hover:bg-sky-800 text-white rounded-xl text-xs font-bold shadow-xs transition"
                >
                  <Mail className="w-4 h-4" />
                  Dispatch via Gmail
                </button>
                <button
                  type="button"
                  onClick={handleSendTelegram}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition"
                >
                  <Send className="w-4 h-4" />
                  Share via Telegram
                </button>
              </div>

              {/* Preview */}
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-2">
                  Dispatch Message Preview ({targetDept}):
                </span>
                <pre className="text-[11px] font-mono text-slate-700 bg-white p-3 rounded-lg border border-slate-200 whitespace-pre-wrap max-h-48 overflow-y-auto">
                  {generateBEOText(targetDept)}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Single Bottom Action Footer — Save FP Changes & Gate-Aware Publish FP */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-500 font-mono tabular-nums flex items-center gap-2 flex-wrap">
            <span>Rev #{beoData.revisionNumber || 1}</span>
            {isSoftLocked && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="text-amber-800 font-sans font-semibold">
                  {isAlreadyPublished ? 'Published (Admin Override Required)' : `${freezeHoursPrior}h Soft-Locked`}
                </span>
              </>
            )}
            {publishActionState.mode === 'published' && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span
                  className="text-emerald-700 font-sans font-semibold inline-flex items-center gap-1"
                  title={publishActionState.tooltip}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>FP Published</span>
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 bg-white rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Close
            </button>

            {canEditSpecs && (
              <button
                type="button"
                onClick={handleSaveBEO}
                disabled={isSoftLocked}
                title={
                  isSoftLocked
                    ? isAlreadyPublished
                      ? 'Use Admin Credential Override above to edit a published FP'
                      : `Use Manager Override above to revise within the ${freezeHoursPrior}h window`
                    : 'Save Function Prospectus specification changes'
                }
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  isSoftLocked
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-slate-800 hover:bg-slate-900 text-white cursor-pointer'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Save FP Changes</span>
              </button>
            )}

            {publishActionState.mode === 'ready' && (
              <button
                type="button"
                onClick={handlePublishFP}
                title={publishActionState.tooltip}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span>{publishActionState.label}</span>
              </button>
            )}

            {publishActionState.mode === 'locked_release_gate' && (
              <div
                tabIndex={0}
                aria-describedby="fp-publish-locked-tooltip"
                className="relative group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  title={publishActionState.tooltip}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300 cursor-not-allowed flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                  <span>{publishActionState.label}</span>
                </button>
                <div
                  id="fp-publish-locked-tooltip"
                  role="tooltip"
                  className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute bottom-full right-0 mb-2 w-72 rounded-lg bg-slate-900 text-white text-[11px] leading-snug px-3 py-2 shadow-xl z-50"
                >
                  <span className="font-semibold text-amber-300 block mb-0.5">
                    Release Gate Locked
                  </span>
                  <span>{publishActionState.tooltip}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {showAdminCredModal && (
        <AdminCredentialOverrideModal
          isOpen={showAdminCredModal}
          refNo={liveEnquiry.refNo}
          onClose={() => setShowAdminCredModal(false)}
          onAuthorized={() => {
            setShowAdminCredModal(false);
            setShowOverrideInput(true);
            setManagerOverrideActive(true);
            showToast('Published FP unlocked via primary Admin credentials.', 'warning');
          }}
        />
      )}
    </div>
  );
};
