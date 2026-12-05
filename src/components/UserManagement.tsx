import React, { useEffect, useMemo, useState } from 'react';
import { useBEMS } from '../context/BEMSContext';
import {
  DEPARTMENT_PRESETS,
  DepartmentKey,
  RolePresetTemplate,
  UserAccount,
} from '../types';
import {
  PROPERTY_MODULE_CATALOG,
  getUserEffectiveAssignedModules,
} from '../utils/saasEntitlements';
import { SUPERADMIN_ROOT_IDENTITY } from '../utils/credentialGenerator';
import {
  ROLE_TIER_BADGE,
  canActorManageStaffTarget,
  isManagerLevelUser,
} from '../utils/rbacPolicy';
import {
  BANQUET_OPS_SUB_DEPARTMENTS,
  MainDepartmentGroupId,
  groupUnitUsersByDepartment,
  groupUsersByPropertyUnit,
} from '../utils/userDirectoryGrouping';
import { UserIdentityModal } from './UserIdentityModal';
import { RoleTemplateModal } from './RoleTemplateModal';
import {
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Clock,
  Edit,
  FolderTree,
  Hash,
  Layers,
  Mail,
  PauseCircle,
  Phone,
  PlayCircle,
  Plus,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';

interface UserManagementProps {
  currentUser?: UserAccount;
  onClose?: () => void;
}

const SecurityHaltPopup: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const [secondsLeft, setSecondsLeft] = useState(3);

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onClose?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const timer = setTimeout(() => {
      onClose?.();
    }, 3000);

    return () => {
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-900 border border-rose-500/40 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-scaleIn text-slate-100 relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          title="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center shrink-0 text-rose-400">
            <ShieldAlert className="w-5 h-5 animate-pulse" />
          </div>
          <div className="space-y-1 pr-4">
            <h3 className="text-sm font-bold text-rose-400 uppercase tracking-wide">
              Security Halt
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed font-medium">
              Identity &amp; Access Provisioning is managed by your Unit Admin.
            </p>
          </div>
        </div>

        <div className="space-y-1.5 pt-2 border-t border-slate-800">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>Auto-dismissing...</span>
            <span className="text-rose-400 font-bold">{secondsLeft}s</span>
          </div>
          <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-gradient-to-r from-rose-500 to-amber-500 h-1.5 rounded-full transition-all duration-1000 ease-linear"
              style={{ width: `${(secondsLeft / 3) * 100}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 rounded-xl transition-colors cursor-pointer"
        >
          Dismiss Now
        </button>
      </div>
    </div>
  );
};

interface IdentityModalState {
  isOpen: boolean;
  mode: 'create' | 'edit';
  user?: UserAccount | null;
  initialUnitCode?: string;
  initialDepartment?: DepartmentKey;
  initialIsHrm?: boolean;
}

const MAIN_DEPT_DEFAULT_CREATE_MAP: Record<
  MainDepartmentGroupId,
  { dept?: DepartmentKey; isHrm?: boolean; allowUnitAdmin: boolean }
> = {
  management: { dept: 'MANAGEMENT', allowUnitAdmin: false },
  sales: { dept: 'BANQUET_SALES', allowUnitAdmin: true },
  accounts: { dept: 'ACCOUNTS', allowUnitAdmin: true },
  banquet_ops: { dept: 'FB_SERVICE', allowUnitAdmin: true },
  hrm: { isHrm: true, allowUnitAdmin: true },
};

export const UserManagement: React.FC<UserManagementProps> = ({
  currentUser: propUser,
  onClose,
}) => {
  const {
    currentUser: contextUser,
    users,
    units,
    activeUnitCode,
    canEditActiveUnit,
    roleTemplates,
    toggleUserActiveStatus,
    removeUserInvite,
    addRoleTemplate,
    updateRoleTemplate,
    deleteRoleTemplate,
    resetRoleTemplates,
  } = useBEMS();

  const currentUser = propUser || contextUser;
  const isSuperAdmin = currentUser?.role === 'SuperAdmin';
  const hasManagementProvision = isSuperAdmin || currentUser?.role === 'Admin';

  // ALL HOOKS DECLARED STRICTLY ABOVE EARLY RETURNS
  const [activePlaneTab, setActivePlaneTab] = useState<'directory' | 'templates'>(
    'directory'
  );
  const [feedbackMsg, setFeedbackMsg] = useState<{
    text: string;
    type: 'success' | 'error';
  } | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [confirmDeleteTplId, setConfirmDeleteTplId] = useState<string | null>(
    null
  );

  // Popup modal states
  const [identityModal, setIdentityModal] = useState<IdentityModalState>({
    isOpen: false,
    mode: 'create',
    user: null,
  });
  const [roleTemplateModal, setRoleTemplateModal] = useState<{
    isOpen: boolean;
    template: RolePresetTemplate | null;
  }>({
    isOpen: false,
    template: null,
  });

  // Search & collapsible directory states
  const [directorySearchQuery, setDirectorySearchQuery] = useState('');
  const [expandedUnitCodes, setExpandedUnitCodes] = useState<
    Record<string, boolean>
  >(() => {
    const normActive = (activeUnitCode || '').trim().toUpperCase();
    const initialExpanded =
      normActive && normActive !== 'ALL'
        ? normActive
        : SUPERADMIN_ROOT_IDENTITY.homeUnitCode.toUpperCase();
    return { [initialExpanded]: true };
  });
  const [expandedDeptIds, setExpandedDeptIds] = useState<
    Record<MainDepartmentGroupId, boolean>
  >({
    management: true,
    sales: true,
    accounts: false,
    banquet_ops: false,
    hrm: false,
  });
  const [expandedSubDeptKeys, setExpandedSubDeptKeys] = useState<
    Record<string, boolean>
  >(() =>
    Object.fromEntries(BANQUET_OPS_SUB_DEPARTMENTS.map((sub) => [sub.key, true]))
  );

  // Sync default expanded unit card with active unit for SuperAdmin
  useEffect(() => {
    if (!isSuperAdmin) return;
    const normActive = (activeUnitCode || '').trim().toUpperCase();
    const target =
      normActive && normActive !== 'ALL'
        ? normActive
        : SUPERADMIN_ROOT_IDENTITY.homeUnitCode.toUpperCase();
    setExpandedUnitCodes({ [target]: true });
  }, [activeUnitCode, isSuperAdmin]);

  const effectiveUnitForAdminRaw = (
    canEditActiveUnit
      ? activeUnitCode
      : currentUser?.assignedUnitCode || activeUnitCode
  ).toUpperCase();

  const unitUserGroups = useMemo(
    () =>
      isSuperAdmin
        ? groupUsersByPropertyUnit(
            users,
            units,
            activeUnitCode,
            directorySearchQuery
          )
        : [],
    [isSuperAdmin, users, units, activeUnitCode, directorySearchQuery]
  );

  const unitAdminUsers = useMemo(
    () =>
      !isSuperAdmin
        ? users.filter(
            (u) =>
              (u.assignedUnitCode || '').toUpperCase() ===
              effectiveUnitForAdminRaw
          )
        : [],
    [isSuperAdmin, users, effectiveUnitForAdminRaw]
  );

  const deptUserGroups = useMemo(
    () =>
      !isSuperAdmin
        ? groupUnitUsersByDepartment(unitAdminUsers, directorySearchQuery)
        : [],
    [isSuperAdmin, unitAdminUsers, directorySearchQuery]
  );

  // Early returns AFTER all hooks
  if (!currentUser) {
    return (
      <div className="p-8 text-rose-400 font-semibold bg-slate-900 rounded-2xl border border-slate-800 text-center">
        Security Halt: No active session detected.
      </div>
    );
  }

  if (!hasManagementProvision) {
    return <SecurityHaltPopup onClose={onClose} />;
  }

  const effectiveUnitForAdmin = effectiveUnitForAdminRaw;
  const visibleUsers = isSuperAdmin
    ? users
    : users.filter(
        (u) => u.assignedUnitCode.toUpperCase() === effectiveUnitForAdmin
      );

  const isSearchActive = directorySearchQuery.trim().length > 0;

  const openCreateModalForUnit = (unitCode: string) => {
    const norm = unitCode.trim().toUpperCase();
    setExpandedUnitCodes((prev) => ({ ...prev, [norm]: true }));
    setIdentityModal({
      isOpen: true,
      mode: 'create',
      user: null,
      initialUnitCode: norm,
    });
  };

  const openCreateModalForDepartment = (
    dept?: DepartmentKey,
    isHrm = false,
    mainGroupId?: MainDepartmentGroupId
  ) => {
    if (mainGroupId) {
      setExpandedDeptIds((prev) => ({ ...prev, [mainGroupId]: true }));
    }
    if (dept && BANQUET_OPS_SUB_DEPARTMENTS.some((s) => s.key === dept)) {
      setExpandedDeptIds((prev) => ({ ...prev, banquet_ops: true }));
      setExpandedSubDeptKeys((prev) => ({ ...prev, [dept]: true }));
    }
    setIdentityModal({
      isOpen: true,
      mode: 'create',
      user: null,
      initialUnitCode: effectiveUnitForAdmin,
      initialDepartment: dept,
      initialIsHrm: isHrm,
    });
  };

  const openEditModal = (u: UserAccount) => {
    setIdentityModal({
      isOpen: true,
      mode: 'edit',
      user: u,
    });
  };

  const handleQuickSuspendToggle = (u: UserAccount) => {
    const nextActive = u.isActive === false;
    const res = toggleUserActiveStatus(u.id, nextActive);
    setFeedbackMsg({
      text: res.message,
      type: res.success ? 'success' : 'error',
    });
  };

  const handleRemoveUser = async (u: UserAccount) => {
    const res = await removeUserInvite(u.id);
    setConfirmRemoveId(null);
    setFeedbackMsg({
      text: res.message,
      type: res.success ? 'success' : 'error',
    });
  };

  const handleSaveRoleTemplate = (
    payload: Omit<RolePresetTemplate, 'id'>,
    existingId?: string
  ) => {
    let res: { success: boolean; message: string };
    if (existingId) {
      const existing = roleTemplates.find((t) => t.id === existingId);
      if (!existing) {
        return { success: false, message: 'Role preset template not found.' };
      }
      res = updateRoleTemplate({
        ...existing,
        ...payload,
      });
    } else {
      res = addRoleTemplate(payload);
    }
    setFeedbackMsg({
      text: res.message,
      type: res.success ? 'success' : 'error',
    });
    return res;
  };

  // Expand All / Collapse All logic
  const allExpanded = isSuperAdmin
    ? unitUserGroups.length > 0 &&
      unitUserGroups.every((g) => Boolean(expandedUnitCodes[g.unitCode]))
    : deptUserGroups.length > 0 &&
      deptUserGroups.every((g) => Boolean(expandedDeptIds[g.id]));

  const handleToggleExpandAll = () => {
    if (isSuperAdmin) {
      const nextVal = !allExpanded;
      const nextMap: Record<string, boolean> = {};
      unitUserGroups.forEach((g) => {
        nextMap[g.unitCode] = nextVal;
      });
      setExpandedUnitCodes(nextMap);
    } else {
      const nextVal = !allExpanded;
      const nextDeptMap: Record<MainDepartmentGroupId, boolean> = {
        management: nextVal,
        sales: nextVal,
        accounts: nextVal,
        banquet_ops: nextVal,
        hrm: nextVal,
      };
      setExpandedDeptIds(nextDeptMap);
      if (nextVal) {
        setExpandedSubDeptKeys(
          Object.fromEntries(
            BANQUET_OPS_SUB_DEPARTMENTS.map((sub) => [sub.key, true])
          )
        );
      }
    }
  };

  const renderUserCards = (list: UserAccount[]) => {
    return (
      <div className="space-y-3">
        {list.map((u) => {
          const isSelf = u.id === currentUser.id;
          const canManage = canActorManageStaffTarget(currentUser.role, u.role);
          const isSuspended = u.isActive === false;
          const isHod = isManagerLevelUser(u);
          const staffUnitObj = units.find(
            (unit) =>
              unit.code.toUpperCase() ===
              (u.assignedUnitCode || '').toUpperCase()
          );
          const effectiveModules = getUserEffectiveAssignedModules(
            u,
            staffUnitObj
          );
          const moduleLabels = effectiveModules
            .map(
              (mKey) =>
                PROPERTY_MODULE_CATALOG.find((c) => c.key === mKey)?.shortLabel ||
                mKey
            )
            .filter(Boolean);

          const initials = (u.name || u.username || 'U')
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => p[0]?.toUpperCase() || '')
            .join('');

          return (
            <div
              key={u.id}
              className={`rounded-xl border p-3.5 sm:p-4 transition-colors ${
                isSuspended
                  ? 'bg-slate-950/60 border-rose-500/30 opacity-80'
                  : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                {/* Left: Identity & Contact Details */}
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  {u.avatarUrl ? (
                    <img
                      src={u.avatarUrl}
                      alt={u.name}
                      className="w-11 h-11 rounded-xl object-cover border border-slate-700 shrink-0"
                    />
                  ) : (
                    <div
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center font-bold text-sm shrink-0 ${
                        isSuspended
                          ? 'bg-rose-950/40 border-rose-500/30 text-rose-300'
                          : u.role === 'SuperAdmin'
                          ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                          : 'bg-slate-800 border-slate-700 text-amber-400'
                      }`}
                    >
                      {initials}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1.5">
                    {/* Line 1: Name + Status Badges */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white">
                        {u.name}
                      </span>
                      {u.employeeCode && (
                        <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 inline-flex items-center gap-0.5">
                          <Hash className="w-2.5 h-2.5 text-slate-400" />
                          {u.employeeCode}
                        </span>
                      )}
                      {isSuspended ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/35">
                          Suspended
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                          Active
                        </span>
                      )}
                      {u.mustChangePassword && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          Reset Required
                        </span>
                      )}
                      {isSelf && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          You
                        </span>
                      )}
                    </div>

                    {/* Line 2: Handle, Designation, Phone, Shift, Email */}
                    <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-xs text-slate-400">
                      <span className="font-mono font-semibold text-teal-400">
                        @{u.username}
                      </span>
                      {u.designation && (
                        <span className="text-amber-300/95 font-medium">
                          {u.designation}
                        </span>
                      )}
                      {u.phone && (
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <Phone className="w-3 h-3 text-slate-500" />
                          {u.phone}
                        </span>
                      )}
                      {u.shift && (
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <Clock className="w-3 h-3 text-slate-500" />
                          {u.shift}
                        </span>
                      )}
                      {u.email && (
                        <span className="inline-flex items-center gap-1 text-slate-400 truncate max-w-[220px]">
                          <Mail className="w-3 h-3 text-slate-500 shrink-0" />
                          <span className="truncate">{u.email}</span>
                        </span>
                      )}
                    </div>

                    {/* Line 3: Department, Role Tier, Rights & Modules */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-1 text-[10px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-slate-950 text-slate-200 border border-slate-700 font-sans font-semibold">
                        {u.department
                          ? DEPARTMENT_PRESETS[u.department]?.label ||
                            u.department
                          : 'Unassigned Dept'}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-cyan-950/70 text-cyan-300 border border-cyan-800/70">
                        {ROLE_TIER_BADGE[u.role]}
                      </span>
                      {isHod && (
                        <span className="px-2 py-0.5 rounded bg-sky-950/70 text-sky-300 border border-sky-800/70">
                          HOD / Manager
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded border ${
                          u.rights?.canViewFinancials
                            ? 'bg-emerald-950/70 text-emerald-300 border-emerald-800/70'
                            : 'bg-rose-950/60 text-rose-300 border-rose-900/70'
                        }`}
                      >
                        {u.rights?.canViewFinancials ? 'Financials' : 'Redacted'}
                      </span>
                      {u.rights?.canPublishFP && (
                        <span className="px-1.5 py-0.5 rounded bg-teal-950/70 text-teal-300 border border-teal-800/70">
                          FP
                        </span>
                      )}
                      {u.rights?.canApproveRates && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-950/70 text-amber-300 border border-amber-800/70">
                          Rates
                        </span>
                      )}
                      {moduleLabels.length > 0 && (
                        <span className="text-slate-400 font-sans pl-1">
                          Modules:{' '}
                          <span className="text-teal-300 font-medium">
                            {moduleLabels.join(' · ')}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Clean Single Edit ID Action + Quick Suspend & Delete */}
                <div className="flex items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-800/80 justify-end">
                  <button
                    type="button"
                    onClick={() => openEditModal(u)}
                    className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Edit ID</span>
                  </button>

                  {!isSelf && canManage && (
                    <button
                      type="button"
                      onClick={() => handleQuickSuspendToggle(u)}
                      title={
                        isSuspended
                          ? 'Reactivate login access'
                          : 'Suspend login access'
                      }
                      className={`px-2.5 py-2 rounded-lg text-xs font-semibold border inline-flex items-center gap-1 transition-colors cursor-pointer ${
                        isSuspended
                          ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/35'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                      }`}
                    >
                      {isSuspended ? (
                        <>
                          <PlayCircle className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Activate</span>
                        </>
                      ) : (
                        <>
                          <PauseCircle className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Suspend</span>
                        </>
                      )}
                    </button>
                  )}

                  {!isSelf && canManage && (
                    confirmRemoveId === u.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleRemoveUser(u)}
                          className="px-2.5 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(null)}
                          className="px-2 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(u.id)}
                        title="Delete User ID"
                        className="p-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/25 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6 text-slate-100 bg-slate-950 p-4 sm:p-6 rounded-2xl border border-slate-800 shadow-2xl antialiased">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <Shield className="w-5 h-5 text-amber-500" />
            <span>Identity &amp; Access Provisioning Plane</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Signed in as:{' '}
            <strong className="text-amber-400">{currentUser.name}</strong> (@
            {currentUser.username}) • Role:{' '}
            <span className="font-mono text-teal-400">{currentUser.role}</span>{' '}
            • Unit:{' '}
            <span className="font-mono text-cyan-400">
              {currentUser.assignedUnitCode}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isSuperAdmin && (
            <div className="inline-flex bg-slate-900 border border-slate-800 rounded-xl p-1 text-xs">
              <button
                type="button"
                onClick={() => setActivePlaneTab('directory')}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  activePlaneTab === 'directory'
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Staff &amp; Access ({visibleUsers.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePlaneTab('templates')}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  activePlaneTab === 'templates'
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Role Preset Templates ({roleTemplates.length})</span>
              </button>
            </div>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs rounded-lg border border-slate-700 transition-colors cursor-pointer"
            >
              Close Plane
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-2 ${
            feedbackMsg.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMsg.type === 'success' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>{feedbackMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* TAB 2: Full-Width Role Preset Templates (SuperAdmin Only) */}
      {activePlaneTab === 'templates' && isSuperAdmin ? (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-sm font-bold uppercase text-amber-400 tracking-wider flex items-center gap-2">
                <Layers className="w-4 h-4" />
                <span>Corporate Role Preset Templates ({roleTemplates.length})</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Standardized role envelopes with default HOD authority, rights, and operational modules.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() =>
                  setRoleTemplateModal({ isOpen: true, template: null })
                }
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Template</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = resetRoleTemplates();
                  setFeedbackMsg({
                    text: res.message,
                    type: res.success ? 'success' : 'error',
                  });
                }}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                <span>Restore Defaults</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {roleTemplates.map((tpl) => {
              const modLabels = (tpl.defaultModules || [])
                .map(
                  (mKey) =>
                    PROPERTY_MODULE_CATALOG.find((c) => c.key === mKey)
                      ?.shortLabel || mKey
                )
                .filter(Boolean);

              return (
                <div
                  key={tpl.id}
                  className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                    tpl.isActive
                      ? 'bg-slate-950/90 border-slate-800'
                      : 'bg-slate-950/40 border-slate-800/50 opacity-65'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            {tpl.code}
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-teal-300">
                            {ROLE_TIER_BADGE[tpl.baseRole]}
                          </span>
                          {tpl.isSystemDefault && (
                            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                              Default
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-white mt-1.5">
                          {tpl.name}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          {DEPARTMENT_PRESETS[tpl.department]?.label ||
                            tpl.department}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          updateRoleTemplate({ ...tpl, isActive: !tpl.isActive })
                        }
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border cursor-pointer shrink-0 ${
                          tpl.isActive
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        {tpl.isActive ? 'Active' : 'Inactive'}
                      </button>
                    </div>

                    {tpl.description && (
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {tpl.description}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-1.5 text-[10px] font-mono pt-1">
                      {tpl.isManagerLevel && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-800">
                          HOD / Manager
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded border ${
                          tpl.rights.canViewFinancials
                            ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                            : 'bg-rose-950 text-rose-300 border-rose-900'
                        }`}
                      >
                        {tpl.rights.canViewFinancials ? 'Financials' : 'Redacted'}
                      </span>
                      {tpl.rights.canPublishFP && (
                        <span className="px-1.5 py-0.5 rounded bg-teal-950 text-teal-300 border border-teal-800">
                          Publish FP
                        </span>
                      )}
                      {tpl.rights.canApproveRates && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800">
                          Approve Rates
                        </span>
                      )}
                      {tpl.rights.canOverrideNightAudit && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800">
                          Override Audit
                        </span>
                      )}
                      {tpl.rights.canVoidTaxInvoice && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-800">
                          Void Tax Invoice
                        </span>
                      )}
                      {tpl.rights.canReinstateBooking && (
                        <span className="px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800">
                          Reinstate Booking
                        </span>
                      )}
                    </div>

                    {modLabels.length > 0 && (
                      <div className="text-[11px] text-slate-400">
                        Default Modules:{' '}
                        <span className="text-teal-300 font-medium">
                          {modLabels.join(' · ')}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800/80">
                    <button
                      type="button"
                      onClick={() =>
                        setRoleTemplateModal({ isOpen: true, template: tpl })
                      }
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold rounded-lg border border-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit className="w-3 h-3" />
                      <span>Edit Template</span>
                    </button>
                    {!tpl.isSystemDefault &&
                      (confirmDeleteTplId === tpl.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              const res = deleteRoleTemplate(tpl.id);
                              setFeedbackMsg({
                                text: res.message,
                                type: res.success ? 'success' : 'error',
                              });
                              setConfirmDeleteTplId(null);
                            }}
                            className="px-2.5 py-1.5 bg-rose-600 text-white text-xs font-bold rounded-lg cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTplId(null)}
                            className="px-2 py-1.5 bg-slate-800 text-slate-300 text-xs rounded-lg cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTplId(tpl.id)}
                          className="p-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/25 rounded-lg cursor-pointer"
                          title="Delete custom template"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* TAB 1: FULL-WIDTH GROUPED USER DIRECTORY */
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
          {/* Directory Toolbar (No top-left Add New ID button — per approved spec) */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-sm font-bold uppercase text-white tracking-wider flex items-center gap-2">
                {isSuperAdmin ? (
                  <Building2 className="w-4 h-4 text-amber-400" />
                ) : (
                  <FolderTree className="w-4 h-4 text-amber-400" />
                )}
                <span>
                  {isSuperAdmin
                    ? `Property Units & Staff Directory (${visibleUsers.length} IDs across ${units.length} Units)`
                    : `Unit ${effectiveUnitForAdmin} Staff by Department (${visibleUsers.length} IDs)`}
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isSuperAdmin
                  ? 'Click any Unit card to expand its staff list, use + Add ID on a Unit header, or click Edit ID on any staff card.'
                  : 'Staff are grouped by Main Department (with Banquet Operations sub-departments). Use + Add ID on any department header or Edit ID on a staff card.'}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative flex-1 sm:flex-initial sm:w-72">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={directorySearchQuery}
                  onChange={(e) => setDirectorySearchQuery(e.target.value)}
                  placeholder="Search name, @user, emp code, phone, unit..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-8 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
                {directorySearchQuery && (
                  <button
                    type="button"
                    onClick={() => setDirectorySearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleToggleExpandAll}
                className="px-3 py-2 bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ChevronsUpDown className="w-3.5 h-3.5 text-amber-400" />
                <span>{allExpanded ? 'Collapse All' : 'Expand All'}</span>
              </button>
            </div>
          </div>

          {/* SUPERADMIN VIEW: Collapsible Cards per Hotel / Property Unit */}
          {isSuperAdmin ? (
            <div className="space-y-3.5">
              {unitUserGroups.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 bg-slate-950/60 border border-slate-800 rounded-xl">
                  No property units or staff IDs match &ldquo;{directorySearchQuery}&rdquo;.
                </div>
              ) : (
                unitUserGroups.map((group) => {
                  const isExpanded = isSearchActive
                    ? true
                    : Boolean(expandedUnitCodes[group.unitCode]);
                  const isArchived = group.status === 'Inactive';

                  return (
                    <div
                      key={group.unitCode}
                      className={`rounded-xl border overflow-hidden transition-colors ${
                        group.isActiveUnit
                          ? 'border-amber-500/45 bg-slate-950/75'
                          : isArchived
                          ? 'border-slate-800/80 bg-slate-950/45'
                          : 'border-slate-800 bg-slate-950/65'
                      }`}
                    >
                      {/* Collapsible Unit Header */}
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          setExpandedUnitCodes((prev) => ({
                            ...prev,
                            [group.unitCode]: !isExpanded,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setExpandedUnitCodes((prev) => ({
                              ...prev,
                              [group.unitCode]: !isExpanded,
                            }));
                          }
                        }}
                        className="px-4 py-3.5 bg-slate-900/90 hover:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer select-none"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-amber-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-slate-950 text-cyan-300 border border-slate-700 shrink-0">
                            {group.unitCode}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-white truncate">
                                {group.unitName}
                              </span>
                              {group.isActiveUnit && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/35">
                                  Active Property
                                </span>
                              )}
                              {group.isHomeUnit && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/35">
                                  Corporate Home
                                </span>
                              )}
                              {isArchived && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                                  Archived
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {isSearchActive
                                ? `Showing ${group.users.length} of ${group.totalUsersInUnit} user ID${group.totalUsersInUnit === 1 ? '' : 's'}`
                                : `${group.totalUsersInUnit} User ID${group.totalUsersInUnit === 1 ? '' : 's'}`}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openCreateModalForUnit(group.unitCode);
                            }}
                            className="px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add ID</span>
                          </button>
                        </div>
                      </div>

                      {/* Expanded Spaced Staff Cards */}
                      {isExpanded && (
                        <div className="p-3.5 sm:p-4 border-t border-slate-800/80">
                          {group.users.length === 0 ? (
                            <div className="p-6 text-center rounded-xl border border-dashed border-slate-800 bg-slate-900/40 space-y-2.5">
                              <p className="text-xs text-slate-400">
                                {isSearchActive
                                  ? `No matching staff inside ${group.unitCode}.`
                                  : `No staff credentials have been created for ${group.unitCode} (${group.unitName}) yet.`}
                              </p>
                              {!isSearchActive && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openCreateModalForUnit(group.unitCode)
                                  }
                                  className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <UserPlus className="w-3.5 h-3.5" />
                                  <span>Create First User ID in {group.unitCode}</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            renderUserCards(group.users)
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            /* UNIT ADMIN (TIER 2) VIEW: Collapsible Cards by Main Department + 6 Banquet Ops Sub-Departments */
            <div className="space-y-3.5">
              {deptUserGroups.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 bg-slate-950/60 border border-slate-800 rounded-xl">
                  No staff IDs match &ldquo;{directorySearchQuery}&rdquo;.
                </div>
              ) : (
                deptUserGroups.map((deptGroup) => {
                  const isExpanded = isSearchActive
                    ? true
                    : Boolean(expandedDeptIds[deptGroup.id]);
                  const createMeta = MAIN_DEPT_DEFAULT_CREATE_MAP[deptGroup.id];

                  return (
                    <div
                      key={deptGroup.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/65 overflow-hidden"
                    >
                      {/* Main Department Header */}
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          setExpandedDeptIds((prev) => ({
                            ...prev,
                            [deptGroup.id]: !isExpanded,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setExpandedDeptIds((prev) => ({
                              ...prev,
                              [deptGroup.id]: !isExpanded,
                            }));
                          }
                        }}
                        className="px-4 py-3.5 bg-slate-900/90 hover:bg-slate-900 flex items-center justify-between gap-3 cursor-pointer select-none"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-amber-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-white">
                                {deptGroup.label}
                              </span>
                              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-teal-300 border border-slate-700">
                                {deptGroup.totalUsers} User
                                {deptGroup.totalUsers === 1 ? '' : 's'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {deptGroup.subtitle}
                            </p>
                          </div>
                        </div>

                        {createMeta.allowUnitAdmin && canEditActiveUnit && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openCreateModalForDepartment(
                                createMeta.dept,
                                Boolean(createMeta.isHrm),
                                deptGroup.id
                              );
                            }}
                            className="px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add ID</span>
                          </button>
                        )}
                      </div>

                      {/* Main Department Body */}
                      {isExpanded && (
                        <div className="p-3.5 sm:p-4 border-t border-slate-800/80">
                          {deptGroup.subDepartments ? (
                            <div className="space-y-3">
                              {deptGroup.subDepartments.map((sub) => {
                                const isSubExpanded = isSearchActive
                                  ? true
                                  : Boolean(expandedSubDeptKeys[sub.id]);
                                return (
                                  <div
                                    key={sub.id}
                                    className="rounded-xl border border-slate-800/90 bg-slate-900/50 overflow-hidden"
                                  >
                                    <div
                                      role="button"
                                      tabIndex={0}
                                      onClick={() =>
                                        setExpandedSubDeptKeys((prev) => ({
                                          ...prev,
                                          [sub.id]: !isSubExpanded,
                                        }))
                                      }
                                      onKeyDown={(e) => {
                                        if (
                                          e.key === 'Enter' ||
                                          e.key === ' '
                                        ) {
                                          e.preventDefault();
                                          setExpandedSubDeptKeys((prev) => ({
                                            ...prev,
                                            [sub.id]: !isSubExpanded,
                                          }));
                                        }
                                      }}
                                      className="px-3.5 py-2.5 bg-slate-900/90 hover:bg-slate-800/80 flex items-center justify-between gap-2 cursor-pointer select-none"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        {isSubExpanded ? (
                                          <ChevronDown className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                                        ) : (
                                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                        )}
                                        <span className="text-xs font-bold text-slate-100 truncate">
                                          {sub.label}
                                        </span>
                                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-950 text-slate-300 border border-slate-800">
                                          {sub.users.length}
                                        </span>
                                      </div>

                                      {canEditActiveUnit && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openCreateModalForDepartment(
                                              sub.id,
                                              false,
                                              'banquet_ops'
                                            );
                                          }}
                                          className="px-2.5 py-1 bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 border border-teal-500/35 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                                        >
                                          <Plus className="w-3 h-3" />
                                          <span>Add ID</span>
                                        </button>
                                      )}
                                    </div>

                                    {isSubExpanded && (
                                      <div className="p-3 border-t border-slate-800/70">
                                        {sub.users.length === 0 ? (
                                          <p className="text-xs text-slate-500 text-center py-3">
                                            No staff assigned to {sub.label} yet.
                                          </p>
                                        ) : (
                                          renderUserCards(sub.users)
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : deptGroup.users.length === 0 ? (
                            <p className="text-xs text-slate-500 text-center py-4">
                              No staff assigned to {deptGroup.label} yet.
                            </p>
                          ) : (
                            renderUserCards(deptGroup.users)
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* Tabbed Add / Edit Staff ID Popup Modal */}
      <UserIdentityModal
        isOpen={identityModal.isOpen}
        mode={identityModal.mode}
        user={identityModal.user}
        initialUnitCode={identityModal.initialUnitCode}
        initialDepartment={identityModal.initialDepartment}
        initialIsHrm={identityModal.initialIsHrm}
        onClose={() =>
          setIdentityModal((prev) => ({ ...prev, isOpen: false }))
        }
        onSaved={(message, targetUnitCode) => {
          setFeedbackMsg({ text: message, type: 'success' });
          if (isSuperAdmin && targetUnitCode) {
            const norm = targetUnitCode.trim().toUpperCase();
            setExpandedUnitCodes((prev) => ({ ...prev, [norm]: true }));
          }
        }}
      />

      {/* Add / Edit Role Preset Template Popup Modal (SuperAdmin Only) */}
      {isSuperAdmin && (
        <RoleTemplateModal
          isOpen={roleTemplateModal.isOpen}
          template={roleTemplateModal.template}
          onClose={() =>
            setRoleTemplateModal((prev) => ({ ...prev, isOpen: false }))
          }
          onSave={handleSaveRoleTemplate}
        />
      )}
    </div>
  );
};
