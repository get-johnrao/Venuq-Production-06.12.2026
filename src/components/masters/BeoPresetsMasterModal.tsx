import React, { useState, useEffect } from 'react';
import { ClipboardList, RotateCcw, CheckCircle2, X, Save } from 'lucide-react';
import { useBEMS } from '../../context/BEMSContext';
import { BeoPresetsMasterConfig } from '../../types';
import { MasterNavigationBar } from './MasterNavigationBar';

interface BeoPresetsMasterModalProps {
  onClose: () => void;
  onSelectTab?: (tab: string) => void;
}

export const BeoPresetsMasterModal: React.FC<BeoPresetsMasterModalProps> = ({ onClose, onSelectTab }) => {
  const { beoPresets, updateBeoPresets, resetBeoPresets, canEditMasters, activeUnitCode } = useBEMS();

  const [draft, setDraft] = useState<BeoPresetsMasterConfig>(beoPresets);
  const [linenCsv, setLinenCsv] = useState(beoPresets.tableClothColorOptions.join(', '));
  const [spicinessCsv, setSpicinessCsv] = useState(beoPresets.spicinessLevels.join(', '));
  const [djCsv, setDjCsv] = useState(beoPresets.djMusicOptions.join(', '));
  const [liveCsv, setLiveCsv] = useState(beoPresets.liveCounterSuggestions.join(', '));
  const [dietaryCsv, setDietaryCsv] = useState(beoPresets.dietaryTagSuggestions.join(', '));
  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(beoPresets);
    setLinenCsv(beoPresets.tableClothColorOptions.join(', '));
    setSpicinessCsv(beoPresets.spicinessLevels.join(', '));
    setDjCsv(beoPresets.djMusicOptions.join(', '));
    setLiveCsv(beoPresets.liveCounterSuggestions.join(', '));
    setDietaryCsv(beoPresets.dietaryTagSuggestions.join(', '));
  }, [beoPresets]);

  const splitCsv = (val: string) =>
    val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditMasters) return;

    const next: BeoPresetsMasterConfig = {
      ...draft,
      tableClothColorOptions: splitCsv(linenCsv),
      spicinessLevels: splitCsv(spicinessCsv),
      djMusicOptions: splitCsv(djCsv),
      liveCounterSuggestions: splitCsv(liveCsv),
      dietaryTagSuggestions: splitCsv(dietaryCsv),
    };
    updateBeoPresets(next);
    setNotice(`BEO & Function Prospectus defaults saved for unit ${activeUnitCode}.`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-sky-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-sky-100 bg-gradient-to-r from-sky-50 via-teal-50/40 to-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-700 text-white shadow-xs">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-800">
                BEO / Function Prospectus Presets Master ({activeUnitCode})
              </h2>
              <p className="text-xs text-slate-500">
                Customize default hall setup timings, linen palettes, AV counts, signatories, and quick culinary tags.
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

        <MasterNavigationBar activeTab="beoPresets" onSelectTab={onSelectTab} />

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

        <form onSubmit={handleSave} className="p-6 overflow-y-auto flex-1 space-y-5 text-xs">
          {/* Hall Setup & Environmental Defaults */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Default Hall Access Lead</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={draft.defaultHallAccessTime}
                onChange={(e) => setDraft({ ...draft, defaultHallAccessTime: e.target.value })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">AC Pre-Cool Lead</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={draft.defaultAcPreCoolTime}
                onChange={(e) => setDraft({ ...draft, defaultAcPreCoolTime: e.target.value })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Standard Stage Dimensions</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={draft.defaultStageDimensions}
                onChange={(e) => setDraft({ ...draft, defaultStageDimensions: e.target.value })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Default Table Linen Color</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={draft.defaultTableClothColor}
                onChange={(e) => setDraft({ ...draft, defaultTableClothColor: e.target.value })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
          </div>

          {/* AV & Tech Defaults */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Default Cordless Mics</label>
              <input
                type="number"
                min={0}
                disabled={!canEditMasters}
                value={draft.defaultCordlessMicsCount}
                onChange={(e) => setDraft({ ...draft, defaultCordlessMicsCount: Number(e.target.value) })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Default Collar/Lapel Mics</label>
              <input
                type="number"
                min={0}
                disabled={!canEditMasters}
                value={draft.defaultCollarMicsCount}
                onChange={(e) => setDraft({ ...draft, defaultCollarMicsCount: Number(e.target.value) })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Default Projector Screens</label>
              <input
                type="number"
                min={0}
                disabled={!canEditMasters}
                value={draft.defaultProjectorScreensCount}
                onChange={(e) => setDraft({ ...draft, defaultProjectorScreensCount: Number(e.target.value) })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
              />
            </div>
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEditMasters}
                checked={draft.defaultPodiumRequired}
                onChange={(e) => setDraft({ ...draft, defaultPodiumRequired: e.target.checked })}
              />
              Podium Required by Default
            </label>
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEditMasters}
                checked={draft.defaultRegistrationDesk}
                onChange={(e) => setDraft({ ...draft, defaultRegistrationDesk: e.target.checked })}
              />
              Registration Desk by Default
            </label>
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEditMasters}
                checked={draft.defaultLaptopAudioPatch}
                onChange={(e) => setDraft({ ...draft, defaultLaptopAudioPatch: e.target.checked })}
              />
              Laptop Audio Patch by Default
            </label>
          </div>

          {/* Preset Option Lists */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Linen Palette Options (comma-separated)</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={linenCsv}
                onChange={(e) => setLinenCsv(e.target.value)}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Spiciness Levels (comma-separated)</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={spicinessCsv}
                onChange={(e) => setSpicinessCsv(e.target.value)}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">DJ / Music Options (comma-separated)</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={djCsv}
                onChange={(e) => setDjCsv(e.target.value)}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Live Counter Presets (comma-separated)</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={liveCsv}
                onChange={(e) => setLiveCsv(e.target.value)}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Dietary Tag Suggestions (comma-separated)</label>
            <input
              type="text"
              disabled={!canEditMasters}
              value={dietaryCsv}
              onChange={(e) => setDietaryCsv(e.target.value)}
              className="w-full p-2 bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
            />
          </div>

          {/* Default Department Signatories & Footer Disclaimer */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Banquet Manager Title</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={draft.defaultBanquetManagerSign}
                onChange={(e) => setDraft({ ...draft, defaultBanquetManagerSign: e.target.value })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Executive Chef Title</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={draft.defaultExecutiveChefSign}
                onChange={(e) => setDraft({ ...draft, defaultExecutiveChefSign: e.target.value })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">F&B Beverage Title</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={draft.defaultBeverageManagerSign}
                onChange={(e) => setDraft({ ...draft, defaultBeverageManagerSign: e.target.value })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Engineering / AV Title</label>
              <input
                type="text"
                disabled={!canEditMasters}
                value={draft.defaultEngineeringAvSign}
                onChange={(e) => setDraft({ ...draft, defaultEngineeringAvSign: e.target.value })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block font-semibold text-slate-700 mb-1">BEO / Function Prospectus Footer Disclaimer</label>
              <textarea
                rows={2}
                disabled={!canEditMasters}
                value={draft.beoFooterDisclaimer}
                onChange={(e) => setDraft({ ...draft, beoFooterDisclaimer: e.target.value })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-200">
            <div>
              {canEditMasters &&
                (confirmReset ? (
                  <div className="flex items-center gap-2">
                    <span className="text-red-700 font-semibold">Reset BEO presets?</span>
                    <button
                      type="button"
                      onClick={() => {
                        resetBeoPresets();
                        setConfirmReset(false);
                        setNotice('BEO & FP presets restored to defaults.');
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
                  Save BEO Presets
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
