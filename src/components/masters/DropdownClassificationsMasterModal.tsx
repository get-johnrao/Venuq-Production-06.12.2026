import React, { useState, useEffect } from 'react';
import {
  ListChecks,
  Plus,
  Trash2,
  RotateCcw,
  CheckCircle2,
  X,
  Save,
  Edit2,
  Check,
} from 'lucide-react';
import { useBEMS } from '../../context/BEMSContext';
import {
  DropdownClassificationsMasterConfig,
  MenuCategoryMaster,
  SeatingStyleMaster,
  SimpleMasterOption,
} from '../../types';
import { MasterNavigationBar } from './MasterNavigationBar';

interface DropdownClassificationsMasterModalProps {
  onClose: () => void;
  onSelectTab?: (tab: string) => void;
}

type ClassificationGroupKey =
  | 'menuCategories'
  | 'seatingStyles'
  | 'secondaryPurposes'
  | 'retractionReasons'
  | 'cashierShifts'
  | 'cashierCounters'
  | 'inclusionCategories'
  | 'eventCategories'
  | 'rateBillingTypes';

const GROUP_TABS: Array<{ key: ClassificationGroupKey; label: string }> = [
  { key: 'menuCategories', label: 'Menu Categories & Rates' },
  { key: 'seatingStyles', label: 'Seating Styles' },
  { key: 'secondaryPurposes', label: 'Auxiliary Space Purposes' },
  { key: 'retractionReasons', label: 'Lost / Cancel Reasons' },
  { key: 'cashierShifts', label: 'Cashier Shifts' },
  { key: 'cashierCounters', label: 'Cashier Counters' },
  { key: 'inclusionCategories', label: 'Inclusion Categories' },
  { key: 'eventCategories', label: 'Event Categories' },
  { key: 'rateBillingTypes', label: 'Rate Billing Types' },
];

const OWNER_DEPARTMENTS = [
  'Banquet Sales & Catering Revenue',
  'Kitchen & Culinary Production',
  'F&B Banquet Service Team',
  'Engineering (AV & Climate Control)',
  'Housekeeping (Flowers, Laundry & Cleaning)',
  'Front Office & Guest Relations',
  'Security & Valet Parking Operations',
];

const TAX_TREATMENTS: Array<NonNullable<SimpleMasterOption['defaultTaxTreatment']>> = [
  'Standard GST',
  'Complimentary',
  'Exempt',
];

const BILLING_BEHAVIORS: Array<NonNullable<SimpleMasterOption['billingBehavior']>> = [
  'Per-Plate F&B + Optional Hall Rent',
  'Flat Hall Rental Only',
  'Hybrid Package',
];

export const DropdownClassificationsMasterModal: React.FC<DropdownClassificationsMasterModalProps> = ({
  onClose,
  onSelectTab,
}) => {
  const {
    dropdownClassifications,
    updateDropdownClassifications,
    resetDropdownClassifications,
    canEditMasters,
    activeUnitCode,
  } = useBEMS();

  const [draft, setDraft] = useState<DropdownClassificationsMasterConfig>(dropdownClassifications);
  const [group, setGroup] = useState<ClassificationGroupKey>('inclusionCategories');
  const [newLabel, setNewLabel] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPlateRate, setNewPlateRate] = useState(2500);
  const [newHallOnly, setNewHallOnly] = useState(false);
  const [newOwnerDept, setNewOwnerDept] = useState(OWNER_DEPARTMENTS[0]);
  const [newTaxTreatment, setNewTaxTreatment] =
    useState<NonNullable<SimpleMasterOption['defaultTaxTreatment']>>('Standard GST');
  const [newBillingBehavior, setNewBillingBehavior] =
    useState<NonNullable<SimpleMasterOption['billingBehavior']>>('Per-Plate F&B + Optional Hall Rent');
  const [newSacCode, setNewSacCode] = useState('996331');
  const [newChargeBasis, setNewChargeBasis] =
    useState<'Hall Rent Only' | 'Complimentary'>('Hall Rent Only');
  const [newOperationalNote, setNewOperationalNote] = useState('');

  // Explicit row editing state for structured Edit -> Save / Cancel UX
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    label: string;
    description: string;
    defaultRatePerPlate: number;
    isHallRentOnly: boolean;
    ownerDepartment: string;
    defaultTaxTreatment: NonNullable<SimpleMasterOption['defaultTaxTreatment']>;
    billingBehavior: NonNullable<SimpleMasterOption['billingBehavior']>;
    sacCode: string;
    defaultChargeBasis: 'Hall Rent Only' | 'Complimentary';
    operationalNote: string;
  }>({
    label: '',
    description: '',
    defaultRatePerPlate: 2500,
    isHallRentOnly: false,
    ownerDepartment: OWNER_DEPARTMENTS[0],
    defaultTaxTreatment: 'Standard GST',
    billingBehavior: 'Per-Plate F&B + Optional Hall Rent',
    sacCode: '996331',
    defaultChargeBasis: 'Hall Rent Only',
    operationalNote: '',
  });

  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(dropdownClassifications);
  }, [dropdownClassifications]);

  const commit = (next: DropdownClassificationsMasterConfig, message: string) => {
    setDraft(next);
    updateDropdownClassifications(next);
    setNotice(message);
  };

  const resetAddFields = () => {
    setNewLabel('');
    setNewDesc('');
    setNewPlateRate(2500);
    setNewHallOnly(false);
    setNewOwnerDept(OWNER_DEPARTMENTS[0]);
    setNewTaxTreatment('Standard GST');
    setNewBillingBehavior('Per-Plate F&B + Optional Hall Rent');
    setNewSacCode('996331');
    setNewChargeBasis('Hall Rent Only');
    setNewOperationalNote('');
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditMasters || !newLabel.trim()) return;

    if (group === 'menuCategories') {
      const item: MenuCategoryMaster = {
        id: 'mc-' + Date.now(),
        name: newLabel.trim(),
        defaultRatePerPlate: Number(newPlateRate) || 0,
        isHallRentOnly: newHallOnly,
        isActive: true,
      };
      commit(
        { ...draft, menuCategories: [...draft.menuCategories, item] },
        `Added Menu Category "${item.name}".`
      );
      resetAddFields();
      return;
    }

    if (group === 'seatingStyles') {
      const item: SeatingStyleMaster = {
        id: 'seat-' + Date.now(),
        name: newLabel.trim(),
        description: newDesc.trim() || undefined,
        isActive: true,
      };
      commit(
        { ...draft, seatingStyles: [...draft.seatingStyles, item] },
        `Added Seating Style "${item.name}".`
      );
      resetAddFields();
      return;
    }

    const simpleItem: SimpleMasterOption = {
      id: `${group}-${Date.now()}`,
      label: newLabel.trim(),
      description: newDesc.trim() || undefined,
      ...(group === 'inclusionCategories'
        ? { ownerDepartment: newOwnerDept, defaultTaxTreatment: newTaxTreatment }
        : {}),
      ...(group === 'rateBillingTypes'
        ? { billingBehavior: newBillingBehavior, sacCode: newSacCode.trim() || '996331' }
        : {}),
      ...(group === 'secondaryPurposes'
        ? {
            defaultChargeBasis: newChargeBasis,
            operationalNote: newOperationalNote.trim() || undefined,
          }
        : {}),
      isActive: true,
    };
    commit(
      { ...draft, [group]: [...(draft[group] as SimpleMasterOption[]), simpleItem] },
      `Added "${simpleItem.label}".`
    );
    resetAddFields();
  };

  const startEditMenuCategory = (mc: MenuCategoryMaster) => {
    setEditingRowId(mc.id);
    setConfirmDeleteId(null);
    setEditForm((prev) => ({
      ...prev,
      label: mc.name,
      defaultRatePerPlate: mc.defaultRatePerPlate,
      isHallRentOnly: mc.isHallRentOnly,
    }));
  };

  const startEditSeatingStyle = (seat: SeatingStyleMaster) => {
    setEditingRowId(seat.id);
    setConfirmDeleteId(null);
    setEditForm((prev) => ({
      ...prev,
      label: seat.name,
      description: seat.description || '',
    }));
  };

  const startEditSimpleOption = (item: SimpleMasterOption) => {
    setEditingRowId(item.id);
    setConfirmDeleteId(null);
    setEditForm({
      label: item.label,
      description: item.description || '',
      defaultRatePerPlate: 2500,
      isHallRentOnly: false,
      ownerDepartment: item.ownerDepartment || OWNER_DEPARTMENTS[0],
      defaultTaxTreatment: item.defaultTaxTreatment || 'Standard GST',
      billingBehavior: item.billingBehavior || 'Per-Plate F&B + Optional Hall Rent',
      sacCode: item.sacCode || '996331',
      defaultChargeBasis: item.defaultChargeBasis || 'Hall Rent Only',
      operationalNote: item.operationalNote || '',
    });
  };

  const saveEditedRow = () => {
    if (!canEditMasters || !editingRowId || !editForm.label.trim()) return;

    if (group === 'menuCategories') {
      const nextList = draft.menuCategories.map((m) =>
        m.id === editingRowId
          ? {
              ...m,
              name: editForm.label.trim(),
              defaultRatePerPlate: Number(editForm.defaultRatePerPlate) || 0,
              isHallRentOnly: editForm.isHallRentOnly,
            }
          : m
      );
      commit({ ...draft, menuCategories: nextList }, `Updated "${editForm.label.trim()}".`);
      setEditingRowId(null);
      return;
    }

    if (group === 'seatingStyles') {
      const nextList = draft.seatingStyles.map((s) =>
        s.id === editingRowId
          ? { ...s, name: editForm.label.trim(), description: editForm.description.trim() || undefined }
          : s
      );
      commit({ ...draft, seatingStyles: nextList }, `Updated "${editForm.label.trim()}".`);
      setEditingRowId(null);
      return;
    }

    const list = draft[group] as SimpleMasterOption[];
    const nextList = list.map((item) =>
      item.id === editingRowId
        ? {
            ...item,
            label: editForm.label.trim(),
            description: editForm.description.trim() || undefined,
            ...(group === 'inclusionCategories'
              ? {
                  ownerDepartment: editForm.ownerDepartment,
                  defaultTaxTreatment: editForm.defaultTaxTreatment,
                }
              : {}),
            ...(group === 'rateBillingTypes'
              ? {
                  billingBehavior: editForm.billingBehavior,
                  sacCode: editForm.sacCode.trim() || '996331',
                }
              : {}),
            ...(group === 'secondaryPurposes'
              ? {
                  defaultChargeBasis: editForm.defaultChargeBasis,
                  operationalNote: editForm.operationalNote.trim() || undefined,
                }
              : {}),
          }
        : item
    );
    commit({ ...draft, [group]: nextList }, `Updated "${editForm.label.trim()}".`);
    setEditingRowId(null);
  };

  const toggleSimple = (id: string) => {
    if (!canEditMasters) return;
    const list = draft[group] as SimpleMasterOption[];
    const nextList = list.map((item) => (item.id === id ? { ...item, isActive: !item.isActive } : item));
    commit({ ...draft, [group]: nextList }, 'Status updated.');
  };

  const deleteSimple = (id: string) => {
    if (!canEditMasters) return;
    const list = draft[group] as SimpleMasterOption[];
    commit({ ...draft, [group]: list.filter((i) => i.id !== id) }, 'Entry removed.');
    setConfirmDeleteId(null);
  };

  const activeGroupLabel = GROUP_TABS.find((t) => t.key === group)?.label || 'Classification';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-700 text-white shadow-xs">
              <ListChecks className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                Dropdowns, Categories &amp; Operational Classifications ({activeUnitCode})
              </h2>
              <p className="text-xs text-slate-500">
                Add, edit, activate, or configure billing behavior and operational metadata for every dropdown list.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Classifications Master"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <MasterNavigationBar activeTab="classifications" onSelectTab={onSelectTab} />

        {notice && (
          <div className="px-6 py-2 bg-emerald-50 border-b border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{notice}</span>
            </div>
            <button type="button" onClick={() => setNotice(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="p-6 overflow-y-auto flex-1 space-y-5 text-xs">
          {/* Segmented Group Sub-Tabs */}
          <div className="flex flex-wrap gap-1.5 bg-slate-50 p-2 rounded-xl border border-slate-200">
            {GROUP_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setGroup(t.key);
                  setEditingRowId(null);
                  setConfirmDeleteId(null);
                  resetAddFields();
                }}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  group === t.key
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Add Entry Bar */}
          {canEditMasters && (
            <form
              onSubmit={handleAdd}
              className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <label className="block font-semibold text-slate-700 mb-1">
                    New {activeGroupLabel} Label *
                  </label>
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder={`Enter ${activeGroupLabel.toLowerCase()} name...`}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 focus:border-teal-600 focus:outline-none"
                    required
                  />
                </div>

                {group === 'menuCategories' && (
                  <>
                    <div className="sm:col-span-3">
                      <label className="block font-semibold text-slate-700 mb-1">Default Rate (₹/Pax)</label>
                      <input
                        type="number"
                        min={0}
                        value={newPlateRate}
                        onChange={(e) => setNewPlateRate(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
                      />
                    </div>
                    <label className="sm:col-span-3 flex items-center gap-2 pb-2 font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newHallOnly}
                        onChange={(e) => setNewHallOnly(e.target.checked)}
                        className="rounded accent-teal-600"
                      />
                      Hall Rent Only
                    </label>
                  </>
                )}

                {group === 'inclusionCategories' && (
                  <>
                    <div className="sm:col-span-4">
                      <label className="block font-semibold text-slate-700 mb-1">Owner Department</label>
                      <select
                        value={newOwnerDept}
                        onChange={(e) => setNewOwnerDept(e.target.value)}
                        className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-slate-800"
                      >
                        {OWNER_DEPARTMENTS.map((dept) => (
                          <option key={dept} value={dept}>{dept}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">Tax Treatment</label>
                      <select
                        value={newTaxTreatment}
                        onChange={(e) => setNewTaxTreatment(e.target.value as any)}
                        className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-slate-800"
                      >
                        {TAX_TREATMENTS.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {group === 'rateBillingTypes' && (
                  <>
                    <div className="sm:col-span-4">
                      <label className="block font-semibold text-slate-700 mb-1">Billing Behavior</label>
                      <select
                        value={newBillingBehavior}
                        onChange={(e) => setNewBillingBehavior(e.target.value as any)}
                        className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-slate-800"
                      >
                        {BILLING_BEHAVIORS.map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">SAC Code</label>
                      <input
                        type="text"
                        value={newSacCode}
                        onChange={(e) => setNewSacCode(e.target.value)}
                        placeholder="996331"
                        className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
                      />
                    </div>
                  </>
                )}

                {group === 'secondaryPurposes' && (
                  <>
                    <div className="sm:col-span-3">
                      <label className="block font-semibold text-slate-700 mb-1">Default Charge Basis</label>
                      <select
                        value={newChargeBasis}
                        onChange={(e) => setNewChargeBasis(e.target.value as 'Hall Rent Only' | 'Complimentary')}
                        className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-slate-800"
                      >
                        <option value="Hall Rent Only">Flat Hall Rental (₹)</option>
                        <option value="Complimentary">Complimentary (₹0)</option>
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block font-semibold text-slate-700 mb-1">Operational Prep Note</label>
                      <input
                        type="text"
                        value={newOperationalNote}
                        onChange={(e) => setNewOperationalNote(e.target.value)}
                        placeholder="e.g. Housekeeping vanity setup / AV power"
                        className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-slate-800"
                      />
                    </div>
                  </>
                )}

                {group !== 'menuCategories' &&
                  group !== 'inclusionCategories' &&
                  group !== 'rateBillingTypes' &&
                  group !== 'secondaryPurposes' && (
                  <div className="sm:col-span-6">
                    <label className="block font-semibold text-slate-700 mb-1">Description / Usage Note</label>
                    <input
                      type="text"
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      placeholder="Optional description shown to staff..."
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800"
                    />
                  </div>
                )}

                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    className="w-full px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Entry</span>
                  </button>
                </div>
              </div>

              {(group === 'inclusionCategories' || group === 'rateBillingTypes') && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Short Description / Guidance Note
                  </label>
                  <input
                    type="text"
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder={
                      group === 'rateBillingTypes'
                        ? 'e.g. Per-plate catering rate with complimentary hall usage subject to hall MG'
                        : 'e.g. Audio-visual PA systems, projectors, LED walls & acoustic support'
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800"
                  />
                </div>
              )}
            </form>
          )}

          {/* Structured Editable Table */}
          {group === 'menuCategories' ? (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 text-[11px] font-bold border-b border-slate-200">
                    <th className="px-4 py-2.5">Category Name</th>
                    <th className="px-4 py-2.5 text-right">Default Rate / Plate (₹)</th>
                    <th className="px-4 py-2.5 text-center">Hall Rent Only</th>
                    <th className="px-4 py-2.5 text-center w-24">Status</th>
                    {canEditMasters && <th className="px-4 py-2.5 text-right w-36">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {draft.menuCategories.map((mc) => {
                    const isEditing = editingRowId === mc.id;
                    return (
                      <tr key={mc.id} className={isEditing ? 'bg-teal-50/40' : 'hover:bg-slate-50/70'}>
                        <td className="px-4 py-2.5">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editForm.label}
                              onChange={(e) => setEditForm({ ...editForm, label: e.target.value })}
                              className="w-full px-2.5 py-1.5 bg-white border border-teal-400 rounded-md font-semibold text-slate-900"
                            />
                          ) : (
                            <span className="font-semibold text-slate-900">{mc.name}</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {isEditing ? (
                            <input
                              type="number"
                              min={0}
                              value={editForm.defaultRatePerPlate}
                              onChange={(e) =>
                                setEditForm({ ...editForm, defaultRatePerPlate: Number(e.target.value) })
                              }
                              className="w-32 ml-auto px-2.5 py-1.5 bg-white border border-teal-400 rounded-md text-right font-mono tabular-nums"
                            />
                          ) : (
                            <span className="font-bold text-teal-800">₹{mc.defaultRatePerPlate.toLocaleString('en-IN')}</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          {isEditing ? (
                            <input
                              type="checkbox"
                              checked={editForm.isHallRentOnly}
                              onChange={(e) => setEditForm({ ...editForm, isHallRentOnly: e.target.checked })}
                              className="accent-teal-600"
                            />
                          ) : (
                            <span className="text-slate-600">{mc.isHallRentOnly ? 'Yes' : 'No'}</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <button
                            type="button"
                            disabled={!canEditMasters}
                            onClick={() =>
                              commit(
                                {
                                  ...draft,
                                  menuCategories: draft.menuCategories.map((m) =>
                                    m.id === mc.id ? { ...m, isActive: !m.isActive } : m
                                  ),
                                },
                                'Category status updated.'
                              )
                            }
                            className={`text-[11px] font-bold cursor-pointer disabled:cursor-default ${
                              mc.isActive ? 'text-emerald-700 hover:underline' : 'text-slate-400 hover:underline'
                            }`}
                          >
                            {mc.isActive ? 'Active' : 'Inactive'}
                          </button>
                        </td>
                        {canEditMasters && (
                          <td className="px-4 py-2.5 text-right">
                            {isEditing ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={saveEditedRow}
                                  className="px-2.5 py-1 bg-teal-700 hover:bg-teal-800 text-white rounded-md font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingRowId(null)}
                                  className="px-2 py-1 bg-white border border-slate-300 text-slate-600 rounded-md font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => startEditMenuCategory(mc)}
                                  aria-label={`Edit ${mc.name}`}
                                  className="px-2 py-1 text-slate-600 hover:text-teal-800 hover:bg-teal-50 rounded-md font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    commit(
                                      {
                                        ...draft,
                                        menuCategories: draft.menuCategories.filter((m) => m.id !== mc.id),
                                      },
                                      'Menu category removed.'
                                    )
                                  }
                                  aria-label={`Delete ${mc.name}`}
                                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : group === 'seatingStyles' ? (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 text-[11px] font-bold border-b border-slate-200">
                    <th className="px-4 py-2.5">Seating Arrangement</th>
                    <th className="px-4 py-2.5">Description</th>
                    <th className="px-4 py-2.5 text-center w-24">Status</th>
                    {canEditMasters && <th className="px-4 py-2.5 text-right w-36">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {draft.seatingStyles.map((seat) => {
                    const isEditing = editingRowId === seat.id;
                    return (
                      <tr key={seat.id} className={isEditing ? 'bg-teal-50/40' : 'hover:bg-slate-50/70'}>
                        <td className="px-4 py-2.5">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editForm.label}
                              onChange={(e) => setEditForm({ ...editForm, label: e.target.value })}
                              className="w-full px-2.5 py-1.5 bg-white border border-teal-400 rounded-md font-semibold"
                            />
                          ) : (
                            <span className="font-semibold text-slate-900">{seat.name}</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editForm.description}
                              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                              placeholder="Layout guidance..."
                              className="w-full px-2.5 py-1.5 bg-white border border-teal-400 rounded-md"
                            />
                          ) : (
                            <span className="text-slate-600">{seat.description || '—'}</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <button
                            type="button"
                            disabled={!canEditMasters}
                            onClick={() =>
                              commit(
                                {
                                  ...draft,
                                  seatingStyles: draft.seatingStyles.map((s) =>
                                    s.id === seat.id ? { ...s, isActive: !s.isActive } : s
                                  ),
                                },
                                'Seating style status updated.'
                              )
                            }
                            className={`text-[11px] font-bold cursor-pointer disabled:cursor-default ${
                              seat.isActive ? 'text-emerald-700 hover:underline' : 'text-slate-400 hover:underline'
                            }`}
                          >
                            {seat.isActive ? 'Active' : 'Inactive'}
                          </button>
                        </td>
                        {canEditMasters && (
                          <td className="px-4 py-2.5 text-right">
                            {isEditing ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={saveEditedRow}
                                  className="px-2.5 py-1 bg-teal-700 hover:bg-teal-800 text-white rounded-md font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingRowId(null)}
                                  className="px-2 py-1 bg-white border border-slate-300 text-slate-600 rounded-md font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => startEditSeatingStyle(seat)}
                                  className="px-2 py-1 text-slate-600 hover:text-teal-800 hover:bg-teal-50 rounded-md font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    commit(
                                      {
                                        ...draft,
                                        seatingStyles: draft.seatingStyles.filter((s) => s.id !== seat.id),
                                      },
                                      'Seating style removed.'
                                    )
                                  }
                                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 text-[11px] font-bold border-b border-slate-200">
                    <th className="px-4 py-2.5">Option Label &amp; Description</th>
                    {group === 'inclusionCategories' && (
                      <>
                        <th className="px-4 py-2.5">Owner Department</th>
                        <th className="px-4 py-2.5 w-32">Tax Treatment</th>
                      </>
                    )}
                    {group === 'rateBillingTypes' && (
                      <>
                        <th className="px-4 py-2.5">Billing Behavior</th>
                        <th className="px-4 py-2.5 w-24">SAC Code</th>
                      </>
                    )}
                    {group === 'secondaryPurposes' && (
                      <>
                        <th className="px-4 py-2.5 w-40">Default Charge</th>
                        <th className="px-4 py-2.5">Operational Prep Note</th>
                      </>
                    )}
                    <th className="px-4 py-2.5 text-center w-24">Status</th>
                    {canEditMasters && <th className="px-4 py-2.5 text-right w-40">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {(draft[group] as SimpleMasterOption[]).map((item) => {
                    const isEditing = editingRowId === item.id;
                    return (
                      <tr key={item.id} className={isEditing ? 'bg-teal-50/40' : 'hover:bg-slate-50/70'}>
                        <td className="px-4 py-3 align-top">
                          {isEditing ? (
                            <div className="space-y-1.5">
                              <input
                                type="text"
                                aria-label="Edit label"
                                value={editForm.label}
                                onChange={(e) => setEditForm({ ...editForm, label: e.target.value })}
                                className="w-full px-2.5 py-1.5 bg-white border border-teal-400 rounded-md font-semibold text-slate-900"
                              />
                              <input
                                type="text"
                                aria-label="Edit description"
                                value={editForm.description}
                                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                                placeholder="Add description or operational guidance..."
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-[11px] text-slate-700"
                              />
                            </div>
                          ) : (
                            <div>
                              <div className="font-semibold text-slate-900">{item.label}</div>
                              {item.description && (
                                <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                  {item.description}
                                </div>
                              )}
                            </div>
                          )}
                        </td>

                        {group === 'inclusionCategories' && (
                          <>
                            <td className="px-4 py-3 align-top text-slate-700">
                              {isEditing ? (
                                <select
                                  value={editForm.ownerDepartment}
                                  onChange={(e) => setEditForm({ ...editForm, ownerDepartment: e.target.value })}
                                  className="w-full px-2 py-1.5 bg-white border border-teal-400 rounded-md text-xs"
                                >
                                  {OWNER_DEPARTMENTS.map((dept) => (
                                    <option key={dept} value={dept}>{dept}</option>
                                  ))}
                                </select>
                              ) : (
                                <span>{item.ownerDepartment || 'Banquet Operations'}</span>
                              )}
                            </td>
                            <td className="px-4 py-3 align-top text-slate-700">
                              {isEditing ? (
                                <select
                                  value={editForm.defaultTaxTreatment}
                                  onChange={(e) =>
                                    setEditForm({ ...editForm, defaultTaxTreatment: e.target.value as any })
                                  }
                                  className="w-full px-2 py-1.5 bg-white border border-teal-400 rounded-md text-xs"
                                >
                                  {TAX_TREATMENTS.map((t) => (
                                    <option key={t} value={t}>{t}</option>
                                  ))}
                                </select>
                              ) : (
                                <span className="font-medium">{item.defaultTaxTreatment || 'Standard GST'}</span>
                              )}
                            </td>
                          </>
                        )}

                        {group === 'rateBillingTypes' && (
                          <>
                            <td className="px-4 py-3 align-top text-slate-700">
                              {isEditing ? (
                                <select
                                  value={editForm.billingBehavior}
                                  onChange={(e) =>
                                    setEditForm({ ...editForm, billingBehavior: e.target.value as any })
                                  }
                                  className="w-full px-2 py-1.5 bg-white border border-teal-400 rounded-md text-xs"
                                >
                                  {BILLING_BEHAVIORS.map((b) => (
                                    <option key={b} value={b}>{b}</option>
                                  ))}
                                </select>
                              ) : (
                                <span>{item.billingBehavior || 'Per-Plate F&B + Optional Hall Rent'}</span>
                              )}
                            </td>
                            <td className="px-4 py-3 align-top font-mono tabular-nums text-slate-700">
                              {isEditing ? (
                                <input
                                  type="text"
                                  value={editForm.sacCode}
                                  onChange={(e) => setEditForm({ ...editForm, sacCode: e.target.value })}
                                  className="w-20 px-2 py-1.5 bg-white border border-teal-400 rounded-md font-mono text-xs"
                                />
                              ) : (
                                <span>{item.sacCode || '996331'}</span>
                              )}
                            </td>
                          </>
                        )}

                        {group === 'secondaryPurposes' && (
                          <>
                            <td className="px-4 py-3 align-top text-slate-700">
                              {isEditing ? (
                                <select
                                  value={editForm.defaultChargeBasis}
                                  onChange={(e) =>
                                    setEditForm({
                                      ...editForm,
                                      defaultChargeBasis: e.target.value as 'Hall Rent Only' | 'Complimentary',
                                    })
                                  }
                                  className="w-full px-2 py-1.5 bg-white border border-teal-400 rounded-md text-xs"
                                >
                                  <option value="Hall Rent Only">Flat Hall Rental (₹)</option>
                                  <option value="Complimentary">Complimentary (₹0)</option>
                                </select>
                              ) : (
                                <span className="font-medium text-slate-800">
                                  {item.defaultChargeBasis === 'Complimentary'
                                    ? 'Complimentary (₹0)'
                                    : 'Flat Hall Rental (₹)'}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 align-top text-slate-600">
                              {isEditing ? (
                                <input
                                  type="text"
                                  value={editForm.operationalNote}
                                  onChange={(e) => setEditForm({ ...editForm, operationalNote: e.target.value })}
                                  placeholder="Housekeeping / Engineering setup note..."
                                  className="w-full px-2 py-1.5 bg-white border border-teal-400 rounded-md text-xs"
                                />
                              ) : (
                                <span className="text-[11px] leading-snug">{item.operationalNote || '—'}</span>
                              )}
                            </td>
                          </>
                        )}

                        <td className="px-4 py-3 text-center align-top">
                          <button
                            type="button"
                            disabled={!canEditMasters}
                            onClick={() => toggleSimple(item.id)}
                            title={canEditMasters ? 'Click to toggle Active / Inactive' : undefined}
                            className={`text-[11px] font-bold cursor-pointer disabled:cursor-default ${
                              item.isActive ? 'text-emerald-700 hover:underline' : 'text-slate-400 hover:underline'
                            }`}
                          >
                            {item.isActive ? 'Active' : 'Inactive'}
                          </button>
                        </td>

                        {canEditMasters && (
                          <td className="px-4 py-3 text-right align-top">
                            {isEditing ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={saveEditedRow}
                                  className="px-2.5 py-1 bg-teal-700 hover:bg-teal-800 text-white rounded-md font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingRowId(null)}
                                  className="px-2 py-1 bg-white border border-slate-300 text-slate-600 rounded-md font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : confirmDeleteId === item.id ? (
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => deleteSimple(item.id)}
                                  className="px-2 py-1 bg-rose-600 text-white rounded text-[10px] font-bold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 bg-slate-100 text-slate-600 rounded text-[10px] font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => startEditSimpleOption(item)}
                                  aria-label={`Edit ${item.label}`}
                                  className="px-2.5 py-1 text-slate-700 hover:text-teal-800 hover:bg-teal-50 border border-slate-200 rounded-md font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit2 className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  aria-label={`Delete ${item.label}`}
                                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
          <div>
            {canEditMasters &&
              (confirmReset ? (
                <div className="flex items-center gap-2">
                  <span className="text-red-700 font-semibold">Reset all 9 dropdown lists?</span>
                  <button
                    type="button"
                    onClick={() => {
                      resetDropdownClassifications();
                      setConfirmReset(false);
                      setEditingRowId(null);
                      setNotice('Classifications restored to defaults.');
                    }}
                    className="px-2.5 py-1 bg-red-600 text-white rounded-md font-bold cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2.5 py-1 bg-slate-200 text-slate-700 rounded-md cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="px-3 py-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore Factory Lists
                </button>
              ))}
          </div>
          <div className="flex items-center gap-2">
            {canEditMasters && (
              <button
                type="button"
                onClick={() => {
                  if (editingRowId) saveEditedRow();
                  commit(draft, `All classification edits saved for unit ${activeUnitCode}.`);
                }}
                className="px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Changes
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold rounded-lg cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
