import React, { useState } from 'react';
import { BEMSProvider, useBEMS } from './context/BEMSContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { LoginScreen } from './components/LoginScreen';
import { VenuqLandingSite } from './components/landing/VenuqLandingSite';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { EnquiriesList } from './components/EnquiriesList';
import { HallAvailabilityMatrix } from './components/HallAvailabilityMatrix';
import { AddEditEnquiryModal } from './components/AddEditEnquiryModal';
import { EnquiryDetailModal } from './components/EnquiryDetailModal';
import { VenueMasterModal } from './components/VenueMasterModal';
import { BanquetMastersHubModal, MasterTabType } from './components/masters/BanquetMastersHubModal';
import { AuditLogModal } from './components/AuditLogModal';
import { QuotationSettingsModal } from './components/QuotationSettingsModal';
import { BEOModal } from './components/BEOModal';
import { FollowUpCommandCenter } from './components/FollowUpCommandCenter';
import { MuhurthamCalendarView } from './components/MuhurthamCalendarView';
import { PropertyManagementModal } from './components/PropertyManagementModal';
import { SettingsSlideOverModal } from './components/SettingsSlideOverModal';
import { ComingSoonView, ComingSoonModuleType } from './components/ComingSoonView';
import { SettingsWorkspace } from './components/SettingsWorkspace';
import { ReportsWorkspace } from './components/ReportsWorkspace';
import { ModuleCarousel } from './components/ModuleCarousel';
import { UserProfileModal } from './components/UserProfileModal';
import { InterUserChatDrawer } from './components/InterUserChatDrawer';
import { UserManagement } from './components/UserManagement';
import { PastDateAuditLogModal } from './components/PastDateAuditLogModal';
import { ManagerAlertCenterPopover } from './components/ManagerAlertCenterPopover';
import { NightAuditModal } from './components/NightAuditModal';
import { HotQubeBusinessConsole } from './components/hotqube/HotQubeBusinessConsole';
import {
  ModuleLockoutGate,
  PropertyLockoutScreen,
  SubscriptionCountdownBanner,
} from './components/SubscriptionLockoutGate';
import {
  ALL_LICENSED_MODULE_KEYS,
  isLicensedWorkspaceModuleKey,
} from './utils/propertyLicensing';
import { Enquiry } from './types';
import {
  ROLE_TIER_BADGE,
  canAccessSystemConfig,
  canEditPipelineAndBookings,
} from './utils/rbacPolicy';
import {
  isAccountsManager,
  isTier3DailyOperator,
} from './utils/lifecycleGovernance';
import {
  FileText,
  Building2,
  TrendingUp,
  ListOrdered,
  Calendar,
  Plus,
  CreditCard,
  Settings,
  ShieldAlert,
  LogOut,
  Calculator,
  RefreshCw,
  Sparkles,
  Wifi,
  CheckCircle2,
  Sliders,
  Table,
  UtensilsCrossed,
  CalendarDays,
  Briefcase,
  Compass,
  Layers,
  FileSpreadsheet,
  ExternalLink,
  Clock,
  Flame,
  UserCheck,
  ChevronDown,
  RotateCcw,
  BarChart3,
  Users,
  DollarSign,
  Wrench,
  MessageSquare,
  UserCircle,
  User,
  Check,
  X,
} from 'lucide-react';

export type AppViewType =
  | 'analytics'
  | 'availability'
  | 'reports'
  | 'settings'
  | 'finance'
  | 'hrm'
  | 'engineering'
  | 'housekeeping';

const BEMSAppContent: React.FC = () => {
  const {
    authReady,
    showLoginScreen,
    currentUser,
    logout,
    enquiries,
    venues,
    units,
    accessibleUnits,
    activeUnit,
    activeUnitCode,
    isActiveUnitArchived,
    canAccessModule,
    activeBusinessDate,
    lastRolloverEvent,
    dismissRolloverEvent,
    canEditActiveUnit,
    switchUnit,
    resetSampleUnit,
    unreadChatCount,
    hasPermission,
    activeUnitSubscription,
    activeUnitLicenseEval,
  } = useBEMS();
  const { showToast } = useToast();

  // Navigation View: 9 Modules
  const [currentView, setCurrentView] = useState<AppViewType>('analytics');
  const [highlightCacheCard, setHighlightCacheCard] = useState<boolean>(false);
  const [showPublicLogin, setShowPublicLogin] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    const path = window.location.pathname.replace(/\/+$/, '');
    return params.get('autostart') === '1' || path === '/login';
  });
  const [viewingLandingWhileSignedIn, setViewingLandingWhileSignedIn] = useState<boolean>(false);

  // Modal States
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false);
  const [editingEnquiry, setEditingEnquiry] = useState<Enquiry | null>(null);
  const [initialSlotForNew, setInitialSlotForNew] = useState<{ hallId?: string; date?: string; session?: string }>({});

  const [selectedEnquiryForDetail, setSelectedEnquiryForDetail] = useState<Enquiry | null>(null);
  const [selectedEnquiryForBEO, setSelectedEnquiryForBEO] = useState<Enquiry | null>(null);
  const [isBEOModalOpen, setIsBEOModalOpen] = useState(false);
  const [isVenueMasterOpen, setIsVenueMasterOpen] = useState(false);
  const [masterModalTab, setMasterModalTab] = useState<MasterTabType | null>(null);
  const [isAuditLogOpen, setIsAuditLogOpen] = useState(false);
  const [isQuotationSettingsOpen, setIsQuotationSettingsOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isPropertyModalOpen, setIsPropertyModalOpen] = useState(false);
  const [isUnitSwitcherOpen, setIsUnitSwitcherOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isUserManagementOpen, setIsUserManagementOpen] = useState(false);
  const [isChatDrawerOpen, setIsChatDrawerOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isBusinessConsoleOpen, setIsBusinessConsoleOpen] = useState(false);
  const [pastAuditLogDate, setPastAuditLogDate] = useState<string | null>(null);
  const [forcedDayTimelineDate, setForcedDayTimelineDate] = useState<{ date: string; nonce: number } | null>(null);
  const [rolloverAuditModalDate, setRolloverAuditModalDate] = useState<string | null>(null);
  const [currentDateTime, setCurrentDateTime] = useState(() => new Date());
  const userMenuRef = React.useRef<HTMLDivElement>(null);
  const announcedRolloverIdRef = React.useRef<string>('');

  // Live Digital Date & Time Ticker
  React.useEffect(() => {
    const timer = setInterval(() => setCurrentDateTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Non-blocking toast announcement whenever Midnight or Overnight Catch-Up Rollover completes
  React.useEffect(() => {
    if (!lastRolloverEvent || announcedRolloverIdRef.current === lastRolloverEvent.id) return;
    announcedRolloverIdRef.current = lastRolloverEvent.id;
    const pendingMsg =
      lastRolloverEvent.totalPendingInvoicesFlagged > 0
        ? ` · ${lastRolloverEvent.totalPendingInvoicesFlagged} pending GST invoice(s) flagged for Finance review.`
        : '';
    showToast(
      `Midnight Night Audit sealed ${lastRolloverEvent.sealedDates.join(', ')} — Business Date ${lastRolloverEvent.newBusinessDate} is now open${pendingMsg}`,
      lastRolloverEvent.totalPendingInvoicesFlagged > 0 ? 'warning' : 'success'
    );
  }, [lastRolloverEvent, showToast]);

  // Automatically return to Dashboard if user switches to a property/role where the active add-on module is disabled
  React.useEffect(() => {
    if (
      (currentView === 'engineering' ||
        currentView === 'housekeeping' ||
        currentView === 'hrm' ||
        currentView === 'finance') &&
      !canAccessModule(currentView)
    ) {
      setCurrentView('analytics');
    }
  }, [currentView, canAccessModule, activeUnitCode]);

  // Close User Profile Dropdown on outside click or Escape key
  React.useEffect(() => {
    if (!isUserMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isUserMenuOpen]);

  const handleLogout = React.useCallback(() => {
    setIsUserMenuOpen(false);
    setIsBusinessConsoleOpen(false);
    logout();
    setCurrentView('analytics');
  }, [logout]);

  // Target date for pulse animation on calendar when redirected from Dashboard
  const [highlightedCalendarDate, setHighlightedCalendarDate] = useState<string | null>(null);

  // Urgent Follow-Up Count for Navigation Counter
  const urgentFollowUpCount = React.useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    return enquiries.filter(e => {
      if (['Confirmed', 'Completed', 'Cancelled', 'Function Completed', 'Function Completed and Gift Sent'].includes(e.status)) return false;
      const fDate = e.followUp3Date || e.followUp2Date || e.followUp1Date;
      return fDate && fDate <= today;
    }).length;
  }, [enquiries]);

  if (!authReady) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-950 text-slate-100 px-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-500 via-cyan-600 to-sky-700 p-0.5 shadow-lg shadow-teal-500/20 flex items-center justify-center mb-4">
          <div className="w-full h-full bg-slate-900 rounded-[14px] flex items-center justify-center text-teal-400 font-extrabold text-xl tracking-tighter">
            VQ
          </div>
        </div>
        <div className="w-6 h-6 border-2 border-teal-400 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm font-bold tracking-tight text-white">VenuQ Smart Venue Management (Powered by HotQube)</p>
        <p className="text-xs text-slate-400 mt-1">Initializing VenuQ Property Workspace...</p>
      </div>
    );
  }

  // Show Public VenuQ.in Landing Website or Staff Sign In when signed out
  if (!currentUser) {
    if (showPublicLogin || showLoginScreen) {
      return (
        <LoginScreen
          onBackToWebsite={() => {
            setShowPublicLogin(false);
            if (typeof window !== 'undefined' && window.location.pathname === '/login') {
              window.history.pushState({}, '', '/');
            }
          }}
        />
      );
    }
    return <VenuqLandingSite onOpenLogin={() => setShowPublicLogin(true)} />;
  }

  if (showLoginScreen) {
    return <LoginScreen />;
  }

  if (viewingLandingWhileSignedIn) {
    return (
      <VenuqLandingSite
        isSignedIn
        onOpenLogin={() => setViewingLandingWhileSignedIn(false)}
        onReturnToApp={() => setViewingLandingWhileSignedIn(false)}
      />
    );
  }

  // Enforce Property-Level Lockout Gate (SuperAdmin is immune and never locked out)
  if (activeUnitLicenseEval.enforcedPropertyLocked) {
    return (
      <PropertyLockoutScreen
        unit={activeUnit}
        subscription={activeUnitSubscription}
        evaluation={activeUnitLicenseEval}
        userRole={currentUser.role}
        onLogout={handleLogout}
      />
    );
  }

  const isSuperAdmin = currentUser.role === 'SuperAdmin';
  const isCollaborator = currentUser.role === 'Collaborator';
  const isCommenter = currentUser.role === 'Commenter';
  const isAdminOrEditor = currentUser.role === 'Admin' || currentUser.role === 'Editor' || isSuperAdmin;

  const canSwitchProperties = isSuperAdmin;
  const isUnitEditableForUser = (code: string) => {
    const norm = code.toUpperCase();
    if (norm === 'ALL') return false;
    if (isSuperAdmin) return true;
    return (currentUser.assignedUnitCode || '').toUpperCase() === norm;
  };

  const canEditPipeline = canEditPipelineAndBookings(currentUser.role, canEditActiveUnit);
  const canOpenSettings = canAccessSystemConfig(currentUser.role);
  const isAddonModuleView =
    currentView === 'finance' ||
    currentView === 'hrm' ||
    currentView === 'engineering' ||
    currentView === 'housekeeping';

  const activeLicensedModuleKey = isLicensedWorkspaceModuleKey(currentView)
    ? currentView
    : undefined;
  const activeModuleEval = activeLicensedModuleKey
    ? activeUnitLicenseEval.modules[activeLicensedModuleKey]
    : undefined;
  const isCurrentModuleLocked = Boolean(activeModuleEval?.enforcedLocked);
  const firstUnlockedModule = ALL_LICENSED_MODULE_KEYS.find((key) => {
    if (key === currentView) return false;
    const modEval = activeUnitLicenseEval.modules[key];
    if (!modEval || modEval.enforcedLocked) return false;
    if (key === 'analytics' || key === 'availability' || key === 'reports') return true;
    return canAccessModule(key);
  });

  const handleOpenNewEnquiry = (slot?: { hallId?: string; date?: string; session?: string }) => {
    const today = new Date();
    const todayStr =
      activeBusinessDate ||
      `${today.getFullYear()}-${(today.getMonth() + 1).toString().padStart(2, '0')}-${today.getDate().toString().padStart(2, '0')}`;

    // Past dates are strictly read-only for new bookings: open Historical Audit Log instead
    if (slot?.date && slot.date < todayStr) {
      setPastAuditLogDate(slot.date);
      return;
    }

    if (!canEditActiveUnit) {
      showToast(`View-Only access on ${activeUnit.name} (${activeUnitCode}). Creating bookings is disabled.`, 'warning');
      return;
    }
    if (!isSuperAdmin && !isTier3DailyOperator(currentUser)) {
      showToast('Creating new event inquiries is restricted to Sales Manager & Banquet Manager. Please contact your Unit Admin.', 'warning');
      return;
    }
    setEditingEnquiry(null);
    setInitialSlotForNew(slot || {});
    setIsAddEditModalOpen(true);
  };

  const handleOpenEditEnquiry = (enquiry: Enquiry) => {
    if (!canEditActiveUnit) {
      showToast(`View-Only access on ${activeUnit.name} (${activeUnitCode}). Editing bookings is disabled.`, 'warning');
      return;
    }
    if (!canEditPipeline && !isAccountsManager(currentUser)) {
      showToast(`${ROLE_TIER_BADGE[currentUser.role]} accounts are restricted to View-Only Shift Planning Mode.`, 'warning');
      return;
    }
    setEditingEnquiry(enquiry);
    setInitialSlotForNew({});
    setIsAddEditModalOpen(true);
  };

  // Smooth redirect workflow from Dashboard to Calendar Month View, pulsing date highlight, then opening central Enquiry Record
  const handleNavigateToBooking = (enquiry: Enquiry) => {
    setCurrentView('availability');
    setHighlightedCalendarDate(enquiry.eventDate);
    setTimeout(() => {
      setSelectedEnquiryForDetail(enquiry);
    }, 2000);
    setTimeout(() => {
      setHighlightedCalendarDate(null);
    }, 4500);
  };

  return (
    <div
      id="banquet-crm-root-app"
      className={`${
        currentView === 'availability' && !isCurrentModuleLocked ? 'h-dvh overflow-hidden' : 'min-h-screen'
      } bg-[#f0f7fb] text-slate-800 flex flex-col font-sans selection:bg-teal-500 selection:text-white`}
    >
      {/* Top Header / Operational Command Bar */}
      <header
        className={`sticky top-0 ${
          isUserMenuOpen ? 'z-[1050]' : 'z-40'
        } shrink-0 bg-white/95 backdrop-blur-md border-b border-sky-200/80 shadow-sm`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 sm:h-20">
            {/* Brand Logo & Product Identification */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-teal-500 via-cyan-600 to-sky-700 p-0.5 shadow-md shadow-teal-500/20 flex items-center justify-center shrink-0">
                <div className="w-full h-full bg-slate-900 rounded-[14px] flex items-center justify-center text-teal-400 font-extrabold text-lg tracking-tighter">
                  VQ
                </div>
              </div>

              <div>
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-base sm:text-lg font-extrabold tracking-tight bg-gradient-to-r from-teal-700 via-cyan-800 to-slate-900 bg-clip-text text-transparent">
                    VenuQ
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-semibold text-teal-700 tracking-wide">
                    Smart Venue Management
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 font-medium tracking-tight hidden sm:block">
                  (Powered by HotQube)
                </p>
              </div>
            </div>

            {/* Middle Nav Switches: 3-Module Focused Carousel with Center Bold & Faded Sides */}
            <ModuleCarousel
              currentView={currentView}
              onSelectView={(view) => setCurrentView(view)}
              className="hidden lg:flex"
            />

            {/* Right Action Bar */}
            <div className="flex items-center gap-2 sm:gap-2.5">
              {/* SuperAdmin-Only HotQube SaaS Business Console Switcher */}
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setIsBusinessConsoleOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white border border-slate-800 text-xs font-semibold transition-colors shadow-xs cursor-pointer whitespace-nowrap shrink-0"
                  title="Open HotQube Business Console (Sales CRM, Quotations & SaaS Subscriptions)"
                >
                  <Briefcase className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                  <span>Business Console</span>
                </button>
              )}

              {/* Manager-Only Automated SLA & FP Re-Acknowledgment Alert Center */}
              <ManagerAlertCenterPopover
                onOpenBooking={(enq, openFP) => {
                  if (openFP) {
                    setSelectedEnquiryForBEO(enq);
                    setIsBEOModalOpen(true);
                  } else {
                    setSelectedEnquiryForDetail(enq);
                  }
                }}
              />

              {/* Inter-User Chat Drawer Trigger Button */}
              <button
                type="button"
                onClick={() => setIsChatDrawerOpen(true)}
                className="relative p-2 sm:px-2.5 sm:py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 rounded-xl transition-all shadow-xs cursor-pointer flex items-center gap-1.5 group shrink-0"
                title="Operations Chat: Real-time communication across hotel departments"
              >
                <div className="relative flex items-center justify-center">
                  <MessageSquare className="w-4 h-4 text-indigo-700 group-hover:scale-110 transition-transform" />
                  {unreadChatCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 px-1 py-0.2 min-w-[16px] text-center rounded-full bg-rose-500 text-white text-[9px] font-bold leading-none animate-pulse">
                      {unreadChatCount}
                    </span>
                  )}
                </div>
                <span className="hidden xl:inline text-xs font-bold text-indigo-950">Chat</span>
              </button>

              {/* User Profile & Property Badge with Integrated Dropdown */}
              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                  className="p-1 sm:px-2.5 sm:py-1.5 bg-slate-100 hover:bg-slate-200/80 text-slate-800 border border-slate-300 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors shadow-2xs cursor-pointer group shrink-0"
                  title="User Profile, Active Property & Session Menu"
                >
                  {currentUser.avatarUrl ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.name}
                      className="w-7 h-7 rounded-full object-cover border border-amber-500 shadow-2xs shrink-0"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-amber-500 text-slate-950 font-bold text-[10px] flex items-center justify-center shrink-0">
                      {currentUser.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="text-left hidden md:block">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-slate-800 group-hover:text-amber-700 transition-colors leading-tight truncate max-w-[95px]">
                        {currentUser.name}
                      </span>
                      <span
                        className="font-mono text-[9px] px-1 py-0.2 rounded bg-teal-100 text-teal-800 font-bold border border-teal-200 shrink-0"
                        title={`Property Unit Code: ${activeUnitCode}`}
                      >
                        {activeUnitCode}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 font-normal leading-tight truncate max-w-[110px]" title={activeUnit.name}>
                      {activeUnit.name}
                    </div>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-800 transition-transform" />
                </button>

                {/* Dropdown Menu */}
                {isUserMenuOpen && (
                  <div
                    id="user-profile-dropdown"
                    className="absolute right-0 mt-2 w-68 bg-white border border-sky-200 rounded-2xl shadow-2xl p-2 z-[1060] animate-scaleIn text-slate-800 space-y-1"
                  >
                    {/* User Identity & Active Property Summary Card */}
                    <div className="p-2.5 bg-slate-50 border border-slate-100 rounded-xl space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="font-bold text-xs text-slate-900 truncate">{currentUser.name}</div>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 font-bold border border-teal-200 shrink-0">
                          {activeUnitCode}
                        </span>
                      </div>
                      <div className="text-[11px] text-teal-700 font-medium truncate">
                        {currentUser.designation || currentUser.role} · <span className="font-mono text-[10px]">{ROLE_TIER_BADGE[currentUser.role]}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 pt-0.5 flex items-center justify-between">
                        <span className="font-mono bg-slate-200 px-1 py-0.2 rounded font-bold text-slate-700">
                          @{currentUser.username}
                        </span>
                        <span className="text-slate-600 font-medium truncate max-w-[130px]" title={activeUnit.name}>
                          {activeUnit.name}
                        </span>
                      </div>
                    </div>

                    {/* Multi-Property Switcher Section */}
                    {canSwitchProperties && (
                      <div className="border-t border-slate-100 pt-1.5 mt-1">
                        <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                          <span className="flex items-center gap-1">
                            <Building2 className="w-3 h-3 text-teal-600" />
                            <span>Switch Property</span>
                          </span>
                          <span className="font-mono text-[9px] text-teal-700 font-bold">{accessibleUnits.length} Units</span>
                        </div>
                        <div className="space-y-0.5 max-h-44 overflow-y-auto">
                          {/* SuperAdmin-only Consolidated ALL Properties View */}
                          <button
                            type="button"
                            onClick={() => {
                              switchUnit('ALL');
                              setIsUserMenuOpen(false);
                            }}
                            className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center justify-between text-xs transition-colors cursor-pointer ${
                              activeUnitCode.toUpperCase() === 'ALL'
                                ? 'bg-slate-900 text-amber-300 font-bold shadow-2xs'
                                : 'hover:bg-amber-50 text-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 truncate">
                              <span
                                className={`font-mono text-[9px] px-1 py-0.2 rounded font-bold ${
                                  activeUnitCode.toUpperCase() === 'ALL'
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                ALL
                              </span>
                              <span className="truncate text-[11px]">All Hotel Properties</span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <span
                                className={`text-[9px] font-mono px-1 rounded ${
                                  activeUnitCode.toUpperCase() === 'ALL'
                                    ? 'bg-amber-400/20 text-amber-200'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                Portfolio
                              </span>
                              {activeUnitCode.toUpperCase() === 'ALL' && (
                                <Check className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                              )}
                            </div>
                          </button>

                          {accessibleUnits.map((u) => {
                            const isCurrent = u.code.toUpperCase() === activeUnitCode.toUpperCase();
                            const editable = isUnitEditableForUser(u.code);
                            return (
                              <button
                                key={u.code}
                                type="button"
                                onClick={() => {
                                  switchUnit(u.code);
                                  setIsUserMenuOpen(false);
                                }}
                                className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center justify-between text-xs transition-colors cursor-pointer ${
                                  isCurrent ? 'bg-teal-600 text-white font-bold shadow-2xs' : 'hover:bg-sky-50 text-slate-700'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 truncate">
                                  <span className={`font-mono text-[9px] px-1 py-0.2 rounded font-bold ${isCurrent ? 'bg-teal-700 text-white' : 'bg-slate-200 text-slate-700'}`}>
                                    {u.code}
                                  </span>
                                  <span className="truncate text-[11px]">{u.name}</span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {u.status === 'Inactive' ? (
                                    <span className={`text-[9px] font-mono px-1 rounded ${isCurrent ? 'bg-rose-400/30 text-white' : 'bg-rose-100 text-rose-800'}`}>
                                      Archived
                                    </span>
                                  ) : (
                                    !editable && (
                                      <span className={`text-[9px] font-mono px-1 rounded ${isCurrent ? 'bg-amber-400/20 text-amber-100' : 'bg-amber-100 text-amber-800'}`}>
                                        View
                                      </span>
                                    )
                                  )}
                                  {isCurrent && <Check className="w-3.5 h-3.5 shrink-0 text-white" />}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                        {(isSuperAdmin || currentUser.role === 'Admin') && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsUserMenuOpen(false);
                              setIsPropertyModalOpen(true);
                            }}
                            className="w-full text-left px-2 py-1.5 text-[11px] text-teal-700 hover:bg-sky-50 rounded-lg font-semibold flex items-center gap-1.5 mt-0.5 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Manage / Register Properties</span>
                          </button>
                        )}
                      </div>
                    )}

                    <div className="pt-1 space-y-0.5 border-t border-slate-100">
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsUserMenuOpen(false);
                            setIsBusinessConsoleOpen(true);
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-900 bg-slate-100/80 hover:bg-teal-50 hover:text-teal-800 flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Briefcase className="w-4 h-4 text-teal-600" />
                          <span>HotQube Business Console</span>
                        </button>
                      )}
                      {(isSuperAdmin || currentUser.role === 'Admin') && (
                        <>
                          <button
                            onClick={() => {
                              setIsUserMenuOpen(false);
                              setIsUserManagementOpen(true);
                            }}
                            className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-amber-800 hover:bg-amber-50 flex items-center gap-2 transition-colors cursor-pointer"
                          >
                            <UserCheck className="w-4 h-4 text-amber-600" />
                            <span>Users &amp; Role Templates</span>
                          </button>
                          {!canSwitchProperties && (
                            <button
                              onClick={() => {
                                setIsUserMenuOpen(false);
                                setIsPropertyModalOpen(true);
                              }}
                              className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-teal-700 hover:bg-sky-50 flex items-center gap-2 transition-colors cursor-pointer"
                            >
                              <Building2 className="w-4 h-4 text-teal-600" />
                              <span>Manage Properties</span>
                            </button>
                          )}
                        </>
                      )}
                      <button
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          setIsProfileModalOpen(true);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-sky-50 hover:text-teal-800 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <User className="w-4 h-4 text-teal-600" />
                        <span>My Profile</span>
                      </button>
                      <button
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          setViewingLandingWhileSignedIn(true);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-sky-50 hover:text-teal-800 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <ExternalLink className="w-4 h-4 text-teal-600" />
                        <span>View VenuQ.in Website</span>
                      </button>
                    </div>

                    {/* Sign Out Button (Google SSO Option Permanently Removed) */}
                    <div className="border-t border-slate-100 pt-1 mt-1 space-y-0.5">
                      <button
                        onClick={handleLogout}
                        className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold text-rose-700 hover:bg-rose-50 flex items-center gap-2 transition-colors cursor-pointer group"
                      >
                        <LogOut className="w-4 h-4 text-rose-600 group-hover:translate-x-0.5 transition-transform" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Mobile / Tablet 3-Module Carousel */}
          <div className="flex lg:hidden items-center justify-center py-2 border-t border-sky-200/80 text-xs">
            <ModuleCarousel
              currentView={currentView}
              onSelectView={(view) => setCurrentView(view)}
            />
          </div>
        </div>
      </header>

      {/* Live 72-Hour Pre-Expiry & Extensible Grace Period Countdown Banner (Silent when > 72h remain) */}
      <SubscriptionCountdownBanner
        evaluation={activeUnitLicenseEval}
        activeModuleKey={activeLicensedModuleKey}
        userRole={currentUser.role}
        onOpenSettings={canOpenSettings ? () => setCurrentView('settings') : undefined}
      />

      {/* Non-Blocking Automated Midnight Night Audit Rollover Banner */}
      {lastRolloverEvent && (
        <div
          className={`border-b px-4 py-2 text-xs shrink-0 ${
            lastRolloverEvent.totalPendingInvoicesFlagged > 0
              ? 'bg-amber-50 border-amber-200 text-amber-950'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
          data-testid="midnight-rollover-banner"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  lastRolloverEvent.totalPendingInvoicesFlagged > 0
                    ? 'text-amber-600'
                    : 'text-emerald-600'
                }`}
              />
              <span className="font-semibold">
                {lastRolloverEvent.mode === 'AUTO_CATCHUP'
                  ? 'Overnight Night Audit Catch-Up Complete'
                  : 'Midnight Day Close Complete'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Sealed <strong className="font-mono tabular-nums">{lastRolloverEvent.sealedDates.join(', ')}</strong> across {lastRolloverEvent.unitsRolledCount} unit(s)
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Active Business Date:{' '}
                <strong className="font-mono tabular-nums">{lastRolloverEvent.newBusinessDate}</strong>
              </span>
              {lastRolloverEvent.totalPendingInvoicesFlagged > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-amber-800">
                    {lastRolloverEvent.totalPendingInvoicesFlagged} Pending GST Invoice(s) Flagged
                  </span>
                </>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setRolloverAuditModalDate(
                    lastRolloverEvent.sealedDates[lastRolloverEvent.sealedDates.length - 1] ||
                      activeBusinessDate
                  )
                }
                className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                Inspect Audit Certificate
              </button>
              <button
                type="button"
                onClick={dismissRolloverEvent}
                aria-label="Dismiss Midnight Rollover Notice"
                className="p-1 rounded-md text-slate-500 hover:text-slate-800 hover:bg-black/5 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View-Only / Archived Property Mode Banner */}
      {!canEditActiveUnit && (
        <div
          className={`border-b px-4 py-2 text-xs shrink-0 ${
            isActiveUnitArchived
              ? 'bg-slate-100 border-slate-300 text-slate-900'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
          data-testid={isActiveUnitArchived ? 'archived-property-banner' : 'view-only-property-banner'}
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 flex-wrap lg:flex-nowrap">
            <div className="flex items-center gap-2 font-medium min-w-0">
              <ShieldAlert
                className={`w-4 h-4 shrink-0 ${
                  isActiveUnitArchived ? 'text-rose-600' : 'text-amber-600'
                }`}
              />
              {activeUnitCode.toUpperCase() === 'ALL' ? (
                <span>
                  <strong>Corporate ALL Properties View (Read-Only)</strong> — Consolidated portfolio overview across {units.length} hotel units. Switch to a specific Property Unit Code to create or edit bookings and masters.
                </span>
              ) : isActiveUnitArchived ? (
                <span>
                  <strong>Archived Property (Read-Only)</strong> — <strong>{activeUnit.name}</strong> (<span className="font-mono font-bold">{activeUnitCode}</span>) is deactivated. Staff logins are blocked and edits are locked; archive records remain accessible for SuperAdmin audit.
                </span>
              ) : (
                <span>
                  <strong>View-Only Access</strong> on <strong>{activeUnit.name}</strong> (<span className="font-mono font-bold">{activeUnitCode}</span>) — Property edits, new bookings, and Master changes are disabled.
                </span>
              )}
            </div>
            {canSwitchProperties && (
              <button
                type="button"
                onClick={() => setIsPropertyModalOpen(true)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  isActiveUnitArchived
                    ? 'bg-slate-900 hover:bg-slate-800 text-white border border-slate-900'
                    : 'bg-white hover:bg-amber-100 border border-amber-300 text-amber-900'
                }`}
              >
                {isActiveUnitArchived ? 'Manage / Reactivate Property' : 'Switch Property'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Content Area: Workspaces & Modules */}
      <main
        className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex-1 w-full ${
          currentView === 'availability' && !isCurrentModuleLocked
            ? 'py-2 min-h-0 flex flex-col overflow-hidden'
            : 'py-6'
        }`}
      >
        {isCurrentModuleLocked && activeModuleEval ? (
          <ModuleLockoutGate
            moduleEval={activeModuleEval}
            unitName={activeUnit.name}
            userRole={currentUser.role}
            onOpenSettings={canOpenSettings ? () => setCurrentView('settings') : undefined}
            onSelectFallbackModule={
              firstUnlockedModule ? () => setCurrentView(firstUnlockedModule) : undefined
            }
          />
        ) : (
          <>
            {currentView === 'analytics' && (
              <AnalyticsDashboard
                onSelectEnquiry={handleNavigateToBooking}
                onNewEnquiry={() => handleOpenNewEnquiry()}
                onOpenBEO={handleNavigateToBooking}
                onEditEnquiry={handleNavigateToBooking}
                onNavigateToReports={() => setCurrentView('reports')}
              />
            )}

            {currentView === 'availability' && (
              <HallAvailabilityMatrix
                onSelectSlot={(hallId, date, session) => handleOpenNewEnquiry({ hallId, date, session })}
                onSelectEnquiry={enq => setSelectedEnquiryForDetail(enq)}
                onOpenBEO={enq => {
                  setSelectedEnquiryForBEO(enq);
                  setIsBEOModalOpen(true);
                }}
                onOpenPastDateAuditLog={dateStr => setPastAuditLogDate(dateStr)}
                highlightedDate={highlightedCalendarDate}
                forcedDayTimelineDate={forcedDayTimelineDate}
              />
            )}

            {currentView === 'reports' && (
              <ReportsWorkspace
                onBackToDashboard={() => setCurrentView('analytics')}
                onSelectEnquiry={handleNavigateToBooking}
              />
            )}

            {currentView === 'settings' && (
              canOpenSettings ? (
                <SettingsWorkspace
                  onBackToDashboard={() => setCurrentView('analytics')}
                  onOpenMaster={(tab) => setMasterModalTab(tab)}
                  onOpenQuotationSettings={() => setIsQuotationSettingsOpen(true)}
                  onOpenPropertyManagement={() => setIsPropertyModalOpen(true)}
                  onOpenAuditLogs={() => setIsAuditLogOpen(true)}
                  highlightCacheCard={highlightCacheCard}
                />
              ) : (
                <AnalyticsDashboard
                  onSelectEnquiry={handleNavigateToBooking}
                  onNewEnquiry={() => handleOpenNewEnquiry()}
                  onOpenBEO={handleNavigateToBooking}
                  onEditEnquiry={handleNavigateToBooking}
                  onNavigateToReports={() => setCurrentView('reports')}
                />
              )
            )}

            {isAddonModuleView && canAccessModule(currentView) && (
              <ComingSoonView
                module={currentView as ComingSoonModuleType}
                onBackToDashboard={() => setCurrentView('analytics')}
                onOpenErpMasters={() => setMasterModalTab('erpMasters')}
              />
            )}

            {isAddonModuleView && !canAccessModule(currentView) && (
              <AnalyticsDashboard
                onSelectEnquiry={handleNavigateToBooking}
                onNewEnquiry={() => handleOpenNewEnquiry()}
                onOpenBEO={handleNavigateToBooking}
                onEditEnquiry={handleNavigateToBooking}
                onNavigateToReports={() => setCurrentView('reports')}
              />
            )}
          </>
        )}
      </main>

      {/* Modals */}
      {isAddEditModalOpen && (
        <AddEditEnquiryModal
          initialEnquiry={editingEnquiry || undefined}
          enquiryToEdit={editingEnquiry || undefined}
          initialSlot={initialSlotForNew}
          onClose={() => {
            setIsAddEditModalOpen(false);
            setEditingEnquiry(null);
          }}
          onSaved={(savedEnquiry) => {
            setIsAddEditModalOpen(false);
            setEditingEnquiry(null);
            setSelectedEnquiryForDetail(savedEnquiry);
          }}
        />
      )}

      {selectedEnquiryForDetail && (
        <EnquiryDetailModal
          enquiry={selectedEnquiryForDetail}
          onEdit={enq => handleOpenEditEnquiry(enq)}
          onClose={() => setSelectedEnquiryForDetail(null)}
        />
      )}

      {masterModalTab && (
        <BanquetMastersHubModal
          initialTab={masterModalTab}
          onClose={() => setMasterModalTab(null)}
        />
      )}

      {isVenueMasterOpen && (
        <BanquetMastersHubModal
          initialTab="venues"
          onClose={() => setIsVenueMasterOpen(false)}
        />
      )}

      {isAuditLogOpen && (
        <AuditLogModal onClose={() => setIsAuditLogOpen(false)} />
      )}

      {pastAuditLogDate && (
        <PastDateAuditLogModal
          date={pastAuditLogDate}
          onClose={() => setPastAuditLogDate(null)}
          onSelectEnquiry={(enq) => {
            setPastAuditLogDate(null);
            setSelectedEnquiryForDetail(enq);
          }}
          onOpenDayTimeline={(dateStr) => {
            setCurrentView('availability');
            setForcedDayTimelineDate({ date: dateStr, nonce: Date.now() });
          }}
        />
      )}

      {isQuotationSettingsOpen && (
        <QuotationSettingsModal onClose={() => setIsQuotationSettingsOpen(false)} />
      )}

      {isBEOModalOpen && selectedEnquiryForBEO && (
        <BEOModal
          isOpen={isBEOModalOpen}
          onClose={() => {
            setIsBEOModalOpen(false);
            setSelectedEnquiryForBEO(null);
          }}
          enquiry={selectedEnquiryForBEO}
          venue={venues.find(v => v.id === selectedEnquiryForBEO.hallId)}
        />
      )}

      <PropertyManagementModal
        isOpen={isPropertyModalOpen}
        onClose={() => setIsPropertyModalOpen(false)}
      />

      <SettingsSlideOverModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        onOpenMaster={tab => setMasterModalTab(tab)}
        onOpenQuotationSettings={() => setIsQuotationSettingsOpen(true)}
        onOpenAuditLogs={() => setIsAuditLogOpen(true)}
        onOpenPropertyManagement={() => setIsPropertyModalOpen(true)}
        onOpenUserManagement={() => setIsUserManagementOpen(true)}
      />

      {isUserManagementOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="w-full max-w-6xl my-auto animate-scaleIn">
            <UserManagement onClose={() => setIsUserManagementOpen(false)} />
          </div>
        </div>
      )}

      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />

      <InterUserChatDrawer
        isOpen={isChatDrawerOpen}
        onClose={() => setIsChatDrawerOpen(false)}
      />

      <NightAuditModal
        isOpen={Boolean(rolloverAuditModalDate)}
        onClose={() => setRolloverAuditModalDate(null)}
        initialDate={rolloverAuditModalDate || undefined}
      />

      {isSuperAdmin && isBusinessConsoleOpen && (
        <HotQubeBusinessConsole onExit={() => setIsBusinessConsoleOpen(false)} />
      )}

      <footer
        className={`bg-white border-t border-sky-200 ${
          currentView === 'availability' ? 'py-2' : 'py-3'
        } px-4 text-xs text-slate-500 shrink-0`}
      >
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <p className="text-[11px] text-slate-500 text-center sm:text-left">
            VenuQ Smart Venue Management (Powered by HotQube) · <strong className="text-slate-700 font-semibold">{activeUnit.name}</strong> (<span className="font-mono text-teal-700 font-bold">{activeUnit.code}</span>) · Business Date <span className="font-mono tabular-nums font-semibold text-slate-700">{activeBusinessDate}</span>
          </p>
          <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-slate-700 bg-slate-50 border border-slate-200 px-3 py-1 rounded-xl shrink-0">
            <Clock className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span className="font-bold text-slate-900">
              {currentDateTime.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-slate-600 font-medium">
              {currentDateTime.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <ToastProvider>
      <BEMSProvider>
        <BEMSAppContent />
      </BEMSProvider>
    </ToastProvider>
  );
}