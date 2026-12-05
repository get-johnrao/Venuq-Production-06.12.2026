import React, { useState, useRef, useEffect } from 'react';
import { Enquiry } from '../types';
import { useBEMS } from '../context/BEMSContext';
import { isManagerLevelUser } from '../utils/rbacPolicy';
import { ManagerAlertItem } from '../utils/slaEngine';
import {
  AlertTriangle,
  Bell,
  Clock,
  ChevronRight,
  ShieldAlert,
  CheckCircle2,
  X,
} from 'lucide-react';

interface ManagerAlertCenterPopoverProps {
  onOpenBooking: (enquiry: Enquiry, openFP?: boolean) => void;
}

type AlertFilterTab = 'ALL' | 'FP_REACK' | 'SLA_ESCALATION' | 'SLA_REMINDER';

export const ManagerAlertCenterPopover: React.FC<ManagerAlertCenterPopoverProps> = ({
  onOpenBooking,
}) => {
  const { currentUser, managerAlerts, activeUnitCode } = useBEMS();
  const [isOpen, setIsOpen] = useState(false);
  const [filterTab, setFilterTab] = useState<AlertFilterTab>('ALL');
  const containerRef = useRef<HTMLDivElement>(null);

  const isManager = isManagerLevelUser(currentUser);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  // Strictly Manager / HOD-level user IDs only
  if (!isManager) return null;

  const reAckCount = managerAlerts.filter((a) => a.category === 'FP_REACK').length;
  const escalationCount = managerAlerts.filter((a) => a.category === 'SLA_ESCALATION').length;
  const slaReminderCount = managerAlerts.filter((a) => a.category === 'SLA_REMINDER').length;
  const criticalCount = managerAlerts.filter((a) => a.severity === 'critical').length;

  const filteredAlerts: ManagerAlertItem[] =
    filterTab === 'ALL'
      ? managerAlerts
      : managerAlerts.filter((a) => a.category === filterTab);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`relative p-2 sm:px-2.5 sm:py-2 rounded-xl border transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
          criticalCount > 0
            ? 'bg-rose-50 hover:bg-rose-100 text-rose-900 border-rose-300'
            : managerAlerts.length > 0
            ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
        }`}
        title="Manager Alert Center: 24h Escalations & Automated SLA Timers"
      >
        <Bell
          className={`w-4 h-4 shrink-0 ${
            criticalCount > 0
              ? 'text-rose-700'
              : managerAlerts.length > 0
              ? 'text-amber-700'
              : 'text-slate-600'
          }`}
        />
        <span className="hidden xl:inline text-xs font-semibold">Alerts</span>
        {managerAlerts.length > 0 && (
          <span
            className={`font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-md leading-none ${
              criticalCount > 0
                ? 'bg-rose-700 text-white'
                : 'bg-amber-600 text-white'
            }`}
          >
            {managerAlerts.length}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-[360px] sm:w-[440px] bg-white border border-slate-200 rounded-xl shadow-2xl z-[1060] overflow-hidden text-slate-800">
          {/* Header */}
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                <span>Manager SLA Center</span>
                <span className="font-mono text-[10px] text-slate-500">· {activeUnitCode}</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                HOD/Manager approvals, 24h escalations &amp; automated event countdowns
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-200/70 transition-colors cursor-pointer"
              title="Close Alert Center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Filter Tabs */}
          <div className="px-3 py-2 border-b border-slate-200 bg-white flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: 'ALL', label: `All (${managerAlerts.length})` },
                { id: 'SLA_ESCALATION', label: `24h Esc (${escalationCount})` },
                { id: 'SLA_REMINDER', label: `SLA Timers (${slaReminderCount})` },
              ] as Array<{ id: AlertFilterTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterTab === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Alerts List */}
          <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100">
            {filteredAlerts.length === 0 ? (
              <div className="py-10 px-6 text-center space-y-2">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
                <p className="text-xs font-semibold text-slate-800">All SLA Timers Clear</p>
                <p className="text-[11px] text-slate-500">
                  No active SLA escalations in unit {activeUnitCode}.
                </p>
              </div>
            ) : (
              filteredAlerts.map((alert) => {
                const isCritical = alert.severity === 'critical';
                return (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onOpenBooking(alert.enquiry, alert.category === 'FP_REACK');
                    }}
                    className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-3 cursor-pointer ${
                      isCritical ? 'bg-rose-50/40' : ''
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {alert.category === 'FP_REACK' ? (
                        <AlertTriangle className="w-4 h-4 text-rose-700" />
                      ) : alert.category === 'SLA_ESCALATION' ? (
                        <ShieldAlert className="w-4 h-4 text-rose-700" />
                      ) : (
                        <Clock className={`w-4 h-4 ${isCritical ? 'text-rose-700' : 'text-amber-700'}`} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-semibold truncate ${
                            isCritical ? 'text-rose-900' : 'text-amber-900'
                          }`}
                        >
                          {alert.title}
                        </span>
                        <span className="font-mono tabular-nums text-[10px] font-semibold text-slate-600 shrink-0">
                          {alert.countdownLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-snug line-clamp-2">
                        {alert.detail}
                      </p>
                      <div className="text-[10px] text-slate-500 flex items-center justify-between pt-0.5">
                        <span>
                          {alert.category === 'FP_REACK'
                            ? 'Click to Approve / Re-Acknowledge'
                            : alert.category === 'SLA_ESCALATION'
                            ? 'Click to Review & Publish FP'
                            : 'Automated SLA Reminder'}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
