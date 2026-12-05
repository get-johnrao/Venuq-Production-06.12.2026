import React, { useState, useMemo } from 'react';
import { Calendar, Plus, Edit2, Trash2, RotateCcw, CheckCircle2, X, Search } from 'lucide-react';
import { useBEMS } from '../../context/BEMSContext';
import { MuhurthamMasterDay } from '../../types';
import { MasterNavigationBar } from './MasterNavigationBar';

interface MuhurthamCalendarMasterModalProps {
  onClose: () => void;
  onSelectTab?: (tab: string) => void;
}

export const MuhurthamCalendarMasterModal: React.FC<MuhurthamCalendarMasterModalProps> = ({
  onClose,
  onSelectTab,
}) => {
  const {
    muhurthamDates,
    addMuhurthamDate,
    updateMuhurthamDate,
    deleteMuhurthamDate,
    resetMuhurthamDates,
    canEditMasters,
    activeUnitCode,
  } = useBEMS();

  const [search, setSearch] = useState('');
  const [yieldFilter, setYieldFilter] = useState('All');
  const [editing, setEditing] = useState<MuhurthamMasterDay | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [date, setDate] = useState('');
  const [tamilMonth, setTamilMonth] = useState('');
  const [nakshatra, setNakshatra] = useState('');
  const [thithi, setThithi] = useState('');
  const [auspiciousTiming, setAuspiciousTiming] = useState('06:00 AM - 07:30 AM');
  const [peakYieldLevel, setPeakYieldLevel] = useState<MuhurthamMasterDay['peakYieldLevel']>('High');
  const [recommendedMinPax, setRecommendedMinPax] = useState(250);
  const [notes, setNotes] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return muhurthamDates.filter((m) => {
      const q = search.trim().toLowerCase();
      const matchText =
        !q ||
        m.date.includes(q) ||
        m.tamilMonth.toLowerCase().includes(q) ||
        m.nakshatra.toLowerCase().includes(q) ||
        m.notes.toLowerCase().includes(q);
      const matchYield = yieldFilter === 'All' || m.peakYieldLevel === yieldFilter;
      return matchText && matchYield;
    });
  }, [muhurthamDates, search, yieldFilter]);

  const startCreate = () => {
    if (!canEditMasters) return;
    setIsCreating(true);
    setEditing(null);
    setDate(new Date().toISOString().split('T')[0]);
    setTamilMonth('Thai (தை)');
    setNakshatra('Rohini');
    setThithi('Shukla Panchami');
    setAuspiciousTiming('07:30 AM - 09:00 AM');
    setPeakYieldLevel('High');
    setRecommendedMinPax(250);
    setNotes('');
  };

  const startEdit = (m: MuhurthamMasterDay) => {
    if (!canEditMasters) return;
    setEditing(m);
    setIsCreating(false);
    setDate(m.date);
    setTamilMonth(m.tamilMonth);
    setNakshatra(m.nakshatra);
    setThithi(m.thithi);
    setAuspiciousTiming(m.auspiciousTiming);
    setPeakYieldLevel(m.peakYieldLevel);
    setRecommendedMinPax(m.recommendedMinPax);
    setNotes(m.notes);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditMasters || !date.trim() || !tamilMonth.trim()) return;

    if (isCreating) {
      addMuhurthamDate({
        date: date.trim(),
        tamilMonth: tamilMonth.trim(),
        nakshatra: nakshatra.trim() || 'Subha Nakshatra',
        thithi: thithi.trim() || 'Shukla Paksha',
        auspiciousTiming: auspiciousTiming.trim(),
        peakYieldLevel,
        recommendedMinPax: Number(recommendedMinPax) || 150,
        notes: notes.trim(),
        isActive: true,
      });
      setNotice(`Added Muhurtham date ${date}.`);
    } else if (editing) {
      updateMuhurthamDate({
        ...editing,
        date: date.trim(),
        tamilMonth: tamilMonth.trim(),
        nakshatra: nakshatra.trim(),
        thithi: thithi.trim(),
        auspiciousTiming: auspiciousTiming.trim(),
        peakYieldLevel,
        recommendedMinPax: Number(recommendedMinPax) || 150,
        notes: notes.trim(),
      });
      setNotice(`Updated Muhurtham date ${date}.`);
    }
    setIsCreating(false);
    setEditing(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-sky-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-sky-100 bg-gradient-to-r from-sky-50 via-amber-50/40 to-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-600 text-white shadow-xs">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-800">
                Muhurtham & Auspicious Peak Dates Master ({activeUnitCode})
              </h2>
              <p className="text-xs text-slate-500">
                Manage unit-level wedding & peak-demand dates highlighted across Availability Matrix, Month View, and Enquiries.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canEditMasters && !isCreating && !editing && (
              <button
                type="button"
                onClick={startCreate}
                className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Auspicious Date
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

        <MasterNavigationBar activeTab="muhurthamDates" onSelectTab={onSelectTab} />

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

        <div className="p-6 overflow-y-auto flex-1 space-y-5 text-xs">
          {(isCreating || editing) && canEditMasters && (
            <form onSubmit={handleSave} className="p-4 bg-sky-50/70 border border-sky-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-800">
                  {isCreating ? 'Add Auspicious / Peak Yield Date' : `Edit Date: ${editing?.date}`}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreating(false);
                    setEditing(null);
                  }}
                  className="text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Month / Season *</label>
                  <input
                    type="text"
                    value={tamilMonth}
                    onChange={(e) => setTamilMonth(e.target.value)}
                    placeholder="e.g. Avani (ஆவணி)"
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nakshatra</label>
                  <input
                    type="text"
                    value={nakshatra}
                    onChange={(e) => setNakshatra(e.target.value)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Thithi</label>
                  <input
                    type="text"
                    value={thithi}
                    onChange={(e) => setThithi(e.target.value)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Auspicious Timing</label>
                  <input
                    type="text"
                    value={auspiciousTiming}
                    onChange={(e) => setAuspiciousTiming(e.target.value)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Peak Yield Tier</label>
                  <select
                    value={peakYieldLevel}
                    onChange={(e) => setPeakYieldLevel(e.target.value as MuhurthamMasterDay['peakYieldLevel'])}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                  >
                    <option value="Very High (Premium)">Very High (Premium)</option>
                    <option value="High">High</option>
                    <option value="Normal">Normal</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Recommended Min Pax</label>
                  <input
                    type="number"
                    min={10}
                    value={recommendedMinPax}
                    onChange={(e) => setRecommendedMinPax(Number(e.target.value))}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Operational Notes</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  {isCreating ? 'Save Auspicious Date' : 'Update Date'}
                </button>
              </div>
            </form>
          )}

          {/* Filter Row */}
          <div className="flex flex-col sm:flex-row gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by date, Tamil month, nakshatra or notes..."
                className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <select
              value={yieldFilter}
              onChange={(e) => setYieldFilter(e.target.value)}
              className="p-1.5 bg-white border border-slate-200 rounded-lg font-medium"
            >
              <option value="All">All Yield Tiers</option>
              <option value="Very High (Premium)">Very High (Premium)</option>
              <option value="High">High</option>
              <option value="Normal">Normal</option>
            </select>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200">
                  <th className="p-3 font-mono">Date</th>
                  <th className="p-3">Month & Nakshatra</th>
                  <th className="p-3 font-mono">Timing</th>
                  <th className="p-3">Yield Tier</th>
                  <th className="p-3 text-center">Min Pax</th>
                  <th className="p-3 text-center">Active</th>
                  {canEditMasters && <th className="p-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="p-3 font-mono font-bold text-slate-900 tabular-nums">{m.date}</td>
                    <td className="p-3">
                      <div className="font-semibold text-slate-800">{m.tamilMonth}</div>
                      <div className="text-[11px] text-slate-500">
                        {m.nakshatra} • {m.thithi}
                      </div>
                    </td>
                    <td className="p-3 font-mono text-slate-700">{m.auspiciousTiming}</td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          m.peakYieldLevel === 'Very High (Premium)'
                            ? 'bg-amber-100 text-amber-900'
                            : m.peakYieldLevel === 'High'
                            ? 'bg-teal-100 text-teal-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {m.peakYieldLevel}
                      </span>
                    </td>
                    <td className="p-3 text-center font-mono tabular-nums text-slate-700">{m.recommendedMinPax}</td>
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        disabled={!canEditMasters}
                        onClick={() => updateMuhurthamDate({ ...m, isActive: !m.isActive })}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          m.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {m.isActive ? 'Active' : 'Muted'}
                      </button>
                    </td>
                    {canEditMasters && (
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(m)}
                            className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === m.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const res = deleteMuhurthamDate(m.id);
                                  setConfirmDeleteId(null);
                                  setNotice(res.message);
                                }}
                                className="px-2 py-1 bg-red-600 text-white rounded text-[10px] font-bold cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[10px] cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(m.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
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
        </div>

        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <div>
            {canEditMasters &&
              (confirmReset ? (
                <div className="flex items-center gap-2">
                  <span className="text-red-700 font-semibold">Restore Panchangam defaults?</span>
                  <button
                    type="button"
                    onClick={() => {
                      resetMuhurthamDates();
                      setConfirmReset(false);
                      setNotice('Muhurtham calendar reset to Panchangam defaults.');
                    }}
                    className="px-2.5 py-1 bg-red-600 text-white rounded-md font-bold cursor-pointer"
                  >
                    Confirm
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
                  Restore Panchangam Defaults
                </button>
              ))}
          </div>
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
