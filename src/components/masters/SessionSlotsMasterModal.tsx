import React, { useState, useEffect } from 'react';
import { Clock, Plus, Trash2, Edit2, RotateCcw, CheckCircle2, X, Save, ShieldAlert } from 'lucide-react';
import { useBEMS } from '../../context/BEMSContext';
import { SessionSlotMaster, SessionSlotsMasterConfig } from '../../types';
import { MasterNavigationBar } from './MasterNavigationBar';

interface SessionSlotsMasterModalProps {
  onClose: () => void;
  onSelectTab?: (tab: string) => void;
}

export const SessionSlotsMasterModal: React.FC<SessionSlotsMasterModalProps> = ({ onClose, onSelectTab }) => {
  const {
    sessionSlotsConfig,
    updateSessionSlotsConfig,
    resetSessionSlotsConfig,
    canEditMasters,
    activeUnitCode,
  } = useBEMS();

  const [draft, setDraft] = useState<SessionSlotsMasterConfig>(sessionSlotsConfig);
  const [editingSlot, setEditingSlot] = useState<SessionSlotMaster | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [label, setLabel] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('14:00');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    setDraft(sessionSlotsConfig);
  }, [sessionSlotsConfig]);

  const startCreate = () => {
    if (!canEditMasters) return;
    setIsAdding(true);
    setEditingSlot(null);
    setStartTime('10:00');
    setEndTime('15:00');
    setLabel('10:00-15:00');
    setDisplayName('Mid-Day Seminar Slot');
  };

  const startEdit = (slot: SessionSlotMaster) => {
    if (!canEditMasters) return;
    setEditingSlot(slot);
    setIsAdding(false);
    setStartTime(slot.startTime);
    setEndTime(slot.endTime);
    setLabel(slot.label);
    setDisplayName(slot.displayName);
  };

  const handleTimeSync = (newStart: string, newEnd: string) => {
    setStartTime(newStart);
    setEndTime(newEnd);
    setLabel(`${newStart}-${newEnd}`);
  };

  const handleSaveSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditMasters) return;
    const cleanLabel = label.trim() || `${startTime}-${endTime}`;
    if (!cleanLabel || !displayName.trim()) {
      setNotice({ text: 'Slot label and display title are required.', type: 'error' });
      return;
    }

    let updatedSlots: SessionSlotMaster[];
    if (isAdding) {
      const newSlot: SessionSlotMaster = {
        id: 'slot-' + Date.now(),
        label: cleanLabel,
        displayName: displayName.trim(),
        startTime,
        endTime,
        isActive: true,
      };
      updatedSlots = [...draft.slots, newSlot];
    } else if (editingSlot) {
      updatedSlots = draft.slots.map((s) =>
        s.id === editingSlot.id
          ? { ...s, label: cleanLabel, displayName: displayName.trim(), startTime, endTime }
          : s
      );
    } else {
      return;
    }

    const next = { ...draft, slots: updatedSlots };
    setDraft(next);
    updateSessionSlotsConfig(next);
    setIsAdding(false);
    setEditingSlot(null);
    setNotice({ text: `Session slot "${cleanLabel}" saved for unit ${activeUnitCode}.`, type: 'success' });
  };

  const toggleSlotActive = (id: string) => {
    if (!canEditMasters) return;
    const next: SessionSlotsMasterConfig = {
      ...draft,
      slots: draft.slots.map((s) => (s.id === id ? { ...s, isActive: !s.isActive } : s)),
    };
    setDraft(next);
    updateSessionSlotsConfig(next);
  };

  const handleDeleteSlot = (id: string) => {
    if (!canEditMasters) return;
    const next: SessionSlotsMasterConfig = {
      ...draft,
      slots: draft.slots.filter((s) => s.id !== id),
    };
    setDraft(next);
    updateSessionSlotsConfig(next);
    setConfirmDeleteId(null);
    setNotice({ text: 'Session slot removed.', type: 'success' });
  };

  const handleSaveRules = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditMasters) return;
    updateSessionSlotsConfig(draft);
    setNotice({ text: `Operational hours & lead-time rules saved for ${activeUnitCode}.`, type: 'success' });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-sky-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-sky-100 bg-gradient-to-r from-sky-50 via-teal-50/40 to-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-700 text-white shadow-xs">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-800">
                Session Slots & Operational Timing Master ({activeUnitCode})
              </h2>
              <p className="text-xs text-slate-500">
                Configure bookable event slots, non-operational maintenance hours, and same-day cutoffs.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canEditMasters && !isAdding && !editingSlot && (
              <button
                type="button"
                onClick={startCreate}
                className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Session Slot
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

        <MasterNavigationBar activeTab="sessionSlots" onSelectTab={onSelectTab} />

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

        <div className="p-6 overflow-y-auto flex-1 space-y-6 text-xs">
          {/* Add/Edit Slot Inline Card */}
          {(isAdding || editingSlot) && canEditMasters && (
            <form onSubmit={handleSaveSlot} className="p-4 bg-sky-50/70 border border-sky-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-800">
                  {isAdding ? 'New Session Time Slot' : `Edit Slot: ${editingSlot?.label}`}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setIsAdding(false);
                    setEditingSlot(null);
                  }}
                  className="text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Time (24h)</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => handleTimeSync(e.target.value, endTime)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">End Time (24h)</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => handleTimeSync(startTime, e.target.value)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Slot Code *</label>
                  <input
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="09:00-18:00"
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Display Name *</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Evening Gala"
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                    required
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  {isAdding ? 'Create Slot' : 'Update Slot'}
                </button>
              </div>
            </form>
          )}

          {/* Slots Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200">
                  <th className="p-3">Slot Range</th>
                  <th className="p-3">Display Title</th>
                  <th className="p-3 font-mono">Window</th>
                  <th className="p-3 text-center">Status</th>
                  {canEditMasters && <th className="p-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {draft.slots.map((slot) => (
                  <tr key={slot.id} className="hover:bg-slate-50">
                    <td className="p-3 font-mono font-bold text-teal-800">{slot.label}</td>
                    <td className="p-3 font-medium text-slate-800">{slot.displayName}</td>
                    <td className="p-3 font-mono text-slate-600 tabular-nums">
                      {slot.startTime} — {slot.endTime}
                    </td>
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        disabled={!canEditMasters}
                        onClick={() => toggleSlotActive(slot.id)}
                        className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                          slot.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-500'
                        } ${canEditMasters ? 'cursor-pointer hover:opacity-80' : 'cursor-not-allowed'}`}
                      >
                        {slot.isActive ? 'Active' : 'Disabled'}
                      </button>
                    </td>
                    {canEditMasters && (
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(slot)}
                            className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg cursor-pointer"
                            title="Edit Slot"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === slot.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteSlot(slot.id)}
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
                              onClick={() => setConfirmDeleteId(slot.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                              title="Remove Slot"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Operational Hours & Lead-Time Rules */}
          <form onSubmit={handleSaveRules} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
            <h3 className="font-bold text-slate-800 uppercase tracking-wide text-[11px]">
              Matrix Closure Hours & Same-Day Lead Policy
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Default Session Slot</label>
                <select
                  disabled={!canEditMasters}
                  value={draft.defaultSessionSlot}
                  onChange={(e) => setDraft({ ...draft, defaultSessionSlot: e.target.value })}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono disabled:bg-slate-100"
                >
                  {draft.slots.map((s) => (
                    <option key={s.id} value={s.label}>
                      {s.label} ({s.displayName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Closed Hour Start (0–23)</label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  disabled={!canEditMasters}
                  value={draft.nonOperationalStartHour}
                  onChange={(e) => setDraft({ ...draft, nonOperationalStartHour: Number(e.target.value) })}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Closed Hour End (0–23)</label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  disabled={!canEditMasters}
                  value={draft.nonOperationalEndHour}
                  onChange={(e) => setDraft({ ...draft, nonOperationalEndHour: Number(e.target.value) })}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Same-Day Lead Time (Mins)</label>
                <input
                  type="number"
                  min={0}
                  max={720}
                  disabled={!canEditMasters}
                  value={draft.sameDayLeadMinutes}
                  onChange={(e) => setDraft({ ...draft, sameDayLeadMinutes: Number(e.target.value) })}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
                />
              </div>
            </div>

            {canEditMasters && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                <div>
                  {confirmReset ? (
                    <div className="flex items-center gap-2">
                      <span className="text-red-700 font-semibold">Reset to factory slots?</span>
                      <button
                        type="button"
                        onClick={() => {
                          resetSessionSlotsConfig();
                          setConfirmReset(false);
                          setNotice({ text: 'Session slots reset to defaults.', type: 'success' });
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
                  )}
                </div>
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Timing Rules
                </button>
              </div>
            )}
          </form>
        </div>

        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span>{draft.slots.filter((s) => s.isActive).length} active slots available in bookings & matrix</span>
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
