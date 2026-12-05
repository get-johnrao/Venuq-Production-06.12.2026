import React, { useState, useEffect } from 'react';
import { Receipt, Plus, Trash2, RotateCcw, CheckCircle2, X, Save } from 'lucide-react';
import { useBEMS } from '../../context/BEMSContext';
import { BillingTariffRulesMasterConfig, TaxSlabMaster } from '../../types';
import { MasterNavigationBar } from './MasterNavigationBar';

interface BillingTariffsRulesMasterModalProps {
  onClose: () => void;
  onSelectTab?: (tab: string) => void;
}

export const BillingTariffsRulesMasterModal: React.FC<BillingTariffsRulesMasterModalProps> = ({
  onClose,
  onSelectTab,
}) => {
  const {
    billingTariffRules,
    updateBillingTariffRules,
    resetBillingTariffRules,
    canEditMasters,
    activeUnitCode,
  } = useBEMS();

  const [draft, setDraft] = useState<BillingTariffRulesMasterConfig>(billingTariffRules);
  const [depositCsv, setDepositCsv] = useState(billingTariffRules.depositPresetsPercent.join(', '));
  const [newSlabLabel, setNewSlabLabel] = useState('');
  const [newSlabRate, setNewSlabRate] = useState(18.0);
  const [newSlabSac, setNewSlabSac] = useState('996331');
  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(billingTariffRules);
    setDepositCsv(billingTariffRules.depositPresetsPercent.join(', '));
  }, [billingTariffRules]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditMasters) return;

    const parsedDeposits = depositCsv
      .split(',')
      .map((v) => parseFloat(v.trim()))
      .filter((v) => !isNaN(v) && v > 0 && v <= 100);

    const hallSplit = Math.min(100, Math.max(0, Number(draft.hallRentalSplitPercent) || 0));
    const cateringSplit = Number((100 - hallSplit).toFixed(2));

    const next: BillingTariffRulesMasterConfig = {
      ...draft,
      hallRentalSplitPercent: hallSplit,
      cateringSplitPercent: cateringSplit,
      depositPresetsPercent: parsedDeposits.length > 0 ? parsedDeposits : [30, 50],
    };

    updateBillingTariffRules(next);
    setNotice(`GST slabs, splits & operational rules saved for ${activeUnitCode}.`);
  };

  const addSlab = () => {
    if (!canEditMasters || !newSlabLabel.trim()) return;
    const slab: TaxSlabMaster = {
      id: 'slab-' + Date.now(),
      label: newSlabLabel.trim(),
      ratePercent: Number(newSlabRate) || 18,
      sacCode: newSlabSac.trim() || '996331',
      isDefault: false,
      isActive: true,
    };
    setDraft({ ...draft, taxSlabs: [...draft.taxSlabs, slab] });
    setNewSlabLabel('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-sky-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-sky-100 bg-gradient-to-r from-sky-50 via-teal-50/40 to-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-700 text-white shadow-xs">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-800">
                GST, Tariff Splits & Operational Policy Rules ({activeUnitCode})
              </h2>
              <p className="text-xs text-slate-500">
                Control default GST slabs, hall vs catering revenue splits, Exp Pax buffers, deposit presets & hold windows.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <MasterNavigationBar activeTab="billingTariffs" onSelectTab={onSelectTab} />

        {notice && (
          <div className="px-6 py-2 bg-emerald-50 border-b border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>{notice}</span>
            </div>
            <button type="button" onClick={() => setNotice(null)} className="text-slate-400 hover:text-slate-700">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <form onSubmit={handleSave} className="p-6 overflow-y-auto flex-1 space-y-6 text-xs">
          {/* GST & Split Rules */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Default GST Rate (%)</label>
              <input
                type="number"
                step="0.1"
                disabled={!canEditMasters}
                value={draft.defaultTaxPercent}
                onChange={(e) => setDraft({ ...draft, defaultTaxPercent: Number(e.target.value) })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tax Slider Min (%)</label>
              <input
                type="number"
                step="0.1"
                disabled={!canEditMasters}
                value={draft.taxMinPercent}
                onChange={(e) => setDraft({ ...draft, taxMinPercent: Number(e.target.value) })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tax Slider Max (%)</label>
              <input
                type="number"
                step="0.1"
                disabled={!canEditMasters}
                value={draft.taxMaxPercent}
                onChange={(e) => setDraft({ ...draft, taxMaxPercent: Number(e.target.value) })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEditMasters}
                  checked={draft.isAllInclusiveDefault}
                  onChange={(e) => setDraft({ ...draft, isAllInclusiveDefault: e.target.checked })}
                />
                All-Inclusive Rate Default
              </label>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Hall Rental Split (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                disabled={!canEditMasters}
                value={draft.hallRentalSplitPercent}
                onChange={(e) => {
                  const h = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                  setDraft({ ...draft, hallRentalSplitPercent: h, cateringSplitPercent: 100 - h });
                }}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Catering Split (%)</label>
              <input
                type="number"
                readOnly
                value={draft.cateringSplitPercent}
                className="w-full p-2 bg-slate-100 border border-slate-200 rounded-lg font-mono tabular-nums text-slate-600"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Hall SAC Code</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={draft.defaultHallSacCode}
                onChange={(e) => setDraft({ ...draft, defaultHallSacCode: e.target.value })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Catering SAC Code</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={draft.defaultCateringSacCode}
                onChange={(e) => setDraft({ ...draft, defaultCateringSacCode: e.target.value })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono disabled:bg-slate-100"
              />
            </div>
          </div>

          {/* Operational Policy Defaults */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Exp. Pax Buffer (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                disabled={!canEditMasters}
                value={draft.expPaxBufferPercent}
                onChange={(e) => setDraft({ ...draft, expPaxBufferPercent: Number(e.target.value) })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Deposit Presets (% CSV)</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={depositCsv}
                onChange={(e) => setDepositCsv(e.target.value)}
                placeholder="30, 50"
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Default Incidental Rate (₹)</label>
              <input
                type="number"
                min={0}
                disabled={!canEditMasters}
                value={draft.defaultIncidentalRate}
                onChange={(e) => setDraft({ ...draft, defaultIncidentalRate: Number(e.target.value) })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">BEO Freeze Threshold (Hrs)</label>
              <input
                type="number"
                min={0}
                disabled={!canEditMasters}
                value={draft.beoFreezeHoursPrior}
                onChange={(e) => setDraft({ ...draft, beoFreezeHoursPrior: Number(e.target.value) })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tentative Hold Alert (Days)</label>
              <input
                type="number"
                min={1}
                disabled={!canEditMasters}
                value={draft.tentativeHoldWarningDays}
                onChange={(e) => setDraft({ ...draft, tentativeHoldWarningDays: Number(e.target.value) })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Follow-Up Cadence (Days)</label>
              <input
                type="number"
                min={1}
                disabled={!canEditMasters}
                value={draft.followUpIntervalDays}
                onChange={(e) => setDraft({ ...draft, followUpIntervalDays: Number(e.target.value) })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">WhatsApp Follow-up Signature</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={draft.whatsappFollowUpSignature}
                onChange={(e) => setDraft({ ...draft, whatsappFollowUpSignature: e.target.value })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div className="flex items-end pb-2">
              <div className="text-[11px] font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2 w-full">
                Zero-PIN Governance: Discount &amp; override authority is enforced via active session role tier.
              </div>
            </div>
          </div>

          {/* Tax Slabs Quick Presets Table */}
          <div className="space-y-2">
            <h3 className="font-bold text-slate-800 uppercase tracking-wide text-[11px]">
              Configured GST Quick Slabs
            </h3>
            {canEditMasters && (
              <div className="flex flex-wrap items-end gap-2 bg-sky-50/60 p-3 border border-sky-200 rounded-xl">
                <div className="flex-1 min-w-[180px]">
                  <label className="block font-semibold text-slate-700 mb-1">Slab Label</label>
                  <input
                    type="text"
                    value={newSlabLabel}
                    onChange={(e) => setNewSlabLabel(e.target.value)}
                    placeholder="e.g. GST 18% Banquet Hall"
                    className="w-full p-1.5 bg-white border border-sky-200 rounded-lg"
                  />
                </div>
                <div className="w-28">
                  <label className="block font-semibold text-slate-700 mb-1">Rate (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={newSlabRate}
                    onChange={(e) => setNewSlabRate(Number(e.target.value))}
                    className="w-full p-1.5 bg-white border border-sky-200 rounded-lg font-mono"
                  />
                </div>
                <div className="w-28">
                  <label className="block font-semibold text-slate-700 mb-1">SAC Code</label>
                  <input
                    type="text"
                    value={newSlabSac}
                    onChange={(e) => setNewSlabSac(e.target.value)}
                    className="w-full p-1.5 bg-white border border-sky-200 rounded-lg font-mono"
                  />
                </div>
                <button
                  type="button"
                  onClick={addSlab}
                  className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Slab
                </button>
              </div>
            )}

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200">
                    <th className="p-2.5">Label</th>
                    <th className="p-2.5 font-mono">Rate (%)</th>
                    <th className="p-2.5 font-mono">SAC</th>
                    <th className="p-2.5 text-center">Active</th>
                    {canEditMasters && <th className="p-2.5 text-right">Remove</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {draft.taxSlabs.map((slab) => (
                    <tr key={slab.id}>
                      <td className="p-2.5 font-medium text-slate-800">{slab.label}</td>
                      <td className="p-2.5 font-mono font-bold text-teal-700 tabular-nums">{slab.ratePercent}%</td>
                      <td className="p-2.5 font-mono text-slate-600">{slab.sacCode}</td>
                      <td className="p-2.5 text-center">
                        <input
                          type="checkbox"
                          disabled={!canEditMasters}
                          checked={slab.isActive}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              taxSlabs: draft.taxSlabs.map((s) =>
                                s.id === slab.id ? { ...s, isActive: e.target.checked } : s
                              ),
                            })
                          }
                        />
                      </td>
                      {canEditMasters && (
                        <td className="p-2.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({ ...draft, taxSlabs: draft.taxSlabs.filter((s) => s.id !== slab.id) })
                            }
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200">
            <div>
              {canEditMasters &&
                (confirmReset ? (
                  <div className="flex items-center gap-2">
                    <span className="text-red-700 font-semibold">Reset GST & tariff rules?</span>
                    <button
                      type="button"
                      onClick={() => {
                        resetBillingTariffRules();
                        setConfirmReset(false);
                        setNotice('Billing & GST rules restored to factory defaults.');
                      }}
                      className="px-2.5 py-1 bg-red-600 text-white rounded-md font-bold cursor-pointer"
                    >
                      Yes, Reset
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
                ))}
            </div>
            <div className="flex items-center gap-2">
              {canEditMasters && (
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Tariff & GST Rules
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
