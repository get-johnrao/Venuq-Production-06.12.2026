import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  ShieldCheck,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Clock,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Unlink,
  ChevronDown,
  ChevronUp,
  BellRing,
  KeyRound,
} from 'lucide-react';
import { useBEMS } from '../context/BEMSContext';
import { useToast } from '../context/ToastContext';
import { buildHardenedAppsScriptTemplate } from '../utils/appsScriptBridgeTemplate';
import {
  evaluatePropertyTrialStatus,
  generateBridgeSecretOnServer,
  getYearlySheetTitle,
} from '../utils/googleSheetsStorage';

export const SuperAdminStorageConsole: React.FC = () => {
  const {
    currentUser,
    units,
    activeUnitCode,
    propertySheetConfigs,
    bridgeStatus,
    bridgeSyncHealth,
    bridgeBackoffUntil,
    bridgeConsecutiveFailures,
    sheetSyncError,
    pendingDirtyTabs,
    clearSheetSyncError,
    configureStorageBridge,
    disconnectStorageBridge,
    provisionYearlySheetForUnit,
    syncUnitViaBridgeNow,
    updatePropertyTrialStartDate,
    dismissFirebaseTrialReminder,
    slaClockNow,
  } = useBEMS();
  const { showToast } = useToast();

  const [setupExpanded, setSetupExpanded] = useState<boolean>(() => !bridgeStatus.configured);
  const [generatedSecret, setGeneratedSecret] = useState<string>('');
  const [secretManagedByEnv, setSecretManagedByEnv] = useState<boolean>(false);
  const [bridgeUrlInput, setBridgeUrlInput] = useState<string>('');
  const [copiedScript, setCopiedScript] = useState<boolean>(false);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [isGeneratingSecret, setIsGeneratingSecret] = useState<boolean>(false);
  const [busyUnitCode, setBusyUnitCode] = useState<string | null>(null);

  const unitRows = useMemo(() => {
    return units.map((unit) => {
      const code = unit.code.toUpperCase();
      const cfg = propertySheetConfigs[code];
      const trial = evaluatePropertyTrialStatus(unit.name, cfg, slaClockNow);
      return { unit, code, cfg, trial };
    });
  }, [units, propertySheetConfigs, slaClockNow]);

  const reminderDueUnits = useMemo(
    () =>
      unitRows.filter(
        ({ trial, cfg }) => trial.firebaseReminderDue && !cfg?.firebaseReminderDismissedAt
      ),
    [unitRows]
  );

  // STRICT VISIBILITY ISOLATION: Completely hidden from Tiers 2, 3, 4, and 5
  if (currentUser?.role !== 'SuperAdmin') {
    return null;
  }

  const handleCopyAndOpenAppsScript = async () => {
    setIsGeneratingSecret(true);
    try {
      let secretToUse = generatedSecret;
      if (!secretToUse) {
        const res = await generateBridgeSecretOnServer(currentUser.role);
        if (res.secretManagedByEnv) {
          setSecretManagedByEnv(true);
          secretToUse = 'REPLACE_WITH_YOUR_SERVER_APPS_SCRIPT_BRIDGE_SECRET';
        } else if (res.secret) {
          secretToUse = res.secret;
          setGeneratedSecret(res.secret);
        }
      }
      const scriptBody = buildHardenedAppsScriptTemplate(secretToUse);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(scriptBody);
      }
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 5000);
      showToast(
        'VenuQ Apps Script copied with your private bridge secret. Paste it in the Google Apps Script tab and click Deploy > Web app.',
        'success'
      );
    } catch (err) {
      showToast((err as Error)?.message || 'Unable to generate bridge secret on server.', 'error');
    } finally {
      setIsGeneratingSecret(false);
    }
  };

  const handleConnectBridge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bridgeUrlInput.trim()) {
      showToast('Paste your deployed Google Apps Script Web App URL (ending in /exec).', 'warning');
      return;
    }
    setIsConnecting(true);
    clearSheetSyncError();
    try {
      const res = await configureStorageBridge(
        bridgeUrlInput.trim(),
        generatedSecret || undefined
      );
      if (res.success) {
        showToast(res.message, 'success');
        setBridgeUrlInput('');
        setGeneratedSecret('');
        setSetupExpanded(false);
      } else {
        showToast(res.message, 'error');
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    const res = await disconnectStorageBridge();
    if (res.success) {
      showToast(res.message, 'info');
      setSetupExpanded(true);
    } else {
      showToast(res.message, 'error');
    }
  };

  const handleProvisionUnit = async (unitCode: string) => {
    setBusyUnitCode(unitCode);
    try {
      const res = await provisionYearlySheetForUnit(unitCode);
      showToast(res.message, res.success ? 'success' : 'error');
    } finally {
      setBusyUnitCode(null);
    }
  };

  const handleManualSync = async (unitCode: string) => {
    setBusyUnitCode(unitCode);
    try {
      const res = await syncUnitViaBridgeNow(unitCode);
      showToast(res.message, res.success ? 'success' : 'error');
    } finally {
      setBusyUnitCode(null);
    }
  };

  const backoffRemainingSec =
    bridgeBackoffUntil && bridgeBackoffUntil > Date.now()
      ? Math.ceil((bridgeBackoffUntil - Date.now()) / 1000)
      : 0;

  return (
    <div
      id="superadmin-silent-storage-console"
      className="rounded-3xl bg-slate-950 text-white border border-teal-800/60 shadow-xl overflow-hidden"
    >
      {/* Top Bar */}
      <div className="px-6 py-5 bg-gradient-to-r from-slate-950 via-teal-950/90 to-slate-950 border-b border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-teal-500/15 border border-teal-400/30 flex items-center justify-center text-teal-300 shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold tracking-tight text-white">
                Silent Backend Google Sheets &amp; 30-Day Trial Console
              </h2>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-500/20 text-amber-200 border border-amber-400/30 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                <span>Tier 1 SuperAdmin Only</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                  bridgeStatus.configured
                    ? bridgeSyncHealth === 'backing_off'
                      ? 'bg-amber-500/20 text-amber-200 border-amber-400/30'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
                }`}
              >
                {bridgeStatus.configured
                  ? bridgeSyncHealth === 'syncing'
                    ? 'Syncing (10s Loop)'
                    : bridgeSyncHealth === 'backing_off'
                    ? `Retry Backoff (${backoffRemainingSec}s)`
                    : 'Silent 10s Auto-Sync Active'
                  : '1-Time Bridge Setup Needed'}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1">
              Completely hidden from all other users (Tiers 2–5). One Google Sheet per property for 1 year named{' '}
              <span className="font-mono text-teal-300">&lt;Property Name&gt; DD.MM.YYYY</span>, synced silently every 10 seconds via server proxy.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setSetupExpanded((prev) => !prev)}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-teal-100 flex items-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5 text-teal-300" />
            <span>{bridgeStatus.configured ? 'Bridge Setup' : 'Complete 1-Time Setup'}</span>
            {setupExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {bridgeStatus.configured && bridgeStatus.source === 'runtime' && (
            <button
              type="button"
              onClick={() => void handleDisconnect()}
              className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-xs font-semibold text-rose-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Unlink className="w-3.5 h-3.5" />
              <span>Disconnect</span>
            </button>
          )}
        </div>
      </div>

      {/* 30-Day Firebase Reminder Banner (SuperAdmin Only) */}
      {reminderDueUnits.length > 0 && (
        <div className="mx-6 mt-5 p-4 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <BellRing className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-amber-200 uppercase tracking-wider">
                1-Month Trial Milestone Reached — Manual Firebase Reminder
              </div>
              <p className="text-xs text-amber-100/90 leading-relaxed">
                {reminderDueUnits.map((r) => `${r.unit.name} (${r.code} · Day ${r.trial.daysElapsed})`).join(', ')}{' '}
                {reminderDueUnits.length === 1 ? 'has' : 'have'} crossed the 30-day Google Sheets trial mark. Whenever you are ready to link Firebase for live storage with Google Sheet backup, ask to enable Firebase.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              reminderDueUnits.forEach(({ code }) => dismissFirebaseTrialReminder(code));
              showToast('Firebase trial reminder acknowledged. You can still link Firebase anytime.', 'info');
            }}
            className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shrink-0 cursor-pointer"
          >
            Acknowledge Reminder
          </button>
        </div>
      )}

      {/* Sync Error / Backoff Strip */}
      {sheetSyncError && (
        <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-between gap-3 text-xs text-rose-100">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
            <span>
              {sheetSyncError}
              {bridgeConsecutiveFailures > 0 && ` (Failure #${bridgeConsecutiveFailures} · dirty changes preserved)`}
            </span>
          </div>
          <button
            type="button"
            onClick={clearSheetSyncError}
            className="text-[11px] font-bold underline text-rose-200 hover:text-white cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Collapsible 1-Time Guided Bridge Setup */}
      {setupExpanded && (
        <div className="mx-6 mt-5 p-5 rounded-2xl bg-white/5 border border-white/10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-teal-300">
                One-Time Backend Google Apps Script Bridge Setup
              </h3>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Grant Google Sheets permission once on your SuperAdmin Google account. VenuQ then reads and writes silently every 10 seconds through the server proxy with zero browser sign-in popups.
              </p>
            </div>
            {bridgeStatus.configured && bridgeStatus.maskedUrl && (
              <span className="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-200">
                Connected: {bridgeStatus.maskedUrl}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Step 1 */}
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-white/10 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <span className="w-5 h-5 rounded-md bg-teal-500 text-slate-950 font-black flex items-center justify-center text-[11px]">
                  1
                </span>
                <span>Copy Private Script &amp; Deploy Web App (1-Time)</span>
              </div>
              <ol className="text-[11px] text-slate-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>Click the button below to generate a server-side secret and copy the paste-safe single-line <span className="font-mono text-teal-200">Code.gs</span>.</li>
                <li>Open <a href="https://script.new" target="_blank" rel="noopener noreferrer" className="text-teal-300 underline font-semibold inline-flex items-center gap-0.5">script.new <ExternalLink className="w-3 h-3" /></a>, select all and delete <span className="font-mono text-teal-200">myFunction</span>, paste the copied code, and tap the <strong>Save (floppy disk)</strong> icon until <em>Unsaved changes</em> disappears.</li>
                <li>Click <strong>Deploy &rarr; New deployment &rarr; Web app</strong>, set <em>Execute as: Me</em> and <em>Who has access: Anyone</em>, approve permission once, and copy the <span className="font-mono text-teal-200">/exec</span> URL.</li>
              </ol>
              <div className="flex items-center gap-2 flex-wrap pt-1">
                <button
                  type="button"
                  disabled={isGeneratingSecret}
                  onClick={() => void handleCopyAndOpenAppsScript()}
                  className="px-3.5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>
                    {isGeneratingSecret
                      ? 'Generating Secret...'
                      : copiedScript
                      ? 'Script Copied with Private Secret!'
                      : 'Copy Script with Private Secret'}
                  </span>
                </button>
                <a
                  href="https://script.new"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <span>Open script.new</span>
                  <ExternalLink className="w-3.5 h-3.5 text-teal-300" />
                </a>
              </div>
              {secretManagedByEnv && (
                <p className="text-[10px] text-amber-200 font-mono">
                  Note: APPS_SCRIPT_BRIDGE_SECRET is already set in your server environment. Paste that same value into BRIDGE_SECRET inside Apps Script.
                </p>
              )}
            </div>

            {/* Step 2 */}
            <form
              onSubmit={handleConnectBridge}
              className="p-4 rounded-2xl bg-slate-900/90 border border-white/10 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <span className="w-5 h-5 rounded-md bg-teal-500 text-slate-950 font-black flex items-center justify-center text-[11px]">
                    2
                  </span>
                  <span>Paste Deployed Web App URL &amp; Verify</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  VenuQ stores the URL &amp; shared secret strictly on the backend server (never in browser <span className="font-mono">localStorage</span>) and verifies the bridge via an authenticated ping.
                </p>
                <input
                  type="url"
                  required
                  value={bridgeUrlInput}
                  onChange={(e) => setBridgeUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-400"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[10px] text-slate-400 font-mono">
                  Allowlist: script.google.com/macros/s/*/exec
                </span>
                <button
                  type="submit"
                  disabled={isConnecting}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isConnecting ? 'Verifying Ping...' : 'Connect & Verify'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Per-Property 1-Year Google Sheet & 30-Day Trial Table */}
      <div className="p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-teal-300">
              All Properties — Yearly Google Sheets &amp; 30-Day Trial Status ({unitRows.length} Units)
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Applies platform-wide to every SaaS property. Active unit (<span className="font-mono text-teal-200">{activeUnitCode}</span>) syncs dirty tabs silently every 10 seconds.
              {pendingDirtyTabs.length > 0 && ` • ${pendingDirtyTabs.length} tab(s) queued for next 10s cycle`}
            </p>
          </div>
          {bridgeStatus.lastHealthCheckAt && (
            <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
              <Clock className="w-3 h-3 text-teal-400" />
              <span>Last bridge contact: {new Date(bridgeStatus.lastHealthCheckAt).toLocaleTimeString('en-IN')}</span>
            </span>
          )}
        </div>

        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/70">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/5 text-[10px] uppercase tracking-wider text-slate-400 font-mono border-b border-white/10">
              <tr>
                <th className="px-4 py-2.5">Property</th>
                <th className="px-4 py-2.5">1-Year Google Sheet (&lt;Name&gt; DD.MM.YYYY)</th>
                <th className="px-4 py-2.5">Trial Start</th>
                <th className="px-4 py-2.5">30-Day Trial / Firebase Reminder</th>
                <th className="px-4 py-2.5 text-right">Backend Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {unitRows.map(({ unit, code, cfg, trial }) => {
                const isActive = code === activeUnitCode.toUpperCase();
                const isBusy = busyUnitCode === code;
                const expectedTitle = cfg?.yearlySheetName || getYearlySheetTitle(unit.name, trial.trialStartDate);
                return (
                  <tr key={code} className={isActive ? 'bg-teal-950/40' : 'hover:bg-white/[0.03]'}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-200 font-bold border border-teal-400/25">
                          {code}
                        </span>
                        <div>
                          <div className="font-bold text-white leading-tight">{unit.name}</div>
                          <div className="text-[10px] text-slate-400">
                            {isActive ? 'Active Workspace' : unit.city || 'SaaS Property'}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <div className="font-mono text-[11px] text-teal-100 font-semibold">{expectedTitle}</div>
                      {cfg?.activeSpreadsheetUrl ? (
                        <div className="flex items-center gap-2 mt-0.5 text-[10px]">
                          <a
                            href={cfg.activeSpreadsheetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-emerald-300 hover:text-emerald-200 underline inline-flex items-center gap-0.5"
                          >
                            <span>Open Sheet</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                          <span className="text-slate-500">•</span>
                          <span className="text-slate-400">
                            {cfg.lastSyncedAt
                              ? `Synced ${new Date(cfg.lastSyncedAt).toLocaleTimeString('en-IN')}`
                              : 'Provisioned'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400">
                          {bridgeStatus.configured ? 'Will auto-create on sync or click Provision' : 'Connect bridge above first'}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <input
                        type="date"
                        value={trial.trialStartDate}
                        onChange={(e) => {
                          if (e.target.value) {
                            updatePropertyTrialStartDate(code, e.target.value);
                          }
                        }}
                        aria-label={`Trial start date for ${unit.name}`}
                        className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] font-mono text-slate-200 focus:outline-none focus:border-teal-400"
                      />
                    </td>

                    <td className="px-4 py-3">
                      {trial.firebaseReminderDue ? (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                          <BellRing className="w-3 h-3 shrink-0" />
                          <span>Day {trial.daysElapsed} / 30 · Ready to Link Firebase</span>
                        </span>
                      ) : (
                        <div className="space-y-1">
                          <div className="text-[11px] font-mono font-semibold text-emerald-300">
                            Trial Day {trial.daysElapsed} / 30 ({trial.daysRemaining}d left)
                          </div>
                          <div className="w-28 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-teal-400 rounded-full transition-all"
                              style={{ width: `${Math.min(100, Math.round((trial.daysElapsed / 30) * 100))}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {!cfg?.activeSpreadsheetId ? (
                          <button
                            type="button"
                            disabled={!bridgeStatus.configured || isBusy}
                            onClick={() => void handleProvisionUnit(code)}
                            className="px-2.5 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>{isBusy ? 'Creating...' : 'Provision 1-Yr Sheet'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!bridgeStatus.configured || isBusy}
                            onClick={() => void handleManualSync(code)}
                            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-teal-100 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          >
                            <RefreshCw className={`w-3 h-3 ${isBusy ? 'animate-spin' : ''}`} />
                            <span>{isBusy ? 'Syncing...' : 'Sync Now'}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
