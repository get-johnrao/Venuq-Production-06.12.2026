import React from 'react';
import { Lock } from 'lucide-react';
import { useBEMS } from '../../context/BEMSContext';

export type MasterTabKey =
  | 'venues'
  | 'venueBrochure'
  | 'sessionSlots'
  | 'mealSessions'
  | 'menuPackages'
  | 'menuCourses'
  | 'inclusions'
  | 'eventTypes'
  | 'classifications'
  | 'beoPresets'
  | 'muhurthamDates'
  | 'corporateClients'
  | 'leadSources'
  | 'accountHandlers'
  | 'billingTariffs'
  | 'settlementModes'
  | 'invoiceSeries'
  | 'proformaSettings'
  | 'erpMasters';

interface MasterNavItem {
  key: MasterTabKey;
  label: string;
  group: 'Operations' | 'Commercial' | 'ERP';
  financial?: boolean;
  tier12Only?: boolean;
}

const MASTER_NAV_ITEMS: MasterNavItem[] = [
  { key: 'venues', label: 'Venues & Halls', group: 'Operations' },
  { key: 'venueBrochure', label: 'Venue Brochure & Kit', group: 'Operations' },
  { key: 'sessionSlots', label: 'Session Slots & Timings', group: 'Operations' },
  { key: 'mealSessions', label: 'Meal Sessions', group: 'Operations' },
  { key: 'menuPackages', label: 'Menu Packages', group: 'Operations' },
  { key: 'menuCourses', label: 'Menu Courses & Dishes', group: 'Operations' },
  { key: 'inclusions', label: 'Inclusions & Add-Ons', group: 'Operations' },
  { key: 'eventTypes', label: 'Event Types', group: 'Operations' },
  { key: 'classifications', label: 'Dropdowns & Lists', group: 'Operations' },
  { key: 'beoPresets', label: 'BEO / FP Presets', group: 'Operations' },
  { key: 'muhurthamDates', label: 'Muhurtham Calendar', group: 'Operations' },
  { key: 'corporateClients', label: 'Corporate Clients', group: 'Commercial' },
  { key: 'leadSources', label: 'Lead Sources', group: 'Commercial' },
  { key: 'accountHandlers', label: 'Account Managers', group: 'Commercial' },
  { key: 'billingTariffs', label: 'GST, Tariffs & Rules', group: 'Commercial', financial: true },
  { key: 'settlementModes', label: 'Settlement Modes', group: 'Commercial', financial: true },
  { key: 'invoiceSeries', label: 'Invoice Series', group: 'Commercial', financial: true },
  { key: 'proformaSettings', label: 'Proforma & Bank', group: 'Commercial', financial: true },
  { key: 'erpMasters', label: 'ERP Modules', group: 'ERP' },
];

interface MasterNavigationBarProps {
  activeTab: MasterTabKey;
  onSelectTab?: (tab: string) => void;
}

export const MasterNavigationBar: React.FC<MasterNavigationBarProps> = ({ activeTab, onSelectTab }) => {
  const { currentUser, canEditMasters, activeUnitCode } = useBEMS();
  if (!onSelectTab) return null;

  const isCollaborator = currentUser?.role === 'Collaborator';
  const visibleItems = MASTER_NAV_ITEMS.filter((item) => {
    if (isCollaborator && item.financial) return false;
    return true;
  });

  return (
    <div className="border-b border-slate-200 bg-slate-50/90">
      <div className="px-6 py-2 flex items-center gap-1.5 overflow-x-auto text-xs">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
          {activeUnitCode} Masters:
        </span>
        {visibleItems.map((item) => {
          const active = item.key === activeTab;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectTab(item.key)}
              className={`px-2.5 py-1 rounded-md shrink-0 transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-teal-700 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900 font-medium'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {!canEditMasters && (
        <div className="px-6 py-1.5 bg-amber-50 border-t border-amber-200 flex items-center gap-2 text-[11px] text-amber-800">
          <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>
            Read-only Master View. Please contact your <strong>Unit Admin</strong> to customize property Masters.
          </span>
        </div>
      )}
    </div>
  );
};
