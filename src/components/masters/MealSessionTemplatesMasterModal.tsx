import React, { useState, useEffect } from 'react';
import {
  UtensilsCrossed,
  Plus,
  Trash2,
  Edit2,
  RotateCcw,
  CheckCircle2,
  X,
  ShieldAlert,
  Clock,
} from 'lucide-react';
import { useBEMS } from '../../context/BEMSContext';
import { MealSessionTemplateMaster, MenuCategory } from '../../types';
import { MasterNavigationBar } from './MasterNavigationBar';
import { MASTER_BANQUET_MENU_PRESETS } from '../../utils/banquetMenuBuilder';
import { formatINR } from '../../utils/formatters';

interface MealSessionTemplatesMasterModalProps {
  onClose: () => void;
  onSelectTab?: (tab: string) => void;
}

const MENU_CATEGORY_OPTIONS: MenuCategory[] = [
  'Veg Only',
  'Non-Veg Only',
  'Mix (Veg + Non-Veg)',
  'Custom Menu',
  'Hall Rental Only',
];

export const MealSessionTemplatesMasterModal: React.FC<MealSessionTemplatesMasterModalProps> = ({
  onClose,
  onSelectTab,
}) => {
  const {
    mealSessionTemplates,
    updateMealSessionTemplates,
    resetMealSessionTemplates,
    menuPackages,
    billingTariffRules,
    canEditMasters,
    activeUnitCode,
  } = useBEMS();

  const [draftList, setDraftList] = useState<MealSessionTemplateMaster[]>(mealSessionTemplates);
  const [editingItem, setEditingItem] = useState<MealSessionTemplateMaster | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const [name, setName] = useState('');
  const [defaultStartTime, setDefaultStartTime] = useState('10:30');
  const [defaultEndTime, setDefaultEndTime] = useState('11:30');
  const [defaultMenuCategory, setDefaultMenuCategory] = useState<MenuCategory>('Veg Only');
  const [defaultPresetId, setDefaultPresetId] = useState('');
  const [defaultBillingMode, setDefaultBillingMode] = useState<'Per Plate' | 'Flat'>('Per Plate');
  const [defaultRatePerPlate, setDefaultRatePerPlate] = useState<number>(350);
  const [defaultTaxRatePercent, setDefaultTaxRatePercent] = useState<number>(
    billingTariffRules.defaultTaxPercent || 18
  );
  const [description, setDescription] = useState('');

  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    setDraftList(mealSessionTemplates);
  }, [mealSessionTemplates]);

  const activePackages = menuPackages.filter((p) => p.status === 'Active');

  const startCreate = () => {
    if (!canEditMasters) return;
    setIsAdding(true);
    setEditingItem(null);
    setName('');
    setDefaultStartTime('16:00');
    setDefaultEndTime('17:00');
    setDefaultMenuCategory('Veg Only');
    setDefaultPresetId('preset-hi-tea');
    setDefaultBillingMode('Per Plate');
    setDefaultRatePerPlate(400);
    setDefaultTaxRatePercent(billingTariffRules.defaultTaxPercent || 18);
    setDescription('');
  };

  const startEdit = (item: MealSessionTemplateMaster) => {
    if (!canEditMasters) return;
    setEditingItem(item);
    setIsAdding(false);
    setName(item.name);
    setDefaultStartTime(item.defaultStartTime);
    setDefaultEndTime(item.defaultEndTime);
    setDefaultMenuCategory(item.defaultMenuCategory);
    setDefaultPresetId(item.defaultPresetId || '');
    setDefaultBillingMode(item.defaultBillingMode);
    setDefaultRatePerPlate(item.defaultRatePerPlate);
    setDefaultTaxRatePercent(item.defaultTaxRatePercent);
    setDescription(item.description || '');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditMasters) return;
    if (!name.trim()) {
      setNotice({ text: 'Meal session template name is required.', type: 'error' });
      return;
    }

    let nextList: MealSessionTemplateMaster[];
    if (isAdding) {
      const created: MealSessionTemplateMaster = {
        id: 'mst-' + Date.now(),
        name: name.trim(),
        defaultStartTime,
        defaultEndTime,
        defaultMenuCategory,
        defaultPresetId: defaultPresetId || undefined,
        defaultBillingMode,
        defaultRatePerPlate: Math.max(0, Number(defaultRatePerPlate) || 0),
        defaultTaxRatePercent: Math.max(0, Number(defaultTaxRatePercent) || 0),
        description: description.trim() || undefined,
        isActive: true,
        order: draftList.length + 1,
      };
      nextList = [...draftList, created];
    } else if (editingItem) {
      nextList = draftList.map((item) =>
        item.id === editingItem.id
          ? {
              ...item,
              name: name.trim(),
              defaultStartTime,
              defaultEndTime,
              defaultMenuCategory,
              defaultPresetId: defaultPresetId || undefined,
              defaultBillingMode,
              defaultRatePerPlate: Math.max(0, Number(defaultRatePerPlate) || 0),
              defaultTaxRatePercent: Math.max(0, Number(defaultTaxRatePercent) || 0),
              description: description.trim() || undefined,
            }
          : item
      );
    } else {
      return;
    }

    setDraftList(nextList);
    updateMealSessionTemplates(nextList);
    setIsAdding(false);
    setEditingItem(null);
    setNotice({
      text: `Meal session template "${name.trim()}" saved for unit ${activeUnitCode}.`,
      type: 'success',
    });
  };

  const toggleActive = (id: string) => {
    if (!canEditMasters) return;
    const nextList = draftList.map((item) =>
      item.id === id ? { ...item, isActive: !item.isActive } : item
    );
    setDraftList(nextList);
    updateMealSessionTemplates(nextList);
  };

  const handleDelete = (id: string) => {
    if (!canEditMasters) return;
    const nextList = draftList.filter((item) => item.id !== id);
    setDraftList(nextList);
    updateMealSessionTemplates(nextList);
    setConfirmDeleteId(null);
    setNotice({ text: 'Meal session template removed.', type: 'success' });
  };

  const resolvePresetLabel = (presetId?: string) => {
    if (!presetId) return 'Custom Blank Menu';
    const builtIn = MASTER_BANQUET_MENU_PRESETS.find((p) => p.id === presetId);
    if (builtIn) return builtIn.name;
    const pkg = menuPackages.find((p) => p.id === presetId);
    if (pkg) return pkg.name;
    return presetId;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-sky-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-sky-100 bg-gradient-to-r from-sky-50 via-teal-50/40 to-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-700 text-white shadow-xs">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-800">
                Meal Session Templates Master ({activeUnitCode})
              </h2>
              <p className="text-xs text-slate-500">
                Configure reusable Meal Session presets (Breakfast, Hi-Tea, Working Lunch, Gala Dinner), default menu specs, timings, and published rates.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canEditMasters && !isAdding && !editingItem && (
              <button
                type="button"
                onClick={startCreate}
                className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Meal Session
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <MasterNavigationBar activeTab="mealSessions" onSelectTab={onSelectTab} />

        {notice && (
          <div
            className={`px-6 py-2.5 text-xs font-medium flex items-center justify-between border-b ${
              notice.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {notice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-red-600" />
              )}
              <span>{notice.text}</span>
            </div>
            <button type="button" onClick={() => setNotice(null)} className="text-slate-400 hover:text-slate-700">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="p-6 overflow-y-auto flex-1 space-y-5 text-xs">
          {/* Add/Edit Form */}
          {(isAdding || editingItem) && canEditMasters && (
            <form onSubmit={handleSave} className="p-4 bg-sky-50/70 border border-sky-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-800">
                  {isAdding ? 'New Meal Session Template' : `Edit Template: ${editingItem?.name}`}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setIsAdding(false);
                    setEditingItem(null);
                  }}
                  className="text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block font-semibold text-slate-700 mb-1">Session Name *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Executive Breakfast Buffet"
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg font-medium"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Default Start Time</label>
                  <input
                    type="time"
                    value={defaultStartTime}
                    onChange={(e) => setDefaultStartTime(e.target.value)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Default End Time</label>
                  <input
                    type="time"
                    value={defaultEndTime}
                    onChange={(e) => setDefaultEndTime(e.target.value)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Billing Mode</label>
                  <select
                    value={defaultBillingMode}
                    onChange={(e) => setDefaultBillingMode(e.target.value as 'Per Plate' | 'Flat')}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                  >
                    <option value="Per Plate">Per Plate (× Pax)</option>
                    <option value="Flat">Flat Session Package</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Published Rate (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={defaultRatePerPlate}
                    onChange={(e) => setDefaultRatePerPlate(Number(e.target.value))}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Default GST (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    step={0.5}
                    value={defaultTaxRatePercent}
                    onChange={(e) => setDefaultTaxRatePercent(Number(e.target.value))}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Menu Category</label>
                  <select
                    value={defaultMenuCategory}
                    onChange={(e) => setDefaultMenuCategory(e.target.value as MenuCategory)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                  >
                    {MENU_CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Default Dish Menu Preset (Editable per Booking)
                  </label>
                  <select
                    value={defaultPresetId}
                    onChange={(e) => setDefaultPresetId(e.target.value)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                  >
                    <option value="">Blank Custom Menu (Build per Booking)</option>
                    <optgroup label="Standard Banquet Menu Presets">
                      {MASTER_BANQUET_MENU_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.name}
                        </option>
                      ))}
                    </optgroup>
                    {activePackages.length > 0 && (
                      <optgroup label="Unit Menu Packages">
                        {activePackages.map((pkg) => (
                          <option key={pkg.id} value={pkg.id}>
                            {pkg.name} ({formatINR(pkg.ratePerPlate)}/pax)
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Service Description / Notes</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Tea/coffee dispensers, assorted cookies & 2 veg hot snacks"
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  {isAdding ? 'Create Meal Session Template' : 'Save Template Changes'}
                </button>
              </div>
            </form>
          )}

          {/* Templates Table */}
          <div className="border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200">
                  <th className="p-3">Meal Session Name</th>
                  <th className="p-3">Default Window</th>
                  <th className="p-3">Default Menu / Category</th>
                  <th className="p-3 text-right">Published Rate</th>
                  <th className="p-3 text-center">GST</th>
                  <th className="p-3 text-center">Status</th>
                  {canEditMasters && <th className="p-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {draftList.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="p-3">
                      <div className="font-bold text-slate-800">{item.name}</div>
                      {item.description && (
                        <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                      )}
                    </td>
                    <td className="p-3 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {item.defaultStartTime} – {item.defaultEndTime}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-teal-800">{resolvePresetLabel(item.defaultPresetId)}</div>
                      <div className="text-[11px] text-slate-500">{item.defaultMenuCategory}</div>
                    </td>
                    <td className="p-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-bold text-slate-900">{formatINR(item.defaultRatePerPlate)}</div>
                      <div className="text-[10px] text-slate-500">{item.defaultBillingMode}</div>
                    </td>
                    <td className="p-3 text-center font-mono tabular-nums text-slate-700">
                      {item.defaultTaxRatePercent}%
                    </td>
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        disabled={!canEditMasters}
                        onClick={() => toggleActive(item.id)}
                        className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                          item.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-500'
                        } ${canEditMasters ? 'cursor-pointer hover:opacity-80' : 'cursor-not-allowed'}`}
                      >
                        {item.isActive ? 'Active' : 'Disabled'}
                      </button>
                    </td>
                    {canEditMasters && (
                      <td className="p-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg cursor-pointer"
                            title="Edit Meal Session Template"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === item.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDelete(item.id)}
                                className="px-2 py-1 bg-red-600 text-white rounded-md text-[10px] font-bold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 bg-slate-200 text-slate-700 rounded-md text-[10px] cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                              title="Remove Meal Session Template"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {draftList.length === 0 && (
                  <tr>
                    <td colSpan={canEditMasters ? 7 : 6} className="p-6 text-center text-slate-500">
                      No meal session templates configured yet. Click &ldquo;Add Meal Session&rdquo; to create your first preset.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {canEditMasters && (
            <div className="flex items-center justify-between pt-2">
              {confirmReset ? (
                <div className="flex items-center gap-2">
                  <span className="text-red-700 font-semibold">Restore default meal session templates?</span>
                  <button
                    type="button"
                    onClick={() => {
                      resetMealSessionTemplates();
                      setConfirmReset(false);
                      setNotice({ text: 'Meal session templates restored to defaults.', type: 'success' });
                    }}
                    className="px-2.5 py-1 bg-red-600 text-white rounded-md font-bold cursor-pointer"
                  >
                    Yes, Restore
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
                  Restore Defaults
                </button>
              )}
              <span className="text-[11px] text-slate-500">
                Dish options inherit live courses &amp; dishes from Menu Courses Master.
              </span>
            </div>
          )}
        </div>

        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span>
            {draftList.filter((s) => s.isActive).length} active meal session presets available in Booking Workspace
          </span>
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
  );
};
