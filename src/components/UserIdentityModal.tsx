import React, { useEffect, useMemo, useState } from 'react';
import { useBEMS } from '../context/BEMSContext';
import {
  DEPARTMENT_PRESETS,
  DepartmentKey,
  PropertyModuleKey,
  RolePresetTemplate,
  StaffShiftType,
  UserAccessRights,
  UserAccount,
  UserRole,
} from '../types';
import {
  PROPERTY_MODULE_CATALOG,
  getDefaultAssignedModulesForDepartment,
  getPropertyEnabledModules,
  getUserEffectiveAssignedModules,
  pruneAssignedModulesForProperty,
} from '../utils/saasEntitlements';
import {
  SUPERADMIN_ROOT_IDENTITY,
  derivePasswordFromSuperAnchor,
  deriveUnitUsername,
} from '../utils/credentialGenerator';
import {
  ROLE_TIER_BADGE,
  ROLE_TIER_SUMMARY,
  canActorManageStaffTarget,
  getAssignableDepartmentsForActor,
  getAssignableRolesForActor,
  getBaselineRoleForDepartment,
  getDefaultRightsForDepartment,
  isManagerLevelUser,
} from '../utils/rbacPolicy';
import {
  AlertTriangle,
  Building2,
  Check,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Lock,
  PauseCircle,
  PlayCircle,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
  User,
  UserPlus,
  X,
} from 'lucide-react';

export type IdentityModalTab = 'profile' | 'role' | 'status';

export interface UserIdentityModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  user?: UserAccount | null;
  initialUnitCode?: string;
  initialDepartment?: DepartmentKey;
  initialIsHrm?: boolean;
  initialTab?: IdentityModalTab;
  onClose: () => void;
  onSaved?: (message: string, targetUnitCode?: string) => void;
}

const SHIFT_OPTIONS: StaffShiftType[] = [
  'General',
  'Morning',
  'Evening',
  'Night',
  'Rotational',
];

interface CredentialSlipData {
  name: string;
  unitCode: string;
  unitName: string;
  username: string;
  password: string;
  mustChangePassword: boolean;
}

const copyTextToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

export const UserIdentityModal: React.FC<UserIdentityModalProps> = ({
  isOpen,
  mode,
  user,
  initialUnitCode,
  initialDepartment,
  initialIsHrm = false,
  initialTab = 'profile',
  onClose,
  onSaved,
}) => {
  const {
    currentUser,
    users,
    units,
    activeUnitCode,
    canEditActiveUnit,
    roleTemplates,
    addUser,
    updateUserCredentials,
    updateStaffRoleAndDept,
    updateUserUnitAccess,
    toggleUserActiveStatus,
    removeUserInvite,
  } = useBEMS();

  const isSuperAdmin = currentUser?.role === 'SuperAdmin';
  const assignableRoles = useMemo(
    () => getAssignableRolesForActor(currentUser?.role),
    [currentUser?.role]
  );
  const assignableDepartments = useMemo(
    () => getAssignableDepartmentsForActor(currentUser?.role),
    [currentUser?.role]
  );

  // Live reference to the edited user so updates immediately reflect in modal
  const liveUser = useMemo(() => {
    if (mode !== 'edit' || !user) return null;
    return users.find((u) => u.id === user.id) || user;
  }, [mode, user, users]);

  const activeTemplates = useMemo(() => {
    const base = roleTemplates.filter((t) => t.isActive);
    if (isSuperAdmin) return base;
    return base.filter(
      (t) =>
        assignableRoles.includes(t.baseRole) &&
        assignableDepartments.includes(t.department)
    );
  }, [roleTemplates, isSuperAdmin, assignableRoles, assignableDepartments]);

  const [activeTab, setActiveTab] = useState<IdentityModalTab>(initialTab);

  // Tab 1: Profile & Login
  const [name, setName] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [shift, setShift] = useState<StaffShiftType>('General');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(false);

  // Tab 2: Department, Role & Modules
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [department, setDepartment] = useState<DepartmentKey>('BANQUET_SALES');
  const [roleTier, setRoleTier] = useState<UserRole>('Editor');
  const [designation, setDesignation] = useState('');
  const [isManagerLevel, setIsManagerLevel] = useState(false);
  const [rights, setRights] = useState<UserAccessRights>(() =>
    getDefaultRightsForDepartment('Editor', 'BANQUET_SALES')
  );
  const [assignedModules, setAssignedModules] = useState<PropertyModuleKey[]>([]);

  // Tab 3: Unit & Status
  const [assignedUnitCode, setAssignedUnitCode] = useState(
    () => (activeUnitCode && activeUnitCode !== 'ALL' ? activeUnitCode : units[0]?.code || 'IN00')
  );
  const [suspendReason, setSuspendReason] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Operational state
  const [isSaving, setIsSaving] = useState(false);
  const [localFeedback, setLocalFeedback] = useState<{
    text: string;
    type: 'success' | 'error';
  } | null>(null);
  const [credentialSlip, setCredentialSlip] = useState<CredentialSlipData | null>(null);
  const [copiedSlip, setCopiedSlip] = useState(false);
  const [createdDone, setCreatedDone] = useState(false);

  const effectiveUnitForAdmin = (
    canEditActiveUnit
      ? activeUnitCode
      : currentUser?.assignedUnitCode || activeUnitCode
  ).toUpperCase();

  const availableUnitCodes = useMemo(
    () =>
      Array.from(
        new Set(units.map((u) => u.code.toUpperCase()).filter((c) => c && c !== 'ALL'))
      ),
    [units]
  );

  const targetUnitObj = useMemo(
    () => units.find((u) => u.code.toUpperCase() === assignedUnitCode.toUpperCase()),
    [units, assignedUnitCode]
  );
  const targetEnabledModules = useMemo(
    () => getPropertyEnabledModules(targetUnitObj),
    [targetUnitObj]
  );

  // Reset form fields whenever modal opens or target user / mode changes
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setLocalFeedback(null);
    setCredentialSlip(null);
    setCopiedSlip(false);
    setCreatedDone(false);
    setConfirmDelete(false);
    setShowPassword(false);

    if (mode === 'edit' && user) {
      const unitCode = (
        user.assignedUnitCode && user.assignedUnitCode.toUpperCase() !== 'ALL'
          ? user.assignedUnitCode
          : SUPERADMIN_ROOT_IDENTITY.homeUnitCode
      ).toUpperCase();
      const uObj = units.find((u) => u.code.toUpperCase() === unitCode);
      const initDept = (user.department || 'BANQUET_SALES') as DepartmentKey;

      setName(user.name || '');
      setEmployeeCode(user.employeeCode || '');
      setPhone(user.phone || '');
      setEmail(user.email || '');
      setShift(user.shift || 'General');
      setUsername(user.username || '');
      setPassword('');
      setMustChangePassword(Boolean(user.mustChangePassword));

      setSelectedTemplateId(user.roleTemplateId || '');
      setDepartment(initDept);
      setRoleTier(user.role);
      setDesignation(user.designation || '');
      setIsManagerLevel(isManagerLevelUser(user));
      setRights(
        user.rights
          ? { ...user.rights }
          : getDefaultRightsForDepartment(user.role, initDept)
      );
      setAssignedModules(getUserEffectiveAssignedModules(user, uObj));

      setAssignedUnitCode(unitCode);
      setSuspendReason(user.suspendedReason || '');
    } else {
      // Create mode prefill
      const resolvedUnit = (
        isSuperAdmin
          ? initialUnitCode && initialUnitCode.toUpperCase() !== 'ALL'
            ? initialUnitCode
            : activeUnitCode && activeUnitCode.toUpperCase() !== 'ALL'
            ? activeUnitCode
            : units[0]?.code || SUPERADMIN_ROOT_IDENTITY.homeUnitCode
          : effectiveUnitForAdmin
      ).toUpperCase();

      const uObj = units.find((u) => u.code.toUpperCase() === resolvedUnit);
      const enabledMods = getPropertyEnabledModules(uObj);

      let resolvedDept: DepartmentKey = initialDepartment || 'BANQUET_SALES';
      if (initialIsHrm) {
        resolvedDept = isSuperAdmin
          ? 'MANAGEMENT'
          : assignableDepartments.includes('FRONT_OFFICE')
          ? 'FRONT_OFFICE'
          : assignableDepartments[0] || 'BANQUET_SALES';
      } else if (!assignableDepartments.includes(resolvedDept)) {
        resolvedDept = assignableDepartments[0] || 'BANQUET_SALES';
      }

      const baselineRole = getBaselineRoleForDepartment(resolvedDept);
      const resolvedRole: UserRole = initialIsHrm
        ? 'Editor'
        : assignableRoles.includes(baselineRole)
        ? baselineRole
        : assignableRoles[0] || 'Collaborator';

      const defaultMods = initialIsHrm
        ? pruneAssignedModulesForProperty(['hrm'], enabledMods)
        : getDefaultAssignedModulesForDepartment(resolvedDept, resolvedRole, enabledMods);

      setName('');
      setEmployeeCode('');
      setPhone('');
      setEmail('');
      setShift('General');
      setUsername('');
      setPassword('');
      setMustChangePassword(true);

      setSelectedTemplateId('');
      setDepartment(resolvedDept);
      setRoleTier(resolvedRole);
      setDesignation(initialIsHrm ? 'HR Manager' : '');
      setIsManagerLevel(
        initialIsHrm || resolvedRole === 'SuperAdmin' || resolvedRole === 'Admin' || resolvedRole === 'Editor'
      );
      setRights(getDefaultRightsForDepartment(resolvedRole, resolvedDept));
      setAssignedModules(defaultMods);

      setAssignedUnitCode(resolvedUnit);
      setSuspendReason('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mode, user?.id, initialUnitCode, initialDepartment, initialIsHrm, initialTab]);

  if (!isOpen || !currentUser) return null;

  const isEditingSelf = mode === 'edit' && liveUser?.id === currentUser.id;
  const canManageTarget =
    mode === 'create' ||
    (liveUser ? canActorManageStaffTarget(currentUser.role, liveUser.role) : false);
  const canEditCredentials =
    mode === 'create' ||
    isSuperAdmin ||
    (liveUser ? canActorManageStaffTarget(currentUser.role, liveUser.role) : false);

  const selectedTemplate: RolePresetTemplate | undefined = activeTemplates.find(
    (t) => t.id === selectedTemplateId
  );
  const baselineRoleForDept = getBaselineRoleForDepartment(department);
  const isTierOverridden = roleTier !== baselineRoleForDept;
  const targetIsActive = liveUser ? liveUser.isActive !== false : true;

  const handleTemplateSelect = (tplId: string) => {
    setSelectedTemplateId(tplId);
    if (!tplId) {
      const autoRole = getBaselineRoleForDepartment(department);
      const permittedRole = assignableRoles.includes(autoRole)
        ? autoRole
        : assignableRoles[0] || 'Collaborator';
      setRoleTier(permittedRole);
      setRights(getDefaultRightsForDepartment(permittedRole, department));
      setAssignedModules(
        getDefaultAssignedModulesForDepartment(department, permittedRole, targetEnabledModules)
      );
      return;
    }
    const tpl = activeTemplates.find((t) => t.id === tplId);
    if (!tpl) return;
    setDepartment(tpl.department);
    setRoleTier(tpl.baseRole);
    setRights({ ...tpl.rights });
    setIsManagerLevel(
      tpl.baseRole === 'Admin'
        ? true
        : typeof tpl.isManagerLevel === 'boolean'
        ? tpl.isManagerLevel
        : tpl.baseRole === 'Editor'
    );
    const tplMods =
      tpl.defaultModules && tpl.defaultModules.length > 0
        ? pruneAssignedModulesForProperty(tpl.defaultModules, targetEnabledModules)
        : getDefaultAssignedModulesForDepartment(tpl.department, tpl.baseRole, targetEnabledModules);
    setAssignedModules(tplMods);
    if (!designation.trim() || roleTemplates.some((rt) => rt.name === designation.trim())) {
      setDesignation(tpl.name);
    }
  };

  const handleDepartmentChange = (nextDept: DepartmentKey) => {
    setSelectedTemplateId('');
    setDepartment(nextDept);
    const autoRole = getBaselineRoleForDepartment(nextDept);
    const permittedRole = assignableRoles.includes(autoRole)
      ? autoRole
      : assignableRoles[0] || 'Collaborator';
    setRoleTier(permittedRole);
    setRights(getDefaultRightsForDepartment(permittedRole, nextDept));
    setAssignedModules(
      getDefaultAssignedModulesForDepartment(nextDept, permittedRole, targetEnabledModules)
    );
    if (permittedRole === 'SuperAdmin' || permittedRole === 'Admin') {
      setIsManagerLevel(true);
    }
  };

  const handleRoleTierChange = (nextRole: UserRole) => {
    if (!assignableRoles.includes(nextRole)) return;
    setSelectedTemplateId('');
    setRoleTier(nextRole);
    setRights(getDefaultRightsForDepartment(nextRole, department));
    if (nextRole === 'SuperAdmin' || nextRole === 'Admin') {
      setIsManagerLevel(true);
      setAssignedModules([...targetEnabledModules]);
    }
  };

  const handleUnitChange = (nextCode: string) => {
    const norm = nextCode.trim().toUpperCase();
    setAssignedUnitCode(norm);
    const nextUnitObj = units.find((u) => u.code.toUpperCase() === norm);
    const nextEnabled = getPropertyEnabledModules(nextUnitObj);
    setAssignedModules((prev) => pruneAssignedModulesForProperty(prev, nextEnabled));
  };

  const handleToggleModule = (modKey: PropertyModuleKey, checked: boolean) => {
    setAssignedModules((prev) =>
      checked
        ? Array.from(new Set([...prev, modKey]))
        : prev.filter((k) => k !== modKey)
    );
  };

  const handleDeriveCredentials = async () => {
    const unitScope = (
      assignedUnitCode === 'ALL'
        ? SUPERADMIN_ROOT_IDENTITY.homeUnitCode
        : assignedUnitCode || SUPERADMIN_ROOT_IDENTITY.homeUnitCode
    ).toUpperCase();
    const roleSlug = selectedTemplate?.code || department || 'STAFF';

    const existingUsernames = users
      .filter((u) => (mode === 'edit' && liveUser ? u.id !== liveUser.id : true))
      .map((u) => u.username);

    const derivedUsername =
      mode === 'edit' && !isSuperAdmin && liveUser
        ? liveUser.username
        : deriveUnitUsername(unitScope, roleSlug, existingUsernames);
    const derivedPassword = await derivePasswordFromSuperAnchor({
      unitCode: unitScope,
      roleSlug,
    });

    if (mode === 'create' || isSuperAdmin) {
      setUsername(derivedUsername);
    }
    setPassword(derivedPassword);
    setShowPassword(true);
    setLocalFeedback({
      text: `Derived credentials anchored for ${unitScope} (@${derivedUsername}). Save to apply.`,
      type: 'success',
    });
  };

  const buildSlipText = (slip: CredentialSlipData): string => {
    const appUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'VenuQ BEMS Portal';
    return [
      `VenuQ BEMS Login Credentials`,
      `Staff Name: ${slip.name}`,
      `Property Unit Code: ${slip.unitCode}${slip.unitName ? ` (${slip.unitName})` : ''}`,
      `Username: ${slip.username}`,
      `Password: ${slip.password}`,
      slip.mustChangePassword
        ? `Note: You will be prompted to set a new password upon first login.`
        : null,
      `Portal URL: ${appUrl}`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleCopySlip = async () => {
    if (!credentialSlip) return;
    const ok = await copyTextToClipboard(buildSlipText(credentialSlip));
    if (ok) {
      setCopiedSlip(true);
      setTimeout(() => setCopiedSlip(false), 2500);
    }
  };

  const handleCreateSubmit = async () => {
    setLocalFeedback(null);
    if (!isSuperAdmin && !canEditActiveUnit) {
      setLocalFeedback({
        text: `You have View-Only access on ${activeUnitCode}. Switch to an Editable property to provision staff.`,
        type: 'error',
      });
      return;
    }

    const cleanName = name.trim();
    const cleanUsername = username.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!cleanName) {
      setActiveTab('profile');
      setLocalFeedback({ text: 'Full Legal Name is required.', type: 'error' });
      return;
    }
    if (cleanUsername.length < 2 || !/^[a-zA-Z0-9._-]+$/.test(cleanUsername)) {
      setActiveTab('profile');
      setLocalFeedback({
        text: 'Username must be at least 2 characters (letters, numbers, ., _, - only).',
        type: 'error',
      });
      return;
    }
    if (password.length < 4) {
      setActiveTab('profile');
      setLocalFeedback({ text: 'Password must be at least 4 characters.', type: 'error' });
      return;
    }
    if (normalizedEmail && !normalizedEmail.includes('@')) {
      setActiveTab('profile');
      setLocalFeedback({
        text: 'Enter a valid email address or leave Work Email blank.',
        type: 'error',
      });
      return;
    }

    const unitToAssign = (
      isSuperAdmin ? assignedUnitCode : effectiveUnitForAdmin
    ).toUpperCase();

    if (roleTier !== 'SuperAdmin' && unitToAssign === 'ALL') {
      setActiveTab('status');
      setLocalFeedback({
        text: 'Select a specific Property Unit Code for non-SuperAdmin accounts.',
        type: 'error',
      });
      return;
    }

    setIsSaving(true);
    try {
      const res = await addUser({
        username: cleanUsername,
        password,
        name: cleanName,
        email: normalizedEmail || undefined,
        phone: phone.trim() || undefined,
        employeeCode: employeeCode.trim().toUpperCase() || undefined,
        shift,
        isActive: true,
        designation:
          designation.trim() ||
          selectedTemplate?.name ||
          DEPARTMENT_PRESETS[department]?.label ||
          undefined,
        department,
        role: roleTier,
        isTierOverridden,
        isManagerLevel:
          roleTier === 'SuperAdmin' || roleTier === 'Admin' ? true : isManagerLevel,
        assignedUnitCode: unitToAssign,
        authorizedUnits: [unitToAssign],
        editableUnits: [unitToAssign],
        assignedModules:
          roleTier === 'SuperAdmin' || roleTier === 'Admin'
            ? [...targetEnabledModules]
            : pruneAssignedModulesForProperty(assignedModules, targetEnabledModules),
        roleTemplateId: selectedTemplate?.id,
        roleTemplateName: selectedTemplate?.name,
        rights,
        mustChangePassword,
      });

      if (!res.success) {
        setLocalFeedback({
          text: res.message || 'Failed to provision user ID.',
          type: 'error',
        });
        return;
      }

      const unitName =
        units.find((u) => u.code.toUpperCase() === unitToAssign)?.name || unitToAssign;
      setCredentialSlip({
        name: cleanName,
        unitCode: unitToAssign,
        unitName,
        username: cleanUsername,
        password,
        mustChangePassword,
      });
      setCreatedDone(true);
      const msg =
        res.message ||
        `Created user ID for ${cleanName} (@${cleanUsername}) in unit ${unitToAssign}.`;
      setLocalFeedback({ text: msg, type: 'success' });
      onSaved?.(msg, unitToAssign);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveProfileAndLogin = async () => {
    if (!liveUser) return;
    setLocalFeedback(null);
    if (!name.trim()) {
      setLocalFeedback({ text: 'Full Legal Name cannot be empty.', type: 'error' });
      return;
    }
    if (email.trim() && !email.includes('@')) {
      setLocalFeedback({ text: 'Enter a valid email address or leave blank.', type: 'error' });
      return;
    }
    setIsSaving(true);
    try {
      const res = await updateUserCredentials(liveUser.id, {
        name: name.trim(),
        employeeCode: employeeCode.trim().toUpperCase(),
        phone: phone.trim(),
        email: email.trim().toLowerCase(),
        shift,
        username: isSuperAdmin ? username.trim() : undefined,
        password: password.length > 0 ? password : undefined,
        mustChangePassword,
      });
      setLocalFeedback({
        text: res.message,
        type: res.success ? 'success' : 'error',
      });
      if (res.success) {
        if (password.length > 0) {
          const uCode = (liveUser.assignedUnitCode || assignedUnitCode).toUpperCase();
          const uName = units.find((u) => u.code.toUpperCase() === uCode)?.name || uCode;
          setCredentialSlip({
            name: name.trim(),
            unitCode: uCode,
            unitName: uName,
            username: isSuperAdmin ? username.trim() : liveUser.username,
            password,
            mustChangePassword,
          });
          setPassword('');
          setShowPassword(false);
        }
        onSaved?.(res.message, liveUser.assignedUnitCode);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveRoleAndModules = async () => {
    if (!liveUser) return;
    setLocalFeedback(null);
    setIsSaving(true);
    try {
      const baseRights = getDefaultRightsForDepartment(roleTier, department);
      const nextRights: UserAccessRights = {
        ...baseRights,
        canViewFinancials:
          roleTier === 'Collaborator' ? false : Boolean(rights.canViewFinancials),
        canPublishFP: Boolean(rights.canPublishFP),
        canApproveRates: isSuperAdmin ? Boolean(rights.canApproveRates) : false,
        canOverrideNightAudit: isSuperAdmin
          ? Boolean(rights.canOverrideNightAudit)
          : false,
      };
      const staffUnitObj = units.find(
        (u) => u.code.toUpperCase() === (liveUser.assignedUnitCode || '').toUpperCase()
      );
      const staffUnitEnabledMods = getPropertyEnabledModules(staffUnitObj);

      const res = await updateStaffRoleAndDept(liveUser.id, {
        department,
        role: roleTier,
        designation: designation.trim() || DEPARTMENT_PRESETS[department]?.label,
        isManagerLevel:
          roleTier === 'SuperAdmin' || roleTier === 'Admin' ? true : isManagerLevel,
        assignedModules:
          roleTier === 'SuperAdmin' || roleTier === 'Admin'
            ? [...staffUnitEnabledMods]
            : pruneAssignedModulesForProperty(assignedModules, staffUnitEnabledMods),
        rights: nextRights,
        roleTemplateId: selectedTemplate?.id,
        roleTemplateName: selectedTemplate?.name,
      });
      setLocalFeedback({
        text: res.message,
        type: res.success ? 'success' : 'error',
      });
      if (res.success) {
        onSaved?.(res.message, liveUser.assignedUnitCode);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveUnitAssignment = () => {
    if (!liveUser || !isSuperAdmin) return;
    setLocalFeedback(null);
    const cleanUnit = assignedUnitCode.trim().toUpperCase();
    const res = updateUserUnitAccess(liveUser.id, {
      assignedUnitCode: cleanUnit,
      authorizedUnits: [cleanUnit],
      editableUnits: [cleanUnit],
    });
    setLocalFeedback({
      text: res.message,
      type: res.success ? 'success' : 'error',
    });
    if (res.success) {
      onSaved?.(res.message, cleanUnit);
    }
  };

  const handleToggleSuspend = () => {
    if (!liveUser) return;
    setLocalFeedback(null);
    const nextActive = !targetIsActive;
    const res = toggleUserActiveStatus(
      liveUser.id,
      nextActive,
      nextActive ? undefined : suspendReason
    );
    setLocalFeedback({
      text: res.message,
      type: res.success ? 'success' : 'error',
    });
    if (res.success) {
      if (nextActive) setSuspendReason('');
      onSaved?.(res.message, liveUser.assignedUnitCode);
    }
  };

  const handleConfirmDelete = async () => {
    if (!liveUser) return;
    setIsSaving(true);
    try {
      const res = await removeUserInvite(liveUser.id);
      if (res.success) {
        onSaved?.(res.message, liveUser.assignedUnitCode);
        onClose();
      } else {
        setLocalFeedback({ text: res.message, type: 'error' });
        setConfirmDelete(false);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetForAnotherCreate = () => {
    setCreatedDone(false);
    setCredentialSlip(null);
    setCopiedSlip(false);
    setLocalFeedback(null);
    setName('');
    setEmployeeCode('');
    setPhone('');
    setEmail('');
    setUsername('');
    setPassword('');
    setShowPassword(false);
    setActiveTab('profile');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700/90 rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl text-slate-100 overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 bg-slate-950/80 border-b border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              {mode === 'create' ? (
                <UserPlus className="w-5 h-5" />
              ) : (
                <User className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-white truncate">
                  {mode === 'create'
                    ? 'Add New Staff ID'
                    : `Edit ID: ${liveUser?.name || ''}`}
                </h2>
                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  {assignedUnitCode}
                </span>
                {mode === 'edit' && liveUser && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                      targetIsActive
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    }`}
                  >
                    {targetIsActive ? 'Active' : 'Suspended'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                {mode === 'create'
                  ? `Provisioning credentials for ${targetUnitObj?.name || assignedUnitCode} • ${DEPARTMENT_PRESETS[department]?.label || department}`
                  : `@${liveUser?.username} • ${ROLE_TIER_BADGE[liveUser?.role || 'Editor']}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            title="Close popup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Tab Navigation Bar */}
        {!createdDone && (
          <div className="px-5 pt-3 pb-0 bg-slate-900/90 border-b border-slate-800 flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`px-3.5 py-2 text-xs font-bold rounded-t-lg border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'profile'
                  ? 'border-amber-500 text-amber-400 bg-slate-950/60'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>1. Profile &amp; Login</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('role')}
              className={`px-3.5 py-2 text-xs font-bold rounded-t-lg border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'role'
                  ? 'border-amber-500 text-amber-400 bg-slate-950/60'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>2. Department, Role &amp; Modules</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('status')}
              className={`px-3.5 py-2 text-xs font-bold rounded-t-lg border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'status'
                  ? 'border-amber-500 text-amber-400 bg-slate-950/60'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>3. Unit &amp; Status</span>
            </button>
          </div>
        )}

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {localFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                localFeedback.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {localFeedback.type === 'success' ? (
                <Check className="w-4 h-4 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0" />
              )}
              <span>{localFeedback.text}</span>
            </div>
          )}

          {/* One-Click Copy Credentials Slip Card */}
          {credentialSlip && (
            <div className="p-4 rounded-xl bg-emerald-950/35 border border-emerald-500/40 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                    Credentials Slip Ready to Share
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleCopySlip}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    copiedSlip
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {copiedSlip ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied for WhatsApp!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Credentials Slip</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs bg-slate-950/75 p-3 rounded-lg border border-slate-800 font-mono">
                <div>
                  <span className="block text-[10px] text-slate-500 uppercase">Unit Code</span>
                  <span className="text-cyan-300 font-bold">{credentialSlip.unitCode}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500 uppercase">Username</span>
                  <span className="text-teal-300 font-bold">{credentialSlip.username}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500 uppercase">Password</span>
                  <span className="text-amber-300 font-bold">{credentialSlip.password}</span>
                </div>
              </div>

              {credentialSlip.mustChangePassword && (
                <p className="text-[11px] text-emerald-200/80">
                  First-login password reset is enabled for this staff member.
                </p>
              )}

              {createdDone && (
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-emerald-500/20">
                  <button
                    type="button"
                    onClick={handleResetForAnotherCreate}
                    className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg text-xs font-semibold border border-slate-700 cursor-pointer"
                  >
                    + Add Another ID in {credentialSlip.unitCode}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 1: PROFILE & LOGIN */}
          {!createdDone && activeTab === 'profile' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
                    Full Legal Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rajesh Kumar"
                    disabled={!canEditCredentials}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
                    Employee Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
                    placeholder="e.g. EMP-042"
                    disabled={!canEditCredentials}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500 disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
                    Mobile Phone
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    disabled={!canEditCredentials}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
                    Work Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@hotel.com"
                    disabled={!canEditCredentials}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
                    Default Shift
                  </label>
                  <select
                    value={shift}
                    onChange={(e) => setShift(e.target.value as StaffShiftType)}
                    disabled={!canEditCredentials}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500 cursor-pointer disabled:opacity-50"
                  >
                    {SHIFT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt} Shift
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Credentials Panel */}
              <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Login Credentials</span>
                  </span>
                  {canEditCredentials && (
                    <button
                      type="button"
                      onClick={handleDeriveCredentials}
                      className="px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Derive Credentials</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
                      Login Username *
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. tn01.sales1"
                      disabled={mode === 'edit' && !isSuperAdmin}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500 disabled:opacity-50"
                    />
                    {mode === 'edit' && !isSuperAdmin && (
                      <p className="text-[10px] text-slate-500 mt-1">
                        Only SuperAdmin can rename existing usernames.
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
                      {mode === 'create'
                        ? 'Initial Password * (min 4 chars)'
                        : 'New Password (leave blank to keep current)'}
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          mode === 'create' ? 'Enter password...' : '•••••••• (unchanged)'
                        }
                        disabled={!canEditCredentials}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-3 pr-9 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500 disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                        title={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-2.5 pt-1 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mustChangePassword}
                    onChange={(e) => setMustChangePassword(e.target.checked)}
                    disabled={!canEditCredentials}
                    className="rounded text-amber-500"
                  />
                  <span>
                    Force Password Change on Next Login{' '}
                    <span className="text-[10px] text-slate-500">
                      (Recommended for new staff or password resets)
                    </span>
                  </span>
                </label>
              </div>

              {mode === 'edit' && canEditCredentials && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleSaveProfileAndLogin}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isSaving ? 'Saving...' : 'Save Profile & Login'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: DEPARTMENT, ROLE & MODULES */}
          {!createdDone && activeTab === 'role' && (
            <div className="space-y-4">
              {/* Role Preset Template Picker */}
              <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-teal-400">
                  Quick-Apply Role Preset Template (Optional)
                </label>
                <select
                  value={selectedTemplateId}
                  onChange={(e) => handleTemplateSelect(e.target.value)}
                  disabled={!canManageTarget}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500 cursor-pointer disabled:opacity-50"
                >
                  <option value="">-- Custom / Select Department Manually --</option>
                  {activeTemplates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      [{tpl.code}] {tpl.name} ({tpl.baseRole} •{' '}
                      {DEPARTMENT_PRESETS[tpl.department]?.label || tpl.department})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400">
                  Applying a template auto-fills Department, Role Tier, HOD flag, Rights, and Default Modules.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
                    Hotel Department *
                  </label>
                  <select
                    value={department}
                    onChange={(e) => handleDepartmentChange(e.target.value as DepartmentKey)}
                    disabled={!canManageTarget}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500 cursor-pointer disabled:opacity-50"
                  >
                    {assignableDepartments.map((deptKey) => (
                      <option key={deptKey} value={deptKey}>
                        {DEPARTMENT_PRESETS[deptKey].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
                    RBAC Role Tier *
                  </label>
                  <select
                    value={roleTier}
                    onChange={(e) => handleRoleTierChange(e.target.value as UserRole)}
                    disabled={!canManageTarget}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500 cursor-pointer disabled:opacity-50"
                  >
                    {assignableRoles.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_TIER_BADGE[r]}
                        {r === baselineRoleForDept ? ' (Dept Baseline)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 bg-slate-950/60 border border-slate-800/80 rounded-lg px-3 py-2">
                <strong className="text-teal-300">{ROLE_TIER_BADGE[roleTier]}:</strong>{' '}
                {ROLE_TIER_SUMMARY[roleTier]}
                {isTierOverridden && (
                  <span className="ml-2 text-amber-400 font-semibold">
                    (Custom Tier Override)
                  </span>
                )}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
                    Official Designation / Title
                  </label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder={DEPARTMENT_PRESETS[department]?.label || 'Designation'}
                    disabled={!canManageTarget}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500 disabled:opacity-50"
                  />
                </div>
                <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      roleTier === 'SuperAdmin' || roleTier === 'Admin'
                        ? true
                        : isManagerLevel
                    }
                    disabled={
                      !canManageTarget ||
                      roleTier === 'SuperAdmin' ||
                      roleTier === 'Admin'
                    }
                    onChange={(e) => setIsManagerLevel(e.target.checked)}
                    className="rounded text-cyan-500"
                  />
                  <span>
                    <strong className="text-cyan-300">HOD / Manager</strong> Authority
                  </span>
                </label>
              </div>

              {/* Rights Matrix */}
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Access Rights Envelope
                </span>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <label className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={
                        roleTier === 'Collaborator'
                          ? false
                          : Boolean(rights.canViewFinancials)
                      }
                      disabled={!canManageTarget || roleTier === 'Collaborator'}
                      onChange={(e) =>
                        setRights((prev) => ({
                          ...prev,
                          canViewFinancials: e.target.checked,
                        }))
                      }
                      className="rounded text-emerald-500"
                    />
                    <span className="text-slate-300">View Financials</span>
                  </label>

                  <label className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(rights.canPublishFP)}
                      disabled={!canManageTarget}
                      onChange={(e) =>
                        setRights((prev) => ({
                          ...prev,
                          canPublishFP: e.target.checked,
                        }))
                      }
                      className="rounded text-teal-500"
                    />
                    <span className="text-slate-300">Publish Function Prospectus</span>
                  </label>

                  <label className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(rights.canVoidTaxInvoice)}
                      disabled={!canManageTarget}
                      onChange={(e) =>
                        setRights((prev) => ({
                          ...prev,
                          canVoidTaxInvoice: e.target.checked,
                        }))
                      }
                      className="rounded text-rose-500"
                    />
                    <span className="text-slate-300">Void Tax Invoice</span>
                  </label>

                  <label className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(rights.canReinstateBooking)}
                      disabled={!canManageTarget}
                      onChange={(e) =>
                        setRights((prev) => ({
                          ...prev,
                          canReinstateBooking: e.target.checked,
                        }))
                      }
                      className="rounded text-cyan-500"
                    />
                    <span className="text-slate-300">Reinstate Cancelled Booking</span>
                  </label>

                  {isSuperAdmin && (
                    <>
                      <label className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(rights.canApproveRates)}
                          onChange={(e) =>
                            setRights((prev) => ({
                              ...prev,
                              canApproveRates: e.target.checked,
                            }))
                          }
                          className="rounded text-amber-500"
                        />
                        <span className="text-slate-300">Approve Rates</span>
                      </label>

                      <label className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(rights.canOverrideNightAudit)}
                          onChange={(e) =>
                            setRights((prev) => ({
                              ...prev,
                              canOverrideNightAudit: e.target.checked,
                            }))
                          }
                          className="rounded text-purple-500"
                        />
                        <span className="text-slate-300">Override Night Audit</span>
                      </label>
                    </>
                  )}
                </div>
              </div>

              {/* Multi-Hat Operational Modules */}
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Multi-Hat Operational Modules ({assignedUnitCode})
                  </span>
                  {(roleTier === 'SuperAdmin' || roleTier === 'Admin') && (
                    <span className="text-[10px] text-teal-400 font-mono">
                      Auto-granted all enabled modules
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PROPERTY_MODULE_CATALOG.map((mod) => {
                    const isUnitEnabled = targetEnabledModules.includes(mod.key);
                    const isChecked =
                      roleTier === 'SuperAdmin' || roleTier === 'Admin'
                        ? isUnitEnabled
                        : assignedModules.includes(mod.key) && isUnitEnabled;
                    return (
                      <label
                        key={mod.key}
                        className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs ${
                          isUnitEnabled
                            ? 'bg-slate-950 border-slate-800 text-slate-200 cursor-pointer'
                            : 'bg-slate-950/40 border-slate-800/50 text-slate-500 opacity-55 cursor-not-allowed'
                        }`}
                        title={
                          isUnitEnabled
                            ? mod.description
                            : `${mod.label} is not enabled on property ${assignedUnitCode}`
                        }
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={
                            !canManageTarget ||
                            !isUnitEnabled ||
                            roleTier === 'SuperAdmin' ||
                            roleTier === 'Admin'
                          }
                          onChange={(e) =>
                            handleToggleModule(mod.key, e.target.checked)
                          }
                          className="rounded text-teal-500"
                        />
                        <span className="truncate">{mod.shortLabel}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {mode === 'edit' && canManageTarget && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleSaveRoleAndModules}
                    className="px-4 py-2 bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 font-bold text-xs rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isSaving ? 'Saving...' : 'Save Department, Role & Modules'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: UNIT & STATUS */}
          {!createdDone && activeTab === 'status' && (
            <div className="space-y-4">
              {/* Property Unit Assignment */}
              <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Assigned Property Unit</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    Strict Single-Unit Isolation
                  </span>
                </div>

                {isSuperAdmin ? (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <select
                      value={assignedUnitCode}
                      onChange={(e) => handleUnitChange(e.target.value)}
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-500 cursor-pointer"
                    >
                      {availableUnitCodes.map((code) => {
                        const uObj = units.find((u) => u.code.toUpperCase() === code);
                        return (
                          <option key={code} value={code}>
                            {code} — {uObj?.name || code}
                            {uObj?.status === 'Inactive' ? ' (Archived)' : ''}
                          </option>
                        );
                      })}
                    </select>
                    {mode === 'edit' && liveUser && liveUser.role !== 'SuperAdmin' && (
                      <button
                        type="button"
                        onClick={handleSaveUnitAssignment}
                        className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save Unit</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 flex items-center justify-between">
                    <span>
                      Locked to Unit{' '}
                      <strong className="font-mono text-cyan-300">
                        {assignedUnitCode}
                      </strong>{' '}
                      ({targetUnitObj?.name || assignedUnitCode})
                    </span>
                    <Shield className="w-4 h-4 text-slate-500" />
                  </div>
                )}
              </div>

              {/* Active / Suspended Status Section (Edit Mode) */}
              {mode === 'edit' && liveUser && (
                <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Account Access Status
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${
                        targetIsActive
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                      }`}
                    >
                      {targetIsActive
                        ? 'Active — Login Allowed'
                        : 'Suspended — Login Blocked'}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Suspending a user ID immediately blocks login while preserving all historical bookings, Function Prospectuses, receipts, and audit logs.
                  </p>

                  {!targetIsActive && liveUser.suspendedAt && (
                    <div className="text-[11px] text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-lg px-3 py-2">
                      Suspended on{' '}
                      <strong>
                        {new Date(liveUser.suspendedAt).toLocaleString()}
                      </strong>
                      {liveUser.suspendedReason
                        ? ` • Reason: ${liveUser.suspendedReason}`
                        : ''}
                    </div>
                  )}

                  {!isEditingSelf && canManageTarget ? (
                    <div className="space-y-2.5">
                      {targetIsActive && (
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                            Suspension Reason (Optional)
                          </label>
                          <input
                            type="text"
                            value={suspendReason}
                            onChange={(e) => setSuspendReason(e.target.value)}
                            placeholder="e.g. On leave, resigned, temporary freeze..."
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={handleToggleSuspend}
                        className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                          targetIsActive
                            ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                      >
                        {targetIsActive ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>Suspend User ID</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>Reactivate User ID</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 italic">
                      {isEditingSelf
                        ? 'You cannot suspend your own signed-in account.'
                        : 'Your role tier cannot suspend or reactivate this account.'}
                    </p>
                  )}
                </div>
              )}

              {/* Danger Zone: Delete ID (Edit Mode) */}
              {mode === 'edit' && liveUser && !isEditingSelf && canManageTarget && (
                <div className="p-4 rounded-xl bg-rose-950/20 border border-rose-500/30 space-y-2.5">
                  <div className="flex items-center gap-2 text-rose-400 text-xs font-bold uppercase tracking-wider">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Danger Zone — Permanent Removal</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Prefer suspending an account if the staff member previously created bookings or receipts. Permanent deletion removes the credential record completely.
                  </p>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="px-3.5 py-2 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete User ID</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={handleConfirmDelete}
                        className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Confirm Permanent Delete (@{liveUser.username})
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}

              {mode === 'create' && (
                <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400">
                  New staff IDs are created in <strong className="text-emerald-400">Active</strong> status by default. You can suspend or reactivate any ID later from its Edit popup.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Bar */}
        {!createdDone && (
          <div className="px-5 py-3.5 bg-slate-950/85 border-t border-slate-800 flex items-center justify-between gap-3 flex-wrap">
            <div className="text-[11px] text-slate-400 truncate">
              {mode === 'create' ? (
                <span>
                  Target:{' '}
                  <strong className="font-mono text-cyan-300">
                    {assignedUnitCode}
                  </strong>{' '}
                  •{' '}
                  <strong className="text-slate-200">
                    {DEPARTMENT_PRESETS[department]?.label || department}
                  </strong>{' '}
                  •{' '}
                  <strong className="text-teal-300">
                    {ROLE_TIER_BADGE[roleTier]}
                  </strong>
                </span>
              ) : (
                <span>
                  Each tab saves independently so you can update credentials, role, or status cleanly.
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700 cursor-pointer"
              >
                {mode === 'create' ? 'Cancel' : 'Close'}
              </button>

              {mode === 'create' && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleCreateSubmit}
                  className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 disabled:opacity-50 text-slate-950 font-bold rounded-lg text-xs uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Creating...' : 'Create User ID'}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
