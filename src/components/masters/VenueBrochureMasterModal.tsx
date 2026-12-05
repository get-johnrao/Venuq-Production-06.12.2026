import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Plus,
  Trash2,
  RotateCcw,
  CheckCircle2,
  X,
  Save,
  ArrowUp,
  ArrowDown,
  Image as ImageIcon,
  Link as LinkIcon,
  Upload,
  ExternalLink,
  MapPin,
  Copy,
} from 'lucide-react';
import { useBEMS } from '../../context/BEMSContext';
import {
  BrochureImageItem,
  BrochureLinkItem,
  BrochureLinkKind,
  BrochureSection,
  VenueBrochureMasterConfig,
} from '../../types';
import { MasterNavigationBar } from './MasterNavigationBar';

interface VenueBrochureMasterModalProps {
  onClose: () => void;
  onSelectTab?: (tab: string) => void;
}

const LINK_KINDS: Array<{ value: BrochureLinkKind; label: string }> = [
  { value: 'maps', label: 'Google Maps Location' },
  { value: 'tour', label: 'Virtual Tour' },
  { value: 'floorplan', label: 'Floor Plan' },
  { value: 'menu', label: 'Sample Menu' },
  { value: 'website', label: 'Website' },
  { value: 'other', label: 'Other Link' },
];

const compressImageFileToDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });

export const VenueBrochureMasterModal: React.FC<VenueBrochureMasterModalProps> = ({
  onClose,
  onSelectTab,
}) => {
  const {
    venueBrochureMaster,
    updateVenueBrochureMaster,
    resetVenueBrochureMaster,
    venues,
    canEditMasters,
    activeUnitCode,
  } = useBEMS();

  const [draft, setDraft] = useState<VenueBrochureMasterConfig>(venueBrochureMaster);
  // '__DEFAULT__' = Property Default Brochure; otherwise a specific hallId
  const [selectedScope, setSelectedScope] = useState<string>('__DEFAULT__');
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Per-section inline add inputs for image URL & action link
  const [newImageUrl, setNewImageUrl] = useState<Record<string, string>>({});
  const [newImageCaption, setNewImageCaption] = useState<Record<string, string>>({});
  const [newLinkLabel, setNewLinkLabel] = useState<Record<string, string>>({});
  const [newLinkUrl, setNewLinkUrl] = useState<Record<string, string>>({});
  const [newLinkKind, setNewLinkKind] = useState<Record<string, BrochureLinkKind>>({});

  useEffect(() => {
    setDraft(venueBrochureMaster);
  }, [venueBrochureMaster]);

  const activeSections: BrochureSection[] = useMemo(() => {
    if (selectedScope === '__DEFAULT__') {
      return draft.propertyDefaultSections || [];
    }
    return draft.hallSections?.[selectedScope] || [];
  }, [draft, selectedScope]);

  const setActiveSections = (nextSections: BrochureSection[]) => {
    const ordered = nextSections.map((s, i) => ({ ...s, order: i + 1 }));
    if (selectedScope === '__DEFAULT__') {
      setDraft((prev) => ({ ...prev, propertyDefaultSections: ordered }));
    } else {
      setDraft((prev) => ({
        ...prev,
        hallSections: {
          ...(prev.hallSections || {}),
          [selectedScope]: ordered,
        },
      }));
    }
  };

  const handleAddSection = () => {
    if (!canEditMasters) return;
    const nextSec: BrochureSection = {
      id: `bsec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      header: 'NEW SECTION',
      heading: 'Section Heading',
      bodyText: '',
      highlights: [],
      images: [],
      links: [],
      isActive: true,
      order: activeSections.length + 1,
    };
    setActiveSections([...activeSections, nextSec]);
  };

  const handleClonePropertyDefaultToHall = () => {
    if (!canEditMasters || selectedScope === '__DEFAULT__') return;
    const cloned = (draft.propertyDefaultSections || []).map((s, idx) => ({
      ...s,
      id: `bsec-${selectedScope}-${Date.now()}-${idx}`,
      images: (s.images || []).map((img) => ({ ...img, id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` })),
      links: (s.links || []).map((lnk) => ({ ...lnk, id: `lnk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` })),
    }));
    setActiveSections(cloned);
    setNotice('Cloned Property Default sections into this hall for customization.');
  };

  const handleClearHallOverride = () => {
    if (!canEditMasters || selectedScope === '__DEFAULT__') return;
    setDraft((prev) => {
      const nextHallSections = { ...(prev.hallSections || {}) };
      delete nextHallSections[selectedScope];
      return { ...prev, hallSections: nextHallSections };
    });
    setNotice('Hall reset to inherit Property Default Brochure.');
  };

  const updateSection = (secId: string, updater: (sec: BrochureSection) => BrochureSection) => {
    if (!canEditMasters) return;
    setActiveSections(activeSections.map((s) => (s.id === secId ? updater(s) : s)));
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    if (!canEditMasters) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= activeSections.length) return;
    const copy = [...activeSections];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    setActiveSections(copy);
  };

  const removeSection = (secId: string) => {
    if (!canEditMasters) return;
    setActiveSections(activeSections.filter((s) => s.id !== secId));
  };

  const handleUploadImage = async (secId: string, file: File) => {
    if (!canEditMasters) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      const caption = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ');
      const newImg: BrochureImageItem = {
        id: `bimg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        url: dataUrl,
        caption: caption || 'Venue Photo',
      };
      updateSection(secId, (s) => ({ ...s, images: [...(s.images || []), newImg] }));
      setNotice('Photo uploaded & optimized for brochure.');
    } catch {
      setNotice('Could not read the selected image file.');
    }
  };

  const handleAddImageUrl = (secId: string) => {
    const url = (newImageUrl[secId] || '').trim();
    if (!url || !canEditMasters) return;
    const caption = (newImageCaption[secId] || '').trim() || 'Venue Photo';
    const newImg: BrochureImageItem = {
      id: `bimg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      url,
      caption,
    };
    updateSection(secId, (s) => ({ ...s, images: [...(s.images || []), newImg] }));
    setNewImageUrl((prev) => ({ ...prev, [secId]: '' }));
    setNewImageCaption((prev) => ({ ...prev, [secId]: '' }));
  };

  const handleAddLink = (secId: string) => {
    const label = (newLinkLabel[secId] || '').trim();
    const url = (newLinkUrl[secId] || '').trim();
    if (!label || !url || !canEditMasters) return;
    const kind = newLinkKind[secId] || 'maps';
    const newLnk: BrochureLinkItem = {
      id: `blnk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      label,
      url,
      kind,
    };
    updateSection(secId, (s) => ({ ...s, links: [...(s.links || []), newLnk] }));
    setNewLinkLabel((prev) => ({ ...prev, [secId]: '' }));
    setNewLinkUrl((prev) => ({ ...prev, [secId]: '' }));
  };

  const handleSaveAll = () => {
    if (!canEditMasters) return;
    updateVenueBrochureMaster(draft);
    setNotice(`Venue Brochure & Showcase Kit Master saved for unit ${activeUnitCode}.`);
  };

  const selectedHallObj = venues.find((v) => v.id === selectedScope);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-700 text-white shadow-xs">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                Venue Brochure &amp; Showcase Kit Master ({activeUnitCode})
              </h2>
              <p className="text-xs text-slate-500">
                Build structured Stage 1 Digital Brochures with headers, headings, copy, clickable photo galleries, and maps/tour links.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Venue Brochure Master"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <MasterNavigationBar activeTab="venueBrochure" onSelectTab={onSelectTab} />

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

        <div className="p-6 overflow-y-auto flex-1 space-y-6 text-xs">
          {/* Scope Selector: Property Default vs Specific Hall */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <label className="font-bold text-slate-700">Brochure Scope:</label>
              <select
                value={selectedScope}
                onChange={(e) => setSelectedScope(e.target.value)}
                className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                <option value="__DEFAULT__">Property Default Brochure (All Halls Fallback)</option>
                {venues.map((v) => {
                  const hasCustom = Boolean(draft.hallSections?.[v.id]?.length);
                  return (
                    <option key={v.id} value={v.id}>
                      Hall: {v.name} {hasCustom ? '(Custom Brochure)' : '(Inherits Property Default)'}
                    </option>
                  );
                })}
              </select>
            </div>

            {canEditMasters && (
              <div className="flex items-center gap-2">
                {selectedScope !== '__DEFAULT__' && activeSections.length === 0 && (
                  <button
                    type="button"
                    onClick={handleClonePropertyDefaultToHall}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Clone Property Default to Customize</span>
                  </button>
                )}
                {selectedScope !== '__DEFAULT__' && activeSections.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearHallOverride}
                    className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-rose-50 hover:text-rose-700 text-slate-600 font-semibold rounded-lg cursor-pointer"
                  >
                    Revert to Property Default
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleAddSection}
                  className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Brochure Section</span>
                </button>
              </div>
            )}
          </div>

          {/* Sections List */}
          {selectedScope !== '__DEFAULT__' && activeSections.length === 0 ? (
            <div className="p-6 bg-slate-50 border border-slate-200 rounded-xl text-center space-y-2">
              <p className="font-bold text-slate-800">
                {selectedHallObj?.name} currently inherits the Property Default Brochure ({draft.propertyDefaultSections.length} sections).
              </p>
              <p className="text-slate-500">
                Clone the property default or add hall-specific sections to tailor photos, floor plans, and copy for this venue.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {activeSections.map((sec, idx) => (
                <div
                  key={sec.id}
                  className={`border rounded-xl p-4 space-y-4 transition-colors ${
                    sec.isActive ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-200 opacity-75'
                  }`}
                >
                  {/* Section Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div className="flex items-center gap-2 text-slate-600">
                      <span className="font-mono tabular-nums font-bold text-teal-800">
                        Section {idx + 1}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-semibold text-slate-800">{sec.heading || 'Untitled Section'}</span>
                    </div>

                    {canEditMasters && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateSection(sec.id, (s) => ({ ...s, isActive: !s.isActive }))}
                          className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                            sec.isActive ? 'text-emerald-700 hover:bg-emerald-50' : 'text-slate-400 hover:bg-slate-100'
                          }`}
                        >
                          {sec.isActive ? 'Active' : 'Hidden'}
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveSection(idx, -1)}
                          aria-label="Move section up"
                          className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === activeSections.length - 1}
                          onClick={() => moveSection(idx, 1)}
                          aria-label="Move section down"
                          className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSection(sec.id)}
                          aria-label="Delete section"
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Header, Heading & Body Text */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-4">
                      <label className="block font-semibold text-slate-600 mb-1">Section Header (Kicker)</label>
                      <input
                        type="text"
                        disabled={!canEditMasters}
                        value={sec.header}
                        onChange={(e) => updateSection(sec.id, (s) => ({ ...s, header: e.target.value }))}
                        placeholder="e.g. THE VENUE"
                        className="w-full px-3 py-1.5 bg-white disabled:bg-slate-50 border border-slate-300 rounded-lg font-semibold text-slate-800"
                      />
                    </div>
                    <div className="md:col-span-8">
                      <label className="block font-semibold text-slate-600 mb-1">Heading *</label>
                      <input
                        type="text"
                        disabled={!canEditMasters}
                        value={sec.heading}
                        onChange={(e) => updateSection(sec.id, (s) => ({ ...s, heading: e.target.value }))}
                        placeholder="e.g. Grand Showcase Ballroom — Pillarless Elegance"
                        className="w-full px-3 py-1.5 bg-white disabled:bg-slate-50 border border-slate-300 rounded-lg font-semibold text-slate-900"
                      />
                    </div>
                    <div className="md:col-span-12">
                      <label className="block font-semibold text-slate-600 mb-1">Body Text</label>
                      <textarea
                        rows={2}
                        disabled={!canEditMasters}
                        value={sec.bodyText}
                        onChange={(e) => updateSection(sec.id, (s) => ({ ...s, bodyText: e.target.value }))}
                        placeholder="Describe ambiance, capacities, culinary highlights, parking, or walkthrough perks..."
                        className="w-full px-3 py-2 bg-white disabled:bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
                      />
                    </div>
                    <div className="md:col-span-12">
                      <label className="block font-semibold text-slate-600 mb-1">
                        Bullet Highlights (one per line)
                      </label>
                      <textarea
                        rows={2}
                        disabled={!canEditMasters}
                        value={(sec.highlights || []).join('\n')}
                        onChange={(e) =>
                          updateSection(sec.id, (s) => ({
                            ...s,
                            highlights: e.target.value
                              .split('\n')
                              .map((l) => l.trim())
                              .filter(Boolean),
                          }))
                        }
                        placeholder="5,000 sq ft pillarless ballroom&#10;Dedicated pre-function registration foyer"
                        className="w-full px-3 py-1.5 bg-white disabled:bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
                      />
                    </div>
                  </div>

                  {/* Images Manager */}
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700 inline-flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5 text-teal-700" />
                        <span>Section Photos ({(sec.images || []).length})</span>
                      </span>
                      {canEditMasters && (
                        <label className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>Upload Photo</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handleUploadImage(sec.id, file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                    </div>

                    {(sec.images || []).length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {sec.images.map((img) => (
                          <div
                            key={img.id}
                            className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50 flex flex-col"
                          >
                            <img
                              src={img.url}
                              alt={img.caption || 'Banquet Hall Venue Brochure Photo'}
                              referrerPolicy="no-referrer"
                              className="w-full h-24 object-cover bg-slate-100"
                            />
                            <div className="p-1.5 flex items-center justify-between gap-1 bg-white">
                              <input
                                type="text"
                                disabled={!canEditMasters}
                                value={img.caption}
                                onChange={(e) =>
                                  updateSection(sec.id, (s) => ({
                                    ...s,
                                    images: s.images.map((i) =>
                                      i.id === img.id ? { ...i, caption: e.target.value } : i
                                    ),
                                  }))
                                }
                                className="text-[11px] text-slate-700 font-medium w-full outline-none bg-transparent truncate"
                              />
                              {canEditMasters && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSection(sec.id, (s) => ({
                                      ...s,
                                      images: s.images.filter((i) => i.id !== img.id),
                                    }))
                                  }
                                  className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {canEditMasters && (
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="url"
                          value={newImageUrl[sec.id] || ''}
                          onChange={(e) => setNewImageUrl((p) => ({ ...p, [sec.id]: e.target.value }))}
                          placeholder="Or paste image URL (https://...)"
                          className="flex-1 min-w-[200px] px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px]"
                        />
                        <input
                          type="text"
                          value={newImageCaption[sec.id] || ''}
                          onChange={(e) => setNewImageCaption((p) => ({ ...p, [sec.id]: e.target.value }))}
                          placeholder="Caption (e.g. Grand Stage View)"
                          className="w-44 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddImageUrl(sec.id)}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-semibold text-[11px] cursor-pointer"
                        >
                          Add Image URL
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Action Links Manager */}
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <span className="font-bold text-slate-700 inline-flex items-center gap-1.5">
                      <LinkIcon className="w-3.5 h-3.5 text-teal-700" />
                      <span>Clickable Links (Maps, Tour, Floor Plan, Website)</span>
                    </span>

                    {(sec.links || []).length > 0 && (
                      <div className="space-y-1.5">
                        {sec.links.map((lnk) => (
                          <div
                            key={lnk.id}
                            className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {lnk.kind === 'maps' ? (
                                <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                              ) : (
                                <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              )}
                              <span className="font-semibold text-slate-800 truncate">{lnk.label}</span>
                              <span className="text-slate-300">·</span>
                              <a
                                href={lnk.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-teal-700 hover:underline truncate max-w-[260px]"
                              >
                                {lnk.url}
                              </a>
                            </div>
                            {canEditMasters && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateSection(sec.id, (s) => ({
                                    ...s,
                                    links: s.links.filter((l) => l.id !== lnk.id),
                                  }))
                                }
                                className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {canEditMasters && (
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={newLinkKind[sec.id] || 'maps'}
                          onChange={(e) =>
                            setNewLinkKind((p) => ({ ...p, [sec.id]: e.target.value as BrochureLinkKind }))
                          }
                          className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px]"
                        >
                          {LINK_KINDS.map((k) => (
                            <option key={k.value} value={k.value}>{k.label}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={newLinkLabel[sec.id] || ''}
                          onChange={(e) => setNewLinkLabel((p) => ({ ...p, [sec.id]: e.target.value }))}
                          placeholder="Link label (e.g. Open in Google Maps)"
                          className="w-48 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px]"
                        />
                        <input
                          type="url"
                          value={newLinkUrl[sec.id] || ''}
                          onChange={(e) => setNewLinkUrl((p) => ({ ...p, [sec.id]: e.target.value }))}
                          placeholder="https://maps.google.com/..."
                          className="flex-1 min-w-[200px] px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddLink(sec.id)}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-semibold text-[11px] cursor-pointer"
                        >
                          Add Link
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Stage 1 Showcase Kit Defaults */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <h3 className="text-xs font-extrabold text-slate-900">
              Stage 1 Showcase Kit Defaults (Applied to All Enquiries)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Default Site Visit Invitation Copy
                </label>
                <textarea
                  rows={2}
                  disabled={!canEditMasters}
                  value={draft.defaultSiteVisitInvite}
                  onChange={(e) => setDraft({ ...draft, defaultSiteVisitInvite: e.target.value })}
                  className="w-full px-3 py-2 bg-white disabled:bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Default WhatsApp / Share Intro
                </label>
                <textarea
                  rows={2}
                  disabled={!canEditMasters}
                  value={draft.whatsappIntroTemplate}
                  onChange={(e) => setDraft({ ...draft, whatsappIntroTemplate: e.target.value })}
                  className="w-full px-3 py-2 bg-white disabled:bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={!canEditMasters}
                checked={draft.defaultIncludeIndicativeBallpark}
                onChange={(e) =>
                  setDraft({ ...draft, defaultIncludeIndicativeBallpark: e.target.checked })
                }
                className="rounded accent-teal-600"
              />
              <span>Enable &ldquo;Indicative Ballpark Estimate&rdquo; toggle by default on Stage 1 Venue Showcase Kits</span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
          <div>
            {canEditMasters &&
              (confirmReset ? (
                <div className="flex items-center gap-2">
                  <span className="text-rose-700 font-semibold">Reset brochure master to factory template?</span>
                  <button
                    type="button"
                    onClick={() => {
                      resetVenueBrochureMaster();
                      setConfirmReset(false);
                      setNotice('Brochure master restored to defaults.');
                    }}
                    className="px-2.5 py-1 bg-rose-600 text-white rounded-md font-bold cursor-pointer"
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
                  className="px-3 py-1.5 text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Factory Brochure</span>
                </button>
              ))}
          </div>

          <div className="flex items-center gap-2">
            {canEditMasters && (
              <button
                type="button"
                onClick={handleSaveAll}
                className="px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Brochure Master</span>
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
