import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Save,
  Search,
  UtensilsCrossed,
  CheckCircle2,
} from 'lucide-react';
import { useBEMS } from '../../context/BEMSContext';
import type { DietaryTag, MenuCourseCategoryMaster, MenuMasterDish } from '../../types';
import { MasterNavigationBar } from './MasterNavigationBar';

interface MenuCoursesMasterModalProps {
  onClose: () => void;
  onSelectTab?: (tab: string) => void;
}

export const MenuCoursesMasterModal: React.FC<MenuCoursesMasterModalProps> = ({
  onClose,
  onSelectTab,
}) => {
  const {
    menuCoursesMaster,
    updateMenuCoursesMaster,
    resetMenuCoursesMaster,
    canEditMasters,
    activeUnit,
  } = useBEMS();

  const [draftCourses, setDraftCourses] = useState<MenuCourseCategoryMaster[]>(() =>
    menuCoursesMaster.map(c => ({ ...c, dishes: c.dishes.map(d => ({ ...d })) }))
  );
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    () => menuCoursesMaster[0]?.id || ''
  );
  const [newCourseName, setNewCourseName] = useState('');
  const [newDishName, setNewDishName] = useState('');
  const [newDishDietary, setNewDishDietary] = useState<DietaryTag>('Veg');
  const [dishSearch, setDishSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  useEffect(() => {
    setDraftCourses(menuCoursesMaster.map(c => ({ ...c, dishes: c.dishes.map(d => ({ ...d })) })));
    setSelectedCourseId(prev =>
      menuCoursesMaster.some(c => c.id === prev) ? prev : menuCoursesMaster[0]?.id || ''
    );
    setHasUnsavedChanges(false);
  }, [menuCoursesMaster, activeUnit.code]);

  const selectedCourse = useMemo(
    () => draftCourses.find(c => c.id === selectedCourseId) || draftCourses[0] || null,
    [draftCourses, selectedCourseId]
  );

  const filteredDishes = useMemo(() => {
    if (!selectedCourse) return [];
    const q = dishSearch.trim().toLowerCase();
    if (!q) return selectedCourse.dishes;
    return selectedCourse.dishes.filter(d => d.name.toLowerCase().includes(q));
  }, [selectedCourse, dishSearch]);

  const totalActiveDishes = useMemo(
    () =>
      draftCourses.reduce(
        (acc, c) => acc + (c.isActive ? c.dishes.filter(d => d.isActive).length : 0),
        0
      ),
    [draftCourses]
  );

  const handleAddCourse = () => {
    if (!canEditMasters) return;
    const trimmed = newCourseName.trim();
    if (!trimmed) return;
    const exists = draftCourses.some(c => c.name.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      setNotice(`Course "${trimmed}" already exists in this property's master.`);
      return;
    }
    const created: MenuCourseCategoryMaster = {
      id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      order: draftCourses.length + 1,
      isActive: true,
      dishes: [],
    };
    setDraftCourses(prev => [...prev, created]);
    setSelectedCourseId(created.id);
    setNewCourseName('');
    setHasUnsavedChanges(true);
    setNotice(null);
  };

  const handleRenameCourse = (courseId: string, name: string) => {
    if (!canEditMasters) return;
    setDraftCourses(prev => prev.map(c => (c.id === courseId ? { ...c, name } : c)));
    setHasUnsavedChanges(true);
  };

  const handleToggleCourseActive = (courseId: string) => {
    if (!canEditMasters) return;
    setDraftCourses(prev =>
      prev.map(c => (c.id === courseId ? { ...c, isActive: !c.isActive } : c))
    );
    setHasUnsavedChanges(true);
  };

  const handleMoveCourse = (index: number, direction: 'up' | 'down') => {
    if (!canEditMasters) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= draftCourses.length) return;
    setDraftCourses(prev => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIdx, 0, moved);
      return copy.map((c, i) => ({ ...c, order: i + 1 }));
    });
    setHasUnsavedChanges(true);
  };

  const handleDeleteCourse = (courseId: string) => {
    if (!canEditMasters) return;
    setDraftCourses(prev => {
      const next = prev.filter(c => c.id !== courseId).map((c, i) => ({ ...c, order: i + 1 }));
      if (selectedCourseId === courseId) {
        setSelectedCourseId(next[0]?.id || '');
      }
      return next;
    });
    setHasUnsavedChanges(true);
  };

  const handleAddDish = () => {
    if (!canEditMasters || !selectedCourse) return;
    const trimmed = newDishName.trim();
    if (!trimmed) return;
    const exists = selectedCourse.dishes.some(d => d.name.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      setNotice(`"${trimmed}" is already listed under ${selectedCourse.name}.`);
      return;
    }
    const newDish: MenuMasterDish = {
      id: `dish-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      dietary: newDishDietary,
      isActive: true,
    };
    setDraftCourses(prev =>
      prev.map(c => (c.id === selectedCourse.id ? { ...c, dishes: [...c.dishes, newDish] } : c))
    );
    setNewDishName('');
    setHasUnsavedChanges(true);
    setNotice(null);
  };

  const handleUpdateDish = (dishId: string, patch: Partial<MenuMasterDish>) => {
    if (!canEditMasters || !selectedCourse) return;
    setDraftCourses(prev =>
      prev.map(c =>
        c.id === selectedCourse.id
          ? { ...c, dishes: c.dishes.map(d => (d.id === dishId ? { ...d, ...patch } : d)) }
          : c
      )
    );
    setHasUnsavedChanges(true);
  };

  const handleDeleteDish = (dishId: string) => {
    if (!canEditMasters || !selectedCourse) return;
    setDraftCourses(prev =>
      prev.map(c =>
        c.id === selectedCourse.id
          ? { ...c, dishes: c.dishes.filter(d => d.id !== dishId) }
          : c
      )
    );
    setHasUnsavedChanges(true);
  };

  const handleSave = () => {
    if (!canEditMasters) return;
    const cleaned = draftCourses
      .filter(c => c.name.trim().length > 0)
      .map((c, idx) => ({
        ...c,
        name: c.name.trim(),
        order: idx + 1,
        dishes: c.dishes
          .filter(d => d.name.trim().length > 0)
          .map(d => ({ ...d, name: d.name.trim() })),
      }));
    updateMenuCoursesMaster(cleaned);
    setHasUnsavedChanges(false);
    setNotice(`Menu Courses & Dish Library saved for ${activeUnit.name} (${activeUnit.code}).`);
  };

  const handleReset = () => {
    if (!canEditMasters) return;
    resetMenuCoursesMaster();
    setNotice(`Menu Courses & Dish Library restored to factory hospitality defaults.`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-6xl max-h-[92vh] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <UtensilsCrossed className="w-4 h-4 text-teal-700 shrink-0" />
              <h2 className="text-base font-bold text-slate-900 truncate">
                Menu Course Categories &amp; Dish Library Master
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {activeUnit.name} ({activeUnit.code}) · {draftCourses.filter(c => c.isActive).length}{' '}
              Active Courses · {totalActiveDishes} Standard Dishes (Price-Free Kitchen &amp; FP Library)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            aria-label="Close Menu Courses Master"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <MasterNavigationBar activeTab="menuCourses" onSelectTab={onSelectTab} />

        {notice && (
          <div className="px-6 py-2 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-900 font-semibold flex items-center gap-2 shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {/* Two-Pane Content Area */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Pane: Course Categories */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col min-h-0 bg-slate-50/60">
            <div className="p-4 border-b border-slate-200 space-y-2.5 shrink-0">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-800">
                  Course Categories ({draftCourses.length})
                </h3>
                <span className="text-[11px] text-slate-500">Order shown in Menu Builder</span>
              </div>

              {canEditMasters && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCourseName}
                    onChange={e => setNewCourseName(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCourse();
                      }
                    }}
                    placeholder="Add course (e.g. Chaat Counter, Midnight Snacks)"
                    className="flex-1 min-w-0 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-teal-600"
                  />
                  <button
                    type="button"
                    disabled={!newCourseName.trim()}
                    onClick={handleAddCourse}
                    className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-45 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-200/70">
              {draftCourses.map((course, idx) => {
                const isSelected = selectedCourse?.id === course.id;
                const activeCount = course.dishes.filter(d => d.isActive).length;
                return (
                  <div
                    key={course.id}
                    onClick={() => setSelectedCourseId(course.id)}
                    className={`px-4 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isSelected ? 'bg-white' : 'hover:bg-white/70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 w-4 shrink-0">
                        {idx + 1}.
                      </span>
                      <div className="min-w-0 flex-1">
                        {canEditMasters && isSelected ? (
                          <input
                            type="text"
                            value={course.name}
                            onClick={e => e.stopPropagation()}
                            onChange={e => handleRenameCourse(course.id, e.target.value)}
                            className="w-full px-1.5 py-0.5 text-xs font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-teal-600"
                          />
                        ) : (
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {course.name}
                          </div>
                        )}
                        <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                          {activeCount} dish{activeCount === 1 ? '' : 'es'} ·{' '}
                          <span className={course.isActive ? 'text-emerald-700' : 'text-slate-400'}>
                            {course.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {canEditMasters && (
                      <div
                        className="flex items-center gap-0.5 shrink-0"
                        onClick={e => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveCourse(idx, 'up')}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 rounded cursor-pointer"
                          aria-label={`Move ${course.name} up`}
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === draftCourses.length - 1}
                          onClick={() => handleMoveCourse(idx, 'down')}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 rounded cursor-pointer"
                          aria-label={`Move ${course.name} down`}
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleCourseActive(course.id)}
                          className="px-2 py-1 text-[10px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                        >
                          {course.isActive ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCourse(course.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                          aria-label={`Delete ${course.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Pane: Dish Library for Selected Course */}
          <div className="lg:col-span-7 flex flex-col min-h-0 bg-white">
            {selectedCourse ? (
              <>
                <div className="p-4 border-b border-slate-200 space-y-3 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-slate-900">
                        Dish Library — {selectedCourse.name}
                      </h3>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {selectedCourse.dishes.length} total dishes · Available for 1-click selection in Banquet Menu Builder
                      </p>
                    </div>
                    <div className="relative w-48">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={dishSearch}
                        onChange={e => setDishSearch(e.target.value)}
                        placeholder="Filter dishes..."
                        className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-teal-600"
                      />
                    </div>
                  </div>

                  {canEditMasters && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={newDishName}
                        onChange={e => setNewDishName(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddDish();
                          }
                        }}
                        placeholder={`Add standard dish to ${selectedCourse.name}...`}
                        className="flex-1 min-w-[200px] px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:bg-white focus:border-teal-600"
                      />
                      <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                        <button
                          type="button"
                          onClick={() => setNewDishDietary('Veg')}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                            newDishDietary === 'Veg'
                              ? 'bg-white text-emerald-800 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Veg
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewDishDietary('Non-Veg')}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                            newDishDietary === 'Non-Veg'
                              ? 'bg-white text-rose-800 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Non-Veg
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={!newDishName.trim()}
                        onClick={handleAddDish}
                        className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-45 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Dish</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                  {filteredDishes.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      {dishSearch
                        ? `No dishes matching "${dishSearch}" in ${selectedCourse.name}.`
                        : `No standard dishes configured yet for ${selectedCourse.name}. Add dishes above to build your property library.`}
                    </div>
                  ) : (
                    filteredDishes.map(dish => {
                      const isVeg = dish.dietary !== 'Non-Veg';
                      return (
                        <div
                          key={dish.id}
                          className="px-4 py-2 flex items-center justify-between gap-2 hover:bg-slate-50/70 transition-colors"
                        >
                          <div className="flex-1 min-w-0">
                            {canEditMasters ? (
                              <input
                                type="text"
                                value={dish.name}
                                onChange={e => handleUpdateDish(dish.id, { name: e.target.value })}
                                className="w-full px-2 py-1 text-xs font-medium text-slate-800 bg-transparent hover:bg-slate-100/70 focus:bg-white border border-transparent focus:border-teal-600 rounded focus:outline-none"
                              />
                            ) : (
                              <span className="text-xs font-medium text-slate-800">{dish.name}</span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={!canEditMasters}
                              onClick={() =>
                                handleUpdateDish(dish.id, {
                                  dietary: isVeg ? 'Non-Veg' : 'Veg',
                                })
                              }
                              className={`px-2 py-1 rounded-md border text-[10px] font-bold transition-colors whitespace-nowrap ${
                                canEditMasters ? 'cursor-pointer' : 'cursor-default'
                              } ${
                                isVeg
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-rose-50 border-rose-200 text-rose-800'
                              }`}
                            >
                              {isVeg ? 'Veg' : 'Non-Veg'}
                            </button>

                            {canEditMasters && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateDish(dish.id, { isActive: !dish.isActive })
                                  }
                                  className="px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 rounded cursor-pointer"
                                >
                                  {dish.isActive ? 'Active' : 'Hidden'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDish(dish.id)}
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                                  aria-label={`Remove ${dish.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center p-8 text-xs text-slate-500">
                Select or add a Course Category on the left to manage its Dish Library.
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            {canEditMasters && (
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to Hospitality Defaults</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Close
            </button>
            {canEditMasters && (
              <button
                type="button"
                onClick={handleSave}
                className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{hasUnsavedChanges ? 'Save Master Changes' : 'Save Master'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
