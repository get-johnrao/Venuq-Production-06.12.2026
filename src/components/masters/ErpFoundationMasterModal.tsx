import React, { useState, useEffect } from 'react';
import { Building, Trash2, RotateCcw, CheckCircle2, X, Save } from 'lucide-react';
import { useBEMS } from '../../context/BEMSContext';
import { ErpMastersConfig } from '../../types';
import { MasterNavigationBar } from './MasterNavigationBar';

interface ErpFoundationMasterModalProps {
  onClose: () => void;
  onSelectTab?: (tab: string) => void;
}

type ErpTab = 'finance' | 'hrm' | 'engineering' | 'housekeeping';

export const ErpFoundationMasterModal: React.FC<ErpFoundationMasterModalProps> = ({
  onClose,
  onSelectTab,
}) => {
  const { erpMasters, updateErpMasters, resetErpMasters, canEditMasters, activeUnitCode } = useBEMS();

  const [draft, setDraft] = useState<ErpMastersConfig>(erpMasters);
  const [erpTab, setErpTab] = useState<ErpTab>('finance');
  const [agingCsv, setAgingCsv] = useState(erpMasters.creditAgingBuckets.join(', '));

  // Inline creation states
  const [ccCode, setCcCode] = useState('');
  const [ccName, setCcName] = useState('');
  const [ccGl, setCcGl] = useState('4105');
  const [ccSac, setCcSac] = useState('996331');
  const [hrmDesig, setHrmDesig] = useState('');
  const [hrmDept, setHrmDept] = useState('FB_SERVICE');
  const [hrmRatio, setHrmRatio] = useState(20);
  const [hrmShift, setHrmShift] = useState(9);
  const [engTask, setEngTask] = useState('');
  const [engCat, setEngCat] = useState('Climate Control & HVAC');
  const [engLead, setEngLead] = useState(60);
  const [hkTask, setHkTask] = useState('');
  const [hkCat, setHkCat] = useState('Flower Arrangements');
  const [hkLead, setHkLead] = useState(90);

  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(erpMasters);
    setAgingCsv(erpMasters.creditAgingBuckets.join(', '));
  }, [erpMasters]);

  const handleSave = () => {
    if (!canEditMasters) return;
    const next: ErpMastersConfig = {
      ...draft,
      creditAgingBuckets: agingCsv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    updateErpMasters(next);
    setNotice(`Enterprise ERP module masters saved for unit ${activeUnitCode}.`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-sky-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-sky-100 bg-gradient-to-r from-sky-50 via-teal-50/40 to-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-700 text-white shadow-xs">
              <Building className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-800">
                Enterprise ERP Modules Reference Masters ({activeUnitCode})
              </h2>
              <p className="text-xs text-slate-500">
                Configure Finance (BRS &amp; Cost Centers), HRM, Engineering (AV &amp; Climate), and Housekeeping Checklists.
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

        <MasterNavigationBar activeTab="erpMasters" onSelectTab={onSelectTab} />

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
          {/* Sub-Tabs */}
          <div className="flex flex-wrap gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200">
            {[
              { id: 'finance', label: 'Finance (BRS & Cost Centers)' },
              { id: 'hrm', label: 'HRM (Leaves, Attendance & Payroll)' },
              { id: 'engineering', label: 'Engineering (AV & Climate)' },
              { id: 'housekeeping', label: 'Housekeeping (Flowers, Laundry & Cleaning)' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setErpTab(t.id as ErpTab)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  erpTab === t.id
                    ? 'bg-teal-700 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-sky-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {erpTab === 'finance' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <label className="block font-bold text-slate-800 mb-1">
                  Corporate Credit / AR Aging Buckets (comma-separated)
                </label>
                <input
                  type="text"
                  disabled={!canEditMasters}
                  value={agingCsv}
                  onChange={(e) => setAgingCsv(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono"
                />
              </div>

              {canEditMasters && (
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 bg-sky-50 p-3 border border-sky-200 rounded-xl items-end">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Code</label>
                    <input
                      type="text"
                      value={ccCode}
                      onChange={(e) => setCcCode(e.target.value)}
                      placeholder="CC-BQ-105"
                      className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Cost Center Name</label>
                    <input
                      type="text"
                      value={ccName}
                      onChange={(e) => setCcName(e.target.value)}
                      placeholder="e.g. Outdoor Catering & Lawn"
                      className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">GL / SAC</label>
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={ccGl}
                        onChange={(e) => setCcGl(e.target.value)}
                        className="w-1/2 p-2 bg-white border border-sky-200 rounded-lg font-mono"
                      />
                      <input
                        type="text"
                        value={ccSac}
                        onChange={(e) => setCcSac(e.target.value)}
                        className="w-1/2 p-2 bg-white border border-sky-200 rounded-lg font-mono"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!ccCode.trim() || !ccName.trim()) return;
                      setDraft({
                        ...draft,
                        financeCostCenters: [
                          ...draft.financeCostCenters,
                          {
                            id: 'cc-' + Date.now(),
                            code: ccCode.trim().toUpperCase(),
                            name: ccName.trim(),
                            glPrefix: ccGl.trim(),
                            sacCode: ccSac.trim(),
                            isActive: true,
                          },
                        ],
                      });
                      setCcCode('');
                      setCcName('');
                    }}
                    className="px-3 py-2 bg-teal-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    + Add Center
                  </button>
                </div>
              )}

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 text-[11px] font-bold uppercase border-b border-slate-200">
                      <th className="p-3 font-mono">Code</th>
                      <th className="p-3">Department / Cost Center</th>
                      <th className="p-3 font-mono">GL Prefix</th>
                      <th className="p-3 font-mono">SAC</th>
                      {canEditMasters && <th className="p-3 text-right">Remove</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {draft.financeCostCenters.map((cc) => (
                      <tr key={cc.id}>
                        <td className="p-3 font-mono font-bold text-teal-800">{cc.code}</td>
                        <td className="p-3 font-medium text-slate-800">{cc.name}</td>
                        <td className="p-3 font-mono text-slate-600">{cc.glPrefix}</td>
                        <td className="p-3 font-mono text-slate-600">{cc.sacCode}</td>
                        {canEditMasters && (
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  financeCostCenters: draft.financeCostCenters.filter((c) => c.id !== cc.id),
                                })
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
          )}

          {erpTab === 'hrm' && (
            <div className="space-y-4">
              {canEditMasters && (
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 bg-sky-50 p-3 border border-sky-200 rounded-xl items-end">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Role / Designation</label>
                    <input
                      type="text"
                      value={hrmDesig}
                      onChange={(e) => setHrmDesig(e.target.value)}
                      placeholder="e.g. Sommelier / Bartender"
                      className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Guests / Staff</label>
                    <input
                      type="number"
                      min={1}
                      value={hrmRatio}
                      onChange={(e) => setHrmRatio(Number(e.target.value))}
                      className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Shift (Hrs)</label>
                    <input
                      type="number"
                      min={1}
                      value={hrmShift}
                      onChange={(e) => setHrmShift(Number(e.target.value))}
                      className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!hrmDesig.trim()) return;
                      setDraft({
                        ...draft,
                        hrmDesignations: [
                          ...draft.hrmDesignations,
                          {
                            id: 'hrm-' + Date.now(),
                            designation: hrmDesig.trim(),
                            department: hrmDept,
                            guestsPerStaffRatio: Number(hrmRatio) || 15,
                            standardShiftHours: Number(hrmShift) || 9,
                            isActive: true,
                          },
                        ],
                      });
                      setHrmDesig('');
                    }}
                    className="px-3 py-2 bg-teal-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    + Add Role
                  </button>
                </div>
              )}

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 text-[11px] font-bold uppercase border-b border-slate-200">
                      <th className="p-3">Designation</th>
                      <th className="p-3">Department</th>
                      <th className="p-3 text-center font-mono">1 Staff per N Guests</th>
                      <th className="p-3 text-center font-mono">Shift Hours</th>
                      {canEditMasters && <th className="p-3 text-right">Remove</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {draft.hrmDesignations.map((hr) => (
                      <tr key={hr.id}>
                        <td className="p-3 font-semibold text-slate-800">{hr.designation}</td>
                        <td className="p-3 text-slate-600">{hr.department}</td>
                        <td className="p-3 text-center font-mono font-bold text-teal-800 tabular-nums">
                          1 : {hr.guestsPerStaffRatio}
                        </td>
                        <td className="p-3 text-center font-mono tabular-nums">{hr.standardShiftHours}h</td>
                        {canEditMasters && (
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  hrmDesignations: draft.hrmDesignations.filter((h) => h.id !== hr.id),
                                })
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
          )}

          {erpTab === 'engineering' && (
            <div className="space-y-4">
              {canEditMasters && (
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 bg-sky-50 p-3 border border-sky-200 rounded-xl items-end">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Checklist Task</label>
                    <input
                      type="text"
                      value={engTask}
                      onChange={(e) => setEngTask(e.target.value)}
                      placeholder="e.g. Acoustic Partition Lock Check"
                      className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">System Category</label>
                    <select
                      value={engCat}
                      onChange={(e) => setEngCat(e.target.value)}
                      className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                    >
                      <option value="Climate Control & HVAC">Climate Control &amp; HVAC</option>
                      <option value="Audio-Visual (AV)">Audio-Visual (AV)</option>
                      <option value="Stage Lighting & Power">Stage Lighting &amp; Power</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Lead (Mins Prior)</label>
                    <input
                      type="number"
                      min={15}
                      value={engLead}
                      onChange={(e) => setEngLead(Number(e.target.value))}
                      className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!engTask.trim()) return;
                      setDraft({
                        ...draft,
                        engineeringChecklistItems: [
                          ...draft.engineeringChecklistItems,
                          {
                            id: 'eng-' + Date.now(),
                            taskName: engTask.trim(),
                            category: engCat,
                            leadMinutesBeforeEvent: Number(engLead) || 60,
                            isMandatory: true,
                            isActive: true,
                          },
                        ],
                      });
                      setEngTask('');
                    }}
                    className="px-3 py-2 bg-teal-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    + Add Task
                  </button>
                </div>
              )}

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 text-[11px] font-bold uppercase border-b border-slate-200">
                      <th className="p-3">Inspection / Maintenance Task</th>
                      <th className="p-3">Category</th>
                      <th className="p-3 text-center font-mono">Lead Time</th>
                      <th className="p-3 text-center">Mandatory</th>
                      {canEditMasters && <th className="p-3 text-right">Remove</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {draft.engineeringChecklistItems.map((ci) => (
                      <tr key={ci.id}>
                        <td className="p-3 font-semibold text-slate-800">{ci.taskName}</td>
                        <td className="p-3 text-slate-600">{ci.category}</td>
                        <td className="p-3 text-center font-mono tabular-nums">{ci.leadMinutesBeforeEvent} mins</td>
                        <td className="p-3 text-center font-semibold text-teal-700">
                          {ci.isMandatory ? 'Mandatory' : 'Optional'}
                        </td>
                        {canEditMasters && (
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  engineeringChecklistItems: draft.engineeringChecklistItems.filter((c) => c.id !== ci.id),
                                })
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
          )}

          {erpTab === 'housekeeping' && (
            <div className="space-y-4">
              {canEditMasters && (
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 bg-sky-50 p-3 border border-sky-200 rounded-xl items-end">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Housekeeping Task</label>
                    <input
                      type="text"
                      value={hkTask}
                      onChange={(e) => setHkTask(e.target.value)}
                      placeholder="e.g. Floral Backdrop & Washroom Attendant Check"
                      className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Service Category</label>
                    <select
                      value={hkCat}
                      onChange={(e) => setHkCat(e.target.value)}
                      className="w-full p-2 bg-white border border-sky-200 rounded-lg"
                    >
                      <option value="Flower Arrangements">Flower Arrangements</option>
                      <option value="Linen & Laundry">Linen &amp; Laundry</option>
                      <option value="Washroom & Venue Cleaning">Washroom &amp; Venue Cleaning</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Lead (Mins Prior)</label>
                    <input
                      type="number"
                      min={15}
                      value={hkLead}
                      onChange={(e) => setHkLead(Number(e.target.value))}
                      className="w-full p-2 bg-white border border-sky-200 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!hkTask.trim()) return;
                      setDraft({
                        ...draft,
                        housekeepingChecklistItems: [
                          ...(draft.housekeepingChecklistItems || []),
                          {
                            id: 'hk-' + Date.now(),
                            taskName: hkTask.trim(),
                            category: hkCat,
                            leadMinutesBeforeEvent: Number(hkLead) || 90,
                            isMandatory: true,
                            isActive: true,
                          },
                        ],
                      });
                      setHkTask('');
                    }}
                    className="px-3 py-2 bg-teal-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    + Add Task
                  </button>
                </div>
              )}

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 text-[11px] font-bold uppercase border-b border-slate-200">
                      <th className="p-3">Housekeeping Readiness Task</th>
                      <th className="p-3">Category</th>
                      <th className="p-3 text-center font-mono">Lead Time</th>
                      <th className="p-3 text-center">Mandatory</th>
                      {canEditMasters && <th className="p-3 text-right">Remove</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {(draft.housekeepingChecklistItems || []).map((ci) => (
                      <tr key={ci.id}>
                        <td className="p-3 font-semibold text-slate-800">{ci.taskName}</td>
                        <td className="p-3 text-slate-600">{ci.category}</td>
                        <td className="p-3 text-center font-mono tabular-nums">{ci.leadMinutesBeforeEvent} mins</td>
                        <td className="p-3 text-center font-semibold text-teal-700">
                          {ci.isMandatory ? 'Mandatory' : 'Optional'}
                        </td>
                        {canEditMasters && (
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  housekeepingChecklistItems: (draft.housekeepingChecklistItems || []).filter(
                                    (c) => c.id !== ci.id
                                  ),
                                })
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
          )}
        </div>

        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
          <div>
            {canEditMasters &&
              (confirmReset ? (
                <div className="flex items-center gap-2">
                  <span className="text-red-700 font-semibold">Reset ERP module masters?</span>
                  <button
                    type="button"
                    onClick={() => {
                      resetErpMasters();
                      setConfirmReset(false);
                      setNotice('ERP Masters restored to factory defaults.');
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
                  Restore ERP Defaults
                </button>
              ))}
          </div>
          <div className="flex items-center gap-2">
            {canEditMasters && (
              <button
                type="button"
                onClick={handleSave}
                className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save ERP Masters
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
      </div>
    </div>
  );
};
