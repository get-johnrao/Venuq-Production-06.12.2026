import React, { useEffect, useMemo, useState } from 'react';
import { useBEMS } from '../context/BEMSContext';
import {
  doesPurgeConfirmationMatch,
  getRequiredPurgeConfirmationText,
} from '../utils/cleanSlatePurge';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';

export interface CleanSlateVaultModalProps {
  isOpen: boolean;
  defaultUnitCode?: string;
  onClose: () => void;
}

export const CleanSlateVaultModal: React.FC<CleanSlateVaultModalProps> = ({
  isOpen,
  defaultUnitCode,
  onClose,
}) => {
  const {
    currentUser,
    units,
    activeUnitCode,
    activeBusinessDate,
    verifySuperAdminPassword,
    clearBookingDataForUnits,
  } = useBEMS();

  const [isUnlocked, setIsUnlocked] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [verifiedPassword, setVerifiedPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const [selectedUnitCodes, setSelectedUnitCodes] = useState<string[]>([]);
  const [confirmText, setConfirmText] = useState('');
  const [isPurging, setIsPurging] = useState(false);
  const [purgeResult, setPurgeResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const registeredUnitCodes = useMemo(
    () =>
      units
        .map((u) => u.code.trim().toUpperCase())
        .filter((code) => Boolean(code) && code !== 'ALL'),
    [units]
  );

  // Always reset to LOCKED state whenever opened or closed
  useEffect(() => {
    if (!isOpen) {
      setIsUnlocked(false);
      setPasswordInput('');
      setVerifiedPassword('');
      setShowPassword(false);
      setUnlockError(null);
      setConfirmText('');
      setPurgeResult(null);
      setSelectedUnitCodes([]);
      return;
    }

    const fallbackCode = (
      defaultUnitCode ||
      (activeUnitCode && activeUnitCode.toUpperCase() !== 'ALL'
        ? activeUnitCode
        : registeredUnitCodes[0] || '')
    ).toUpperCase();

    setIsUnlocked(false);
    setPasswordInput('');
    setVerifiedPassword('');
    setShowPassword(false);
    setUnlockError(null);
    setConfirmText('');
    setPurgeResult(null);
    setSelectedUnitCodes(
      fallbackCode && registeredUnitCodes.includes(fallbackCode) ? [fallbackCode] : []
    );
  }, [isOpen, defaultUnitCode, activeUnitCode, registeredUnitCodes]);

  if (!isOpen || currentUser?.role !== 'SuperAdmin') return null;

  const requiredConfirmPhrase = getRequiredPurgeConfirmationText(
    selectedUnitCodes,
    registeredUnitCodes
  );
  const isConfirmationValid = doesPurgeConfirmationMatch(
    confirmText,
    selectedUnitCodes,
    registeredUnitCodes
  );

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError(null);
    if (!passwordInput) {
      setUnlockError('Enter your SuperAdmin login password to unlock the vault.');
      return;
    }
    setIsVerifying(true);
    try {
      const check = await verifySuperAdminPassword(passwordInput);
      if (!check.valid) {
        setUnlockError(check.message || 'Incorrect SuperAdmin password.');
        return;
      }
      setVerifiedPassword(passwordInput);
      setPasswordInput('');
      setShowPassword(false);
      setIsUnlocked(true);
    } finally {
      setIsVerifying(false);
    }
  };

  const toggleUnitSelection = (code: string) => {
    const norm = code.toUpperCase();
    setPurgeResult(null);
    setConfirmText('');
    setSelectedUnitCodes((prev) =>
      prev.includes(norm) ? prev.filter((c) => c !== norm) : [...prev, norm]
    );
  };

  const handleSelectAll = () => {
    setPurgeResult(null);
    setConfirmText('');
    setSelectedUnitCodes([...registeredUnitCodes]);
  };

  const handleSelectActiveOnly = () => {
    const norm = (activeUnitCode || '').toUpperCase();
    setPurgeResult(null);
    setConfirmText('');
    if (norm && registeredUnitCodes.includes(norm)) {
      setSelectedUnitCodes([norm]);
    }
  };

  const handleClearSelection = () => {
    setPurgeResult(null);
    setConfirmText('');
    setSelectedUnitCodes([]);
  };

  const handleExecutePurge = async () => {
    if (selectedUnitCodes.length === 0 || !isConfirmationValid) return;
    setIsPurging(true);
    setPurgeResult(null);
    try {
      const res = await clearBookingDataForUnits(selectedUnitCodes, verifiedPassword);
      setPurgeResult({
        success: res.success,
        message: res.message,
      });
      if (res.success) {
        setConfirmText('');
      }
    } finally {
      setIsPurging(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-sm"
      data-testid="clean-slate-vault-modal"
    >
      <div className="bg-slate-900 border border-slate-700/90 rounded-2xl w-full max-w-xl max-h-[92vh] flex flex-col shadow-2xl text-slate-100 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-950/90 border-b border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                isUnlocked
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                  : 'bg-amber-500/15 border-amber-500/35 text-amber-400'
              }`}
            >
              {isUnlocked ? (
                <Unlock className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <span>Clean-Slate Data Purge Vault</span>
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isUnlocked
                  ? 'Unlocked for this session • Re-locks automatically when closed'
                  : 'SuperAdmin password required to access property booking reset controls'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
            title="Lock & Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {!isUnlocked ? (
            /* STEP 1: SUPERADMIN PASSWORD GATE */
            <form onSubmit={handleUnlockSubmit} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-amber-300">
                    Protected SuperAdmin Maintenance Operation
                  </p>
                  <p className="text-amber-200/85 leading-relaxed">
                    Verify your SuperAdmin password (@{currentUser.username}) to unlock property-level transactional booking reset controls.
                  </p>
                </div>
              </div>

              {unlockError && (
                <div
                  className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-300 text-xs font-medium flex items-center gap-2"
                  data-testid="vault-unlock-error"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{unlockError}</span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  SuperAdmin Login Password *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter SuperAdmin password..."
                    autoFocus
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-3.5 pr-10 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                    data-testid="vault-password-input"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isVerifying}
                  data-testid="vault-unlock-btn"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>{isVerifying ? 'Verifying...' : 'Unlock Vault'}</span>
                </button>
              </div>
            </form>
          ) : (
            /* STEP 2: UNLOCKED MULTI-PROPERTY CLEAN-SLATE PURGE CONSOLE */
            <div className="space-y-4">
              {/* Preservation Guarantee Banner */}
              <div className="p-3.5 rounded-xl bg-emerald-950/35 border border-emerald-500/35 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-emerald-300">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Preserved 100% Intact</span>
                </div>
                <p className="text-emerald-200/85 leading-relaxed">
                  All unselected properties&apos; data plus 100% of <strong>Banquet Masters</strong> (Venues, Menus, Tariffs, Inclusions), <strong>User Accounts</strong>, <strong>Subscription Billing / Invoices</strong>, and <strong>SuperAdmin Internal Audits</strong> remain untouched.
                </p>
              </div>

              {/* What Will Be Cleared */}
              <div className="p-3.5 rounded-xl bg-rose-950/25 border border-rose-500/30 text-xs text-rose-200/90 leading-relaxed">
                <strong className="text-rose-300">Removed ONLY for selected unit(s):</strong>{' '}
                Transactional Enquiries/Bookings, Payment Receipts, GST Tax Invoices, Cashier Tallies, Night Audit Records, and Booking Audit Logs. Active Business Date resets to{' '}
                <span className="font-mono font-bold text-white">{activeBusinessDate}</span>.
              </div>

              {/* Property Multi-Select Checkboxes */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-cyan-400" />
                    <span>
                      Select Properties to Purge ({selectedUnitCodes.length} /{' '}
                      {registeredUnitCodes.length})
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={handleSelectActiveOnly}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 font-semibold border border-slate-700 cursor-pointer"
                    >
                      Active Only
                    </button>
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold border border-slate-700 cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold border border-slate-700 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {units.map((u) => {
                    const code = u.code.toUpperCase();
                    const isChecked = selectedUnitCodes.includes(code);
                    const isCurrentActive = code === activeUnitCode.toUpperCase();
                    return (
                      <label
                        key={code}
                        className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors cursor-pointer ${
                          isChecked
                            ? 'bg-rose-950/35 border-rose-500/50'
                            : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleUnitSelection(code)}
                            className="rounded text-rose-500 w-4 h-4 shrink-0"
                            data-testid={`vault-unit-checkbox-${code}`}
                          />
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-cyan-300 border border-slate-700 shrink-0">
                            {code}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">
                              {u.name}
                            </p>
                            {u.subtitle && (
                              <p className="text-[10px] text-slate-400 truncate">
                                {u.subtitle}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isCurrentActive && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              Active
                            </span>
                          )}
                          {u.status === 'Inactive' && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                              Archived
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Typed Unit Code Confirmation Gate */}
              {selectedUnitCodes.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <label className="block text-xs text-slate-300">
                    Type{' '}
                    <span
                      className="font-mono font-bold text-rose-400 px-1.5 py-0.5 rounded bg-rose-950/60 border border-rose-500/30"
                      data-testid="vault-required-phrase"
                    >
                      {requiredConfirmPhrase}
                    </span>{' '}
                    to confirm permanent booking purge:
                  </label>
                  <input
                    type="text"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    placeholder={`Type ${requiredConfirmPhrase}...`}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono uppercase focus:outline-none focus:border-rose-500"
                    data-testid="vault-confirm-input"
                  />
                </div>
              )}

              {/* Execution Feedback */}
              {purgeResult && (
                <div
                  className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                    purgeResult.success
                      ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/35 text-rose-300'
                  }`}
                  data-testid="vault-purge-feedback"
                >
                  {purgeResult.success ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{purgeResult.message}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer (Unlocked Mode) */}
        {isUnlocked && (
          <div className="px-5 py-3.5 bg-slate-950/90 border-t border-slate-800 flex items-center justify-between gap-3 flex-wrap">
            <span className="text-[11px] text-slate-400 inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>Password verified for @{currentUser.username}</span>
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700 cursor-pointer"
              >
                Lock &amp; Close
              </button>
              <button
                type="button"
                disabled={
                  selectedUnitCodes.length === 0 || !isConfirmationValid || isPurging
                }
                onClick={handleExecutePurge}
                data-testid="vault-confirm-purge-btn"
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {isPurging
                    ? 'Purging...'
                    : selectedUnitCodes.length === registeredUnitCodes.length &&
                      registeredUnitCodes.length > 1
                    ? 'Purge ALL Properties'
                    : `Purge ${selectedUnitCodes.length || 0} Selected Unit${
                        selectedUnitCodes.length === 1 ? '' : 's'
                      }`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
