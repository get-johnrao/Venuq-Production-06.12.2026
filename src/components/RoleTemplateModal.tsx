import React, { useEffect, useState } from 'react';
import {
  DEPARTMENT_PRESETS,
  DepartmentKey,
  PropertyModuleKey,
  RolePresetTemplate,
  UserAccessRights,
  UserRole,
} from '../types';
import { PROPERTY_MODULE_CATALOG } from '../utils/saasEntitlements';
import { Check, Layers, Plus, X } from 'lucide-react';

export interface RoleTemplateModalProps {
  isOpen: boolean;
  template?: RolePresetTemplate | null;
  onClose: () => void;
  onSave: (
    payload: Omit<RolePresetTemplate, 'id'>,
    existingId?: string
  ) => { success: boolean; message: string };
}

export const RoleTemplateModal: React.FC<RoleTemplateModalProps> = ({
  isOpen,
  template,
  onClose,
  onSave,
}) => {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [baseRole, setBaseRole] =
    useState<Exclude<UserRole, 'SuperAdmin'>>('Editor');
  const [department, setDepartment] = useState<DepartmentKey>('BANQUET_SALES');
  const [isManagerLevel, setIsManagerLevel] = useState(true);
  const [defaultModules, setDefaultModules] = useState<PropertyModuleKey[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [rights, setRights] = useState<UserAccessRights>({
    canApproveRates: false,
    canOverrideNightAudit: false,
    canViewFinancials: true,
    canPublishFP: true,
    canVoidTaxInvoice: false,
    canReinstateBooking: false,
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (template) {
      setCode(template.code);
      setName(template.name);
      setDescription(template.description || '');
      setBaseRole(template.baseRole);
      setDepartment(template.department);
      setIsManagerLevel(
        template.baseRole === 'Admin'
          ? true
          : typeof template.isManagerLevel === 'boolean'
          ? template.isManagerLevel
          : template.baseRole === 'Editor'
      );
      setDefaultModules(template.defaultModules ? [...template.defaultModules] : []);
      setIsActive(template.isActive);
      setRights({ ...template.rights });
    } else {
      setCode('');
      setName('');
      setDescription('');
      setBaseRole('Editor');
      setDepartment('BANQUET_SALES');
      setIsManagerLevel(true);
      setDefaultModules([]);
      setIsActive(true);
      setRights({
        canApproveRates: false,
        canOverrideNightAudit: false,
        canViewFinancials: true,
        canPublishFP: true,
        canVoidTaxInvoice: false,
        canReinstateBooking: false,
      });
    }
  }, [isOpen, template]);

  if (!isOpen) return null;

  const handleToggleModule = (key: PropertyModuleKey, checked: boolean) => {
    setDefaultModules((prev) =>
      checked ? Array.from(new Set([...prev, key])) : prev.filter((k) => k !== key)
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = onSave(
      {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim() || undefined,
        baseRole,
        department,
        isManagerLevel: baseRole === 'Admin' ? true : isManagerLevel,
        defaultModules,
        isActive,
        rights,
        isSystemDefault: template?.isSystemDefault,
      },
      template?.id
    );
    if (!res.success) {
      setErrorMsg(res.message);
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="bg-slate-900 border border-slate-700/90 rounded-2xl w-full max-w-xl max-h-[92vh] flex flex-col shadow-2xl text-slate-100 overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                {template ? `Edit Role Preset: ${template.code}` : 'New Role Preset Template'}
              </h2>
              <p className="text-[11px] text-slate-400">
                Pre-configure Tier, Department, HOD flag, Rights, and Default Modules.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
                Template Code *
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_'))
                }
                placeholder="e.g. HR_MGR"
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
                Base RBAC Tier *
              </label>
              <select
                value={baseRole}
                onChange={(e) => {
                  const next = e.target.value as Exclude<UserRole, 'SuperAdmin'>;
                  setBaseRole(next);
                  if (next === 'Admin') setIsManagerLevel(true);
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                <option value="Admin">T2 · Admin (Unit Head)</option>
                <option value="Editor">T3 · Editor (Sales / Booking / HOD)</option>
                <option value="Commenter">T4 · Commenter (Accounts / Ops)</option>
                <option value="Collaborator">T5 · Collaborator (Redacted)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
                Preset Role Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. HR & Payroll Manager"
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
                Department Ecosystem *
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value as DepartmentKey)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                {Object.entries(DEPARTMENT_PRESETS)
                  .filter(([key]) => key !== 'CONSULTANT' && key !== 'STORES')
                  .map(([key, item]) => (
                    <option key={key} value={key}>
                      {item.label}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">
              Description (Optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Role scope & responsibilities..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Rights Envelope */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Preset Rights Envelope
            </span>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={rights.canViewFinancials}
                  onChange={(e) =>
                    setRights((p) => ({ ...p, canViewFinancials: e.target.checked }))
                  }
                  className="rounded text-amber-500"
                />
                <span className="text-slate-300">View Financials</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={rights.canPublishFP}
                  onChange={(e) =>
                    setRights((p) => ({ ...p, canPublishFP: e.target.checked }))
                  }
                  className="rounded text-amber-500"
                />
                <span className="text-slate-300">Publish FP</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={rights.canApproveRates}
                  onChange={(e) =>
                    setRights((p) => ({ ...p, canApproveRates: e.target.checked }))
                  }
                  className="rounded text-amber-500"
                />
                <span className="text-slate-300">Approve Rates</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={rights.canOverrideNightAudit}
                  onChange={(e) =>
                    setRights((p) => ({
                      ...p,
                      canOverrideNightAudit: e.target.checked,
                    }))
                  }
                  className="rounded text-amber-500"
                />
                <span className="text-slate-300">Override Audit</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(rights.canVoidTaxInvoice)}
                  onChange={(e) =>
                    setRights((p) => ({
                      ...p,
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
                  onChange={(e) =>
                    setRights((p) => ({
                      ...p,
                      canReinstateBooking: e.target.checked,
                    }))
                  }
                  className="rounded text-cyan-500"
                />
                <span className="text-slate-300">Reinstate Booking</span>
              </label>
            </div>
          </div>

          {/* HOD Flag & Default Modules */}
          <div className="space-y-2.5 pt-2 border-t border-slate-800">
            <label className="flex items-center gap-2.5 p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={baseRole === 'Admin' ? true : isManagerLevel}
                disabled={baseRole === 'Admin'}
                onChange={(e) => setIsManagerLevel(e.target.checked)}
                className="rounded text-cyan-500"
              />
              <span>
                <strong className="text-cyan-300">HOD / Manager-Level</strong> Default Authority
              </span>
            </label>

            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Default Operational Modules
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PROPERTY_MODULE_CATALOG.map((mod) => (
                  <label
                    key={mod.key}
                    className="flex items-center gap-2 p-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-300 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={defaultModules.includes(mod.key)}
                      onChange={(e) =>
                        handleToggleModule(mod.key, e.target.checked)
                      }
                      className="rounded text-teal-500"
                    />
                    <span className="truncate">{mod.shortLabel}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded text-amber-500"
            />
            <span>Active (available in Add / Edit ID Template picker)</span>
          </label>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-950/85 border-t border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold rounded-lg text-xs uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
          >
            {template ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{template ? 'Save Changes' : 'Create Template'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
