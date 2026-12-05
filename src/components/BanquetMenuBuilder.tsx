import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Lock,
  Unlock,
  UtensilsCrossed,
  BookOpen,
} from 'lucide-react';
import type {
  BanquetMenuSpecification,
  MenuCourseCategoryMaster,
  MenuPackageMaster,
} from '../types';
import { useBEMS } from '../context/BEMSContext';
import {
  MASTER_BANQUET_MENU_PRESETS,
  loadMasterMenuPreset,
  addMenuCategory,
  renameMenuCategory,
  deleteMenuCategory,
  addDishItem,
  updateDishItemName,
  toggleDishItemDietary,
  moveDishItem,
  deleteDishItem,
  countBanquetMenuDishes,
} from '../utils/banquetMenuBuilder';

interface BanquetMenuBuilderProps {
  value: BanquetMenuSpecification;
  onChange: (next: BanquetMenuSpecification) => void;
  unitPackages?: MenuPackageMaster[];
  courseMasterOverride?: MenuCourseCategoryMaster[];
  isReadOnly?: boolean;
  isPublishedLocked?: boolean;
  canAdminOverride?: boolean;
  adminOverrideActive?: boolean;
  onToggleAdminOverride?: (next: boolean) => void;
  compact?: boolean;
  embedded?: boolean;
}

const CUSTOM_COURSE_OPTION = '__CUSTOM__';

export const BanquetMenuBuilder: React.FC<BanquetMenuBuilderProps> = ({
  value,
  onChange,
  unitPackages = [],
  courseMasterOverride,
  isReadOnly = false,
  isPublishedLocked = false,
  canAdminOverride = false,
  adminOverrideActive = false,
  onToggleAdminOverride,
  compact = false,
  embedded = false,
}) => {
  const { menuCoursesMaster } = useBEMS();
  const effectiveCourseMaster = courseMasterOverride ?? menuCoursesMaster ?? [];

  const [selectedPresetId, setSelectedPresetId] = useState<string>(value.presetId || '');
  const [selectedMasterCourseId, setSelectedMasterCourseId] = useState<string>('');
  const [newCategoryDraft, setNewCategoryDraft] = useState<string>('');
  const [showAddCategoryInput, setShowAddCategoryInput] = useState<boolean>(false);

  const effectivelyLocked = isReadOnly || (isPublishedLocked && !adminOverrideActive);
  const stats = countBanquetMenuDishes(value);
  const activeUnitPackages = (unitPackages || []).filter(p => p.status === 'Active');

  const activeMasterCourses = useMemo(
    () =>
      [...effectiveCourseMaster]
        .filter(c => c.isActive)
        .sort((a, b) => a.order - b.order),
    [effectiveCourseMaster]
  );

  const existingCourseNamesLower = useMemo(
    () => new Set((value.categories || []).map(c => c.categoryName.trim().toLowerCase())),
    [value.categories]
  );

  const availableMasterCourses = useMemo(
    () => activeMasterCourses.filter(c => !existingCourseNamesLower.has(c.name.trim().toLowerCase())),
    [activeMasterCourses, existingCourseNamesLower]
  );

  const handleLoadPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    if (!presetId || effectivelyLocked) return;
    const loaded = loadMasterMenuPreset(presetId, activeUnitPackages);
    if (loaded) {
      onChange(loaded);
    }
  };

  const handleConfirmAddCategory = () => {
    if (effectivelyLocked) return;
    if (selectedMasterCourseId && selectedMasterCourseId !== CUSTOM_COURSE_OPTION) {
      const masterCourse = activeMasterCourses.find(c => c.id === selectedMasterCourseId);
      if (!masterCourse) return;
      onChange(addMenuCategory(value, masterCourse.name));
      setSelectedMasterCourseId('');
      setNewCategoryDraft('');
      setShowAddCategoryInput(false);
      return;
    }

    const customHeading = newCategoryDraft.trim();
    if (!customHeading) return;
    onChange(addMenuCategory(value, customHeading));
    setSelectedMasterCourseId('');
    setNewCategoryDraft('');
    setShowAddCategoryInput(false);
  };

  const handlePickMasterDish = (categoryId: string, courseName: string, dishId: string) => {
    if (effectivelyLocked || !dishId) return;
    const matchedCourse = activeMasterCourses.find(
      c => c.name.trim().toLowerCase() === courseName.trim().toLowerCase()
    );
    const dish = matchedCourse?.dishes.find(d => d.id === dishId);
    if (!dish) return;
    onChange(addDishItem(value, categoryId, dish.name, dish.dietary));
  };

  const isCustomCourseMode =
    selectedMasterCourseId === CUSTOM_COURSE_OPTION || availableMasterCourses.length === 0;
  const canSubmitCourse = isCustomCourseMode
    ? newCategoryDraft.trim().length > 0
    : Boolean(selectedMasterCourseId);

  return (
    <section
      aria-label="Banquet Menu Specification"
      className={
        embedded
          ? 'pt-3 border-t border-slate-200/80 space-y-3'
          : 'bg-slate-50/60 border border-slate-200/90 rounded-xl p-3.5 space-y-3'
      }
    >
      {/* Builder Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2">
        <div className="flex items-center gap-2 text-xs">
          <UtensilsCrossed className="w-3.5 h-3.5 text-teal-700 shrink-0" />
          <h4 className="font-bold text-slate-900">
            {embedded ? 'Menu Courses & Dishes' : 'Banquet Menu Specification'}
          </h4>
          {(stats.categoryCount > 0 || stats.totalDishes > 0) && (
            <>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-slate-600 font-medium tabular-nums">
                {stats.categoryCount} Course{stats.categoryCount === 1 ? '' : 's'}
                {stats.totalDishes > 0 && (
                  <>
                    {' · '}
                    {stats.totalDishes} Dish{stats.totalDishes === 1 ? '' : 'es'}
                  </>
                )}
              </span>
            </>
          )}
          {stats.totalDishes > 0 && (
            <>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-emerald-700 font-semibold tabular-nums">{stats.vegCount} Veg</span>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="text-rose-700 font-semibold tabular-nums">{stats.nonVegCount} Non-Veg</span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Optional Load Master Menu Preset Dropdown */}
          <div className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              aria-label="Load Master Menu Preset"
              value={selectedPresetId}
              disabled={effectivelyLocked}
              onChange={e => handleLoadPreset(e.target.value)}
              className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:border-teal-600 disabled:bg-slate-100 disabled:text-slate-400 cursor-pointer"
            >
              <option value="">Load Master Menu Preset...</option>
              <optgroup label="Standard Banquet Packages">
                {MASTER_BANQUET_MENU_PRESETS.map(preset => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </optgroup>
              {activeUnitPackages.length > 0 && (
                <optgroup label="Property Unit Menu Packages">
                  {activeUnitPackages.map(pkg => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.name} ({pkg.category})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          {!effectivelyLocked && (
            <button
              type="button"
              onClick={() => {
                setShowAddCategoryInput(prev => {
                  const nextOpen = !prev;
                  if (nextOpen) {
                    setSelectedMasterCourseId(
                      availableMasterCourses.length > 0 ? '' : CUSTOM_COURSE_OPTION
                    );
                    setNewCategoryDraft('');
                  }
                  return nextOpen;
                });
              }}
              className={
                embedded
                  ? 'px-2.5 py-1.5 bg-white hover:bg-teal-50 border border-slate-300 hover:border-teal-300 text-slate-800 hover:text-teal-900 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap'
                  : 'px-2.5 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap'
              }
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Menu Category</span>
            </button>
          )}
        </div>
      </div>

      {/* Published Function Prospectus Hard-Lock Banner */}
      {isPublishedLocked && (
        <div className="px-3 py-2 bg-indigo-50 border border-indigo-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-indigo-900">
            <Lock className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
            <span className="font-semibold">
              {adminOverrideActive
                ? 'Admin Override Active — Published Banquet Menu Unlocked for Revision (Revision Published on Save)'
                : 'Menu Confirmed & Locked (Published Function Prospectus) — Circulated to Culinary Production (Kitchen) and Banquet F&B Service.'}
            </span>
          </div>
          {canAdminOverride && onToggleAdminOverride && (
            <button
              type="button"
              onClick={() => onToggleAdminOverride(!adminOverrideActive)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                adminOverrideActive
                  ? 'bg-amber-600 hover:bg-amber-700 text-white'
                  : 'bg-indigo-700 hover:bg-indigo-800 text-white'
              }`}
            >
              {adminOverrideActive ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              <span>{adminOverrideActive ? 'Re-Lock Menu' : 'Admin Override'}</span>
            </button>
          )}
        </div>
      )}

      {/* Master Category Dropdown + Custom Course Entry Bar */}
      {showAddCategoryInput && !effectivelyLocked && (
        <div className="flex flex-wrap items-center gap-2 p-2.5 bg-white border border-teal-200 rounded-lg">
          {availableMasterCourses.length > 0 && (
            <select
              aria-label="Select Master Menu Category"
              value={selectedMasterCourseId}
              onChange={e => {
                setSelectedMasterCourseId(e.target.value);
                if (e.target.value !== CUSTOM_COURSE_OPTION) {
                  setNewCategoryDraft('');
                }
              }}
              className="min-w-[230px] flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-teal-600 cursor-pointer"
            >
              <option value="">Select from Menu Course Master...</option>
              {availableMasterCourses.map(course => (
                <option key={course.id} value={course.id}>
                  {course.name} ({course.dishes.filter(d => d.isActive).length} master dishes)
                </option>
              ))}
              <option value={CUSTOM_COURSE_OPTION}>+ Custom Course Category...</option>
            </select>
          )}

          {isCustomCourseMode && (
            <input
              type="text"
              aria-label="Custom menu category name"
              value={newCategoryDraft}
              onChange={e => setNewCategoryDraft(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleConfirmAddCategory();
                }
              }}
              placeholder="Enter custom course heading (e.g. Midnight Snacks, Chaat Counter)"
              className="flex-1 min-w-[220px] px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white focus:border-teal-600"
              autoFocus
            />
          )}

          <button
            type="button"
            disabled={!canSubmitCourse}
            onClick={handleConfirmAddCategory}
            className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-45 disabled:cursor-not-allowed text-white rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            {isCustomCourseMode ? 'Create Custom Course' : 'Add Course'}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAddCategoryInput(false);
              setSelectedMasterCourseId('');
              setNewCategoryDraft('');
            }}
            className="px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Course Categories List */}
      {!value.categories || value.categories.length === 0 ? (
        <div className="px-4 py-4 bg-white border border-dashed border-slate-300 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            No courses added yet. Choose a Master Menu Preset above or click{' '}
            <strong className="text-slate-700">+ Add Menu Category</strong> to pick from this property&apos;s Course Master.
          </span>
          {!effectivelyLocked && activeMasterCourses.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {activeMasterCourses.slice(0, 4).map(course => (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => onChange(addMenuCategory(value, course.name))}
                  className="px-2 py-1 bg-slate-100 hover:bg-teal-50 hover:text-teal-800 text-slate-700 rounded-md text-[11px] font-semibold transition-colors cursor-pointer"
                >
                  + {course.name}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-2'} gap-2.5`}>
          {value.categories.map(category => {
            const matchedMasterCourse = activeMasterCourses.find(
              c => c.name.trim().toLowerCase() === category.categoryName.trim().toLowerCase()
            );
            const alreadySelectedDishNames = new Set(
              category.items.map(it => it.name.trim().toLowerCase())
            );
            const availableMasterDishes = (matchedMasterCourse?.dishes || []).filter(
              d => d.isActive && !alreadySelectedDishNames.has(d.name.trim().toLowerCase())
            );

            return (
              <div
                key={category.id}
                className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2"
              >
                {/* Course Heading Row */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
                  <input
                    type="text"
                    aria-label={`Course category ${category.categoryName}`}
                    value={category.categoryName}
                    disabled={effectivelyLocked}
                    onChange={e => onChange(renameMenuCategory(value, category.id, e.target.value))}
                    className="flex-1 min-w-0 bg-transparent text-xs font-bold text-slate-900 focus:outline-none focus:bg-slate-50 rounded px-1 py-0.5 disabled:text-slate-800"
                    placeholder="Course Heading"
                  />
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                    {category.items.length} item{category.items.length === 1 ? '' : 's'}
                  </span>
                  {!effectivelyLocked && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onChange(addDishItem(value, category.id, '', 'Veg'))}
                        className="px-2 py-1 bg-slate-100 hover:bg-teal-50 text-teal-800 rounded text-[11px] font-bold flex items-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Custom Dish</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete category ${category.categoryName}`}
                        onClick={() => onChange(deleteMenuCategory(value, category.id))}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Master Dish Library 1-Click Picker for This Course */}
                {!effectivelyLocked && availableMasterDishes.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label={`Pick master dish for ${category.categoryName}`}
                      value=""
                      onChange={e =>
                        handlePickMasterDish(category.id, category.categoryName, e.target.value)
                      }
                      className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded-md text-[11px] font-medium text-slate-700 focus:outline-none focus:border-teal-600 cursor-pointer"
                    >
                      <option value="">
                        + Pick from {matchedMasterCourse?.name} Master Library ({availableMasterDishes.length} available)...
                      </option>
                      {availableMasterDishes.map(dish => (
                        <option key={dish.id} value={dish.id}>
                          {dish.name} [{dish.dietary}]
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Dish Items Rows (Zero dish prices displayed anywhere) */}
                {category.items.length === 0 ? (
                  <div className="text-[11px] text-slate-400 italic py-1 px-1">
                    No dishes in this course yet. Pick from the Master Library above or click + Custom Dish.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {category.items.map((item, idx) => {
                      const isVeg = item.dietary !== 'Non-Veg';
                      return (
                        <div key={item.id} className="flex items-center gap-1.5">
                          {/* Reorder Controls */}
                          {!effectivelyLocked && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                aria-label={`Move ${item.name || 'dish'} up`}
                                disabled={idx === 0}
                                onClick={() => onChange(moveDishItem(value, category.id, item.id, 'up'))}
                                className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 rounded cursor-pointer disabled:cursor-default"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Move ${item.name || 'dish'} down`}
                                disabled={idx === category.items.length - 1}
                                onClick={() => onChange(moveDishItem(value, category.id, item.id, 'down'))}
                                className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 rounded cursor-pointer disabled:cursor-default"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          )}

                          {/* Dish Name Input */}
                          <input
                            type="text"
                            aria-label={`Dish name in ${category.categoryName}`}
                            value={item.name}
                            disabled={effectivelyLocked}
                            onChange={e =>
                              onChange(updateDishItemName(value, category.id, item.id, e.target.value))
                            }
                            placeholder="Enter custom dish name..."
                            className="flex-1 min-w-0 px-2 py-1 bg-slate-50 border border-slate-200 rounded-md text-xs font-medium text-slate-800 focus:outline-none focus:bg-white focus:border-teal-600 disabled:bg-transparent disabled:border-transparent disabled:px-1"
                          />

                          {/* Quick Veg / Non-Veg Dietary Toggle */}
                          <button
                            type="button"
                            disabled={effectivelyLocked}
                            aria-label={`Toggle dietary tag for ${item.name || 'dish'}, currently ${item.dietary}`}
                            onClick={() => onChange(toggleDishItemDietary(value, category.id, item.id))}
                            className={`px-2 py-1 rounded-md border text-[10px] font-bold flex items-center gap-1 shrink-0 transition-colors whitespace-nowrap ${
                              effectivelyLocked ? 'cursor-default' : 'cursor-pointer'
                            } ${
                              isVeg
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                                : 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`w-2 h-2 rounded-xs border flex items-center justify-center ${
                                isVeg ? 'border-emerald-700 bg-emerald-600' : 'border-rose-700 bg-rose-600'
                              }`}
                            />
                            <span>{isVeg ? 'Veg' : 'Non-Veg'}</span>
                          </button>

                          {/* Delete Dish Button */}
                          {!effectivelyLocked && (
                            <button
                              type="button"
                              aria-label={`Delete dish ${item.name || 'item'}`}
                              onClick={() => onChange(deleteDishItem(value, category.id, item.id))}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
