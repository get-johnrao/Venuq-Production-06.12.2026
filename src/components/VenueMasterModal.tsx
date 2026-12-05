import React, { useState, useMemo } from 'react';
import { useBEMS } from '../context/BEMSContext';
import { VenueHall, SeatingLayoutConfig } from '../types';
import { MasterNavigationBar } from './masters/MasterNavigationBar';
import {
  Building2,
  Plus,
  Edit,
  Trash2,
  X,
  Link2,
} from 'lucide-react';

interface VenueMasterModalProps {
  onClose: () => void;
  onSelectTab?: (tab: string) => void;
}

export const VenueMasterModal: React.FC<VenueMasterModalProps> = ({ onClose, onSelectTab }) => {
  const { venues, addVenue, updateVenue, deleteVenue, canEditMasters, dropdownClassifications } = useBEMS();
  const canEdit = canEditMasters;

  const seatingStylesList = useMemo(() => {
    const active = (dropdownClassifications?.seatingStyles || []).filter(s => s.isActive).map(s => s.name);
    return active.length > 0
      ? active
      : ['Theatre', 'Cluster', 'ClassRoom', 'Casual', 'Boardroom', 'U-shaped', 'Banana Leaf Service'];
  }, [dropdownClassifications]);

  const [editingVenue, setEditingVenue] = useState<VenueHall | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ message: string; type: 'info' | 'error' | 'success' } | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [areaSqFt, setAreaSqFt] = useState<number>(2000);
  const [dimensions, setDimensions] = useState('40 ft x 50 ft');
  const [ceilingHeight, setCeilingHeight] = useState('12 ft ceiling');
  const [preFunctionArea, setPreFunctionArea] = useState('1,000 sq ft foyer');
  const [status, setStatus] = useState<'Active' | 'Inactive' | 'Maintenance'>('Active');
  const [defaultMg, setDefaultMg] = useState<number>(100);
  const [maxCapacity, setMaxCapacity] = useState<number>(250);
  const [baseRental, setBaseRental] = useState<number>(0);
  const [spaceCategory, setSpaceCategory] = useState<'Banquet Hall' | 'Breakout / Auxiliary Space' | 'Outdoor / Lawn'>('Banquet Hall');
  const [auxiliaryFlatRent, setAuxiliaryFlatRent] = useState<number>(0);
  const [allowAsAuxiliary, setAllowAsAuxiliary] = useState<boolean>(true);
  const [floor, setFloor] = useState('');
  const [description, setDescription] = useState('');
  const [amenitiesText, setAmenitiesText] = useState('');
  const [partitionMode, setPartitionMode] = useState<'standalone' | 'parent' | 'child'>('standalone');
  const [parentHallId, setParentHallId] = useState<string>('');
  const [childHallIds, setChildHallIds] = useState<string[]>([]);

  // Dynamic Seating Layout MGs & capacities keyed by seating style name
  const [layoutMap, setLayoutMap] = useState<Record<string, SeatingLayoutConfig>>({});

  const buildDefaultLayoutMap = (v?: VenueHall): Record<string, SeatingLayoutConfig> => {
    const map: Record<string, SeatingLayoutConfig> = {};
    const allStyles = Array.from(new Set([...seatingStylesList, ...Object.keys(v?.layouts || {})]));
    allStyles.forEach(styleName => {
      const existing = v?.layouts?.[styleName];
      const fallbackMg =
        styleName === 'Boardroom' || styleName === 'U-shaped'
          ? 30
          : styleName === 'ClassRoom'
          ? 60
          : styleName === 'Cluster' || styleName === 'Banana Leaf Service'
          ? 80
          : v?.defaultMg || 100;
      const mgVal = existing?.mg ?? fallbackMg;
      map[styleName] = {
        mg: mgVal,
        capacityMin: existing?.capacityMin ?? mgVal,
        capacityMax: existing?.capacityMax ?? mgVal + 40,
      };
    });
    return map;
  };

  const startEdit = (v: VenueHall) => {
    setEditingVenue(v);
    setIsCreating(false);
    setName(v.name);
    setAreaSqFt(v.areaSqFt || 2000);
    setDimensions(v.dimensions || '');
    setCeilingHeight(v.ceilingHeight || '');
    setPreFunctionArea(v.preFunctionArea || '');
    setStatus(v.status);
    setDefaultMg(v.defaultMg || 100);
    setMaxCapacity(v.maxCapacity || 250);
    setBaseRental(v.baseRental || 0);
    setSpaceCategory(v.spaceCategory || 'Banquet Hall');
    setAuxiliaryFlatRent(v.auxiliaryFlatRent || 0);
    setAllowAsAuxiliary(v.allowAsAuxiliary !== false);
    setFloor(v.floor || '');
    setDescription(v.description || '');
    setAmenitiesText((v.amenities || []).join(', '));
    const existingChildren = v.childHallIds || [];
    if (existingChildren.length > 0) {
      setPartitionMode('parent');
      setChildHallIds(existingChildren);
      setParentHallId('');
    } else if (v.parentHallId) {
      setPartitionMode('child');
      setParentHallId(v.parentHallId);
      setChildHallIds([]);
    } else {
      setPartitionMode('standalone');
      setParentHallId('');
      setChildHallIds([]);
    }
    setLayoutMap(buildDefaultLayoutMap(v));
    setNotification(null);
  };

  const startCreate = () => {
    setEditingVenue(null);
    setIsCreating(true);
    setName('');
    setAreaSqFt(2500);
    setDimensions('45 ft x 55 ft');
    setCeilingHeight('14 ft ceiling');
    setPreFunctionArea('1,000 sq ft pre-function foyer');
    setStatus('Active');
    setDefaultMg(100);
    setMaxCapacity(250);
    setBaseRental(0);
    setSpaceCategory('Banquet Hall');
    setAuxiliaryFlatRent(0);
    setAllowAsAuxiliary(true);
    setFloor('Lobby Level');
    setDescription('');
    setAmenitiesText('High-Speed WiFi, Central AC, Dimmable Chandeliers');
    setPartitionMode('standalone');
    setParentHallId('');
    setChildHallIds([]);
    setLayoutMap(buildDefaultLayoutMap());
    setNotification(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setNotification({ message: 'Hall Name is strictly mandatory.', type: 'error' });
      return;
    }

    if (partitionMode === 'parent' && childHallIds.length === 0) {
      setNotification({
        message: 'Select at least one Sub-Hall to link under this Combined Ballroom, or switch to Standalone Hall.',
        type: 'error',
      });
      return;
    }

    if (partitionMode === 'child' && !parentHallId) {
      setNotification({
        message: 'Select the Combined Parent Ballroom for this Sub-Hall, or switch to Standalone Hall.',
        type: 'error',
      });
      return;
    }

    const parsedAmenities = amenitiesText
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const payloadFields = {
      name: name.trim(),
      areaSqFt: Number(areaSqFt) || 0,
      dimensions: dimensions.trim(),
      ceilingHeight: ceilingHeight.trim(),
      preFunctionArea: preFunctionArea.trim(),
      status,
      defaultMg: Number(defaultMg) || 50,
      maxCapacity: Number(maxCapacity) || 0,
      baseRental: Number(baseRental) || 0,
      spaceCategory,
      auxiliaryFlatRent: Number(auxiliaryFlatRent) || 0,
      allowAsAuxiliary,
      floor: floor.trim(),
      description: description.trim(),
      amenities: parsedAmenities,
      parentHallId: partitionMode === 'child' ? parentHallId : undefined,
      childHallIds: partitionMode === 'parent' ? childHallIds : undefined,
      layouts: layoutMap as VenueHall['layouts'],
    };

    if (isCreating) {
      addVenue(payloadFields);
      setNotification({ message: `Venue "${name.trim()}" added to master database.`, type: 'success' });
    } else if (editingVenue) {
      updateVenue({
        ...editingVenue,
        ...payloadFields,
      });
      setNotification({ message: `Venue "${name.trim()}" master parameters updated.`, type: 'success' });
    }

    setEditingVenue(null);
    setIsCreating(false);
  };

  const handleDelete = (hallId: string) => {
    const res = deleteVenue(hallId);
    setConfirmDeleteId(null);
    setNotification({
      message: res.message,
      type: res.success ? 'info' : 'error',
    });
  };

  return (
    <div id="venue-master-modal-overlay" className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 z-50 overflow-y-auto">
      <div className="w-full max-w-5xl bg-white border border-sky-200 rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-sky-50/80 border-b border-sky-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-teal-50 border border-teal-200 rounded-xl text-teal-700">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Venues, Banquet Halls &amp; Auxiliary Spaces Master
              </h2>
              <p className="text-xs text-slate-500">
                Manage banquet halls, breakout / auxiliary spaces (bridal suites, green rooms, VIP lounges), baseline MG, and default auxiliary rental tariffs
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {canEdit && !isCreating && !editingVenue && (
              <button
                onClick={startCreate}
                className="px-3.5 py-1.5 bg-teal-600 hover:bg-teal-500 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add New Hall</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-sky-100/50 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Master Sub-Navigation */}
        <MasterNavigationBar activeTab="venues" onSelectTab={onSelectTab} />

        {/* Notification Banner */}
        {notification && (
          <div className={`px-6 py-3 border-b text-xs flex items-center justify-between shrink-0 ${
            notification.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-teal-50 border-teal-200 text-teal-800'
          }`}>
            <span>{notification.message}</span>
            <button onClick={() => setNotification(null)} className="text-slate-400 hover:text-slate-700">✕</button>
          </div>
        )}

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6 text-xs">
          {/* Edit / Create Form */}
          {(isCreating || editingVenue) && canEdit ? (
            <form onSubmit={handleSave} className="p-5 bg-sky-50/40 border border-sky-200 rounded-2xl space-y-4">
              <div className="flex justify-between items-center pb-2 border-b border-sky-200">
                <h3 className="text-sm font-bold text-teal-800 uppercase tracking-wider">
                  {isCreating ? 'Create New Venue Record' : `Edit Parameters: ${editingVenue?.name}`}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreating(false);
                    setEditingVenue(null);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Cancel Edit
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Hall Name *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="e.g. Ballroom 5 / Orchid Hall"
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 shadow-xs"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Main Hall Area (Sq Ft) *</label>
                  <input
                    type="number"
                    value={areaSqFt}
                    onChange={e => setAreaSqFt(parseInt(e.target.value, 10) || 0)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 font-mono shadow-xs"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Status *</label>
                  <select
                    value={status}
                    onChange={e => setStatus(e.target.value as 'Active' | 'Inactive' | 'Maintenance')}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 shadow-xs"
                  >
                    <option value="Active">Active</option>
                    <option value="Maintenance">Maintenance</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Dimensions</label>
                  <input
                    type="text"
                    value={dimensions}
                    onChange={e => setDimensions(e.target.value)}
                    placeholder="e.g. 91 ft x 66 ft"
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Ceiling Height</label>
                  <input
                    type="text"
                    value={ceilingHeight}
                    onChange={e => setCeilingHeight(e.target.value)}
                    placeholder="e.g. 16 ft ceiling"
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Pre-Function Area</label>
                  <input
                    type="text"
                    value={preFunctionArea}
                    onChange={e => setPreFunctionArea(e.target.value)}
                    placeholder="e.g. 2,000 sq ft foyer"
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Default Baseline MG (Pax)</label>
                  <input
                    type="number"
                    min={1}
                    value={defaultMg}
                    onChange={e => setDefaultMg(parseInt(e.target.value, 10) || 0)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 font-mono shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Max Fire-Code Capacity (Pax)</label>
                  <input
                    type="number"
                    min={1}
                    value={maxCapacity}
                    onChange={e => setMaxCapacity(parseInt(e.target.value, 10) || 0)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 font-mono shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Standalone Hall Rental (INR)</label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={baseRental}
                    onChange={e => setBaseRental(parseInt(e.target.value, 10) || 0)}
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 font-mono shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Space Category</label>
                  <select
                    value={spaceCategory}
                    onChange={e =>
                      setSpaceCategory(
                        e.target.value as 'Banquet Hall' | 'Breakout / Auxiliary Space' | 'Outdoor / Lawn'
                      )
                    }
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 shadow-xs"
                  >
                    <option value="Banquet Hall">Banquet Hall</option>
                    <option value="Breakout / Auxiliary Space">Breakout / Auxiliary Space</option>
                    <option value="Outdoor / Lawn">Outdoor / Lawn</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Default Auxiliary Flat Rent (INR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={auxiliaryFlatRent}
                    onChange={e => setAuxiliaryFlatRent(parseInt(e.target.value, 10) || 0)}
                    placeholder="Auto-fills Tab 02 Auxiliary Hall rent"
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 font-mono tabular-nums shadow-xs"
                  />
                </div>

                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-slate-700 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowAsAuxiliary}
                      onChange={e => setAllowAsAuxiliary(e.target.checked)}
                      className="rounded accent-teal-600 cursor-pointer"
                    />
                    <span>Available as Auxiliary / Breakout Space</span>
                  </label>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Floor / Wing Location</label>
                  <input
                    type="text"
                    value={floor}
                    onChange={e => setFloor(e.target.value)}
                    placeholder="e.g. Lobby Level / 2nd Floor"
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 shadow-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-slate-700 font-semibold mb-1">Amenities (comma-separated)</label>
                  <input
                    type="text"
                    value={amenitiesText}
                    onChange={e => setAmenitiesText(e.target.value)}
                    placeholder="e.g. Pillarless Span, Built-in P3 LED, Bridal Room"
                    className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 shadow-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Venue Architectural Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Optional hall highlights shown in quotation sheets..."
                  className="w-full p-2 bg-white border border-sky-200 rounded-lg text-slate-800 shadow-xs"
                />
              </div>

              {/* Divisible / Linked Partition Hall Relationship Configuration */}
              <div className="pt-3 border-t border-sky-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-teal-700" />
                      <span>Divisible Ballroom / Linked Partition Configuration</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Link divisible sub-halls to a combined grand ballroom so booking either automatically blocks the other (+30m turnaround).
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 bg-white border border-sky-200 rounded-lg">
                    {(
                      [
                        { id: 'standalone', label: 'Standalone Hall' },
                        { id: 'parent', label: 'Combined Ballroom (Parent)' },
                        { id: 'child', label: 'Divisible Sub-Hall (Child)' },
                      ] as const
                    ).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setPartitionMode(opt.id);
                          if (opt.id !== 'parent') setChildHallIds([]);
                          if (opt.id !== 'child') setParentHallId('');
                        }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          partitionMode === opt.id
                            ? 'bg-teal-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-sky-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {partitionMode === 'parent' && (
                  <div className="p-3 bg-white border border-sky-200 rounded-xl space-y-2">
                    <div className="text-[11px] font-semibold text-slate-700">
                      Select Linked Divisible Sub-Halls (booking any selected sub-hall blocks this Combined Ballroom, and vice versa):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {venues
                        .filter(v => v.id !== editingVenue?.id && !(v.childHallIds && v.childHallIds.length > 0))
                        .map(candidateHall => {
                          const checked = childHallIds.includes(candidateHall.id);
                          const currentParent = candidateHall.parentHallId
                            ? venues.find(p => p.id === candidateHall.parentHallId)
                            : undefined;
                          return (
                            <label
                              key={candidateHall.id}
                              className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-teal-50 border-teal-400 text-teal-950'
                                  : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:border-sky-300'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  setChildHallIds(prev =>
                                    prev.includes(candidateHall.id)
                                      ? prev.filter(id => id !== candidateHall.id)
                                      : [...prev, candidateHall.id]
                                  );
                                }}
                                className="mt-0.5 accent-teal-600 cursor-pointer"
                              />
                              <div className="min-w-0">
                                <div className="font-semibold truncate">{candidateHall.name}</div>
                                <div className="text-[10px] text-slate-500">
                                  {candidateHall.areaSqFt ? `${candidateHall.areaSqFt} sq ft` : 'Active Hall'}
                                  {currentParent && currentParent.id !== editingVenue?.id
                                    ? ` · Currently under ${currentParent.name}`
                                    : ''}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}

                {partitionMode === 'child' && (
                  <div className="p-3 bg-white border border-sky-200 rounded-xl space-y-1.5">
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Parent Combined Ballroom
                    </label>
                    <select
                      value={parentHallId}
                      onChange={e => setParentHallId(e.target.value)}
                      className="w-full sm:max-w-md p-2 bg-slate-50 border border-sky-200 rounded-lg text-slate-800 text-xs font-semibold cursor-pointer"
                    >
                      <option value="">Select Combined Ballroom...</option>
                      {venues
                        .filter(v => v.id !== editingVenue?.id && !v.parentHallId)
                        .map(parentOpt => (
                          <option key={parentOpt.id} value={parentOpt.id}>
                            {parentOpt.name} ({parentOpt.areaSqFt} sq ft)
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Dynamic Seating Layout Minimum Guarantees */}
              <div className="pt-3 border-t border-sky-200">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Seating Style Capacities & Minimum Guarantees (MG)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {Object.keys(layoutMap).map(styleName => {
                    const cfg = layoutMap[styleName] || { mg: 50, capacityMin: 50, capacityMax: 100 };
                    return (
                      <div key={styleName} className="p-2.5 bg-white border border-sky-200 rounded-xl space-y-1.5">
                        <div className="font-bold text-slate-800 text-[11px] truncate" title={styleName}>
                          {styleName}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <div>
                            <label className="text-[10px] text-slate-500 block">MG</label>
                            <input
                              type="number"
                              min={0}
                              value={cfg.mg}
                              onChange={e => {
                                const val = parseInt(e.target.value, 10) || 0;
                                setLayoutMap(prev => ({
                                  ...prev,
                                  [styleName]: { ...cfg, mg: val },
                                }));
                              }}
                              className="w-full p-1 bg-slate-50 border border-slate-200 rounded text-slate-800 font-mono text-center text-[11px]"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-500 block">Min</label>
                            <input
                              type="number"
                              min={0}
                              value={cfg.capacityMin}
                              onChange={e => {
                                const val = parseInt(e.target.value, 10) || 0;
                                setLayoutMap(prev => ({
                                  ...prev,
                                  [styleName]: { ...cfg, capacityMin: val },
                                }));
                              }}
                              className="w-full p-1 bg-slate-50 border border-slate-200 rounded text-slate-800 font-mono text-center text-[11px]"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-500 block">Max</label>
                            <input
                              type="number"
                              min={0}
                              value={cfg.capacityMax}
                              onChange={e => {
                                const val = parseInt(e.target.value, 10) || 0;
                                setLayoutMap(prev => ({
                                  ...prev,
                                  [styleName]: { ...cfg, capacityMax: val },
                                }));
                              }}
                              className="w-full p-1 bg-slate-50 border border-slate-200 rounded text-slate-800 font-mono text-center text-[11px]"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreating(false);
                    setEditingVenue(null);
                  }}
                  className="px-4 py-1.5 text-xs text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-1.5 bg-teal-600 hover:bg-teal-500 text-white font-bold rounded-lg text-xs shadow-xs"
                >
                  Save Venue Configuration
                </button>
              </div>
            </form>
          ) : null}

          {/* Venues Master Table */}
          <div className="bg-white border border-sky-200 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-sky-50/80 border-b border-sky-200 text-slate-600 font-bold uppercase tracking-wider">
                    <th className="p-3">Venue / Space Name</th>
                    <th className="p-3">Dimensions &amp; Ceiling</th>
                    <th className="p-3 text-right">Aux Flat Rent</th>
                    <th className="p-3 text-center">Theatre MG</th>
                    <th className="p-3 text-center">Cluster MG</th>
                    <th className="p-3 text-center">Classroom MG</th>
                    <th className="p-3 text-center">Status</th>
                    {canEdit && <th className="p-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-100">
                  {venues.map(v => {
                    const parentVenue = v.parentHallId ? venues.find(p => p.id === v.parentHallId) : undefined;
                    const linkedChildren = (v.childHallIds || [])
                      .map(cid => venues.find(c => c.id === cid)?.name)
                      .filter(Boolean);
                    const effectiveAuxRent = v.auxiliaryFlatRent || v.baseRental || 0;
                    return (
                      <tr key={v.id} className="hover:bg-sky-50/40">
                        <td className="p-3">
                          <strong className="text-slate-800 block">{v.name}</strong>
                          <div className="text-[10px] text-slate-500 flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span className="text-teal-700 font-semibold">
                              {v.spaceCategory || 'Banquet Hall'}
                            </span>
                            {v.areaSqFt ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{v.areaSqFt} sq ft</span>
                              </>
                            ) : null}
                            {v.allowAsAuxiliary === false && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-slate-400">Primary Only</span>
                              </>
                            )}
                          </div>
                          {linkedChildren.length > 0 && (
                            <div className="text-[10px] text-indigo-700 font-medium mt-0.5">
                              Combined Ballroom · Sub-Halls: {linkedChildren.join(', ')}
                            </div>
                          )}
                          {parentVenue && (
                            <div className="text-[10px] text-indigo-700 font-medium mt-0.5">
                              Divisible Sub-Hall · Part of {parentVenue.name}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-slate-700">
                          {v.dimensions || '—'}
                          <span className="block text-[10px] text-slate-500">{v.ceilingHeight}</span>
                        </td>
                        <td className="p-3 text-right font-mono tabular-nums font-semibold text-slate-800">
                          {v.allowAsAuxiliary === false
                            ? '—'
                            : effectiveAuxRent > 0
                              ? `₹${effectiveAuxRent.toLocaleString('en-IN')}`
                              : 'Manual'}
                        </td>
                        <td className="p-3 text-center font-mono tabular-nums font-bold text-slate-800">
                          {v.layouts?.Theatre?.mg || v.defaultMg || '—'}
                        </td>
                        <td className="p-3 text-center font-mono tabular-nums font-bold text-slate-800">
                          {v.layouts?.Cluster?.mg || '—'}
                        </td>
                        <td className="p-3 text-center font-mono tabular-nums font-bold text-slate-800">
                          {v.layouts?.ClassRoom?.mg || '—'}
                        </td>
                        <td className="p-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            v.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : v.status === 'Maintenance'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}>
                            {v.status}
                          </span>
                        </td>
                        {canEdit && (
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => startEdit(v)}
                                className="p-1.5 bg-sky-50 hover:bg-sky-100 text-teal-700 rounded-lg transition-colors border border-sky-200 cursor-pointer"
                                title="Edit Master Parameters"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              {confirmDeleteId === v.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(v.id)}
                                    className="px-2 py-1 bg-rose-600 text-white rounded text-[10px] font-bold hover:bg-rose-700 cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-1.5 py-1 bg-slate-100 text-slate-600 rounded text-[10px] font-semibold hover:bg-slate-200 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteId(v.id)}
                                  className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg transition-colors border border-rose-200 cursor-pointer"
                                  title="Delete Venue (With Safeguard Check)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-sky-50/80 border-t border-sky-100 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-white hover:bg-sky-100 border border-sky-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors shadow-2xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
