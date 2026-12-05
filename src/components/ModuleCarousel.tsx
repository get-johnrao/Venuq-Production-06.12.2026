import React from 'react';
import {
  TrendingUp,
  Calendar,
  BarChart3,
  Settings,
  DollarSign,
  Users,
  Wrench,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { AppViewType } from '../App';
import { useBEMS } from '../context/BEMSContext';
import { canAccessSystemConfig } from '../utils/rbacPolicy';
import { PropertyModuleKey } from '../types';

export interface ModuleItem {
  id: AppViewType;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const APP_MODULES: ModuleItem[] = [
  { id: 'analytics', label: 'Dashboard', shortLabel: 'Dashboard', icon: TrendingUp },
  { id: 'availability', label: 'Calendar', shortLabel: 'Calendar', icon: Calendar },
  { id: 'reports', label: 'Reports', shortLabel: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
  { id: 'engineering', label: 'Engineering', shortLabel: 'Engineering', icon: Wrench },
  { id: 'housekeeping', label: 'Housekeeping', shortLabel: 'Housekeeping', icon: Sparkles },
  { id: 'hrm', label: 'HRM', shortLabel: 'HRM', icon: Users },
  { id: 'finance', label: 'Finance', shortLabel: 'Finance', icon: DollarSign },
];

const ADDON_MODULE_IDS: ReadonlySet<string> = new Set<PropertyModuleKey>([
  'engineering',
  'housekeeping',
  'hrm',
  'finance',
]);

interface ModuleCarouselProps {
  currentView: AppViewType;
  onSelectView: (view: AppViewType) => void;
  className?: string;
}

export const ModuleCarousel: React.FC<ModuleCarouselProps> = ({
  currentView,
  onSelectView,
  className = '',
}) => {
  const { currentUser, canAccessModule } = useBEMS();
  const canOpenSettings = canAccessSystemConfig(currentUser?.role);

  const visibleModules = React.useMemo(
    () =>
      APP_MODULES.filter((m) => {
        if (m.id === 'settings') return canOpenSettings;
        if (ADDON_MODULE_IDS.has(m.id)) {
          return canAccessModule(m.id as PropertyModuleKey);
        }
        return true;
      }),
    [canOpenSettings, canAccessModule]
  );

  const currentIndex = visibleModules.findIndex((m) => m.id === currentView);
  const total = visibleModules.length;

  const getRelativeModule = (offset: number): ModuleItem => {
    const safeBase = currentIndex >= 0 ? currentIndex : 0;
    const rawIndex = (safeBase + offset) % total;
    const normalizedIndex = rawIndex < 0 ? rawIndex + total : rawIndex;
    return visibleModules[normalizedIndex];
  };

  const prevModule = getRelativeModule(-1);
  const activeModule = visibleModules[currentIndex >= 0 ? currentIndex : 0];
  const nextModule = getRelativeModule(1);

  const handlePrev = () => {
    onSelectView(prevModule.id);
  };

  const handleNext = () => {
    onSelectView(nextModule.id);
  };

  const PrevIcon = prevModule.icon;
  const ActiveIcon = activeModule.icon;
  const NextIcon = nextModule.icon;

  return (
    <div
      className={`flex items-center gap-1.5 p-1 bg-sky-100/85 backdrop-blur-xs rounded-2xl border border-sky-200/90 shadow-2xs select-none ${className}`}
    >
      {/* Left Navigation Chevron */}
      <button
        onClick={handlePrev}
        aria-label="Previous Module"
        title={`Previous: ${prevModule.label}`}
        className="p-1.5 text-slate-500 hover:text-teal-900 hover:bg-white/90 rounded-xl transition-all cursor-pointer shrink-0 active:scale-95"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      {/* 3-Module Carousel Track */}
      <div className="flex items-center gap-1 sm:gap-2">
        {/* Left Faded Item */}
        <button
          onClick={handlePrev}
          title={`Switch to ${prevModule.label}`}
          className="group px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-700 hover:bg-white/60 transition-all flex items-center gap-1.5 opacity-55 hover:opacity-90 cursor-pointer shrink-0 max-w-[110px] sm:max-w-[130px] truncate"
        >
          <PrevIcon className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:opacity-100" />
          <span className="truncate hidden sm:inline">{prevModule.shortLabel}</span>
        </button>

        {/* Center Bold Active Item */}
        <div
          className="px-3 sm:px-4 py-1.5 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-teal-600 via-cyan-600 to-teal-700 shadow-sm shadow-teal-600/30 flex items-center gap-2 shrink-0 transition-transform duration-200 ease-out"
        >
          <ActiveIcon className="w-4 h-4 shrink-0 text-white" />
          <span className="whitespace-nowrap tracking-wide font-bold">
            {activeModule.label}
          </span>
        </div>

        {/* Right Faded Item */}
        <button
          onClick={handleNext}
          title={`Switch to ${nextModule.label}`}
          className="group px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-700 hover:bg-white/60 transition-all flex items-center gap-1.5 opacity-55 hover:opacity-90 cursor-pointer shrink-0 max-w-[110px] sm:max-w-[130px] truncate"
        >
          <NextIcon className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:opacity-100" />
          <span className="truncate hidden sm:inline">{nextModule.shortLabel}</span>
        </button>
      </div>

      {/* Right Navigation Chevron */}
      <button
        onClick={handleNext}
        aria-label="Next Module"
        title={`Next: ${nextModule.label}`}
        className="p-1.5 text-slate-500 hover:text-teal-900 hover:bg-white/90 rounded-xl transition-all cursor-pointer shrink-0 active:scale-95"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
};
