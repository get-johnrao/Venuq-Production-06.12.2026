import React, { useState, useEffect, useCallback } from 'react';
import { useBEMS } from '../context/BEMSContext';
import { HotelUnit, PropertyModuleKey } from '../types';
import {
  ALL_PROPERTY_MODULES,
  PROPERTY_MODULE_CATALOG,
  canDeactivateProperty,
  formatPropertyModulesSummary,
  getDefaultAssignedModulesForDepartment,
  getPropertyEnabledModules,
  pruneAssignedModulesForProperty,
} from '../utils/saasEntitlements';
import {
  SUPERADMIN_ROOT_IDENTITY,
  UNIT_HEAD_LEVEL_PRESETS,
  UnitHeadLevelPreset,
  deriveUnitUsername,
  derivePasswordFromSuperAnchor,
} from '../utils/credentialGenerator';
import {
  Building2,
  Plus,
  X,
  Check,
  AlertCircle,
  Download,
  Upload,
  RotateCcw,
  Sparkles,
  ShieldCheck,
  Layers,
  ArrowRight,
  Edit2,
  KeyRound,
  RefreshCw,
  Copy,
  Eye,
  EyeOff,
  UserCheck,
  Power,
  Archive,
} from 'lucide-react';

interface PropertyManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface UnitHeadDraft {
  preset: UnitHeadLevelPreset;
  enabled: boolean;
  fullName: string;
  username: string;
  password: string;
  showPassword: boolean;
  email: string;
  customEditedUsername: boolean;
  assignedModules: PropertyModuleKey[];
}

interface ProvisionedCredentialSlipItem {
  levelTitle: string;
  name: string;
  username: string;
  password: string;
  role: string;
  department: string;
  success: boolean;
  message: string;
}

export const PropertyManagementModal: React.FC<PropertyManagementModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    units,
    accessibleUnits,
    activeUnitCode,
    canEditActiveUnit,
    switchUnit,
    createUnit,
    updateUnit,
    toggleUnitStatus,
    resetSampleUnit,
    exportUnitBackupJSON,
    importUnitBackupJSON,
    currentUser,
    users,
    addUser,
  } = useBEMS();

  const [activeTab, setActiveTab] = useState<'list' | 'add' | 'backup'>('list');
  const [editingUnit, setEditingUnit] = useState<HotelUnit | null>(null);
  const [confirmResetTrial, setConfirmResetTrial] = useState(false);
  const [confirmToggleUnitCode, setConfirmToggleUnitCode] = useState<string | null>(null);

  // Create / Edit Unit Form State
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newGstin, setNewGstin] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newWebsite, setNewWebsite] = useState('');
  const [newLogoUrl, setNewLogoUrl] = useState('');
  const [newProformaPrefix, setNewProformaPrefix] = useState('');
  const [newBankName, setNewBankName] = useState('');
  const [newAccountNumber, setNewAccountNumber] = useState('');
  const [newIfscCode, setNewIfscCode] = useState('');
  const [newBranch, setNewBranch] = useState('');
  const [newUpiVpa, setNewUpiVpa] = useState('');
  const [newStatus, setNewStatus] = useState<'Active' | 'Inactive'>('Active');
  const [selectedModules, setSelectedModules] = useState<PropertyModuleKey[]>([...ALL_PROPERTY_MODULES]);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [isSubmittingProperty, setIsSubmittingProperty] = useState(false);

  // SuperAdmin Unit Head Helper State (3 Levels: GM, Accounts Manager, Sales Manager)
  const [enableUnitHeadHelper, setEnableUnitHeadHelper] = useState(true);
  const [helperNonce, setHelperNonce] = useState(1);
  const [unitHeadDrafts, setUnitHeadDrafts] = useState<UnitHeadDraft[]>(() =>
    UNIT_HEAD_LEVEL_PRESETS.map((preset) => ({
      preset,
      enabled: true,
      fullName: '',
      username: '',
      password: '',
      showPassword: false,
      email: '',
      customEditedUsername: false,
      assignedModules: getDefaultAssignedModulesForDepartment(
        preset.department,
        preset.role,
        [...ALL_PROPERTY_MODULES]
      ),
    }))
  );
  const [provisionedSlip, setProvisionedSlip] = useState<{
    unitCode: string;
    unitName: string;
    items: ProvisionedCredentialSlipItem[];
  } | null>(null);
  const [slipCopied, setSlipCopied] = useState(false);

  // Optional existing-unit Unit Head Helper modal state (SuperAdmin only)
  const [helperTargetUnit, setHelperTargetUnit] = useState<HotelUnit | null>(null);

  // Backup file state
  const [backupMessage, setBackupMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const isSuperAdmin = currentUser?.role === 'SuperAdmin';

  const regenerateUnitHeadCredentials = useCallback(
    async (unitCodeInput: string, nonceVal: number, forceOverwriteUsernames = false) => {
      const code = (unitCodeInput || helperTargetUnit?.code || newCode || '').trim().toUpperCase();
      if (!code) return;
      const existingUsernames = users.map((u) => u.username);

      const generatedPasswords = await Promise.all(
        UNIT_HEAD_LEVEL_PRESETS.map((preset) =>
          derivePasswordFromSuperAnchor({
            unitCode: code,
            roleSlug: preset.usernameSuffix,
            nonce: nonceVal,
          })
        )
      );

      setUnitHeadDrafts((prev) => {
        const used = [...existingUsernames];
        return prev.map((draft, idx) => {
          const preset = draft.preset;
          const derivedUser =
            !forceOverwriteUsernames && draft.customEditedUsername && draft.username
              ? draft.username
              : deriveUnitUsername(code, preset.usernameSuffix, used);
          used.push(derivedUser);
          return {
            ...draft,
            username: derivedUser,
            password: generatedPasswords[idx],
            customEditedUsername: forceOverwriteUsernames ? false : draft.customEditedUsername,
          };
        });
      });
    },
    [helperTargetUnit?.code, newCode, users]
  );

  useEffect(() => {
    if (!isSuperAdmin) return;
    const targetCode = (helperTargetUnit?.code || newCode || '').trim().toUpperCase();
    if (/^[A-Z]{2}[0-9]{2}$/.test(targetCode)) {
      regenerateUnitHeadCredentials(targetCode, helperNonce, false);
    }
  }, [newCode, helperTargetUnit?.code, helperNonce, isSuperAdmin, regenerateUnitHeadCredentials]);

  if (!isOpen) return null;

  const displayUnits = isSuperAdmin ? units : accessibleUnits;

  const canEditOwnUnit = (unitCode: string) => {
    if (isSuperAdmin) return true;
    if (currentUser?.role !== 'Admin') return false;
    const norm = unitCode.toUpperCase();
    return currentUser.assignedUnitCode?.toUpperCase() === norm;
  };

  const canViewSwitchUnit = isSuperAdmin;

  const startEditUnit = (unit: HotelUnit) => {
    setEditingUnit(unit);
    setNewCode(unit.code);
    setNewName(unit.name);
    setNewSubtitle(unit.subtitle || '');
    setNewAddress(unit.address || '');
    setNewCity(unit.city || '');
    setNewGstin(unit.gstin || '');
    setNewPhone(unit.phone || '');
    setNewEmail(unit.email || '');
    setNewWebsite(unit.website || '');
    setNewLogoUrl(unit.logoUrl || '');
    setNewProformaPrefix(unit.defaultProformaPrefix || `PI-${unit.code.toUpperCase()}-`);
    setNewBankName(unit.defaultBankName || '');
    setNewAccountNumber(unit.defaultAccountNumber || '');
    setNewIfscCode(unit.defaultIfscCode || '');
    setNewBranch(unit.defaultBranch || '');
    setNewUpiVpa(unit.defaultUpiVpa || '');
    setNewStatus(unit.status || 'Active');
    setSelectedModules(getPropertyEnabledModules(unit));
    setFormError('');
    setFormSuccess('');
  };

  const handleTogglePropertyModule = (modKey: PropertyModuleKey) => {
    setSelectedModules((prev) => {
      const next = prev.includes(modKey)
        ? prev.filter((k) => k !== modKey)
        : [...prev, modKey];
      setUnitHeadDrafts((drafts) =>
        drafts.map((d) => ({
          ...d,
          assignedModules: pruneAssignedModulesForProperty(d.assignedModules, next),
        }))
      );
      return next;
    });
  };

  const provisionUnitHeadLevels = async (
    unitCode: string,
    unitName: string,
    propertyModules: PropertyModuleKey[]
  ) => {
    const enabledDrafts = unitHeadDrafts.filter((d) => d.enabled);
    if (enabledDrafts.length === 0) return [];

    const slipItems: ProvisionedCredentialSlipItem[] = [];
    for (const draft of enabledDrafts) {
      const legalName = draft.fullName.trim() || `${unitName} — ${draft.preset.designation}`;
      const assignedModules = pruneAssignedModulesForProperty(draft.assignedModules, propertyModules);
      const res = await addUser({
        username: draft.username.trim(),
        password: draft.password,
        email: draft.email.trim().toLowerCase() || undefined,
        name: legalName,
        designation: draft.preset.designation,
        role: draft.preset.role,
        department: draft.preset.department,
        assignedUnitCode: unitCode,
        authorizedUnits: [unitCode],
        editableUnits: [unitCode],
        assignedModules,
        roleTemplateId: draft.preset.templateId,
        roleTemplateName: draft.preset.title,
        rights: draft.preset.rights,
        mustChangePassword: false,
      });

      slipItems.push({
        levelTitle: draft.preset.title,
        name: legalName,
        username: draft.username.trim(),
        password: draft.password,
        role: draft.preset.role,
        department: draft.preset.department,
        success: res.success,
        message: res.message || (res.success ? 'Provisioned' : 'Failed'),
      });
    }
    return slipItems;
  };

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');
    setProvisionedSlip(null);
    setSlipCopied(false);

    const normCode = newCode.trim().toUpperCase();
    const normName = newName.trim();
    if (!normCode || !normName) {
      setFormError('Unit Code and Property Name are required.');
      return;
    }

    setIsSubmittingProperty(true);
    try {
      const result = createUnit({
        code: normCode,
        name: normName,
        subtitle: newSubtitle.trim() || `${normName} Banquets & Events`,
        address: newAddress.trim() || 'Property Address',
        city: newCity.trim(),
        gstin: newGstin.trim().toUpperCase() || undefined,
        phone: newPhone.trim() || '+91 98401 23456',
        email: newEmail.trim() || `banquets@${normCode.toLowerCase()}.hotel.com`,
        website: newWebsite.trim() || undefined,
        logoUrl: newLogoUrl.trim() || undefined,
        defaultProformaPrefix: newProformaPrefix.trim() || `PI-${normCode}-`,
        defaultBankName: newBankName.trim() || undefined,
        defaultAccountNumber: newAccountNumber.trim() || undefined,
        defaultIfscCode: newIfscCode.trim().toUpperCase() || undefined,
        defaultBranch: newBranch.trim() || undefined,
        defaultUpiVpa: newUpiVpa.trim() || undefined,
        status: newStatus,
        enabledModules: [...selectedModules],
        createdAt: new Date().toISOString(),
      });

      if (!result.success) {
        setFormError(result.message);
        return;
      }

      if (isSuperAdmin && enableUnitHeadHelper) {
        const slipItems = await provisionUnitHeadLevels(normCode, normName, selectedModules);
        if (slipItems.length > 0) {
          setProvisionedSlip({
            unitCode: normCode,
            unitName: normName,
            items: slipItems,
          });
        }
      }

      setFormSuccess(result.message);
      setNewCode('');
      setNewName('');
      setNewSubtitle('');
      setNewAddress('');
      setNewCity('');
      setNewGstin('');
      setNewPhone('');
      setNewEmail('');
      setNewWebsite('');
      setNewLogoUrl('');
      setNewProformaPrefix('');
      setNewBankName('');
      setNewAccountNumber('');
      setNewIfscCode('');
      setNewBranch('');
      setNewUpiVpa('');
      setNewStatus('Active');
      setSelectedModules([...ALL_PROPERTY_MODULES]);
      setUnitHeadDrafts(
        UNIT_HEAD_LEVEL_PRESETS.map((preset) => ({
          preset,
          enabled: true,
          fullName: '',
          username: '',
          password: '',
          showPassword: false,
          email: '',
          customEditedUsername: false,
          assignedModules: getDefaultAssignedModulesForDepartment(
            preset.department,
            preset.role,
            [...ALL_PROPERTY_MODULES]
          ),
        }))
      );

      if (!enableUnitHeadHelper) {
        setTimeout(() => {
          setActiveTab('list');
          setFormSuccess('');
        }, 1200);
      }
    } finally {
      setIsSubmittingProperty(false);
    }
  };

  const handleProvisionForExistingUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!helperTargetUnit || !isSuperAdmin) return;
    setIsSubmittingProperty(true);
    setProvisionedSlip(null);
    setSlipCopied(false);
    try {
      const targetModules = getPropertyEnabledModules(helperTargetUnit);
      const slipItems = await provisionUnitHeadLevels(
        helperTargetUnit.code,
        helperTargetUnit.name,
        targetModules
      );
      setProvisionedSlip({
        unitCode: helperTargetUnit.code,
        unitName: helperTargetUnit.name,
        items: slipItems,
      });
    } finally {
      setIsSubmittingProperty(false);
    }
  };

  const handleCopyCredentialsSlip = async () => {
    if (!provisionedSlip) return;
    const lines = [
      `VenuQ Smart Venue Management (Powered by HotQube) — Property Unit Head Credentials: ${provisionedSlip.unitName} (${provisionedSlip.unitCode})`,
      `Anchored to SuperAdmin: ${SUPERADMIN_ROOT_IDENTITY.username} / ${SUPERADMIN_ROOT_IDENTITY.homeUnitCode}`,
      '------------------------------------------------------------',
      ...provisionedSlip.items.map(
        (item) =>
          `${item.levelTitle} [${item.role}] | Name: ${item.name} | Username: ${item.username} | Password: ${item.password} | Status: ${
            item.success ? 'CREATED' : `FAILED (${item.message})`
          }`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setSlipCopied(true);
      setTimeout(() => setSlipCopied(false), 2500);
    } catch {
      setSlipCopied(false);
    }
  };

  const handleUpdateUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUnit) return;
    setFormError('');
    setFormSuccess('');
    if (!newName.trim()) {
      setFormError('Property Name is required.');
      return;
    }
    const result = updateUnit({
      ...editingUnit,
      name: newName.trim(),
      subtitle: newSubtitle.trim() || editingUnit.subtitle,
      address: newAddress.trim(),
      city: newCity.trim(),
      gstin: newGstin.trim().toUpperCase() || undefined,
      phone: newPhone.trim(),
      email: newEmail.trim(),
      website: newWebsite.trim() || undefined,
      logoUrl: newLogoUrl.trim() || undefined,
      defaultProformaPrefix: newProformaPrefix.trim() || undefined,
      defaultBankName: newBankName.trim() || undefined,
      defaultAccountNumber: newAccountNumber.trim() || undefined,
      defaultIfscCode: newIfscCode.trim().toUpperCase() || undefined,
      defaultBranch: newBranch.trim() || undefined,
      defaultUpiVpa: newUpiVpa.trim() || undefined,
      status: newStatus,
      enabledModules: isSuperAdmin ? [...selectedModules] : editingUnit.enabledModules,
    });
    if (result.success) {
      setBackupMessage({ type: 'success', text: result.message });
      setEditingUnit(null);
    } else {
      setFormError(result.message);
    }
  };

  const handleConfirmToggleUnitStatus = (unit: HotelUnit) => {
    const nextStatus: 'Active' | 'Inactive' = unit.status === 'Inactive' ? 'Active' : 'Inactive';
    const result = toggleUnitStatus(unit.code, nextStatus);
    setConfirmToggleUnitCode(null);
    setBackupMessage({
      type: result.success ? 'success' : 'error',
      text: result.message,
    });
  };

  const handleDownloadUnitBackup = (code: string) => {
    try {
      const jsonStr = exportUnitBackupJSON(code);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BanquetCRM_Unit_${code}_Backup_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupMessage({ type: 'success', text: `Backup exported for Unit ${code}.` });
    } catch (e) {
      setBackupMessage({ type: 'error', text: 'Export failed: ' + (e as Error).message });
    }
  };

  const handleImportUnitBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const result = importUnitBackupJSON(text);
        if (result.success) {
          setBackupMessage({ type: 'success', text: result.message });
        } else {
          setBackupMessage({ type: 'error', text: result.message });
        }
      } catch (err) {
        setBackupMessage({ type: 'error', text: 'Error reading file: ' + (err as Error).message });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetTrial = () => {
    resetSampleUnit();
    setConfirmResetTrial(false);
    setBackupMessage({ type: 'success', text: 'TrialHall (SM00) purged. Fresh zero-booking pitch state restored.' });
  };

  const renderModuleCheckboxesPanel = (disabled = false) => (
    <div
      className="p-4 rounded-xl bg-white border border-slate-200 space-y-3"
      data-testid="property-modules-panel"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800">
            Enabled SaaS Modules (Manual Selection)
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Core Banquets (Dashboard, Calendar, Reports, Settings) is always included. Select only the operational add-on modules active for this property.
          </p>
        </div>
        <span className="text-[11px] font-mono font-bold text-slate-700 tabular-nums shrink-0">
          {selectedModules.length} / {ALL_PROPERTY_MODULES.length} Enabled
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {PROPERTY_MODULE_CATALOG.map((mod) => {
          const isChecked = selectedModules.includes(mod.key);
          return (
            <label
              key={mod.key}
              className={`flex items-start gap-2.5 p-3 rounded-xl border transition-colors ${
                disabled
                  ? 'opacity-60 cursor-not-allowed bg-slate-50 border-slate-200'
                  : isChecked
                  ? 'bg-teal-50/70 border-teal-400 cursor-pointer'
                  : 'bg-slate-50/60 border-slate-200 hover:border-slate-300 cursor-pointer'
              }`}
            >
              <input
                type="checkbox"
                disabled={disabled}
                checked={isChecked}
                onChange={() => handleTogglePropertyModule(mod.key)}
                data-testid={`property-module-checkbox-${mod.key}`}
                className="mt-0.5 rounded text-teal-600 focus:ring-teal-500 cursor-pointer"
              />
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-800">{mod.label}</div>
                <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                  {mod.description}
                </div>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );

  const renderUnitHeadHelperPanel = (
    targetUnitCode: string,
    targetUnitName: string,
    availableModules: PropertyModuleKey[]
  ) => (
    <div className="p-4 bg-slate-900 text-slate-100 border border-amber-500/40 rounded-2xl space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-amber-400" />
            <span>SuperAdmin Unit Head Credential Helper (3 Levels)</span>
          </h4>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Anchored from SuperAdmin <strong className="text-teal-300 font-mono">{SUPERADMIN_ROOT_IDENTITY.username}</strong> / <strong className="text-teal-300 font-mono">{SUPERADMIN_ROOT_IDENTITY.homeUnitCode}</strong> • Generates 1 ID for GM, Accounts Manager &amp; Sales Manager.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!helperTargetUnit && (
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={enableUnitHeadHelper}
                onChange={(e) => setEnableUnitHeadHelper(e.target.checked)}
                className="rounded text-amber-500"
              />
              <span>Auto-Create IDs</span>
            </label>
          )}
          <button
            type="button"
            disabled={!/^[A-Z]{2}[0-9]{2}$/.test(targetUnitCode)}
            onClick={() => setHelperNonce((n) => n + 1)}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-amber-300 border border-slate-700 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            title="Regenerate passwords from SuperAdmin root anchor"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Regenerate</span>
          </button>
        </div>
      </div>

      {(enableUnitHeadHelper || helperTargetUnit) && (
        <>
          {!/^[A-Z]{2}[0-9]{2}$/.test(targetUnitCode) ? (
            <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl text-[11px] text-slate-400">
              Enter a valid 4-character Unit Code above (e.g. <span className="font-mono text-amber-300">KA01</span>) to derive the 3 Unit Head usernames and anchor-derived passwords automatically.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {unitHeadDrafts.map((draft, idx) => (
                <div
                  key={draft.preset.levelKey}
                  className={`p-3 rounded-xl border transition-all ${
                    draft.enabled
                      ? 'bg-slate-950/80 border-slate-700'
                      : 'bg-slate-950/30 border-slate-800/60 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.enabled}
                        onChange={(e) =>
                          setUnitHeadDrafts((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, enabled: e.target.checked } : item))
                          )
                        }
                        className="rounded text-amber-500"
                      />
                      <span className="text-xs font-bold text-white">{draft.preset.title}</span>
                    </label>
                    <div className="flex items-center gap-1.5 text-[10px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30 font-bold">
                        {draft.preset.role}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                        {draft.preset.department}
                      </span>
                    </div>
                  </div>

                  {draft.enabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                      <div className="lg:col-span-1">
                        <label className="block text-[10px] text-slate-400 font-semibold mb-0.5">
                          Full Name
                        </label>
                        <input
                          type="text"
                          value={draft.fullName}
                          onChange={(e) =>
                            setUnitHeadDrafts((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, fullName: e.target.value } : item))
                            )
                          }
                          placeholder={`${targetUnitName || targetUnitCode} ${draft.preset.designation}`}
                          className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-[11px] focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400 font-semibold mb-0.5">
                          Username *
                        </label>
                        <input
                          type="text"
                          required={draft.enabled}
                          value={draft.username}
                          onChange={(e) =>
                            setUnitHeadDrafts((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      username: e.target.value.replace(/\s+/g, ''),
                                      customEditedUsername: true,
                                    }
                                  : item
                              )
                            )
                          }
                          className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-teal-300 font-mono text-[11px] focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400 font-semibold mb-0.5">
                          Derived Password *
                        </label>
                        <div className="relative">
                          <input
                            type={draft.showPassword ? 'text' : 'password'}
                            required={draft.enabled}
                            minLength={4}
                            value={draft.password}
                            onChange={(e) =>
                              setUnitHeadDrafts((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, password: e.target.value } : item))
                              )
                            }
                            className="w-full pl-2.5 pr-7 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-amber-300 font-mono text-[11px] focus:outline-none focus:border-amber-500"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setUnitHeadDrafts((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, showPassword: !item.showPassword } : item
                                )
                              )
                            }
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                            aria-label="Toggle password visibility"
                          >
                            {draft.showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400 font-semibold mb-0.5">
                          Work Email (Opt)
                        </label>
                        <input
                          type="email"
                          value={draft.email}
                          onChange={(e) =>
                            setUnitHeadDrafts((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, email: e.target.value } : item))
                            )
                          }
                          placeholder="name@hotel.com"
                          className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-[11px] focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      {availableModules.length > 0 && (
                        <div className="sm:col-span-2 lg:col-span-4 pt-2 mt-1 border-t border-slate-800/80">
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Multi-Hat Operational Modules ({draft.preset.role === 'Admin' ? 'Full Property Modules' : 'Select Shared Modules'})
                            </span>
                            {draft.preset.role === 'Admin' && (
                              <span className="text-[10px] font-mono text-teal-400">
                                Unit Admin automatically oversees all enabled modules
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {PROPERTY_MODULE_CATALOG.filter((m) => availableModules.includes(m.key)).map((mod) => {
                              const isUnitAdmin = draft.preset.role === 'Admin';
                              const checked = isUnitAdmin || draft.assignedModules.includes(mod.key);
                              return (
                                <label
                                  key={mod.key}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] ${
                                    isUnitAdmin
                                      ? 'bg-slate-900/60 border-slate-700 text-slate-300 opacity-80 cursor-not-allowed'
                                      : checked
                                      ? 'bg-teal-950/70 border-teal-500/50 text-teal-200 cursor-pointer'
                                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:border-slate-600 cursor-pointer'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    disabled={isUnitAdmin}
                                    checked={checked}
                                    onChange={(e) => {
                                      const want = e.target.checked;
                                      setUnitHeadDrafts((prev) =>
                                        prev.map((item, i) => {
                                          if (i !== idx) return item;
                                          const nextMods = want
                                            ? Array.from(new Set([...item.assignedModules, mod.key]))
                                            : item.assignedModules.filter((k) => k !== mod.key);
                                          return { ...item, assignedModules: nextMods };
                                        })
                                      );
                                    }}
                                    className="rounded text-teal-500"
                                  />
                                  <span>{mod.label}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );

  const renderProvisionedSlip = () => {
    if (!provisionedSlip) return null;
    return (
      <div className="p-4 bg-emerald-950 text-emerald-50 border border-emerald-500/40 rounded-2xl space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-800/60 pb-2.5">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4" />
              <span>Provisioned Unit Head Credentials Slip — {provisionedSlip.unitCode}</span>
            </h4>
            <p className="text-[11px] text-emerald-200/80">
              Share these one-time initial login credentials securely with each Unit Head. They will not be shown again in plaintext.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyCredentialsSlip}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            {slipCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{slipCopied ? 'Copied!' : 'Copy Credentials'}</span>
          </button>
        </div>

        <div className="space-y-2">
          {provisionedSlip.items.map((item) => (
            <div
              key={item.username + item.levelTitle}
              className={`p-2.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                item.success
                  ? 'bg-emerald-900/40 border-emerald-700/60'
                  : 'bg-rose-950/60 border-rose-700/60 text-rose-100'
              }`}
            >
              <div>
                <div className="font-bold text-white">{item.levelTitle}</div>
                <div className="text-[11px] text-emerald-200/90">
                  {item.name} • <span className="font-mono">{item.role}</span>
                </div>
                {!item.success && <div className="text-[11px] text-rose-300 mt-0.5">{item.message}</div>}
              </div>
              <div className="font-mono text-[11px] bg-slate-950/70 px-3 py-1.5 rounded-lg border border-emerald-700/50 space-y-0.5">
                <div>
                  User: <strong className="text-teal-300">{item.username}</strong>
                </div>
                <div>
                  Pass: <strong className="text-amber-300">{item.password}</strong>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              setProvisionedSlip(null);
              setHelperTargetUnit(null);
              setFormSuccess('');
              setActiveTab('list');
            }}
            className="px-4 py-1.5 bg-white text-emerald-950 hover:bg-emerald-100 rounded-lg text-xs font-bold cursor-pointer"
          >
            Done &amp; Return to Units
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white border border-sky-200 rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-sky-100 flex items-center justify-between bg-gradient-to-r from-sky-50 via-white to-teal-50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-teal-100 text-teal-800 rounded-xl">
              <Building2 className="w-5 h-5 text-teal-700" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                Multi-Property &amp; Hotel Units Registry
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200 font-bold">
                  {displayUnits.length} {displayUnits.length === 1 ? 'Unit' : 'Units'}
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                {isSuperAdmin
                  ? `SuperAdmin (${currentUser?.username}) • Register properties, switch units or ALL portfolio view, and manage unit backups`
                  : `Assigned Unit ${activeUnitCode} — Strictly isolated to your hotel property`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Tabs */}
        <div className="flex border-b border-sky-100 px-6 bg-sky-50/40 text-xs">
          <button
            onClick={() => setActiveTab('list')}
            className={`py-3 px-4 font-semibold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'list'
                ? 'border-teal-600 text-teal-700 font-bold bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Hotel Units ({displayUnits.length})</span>
          </button>

          {isSuperAdmin && (
            <button
              onClick={() => {
                setHelperTargetUnit(null);
                setEditingUnit(null);
                setSelectedModules([...ALL_PROPERTY_MODULES]);
                setActiveTab('add');
              }}
              className={`py-3 px-4 font-semibold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'add'
                  ? 'border-teal-600 text-teal-700 font-bold bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>Register New Property</span>
            </button>
          )}

          <button
            onClick={() => setActiveTab('backup')}
            className={`py-3 px-4 font-semibold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'backup'
                ? 'border-teal-600 text-teal-700 font-bold bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Unit Backup &amp; Restore</span>
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {backupMessage && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                backupMessage.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {backupMessage.type === 'success' ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600" />
              )}
              <span>{backupMessage.text}</span>
            </div>
          )}

          {/* TAB 1: LIST PROPERTIES */}
          {activeTab === 'list' && (
            <div className="space-y-4">
              {helperTargetUnit && isSuperAdmin && (
                <form onSubmit={handleProvisionForExistingUnit} className="space-y-3">
                  <div className="flex items-center justify-between bg-slate-100 px-4 py-2 rounded-xl border border-slate-200">
                    <span className="text-xs font-bold text-slate-800">
                      Prepare Unit Head IDs for {helperTargetUnit.name} ({helperTargetUnit.code})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setHelperTargetUnit(null);
                        setProvisionedSlip(null);
                      }}
                      className="text-xs text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
                    >
                      Close Helper
                    </button>
                  </div>
                  {renderUnitHeadHelperPanel(
                    helperTargetUnit.code,
                    helperTargetUnit.name,
                    getPropertyEnabledModules(helperTargetUnit)
                  )}
                  {renderProvisionedSlip()}
                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      disabled={isSubmittingProperty}
                      className="px-4 py-2 bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-slate-950 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      {isSubmittingProperty
                        ? 'Provisioning Unit Heads...'
                        : `Create Selected Unit Head IDs for ${helperTargetUnit.code}`}
                    </button>
                  </div>
                </form>
              )}

              {editingUnit && (
                <form onSubmit={handleUpdateUnit} className="p-4 bg-sky-50/70 border border-sky-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-sky-200">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                      Edit Property Details: {editingUnit.code}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setEditingUnit(null)}
                      className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  {formError && (
                    <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                      {formError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Property Name *</label>
                      <input
                        type="text"
                        required
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-sky-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Subtitle / Tagline</label>
                      <input
                        type="text"
                        value={newSubtitle}
                        onChange={(e) => setNewSubtitle(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-sky-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Address</label>
                      <input
                        type="text"
                        value={newAddress}
                        onChange={(e) => setNewAddress(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-sky-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">City / Jurisdiction (For Invoices)</label>
                      <input
                        type="text"
                        value={newCity}
                        onChange={(e) => setNewCity(e.target.value)}
                        placeholder="e.g. Chennai / Bengaluru"
                        className="w-full px-3 py-1.5 bg-white border border-sky-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                      <input
                        type="text"
                        value={newPhone}
                        onChange={(e) => setNewPhone(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-sky-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Email</label>
                      <input
                        type="email"
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-sky-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Property GSTIN</label>
                      <input
                        type="text"
                        value={newGstin}
                        onChange={(e) => setNewGstin(e.target.value.toUpperCase())}
                        placeholder="e.g. 29AABCH1234F1Z5"
                        className="w-full px-3 py-1.5 bg-white border border-sky-200 rounded-lg font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Website (Optional)</label>
                      <input
                        type="text"
                        value={newWebsite}
                        onChange={(e) => setNewWebsite(e.target.value)}
                        placeholder="https://www.hotelproperty.com"
                        className="w-full px-3 py-1.5 bg-white border border-sky-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Brand Logo URL (Optional)</label>
                      <input
                        type="text"
                        value={newLogoUrl}
                        onChange={(e) => setNewLogoUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full px-3 py-1.5 bg-white border border-sky-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Unit Status</label>
                      <select
                        value={newStatus}
                        disabled={!isSuperAdmin || !canDeactivateProperty(editingUnit.code)}
                        onChange={(e) => setNewStatus(e.target.value as 'Active' | 'Inactive')}
                        className="w-full px-3 py-1.5 bg-white border border-sky-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-500"
                      >
                        <option value="Active">Active</option>
                        {canDeactivateProperty(editingUnit.code) && (
                          <option value="Inactive">Inactive (Archived Read-Only)</option>
                        )}
                      </select>
                    </div>
                  </div>

                  {isSuperAdmin && renderModuleCheckboxesPanel(false)}

                  {/* Property Default Bank & Proforma Remittance (auto-syncs with Proforma Master) */}
                  <div className="pt-2 border-t border-sky-200/80 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
                      Proforma &amp; Bank Remittance Defaults (Synced to PDFs)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Proforma Prefix</label>
                        <input
                          type="text"
                          value={newProformaPrefix}
                          onChange={(e) => setNewProformaPrefix(e.target.value.toUpperCase())}
                          placeholder={`PI-${editingUnit.code}-`}
                          className="w-full px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Bank Name</label>
                        <input
                          type="text"
                          value={newBankName}
                          onChange={(e) => setNewBankName(e.target.value)}
                          placeholder="e.g. HDFC Bank Ltd"
                          className="w-full px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Account Number</label>
                        <input
                          type="text"
                          value={newAccountNumber}
                          onChange={(e) => setNewAccountNumber(e.target.value)}
                          placeholder="e.g. 50200084729183"
                          className="w-full px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">IFSC Code</label>
                        <input
                          type="text"
                          value={newIfscCode}
                          onChange={(e) => setNewIfscCode(e.target.value.toUpperCase())}
                          placeholder="e.g. HDFC0000004"
                          className="w-full px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg font-mono uppercase"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Branch</label>
                        <input
                          type="text"
                          value={newBranch}
                          onChange={(e) => setNewBranch(e.target.value)}
                          placeholder="e.g. MG Road Branch"
                          className="w-full px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Official UPI VPA</label>
                        <input
                          type="text"
                          value={newUpiVpa}
                          onChange={(e) => setNewUpiVpa(e.target.value)}
                          placeholder="e.g. banquets@hdfcbank"
                          className="w-full px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingUnit(null)}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 bg-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Save Property Changes
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 gap-3">
                {isSuperAdmin && (
                  <div
                    className={`p-4 rounded-xl border transition-all ${
                      activeUnitCode.toUpperCase() === 'ALL'
                        ? 'bg-slate-900 text-white border-amber-500/60 ring-2 ring-amber-500/20 shadow-sm'
                        : 'bg-slate-50 border-slate-200 hover:border-amber-400'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center font-mono font-bold text-sm shrink-0 bg-amber-500 text-slate-950">
                          ALL
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className={`font-bold text-sm ${activeUnitCode.toUpperCase() === 'ALL' ? 'text-white' : 'text-slate-800'}`}>
                              All Hotel Properties (Corporate Portfolio View)
                            </h3>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 border border-amber-400/40 font-bold">
                              SuperAdmin Only · Read-Only
                            </span>
                          </div>
                          <p className={`text-xs mt-0.5 ${activeUnitCode.toUpperCase() === 'ALL' ? 'text-slate-300' : 'text-slate-600'}`}>
                            Consolidated read-only visibility across all {units.length} registered hotel units. Switch into a specific unit to create or edit records.
                          </p>
                        </div>
                      </div>
                      {activeUnitCode.toUpperCase() !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => {
                            switchUnit('ALL');
                            onClose();
                          }}
                          className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 self-end sm:self-center"
                        >
                          <span>Switch to ALL View</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {displayUnits.map((unit) => {
                  const isActive = unit.code.toUpperCase() === activeUnitCode.toUpperCase();
                  const unitEditable = canEditOwnUnit(unit.code);
                  const isArchived = unit.status === 'Inactive';
                  const canDeactivateThis = isSuperAdmin && canDeactivateProperty(unit.code);
                  const isConfirmingToggle = confirmToggleUnitCode === unit.code;
                  return (
                    <div
                      key={unit.code}
                      data-testid={`property-card-${unit.code}`}
                      className={`p-4 rounded-xl border transition-all ${
                        isArchived
                          ? 'bg-slate-50 border-slate-300'
                          : isActive
                          ? 'bg-teal-50/70 border-teal-300 ring-2 ring-teal-500/20 shadow-sm'
                          : 'bg-white border-slate-200 hover:border-sky-300'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono font-bold text-sm shrink-0 ${
                              isArchived
                                ? 'bg-slate-200 text-slate-600 border border-slate-300'
                                : unit.isSampleUnit
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : unit.code === SUPERADMIN_ROOT_IDENTITY.homeUnitCode
                                ? 'bg-slate-900 text-amber-400 border border-amber-500/40'
                                : 'bg-teal-100 text-teal-800 border border-teal-300'
                            }`}
                          >
                            {unit.code}
                          </div>

                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-bold text-slate-800 text-sm">{unit.name}</h3>
                              {isActive && (
                                <span className="text-[11px] font-mono font-bold text-teal-700">
                                  · Active View
                                </span>
                              )}
                              {!isSuperAdmin && (
                                <span
                                  className={`text-[11px] font-mono font-semibold ${
                                    unitEditable ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  · {unitEditable ? 'Editable' : 'View Only'}
                                </span>
                              )}
                              {isArchived && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-rose-700">
                                  <Archive className="w-3.5 h-3.5" />
                                  <span>Archived · Read-Only</span>
                                </span>
                              )}
                              {unit.isSampleUnit && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                                  <Sparkles className="w-3 h-3 text-amber-600" />
                                  <span>Sales Pitch Blank Unit</span>
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5">{unit.subtitle}</p>
                            <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-x-2">
                              <span>
                                {unit.address}
                                {unit.city ? ` · ${unit.city}` : ''}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{unit.phone}</span>
                              <span aria-hidden="true">·</span>
                              <span>{unit.email}</span>
                            </div>
                            <div className="text-[11px] font-mono text-teal-800 mt-1">
                              <span className="font-semibold text-slate-600">Modules:</span>{' '}
                              {formatPropertyModulesSummary(unit)}
                            </div>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center flex-wrap">
                          {canViewSwitchUnit && !isActive && (
                            <button
                              onClick={() => {
                                switchUnit(unit.code);
                                onClose();
                              }}
                              className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <span>{isArchived ? `Inspect ${unit.code} Archive` : `Switch to ${unit.code}`}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {isSuperAdmin && !isArchived && (
                            <button
                              type="button"
                              onClick={() => {
                                const unitMods = getPropertyEnabledModules(unit);
                                setProvisionedSlip(null);
                                setUnitHeadDrafts((prev) =>
                                  prev.map((d) => ({
                                    ...d,
                                    assignedModules: getDefaultAssignedModulesForDepartment(
                                      d.preset.department,
                                      d.preset.role,
                                      unitMods
                                    ),
                                  }))
                                );
                                setHelperTargetUnit(unit);
                              }}
                              className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                              title="SuperAdmin Unit Head Credential Helper (GM, Accounts Mgr, Sales Mgr)"
                            >
                              <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                              <span>Unit Head IDs</span>
                            </button>
                          )}

                          {canDeactivateThis &&
                            (isConfirmingToggle ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  data-testid={`confirm-toggle-status-${unit.code}`}
                                  onClick={() => handleConfirmToggleUnitStatus(unit)}
                                  className={`px-2.5 py-1.5 text-white rounded-lg text-xs font-bold cursor-pointer ${
                                    isArchived
                                      ? 'bg-emerald-600 hover:bg-emerald-700'
                                      : 'bg-rose-600 hover:bg-rose-700'
                                  }`}
                                >
                                  {isArchived ? 'Confirm Reactivate' : 'Confirm Deactivate'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmToggleUnitCode(null)}
                                  className="px-2 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                data-testid={`toggle-status-${unit.code}`}
                                onClick={() => setConfirmToggleUnitCode(unit.code)}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 border transition-colors cursor-pointer ${
                                  isArchived
                                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                                    : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                                }`}
                                title={
                                  isArchived
                                    ? `Reactivate ${unit.code} for live operations`
                                    : `Deactivate ${unit.code} (blocks staff login, keeps SuperAdmin read-only archive)`
                                }
                              >
                                <Power className="w-3.5 h-3.5" />
                                <span>{isArchived ? 'Reactivate' : 'Deactivate'}</span>
                              </button>
                            ))}

                          {unitEditable && (
                            <button
                              onClick={() => startEditUnit(unit)}
                              className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-sky-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                              title={`Edit Property ${unit.code}`}
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}

                          <button
                            onClick={() => handleDownloadUnitBackup(unit.code)}
                            className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-sky-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                            title={`Export JSON Backup for ${unit.code}`}
                          >
                            <Download className="w-4 h-4" />
                          </button>

                          {unit.isSampleUnit && isSuperAdmin &&
                            (confirmResetTrial ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={handleResetTrial}
                                  className="px-2.5 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-bold hover:bg-rose-700 cursor-pointer"
                                >
                                  Confirm Purge
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmResetTrial(false)}
                                  className="px-2 py-1.5 bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setConfirmResetTrial(true)}
                                className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                title="Reset SM00 to blank zero-booking state for live sales pitches"
                              >
                                <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                                <span>Reset Blank Pitch</span>
                              </button>
                            ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: REGISTER NEW PROPERTY (SuperAdmin only) */}
          {activeTab === 'add' && isSuperAdmin && (
            <form onSubmit={handleCreateUnit} className="space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
              {formSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{formSuccess}</span>
                </div>
              )}

              {renderProvisionedSlip()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Unit Code (2 Letters + 2 Digits) *
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    placeholder="e.g. KA01, DL02, MH01"
                    className="w-full px-3 py-2 border border-sky-200 rounded-xl font-mono uppercase text-sm focus:outline-none focus:border-teal-500"
                    required
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Nomenclature: 2 alphabets followed by 2 digits.</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Hotel Property Name *
                  </label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Grand Horizon Hotel Bengaluru"
                    className="w-full px-3 py-2 border border-sky-200 rounded-xl text-sm focus:outline-none focus:border-teal-500"
                    required
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Subtitle / Branding Description
                  </label>
                  <input
                    type="text"
                    value={newSubtitle}
                    onChange={(e) => setNewSubtitle(e.target.value)}
                    placeholder="e.g. Central Business District · Luxury Banquets & Convention Center"
                    className="w-full px-3 py-2 border border-sky-200 rounded-xl text-sm focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Property Address
                  </label>
                  <input
                    type="text"
                    value={newAddress}
                    onChange={(e) => setNewAddress(e.target.value)}
                    placeholder="e.g. 42 MG Road, Central Bengaluru, Karnataka 560001"
                    className="w-full px-3 py-2 border border-sky-200 rounded-xl text-sm focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    City / Jurisdiction (For GST Invoices)
                  </label>
                  <input
                    type="text"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    placeholder="e.g. Bengaluru"
                    className="w-full px-3 py-2 border border-sky-200 rounded-xl text-sm focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Property GSTIN (Printed on Invoices &amp; Proforma)
                  </label>
                  <input
                    type="text"
                    value={newGstin}
                    onChange={(e) => setNewGstin(e.target.value.toUpperCase())}
                    placeholder="e.g. 29AABCH1234F1Z5"
                    className="w-full px-3 py-2 border border-sky-200 rounded-xl text-sm font-mono uppercase focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Phone Number
                  </label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+91 80 4123 4567"
                    className="w-full px-3 py-2 border border-sky-200 rounded-xl text-sm focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Official Banquets Email
                  </label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="banquets@grandhorizon.com"
                    className="w-full px-3 py-2 border border-sky-200 rounded-xl text-sm focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Hotel Website (Optional)
                  </label>
                  <input
                    type="text"
                    value={newWebsite}
                    onChange={(e) => setNewWebsite(e.target.value)}
                    placeholder="https://www.grandhorizon.com"
                    className="w-full px-3 py-2 border border-sky-200 rounded-xl text-sm focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Brand Logo URL (Optional)
                  </label>
                  <input
                    type="text"
                    value={newLogoUrl}
                    onChange={(e) => setNewLogoUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 border border-sky-200 rounded-xl text-sm focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Initial Status
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as 'Active' | 'Inactive')}
                    className="w-full px-3 py-2 border border-sky-200 rounded-xl text-sm bg-white focus:outline-none focus:border-teal-500"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              {/* Property Commercial & Bank Remittance Defaults (Auto-seeds Proforma Master) */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800">
                    Default Proforma &amp; Bank / UPI Remittance (Auto-Synced to Property PDFs)
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Configure this property&apos;s bank account, UPI VPA, and Proforma series prefix once—editable anytime later in the dedicated Proforma Invoice Master.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Proforma Prefix</label>
                    <input
                      type="text"
                      value={newProformaPrefix}
                      onChange={(e) => setNewProformaPrefix(e.target.value.toUpperCase())}
                      placeholder={newCode ? `PI-${newCode}-` : 'e.g. PI-KA01-'}
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl text-xs font-mono uppercase focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Name</label>
                    <input
                      type="text"
                      value={newBankName}
                      onChange={(e) => setNewBankName(e.target.value)}
                      placeholder="e.g. HDFC Bank Ltd"
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl text-xs focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Account Number</label>
                    <input
                      type="text"
                      value={newAccountNumber}
                      onChange={(e) => setNewAccountNumber(e.target.value)}
                      placeholder="e.g. 50200084729183"
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl text-xs font-mono focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">IFSC / NEFT Code</label>
                    <input
                      type="text"
                      value={newIfscCode}
                      onChange={(e) => setNewIfscCode(e.target.value.toUpperCase())}
                      placeholder="e.g. HDFC0000004"
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl text-xs font-mono uppercase focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Branch</label>
                    <input
                      type="text"
                      value={newBranch}
                      onChange={(e) => setNewBranch(e.target.value)}
                      placeholder="e.g. Central City Branch"
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl text-xs focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Official UPI VPA</label>
                    <input
                      type="text"
                      value={newUpiVpa}
                      onChange={(e) => setNewUpiVpa(e.target.value)}
                      placeholder={newCode ? `banquets.${newCode.toLowerCase()}@hdfcbank` : 'e.g. banquets@hdfcbank'}
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl text-xs font-mono focus:outline-none focus:border-teal-500"
                    />
                  </div>
                </div>
              </div>

              {/* Enabled SaaS Modules Selection (Manual Checkboxes Only) */}
              {renderModuleCheckboxesPanel(false)}

              {/* SuperAdmin-Only Unit Head Credential Helper */}
              {renderUnitHeadHelperPanel(newCode.trim().toUpperCase(), newName.trim(), selectedModules)}

              <div className="pt-3 border-t border-sky-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('list')}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingProperty}
                  className="px-5 py-2 bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-md shadow-teal-500/20 cursor-pointer"
                >
                  {isSubmittingProperty
                    ? 'Registering & Provisioning...'
                    : enableUnitHeadHelper
                    ? 'Register Unit & Prepare Unit Head IDs'
                    : 'Register Unit'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: BACKUP & RESTORE PER UNIT */}
          {activeTab === 'backup' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 bg-sky-50 border border-sky-200 rounded-xl">
                <h4 className="font-bold text-slate-800 text-sm mb-1 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-teal-600" />
                  Unit Data Isolation &amp; Backup Portability
                </h4>
                <p className="text-slate-600 leading-relaxed">
                  Each hotel unit maintains independent enquiries, banquet hall allocations, and quotation letterheads.
                  Export or restore individual JSON backup packages for any specific unit without affecting other properties.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Export Card */}
                <div className="p-4 border border-slate-200 rounded-xl bg-white space-y-3">
                  <div className="font-bold text-slate-800 flex items-center gap-2">
                    <Download className="w-4 h-4 text-teal-600" />
                    <span>Export Active Unit ({activeUnitCode})</span>
                  </div>
                  <p className="text-slate-500">
                    Generates a complete standalone backup JSON file containing all banquet records, layouts, and masters for {activeUnitCode}.
                  </p>
                  <button
                    onClick={() => handleDownloadUnitBackup(activeUnitCode)}
                    className="w-full py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download {activeUnitCode} Backup</span>
                  </button>
                </div>

                {/* Import Card */}
                <div className="p-4 border border-slate-200 rounded-xl bg-white space-y-3">
                  <div className="font-bold text-slate-800 flex items-center gap-2">
                    <Upload className="w-4 h-4 text-teal-600" />
                    <span>Restore Unit from Backup</span>
                  </div>
                  <p className="text-slate-500">
                    {canEditActiveUnit
                      ? `Upload a previously exported unit JSON backup file to restore records for ${activeUnitCode}.`
                      : `View-Only Access: Edit permission on ${activeUnitCode} is required to restore backups.`}
                  </p>
                  {canEditActiveUnit ? (
                    <label className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-bold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 text-center">
                      <Upload className="w-3.5 h-3.5 text-slate-600" />
                      <span>Select Backup JSON File</span>
                      <input
                        type="file"
                        accept=".json"
                        onChange={handleImportUnitBackup}
                        className="hidden"
                      />
                    </label>
                  ) : (
                    <div className="w-full py-2 bg-amber-50 text-amber-800 border border-amber-200 font-semibold rounded-lg text-center">
                      View-Only Unit Locked
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

