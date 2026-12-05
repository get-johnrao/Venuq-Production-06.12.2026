import React, { useState } from 'react';
import {
  X,
  FileSpreadsheet,
  UploadCloud,
  DownloadCloud,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Plus,
  Link2,
  LogOut,
  Database,
  Loader2,
} from 'lucide-react';
import type { PropertySubscriptionRecord } from '../../types';
import type { HotQubeEnquiry, HotQubeQuotation, HotQubeWorkspaceConfig } from '../../types/hotqubeCrm';
import type { HotQubeSyncStatus } from '../../hooks/useHotQubeCrm';
import { HOTQUBE_SHEET_TABS } from '../../utils/hotqubeSheetsSync';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  config: HotQubeWorkspaceConfig;
  enquiries: HotQubeEnquiry[];
  quotations: HotQubeQuotation[];
  subscriptions: PropertySubscriptionRecord[];
  propertyNamesByUnitCode: Record<string, string>;
  syncStatus: HotQubeSyncStatus;
  onConnectGoogle: () => Promise<unknown>;
  onDisconnectGoogle: () => Promise<void>;
  onCreateSpreadsheet: (title: string) => Promise<unknown>;
  onLinkSpreadsheet: (urlOrId: string) => Promise<unknown>;
  onPushToSheets: (
    subscriptions: PropertySubscriptionRecord[],
    propertyNamesByUnitCode: Record<string, string>
  ) => Promise<{
    syncedCounts: { enquiries: number; quotations: number; subscriptions: number };
  }>;
  onPreviewImport: () => Promise<{ enquiries: HotQubeEnquiry[] }>;
  onCommitImport: (enquiries: HotQubeEnquiry[]) => { mergedCount: number };
}

export const HotQubeGoogleSheetsModal: React.FC<Props> = ({
  isOpen,
  onClose,
  config,
  enquiries,
  quotations,
  subscriptions,
  propertyNamesByUnitCode,
  syncStatus,
  onConnectGoogle,
  onDisconnectGoogle,
  onCreateSpreadsheet,
  onLinkSpreadsheet,
  onPushToSheets,
  onPreviewImport,
  onCommitImport,
}) => {
  const [newSheetTitle, setNewSheetTitle] = useState('HotQube VenuQ Business Console ERP');
  const [existingSheetInput, setExistingSheetInput] = useState(config.linkedSpreadsheetId || '');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Explicit user confirmation states before any Google Sheets write or import
  const [confirmPushOpen, setConfirmPushOpen] = useState(false);
  const [importPreviewRows, setImportPreviewRows] = useState<HotQubeEnquiry[] | null>(null);

  if (!isOpen) return null;

  const activeCustomerSubsCount = subscriptions.filter((s) => s.unitCode !== 'IN00').length;

  const runAction = async (label: string, fn: () => Promise<void>) => {
    setBusyAction(label);
    setFeedback(null);
    try {
      await fn();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Operation failed. Please try again.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleGoogleSignIn = () =>
    runAction('auth', async () => {
      await onConnectGoogle();
      setFeedback({
        type: 'success',
        text: 'Google account connected for HotQube Firestore & Google Sheets sync.',
      });
    });

  const handleCreateSheet = () =>
    runAction('create', async () => {
      await onCreateSpreadsheet(newSheetTitle.trim() || 'HotQube VenuQ Business Console ERP');
      setFeedback({
        type: 'success',
        text: `Created Google Spreadsheet with tabs: ${HOTQUBE_SHEET_TABS.ENQUIRIES}, ${HOTQUBE_SHEET_TABS.QUOTATIONS}, and ${HOTQUBE_SHEET_TABS.SUBSCRIPTIONS}.`,
      });
    });

  const handleLinkSheet = () =>
    runAction('link', async () => {
      await onLinkSpreadsheet(existingSheetInput);
      setFeedback({
        type: 'success',
        text: 'Linked existing Google Spreadsheet and verified required tabs.',
      });
    });

  const handleConfirmedPush = () =>
    runAction('push', async () => {
      setConfirmPushOpen(false);
      const res = await onPushToSheets(subscriptions, propertyNamesByUnitCode);
      setFeedback({
        type: 'success',
        text: `Synced ${res.syncedCounts.enquiries} enquiries, ${res.syncedCounts.quotations} quotations, and ${res.syncedCounts.subscriptions} subscriptions to Google Sheets.`,
      });
    });

  const handleFetchImportPreview = () =>
    runAction('preview-import', async () => {
      const res = await onPreviewImport();
      if (res.enquiries.length === 0) {
        setFeedback({
          type: 'error',
          text: `No data rows found in the "${HOTQUBE_SHEET_TABS.ENQUIRIES}" tab.`,
        });
        return;
      }
      setImportPreviewRows(res.enquiries);
    });

  const handleConfirmImport = () => {
    if (!importPreviewRows) return;
    const { mergedCount } = onCommitImport(importPreviewRows);
    setImportPreviewRows(null);
    setFeedback({
      type: 'success',
      text: `Imported and merged ${mergedCount} enquiry record(s) from Google Sheets into HotQube CRM.`,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600/20 text-teal-300 border border-teal-500/30">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Cloud Storage &amp; Google Sheets Sync
              </h2>
              <p className="text-xs text-slate-300">
                Isolated HotQube Firestore + Google Sheets backup &amp; import
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="Close sync modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {feedback && (
            <div
              className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-rose-600" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {syncStatus.cloudError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-600" />
              <span>{syncStatus.cloudError}</span>
            </div>
          )}

          {/* Step 1: Google Account & Cloud Connection */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  1. Google Account &amp; Cloud Firestore
                </p>
                {syncStatus.googleUser ? (
                  <p className="mt-1 text-sm font-medium text-slate-900">
                    {syncStatus.googleUser.displayName || syncStatus.googleUser.email}{' '}
                    <span className="text-slate-500 font-normal">
                      · {syncStatus.googleUser.email}
                    </span>
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-slate-600">
                    Sign in with Google to sync HotQube ERP records to isolated Firestore &amp;
                    Google Sheets.
                  </p>
                )}
              </div>

              {syncStatus.googleUser ? (
                <div className="flex items-center gap-2">
                  {!syncStatus.hasSheetsToken && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleGoogleSignIn}
                      className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      Authorize Sheets Scope
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => runAction('signout', onDisconnectGoogle)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleGoogleSignIn}
                  className="inline-flex items-center gap-3 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 shadow-xs hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {busyAction === 'auth' ? (
                    <Loader2 className="h-4 w-4 animate-spin text-slate-600" />
                  ) : (
                    <svg className="h-4 w-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                  )}
                  <span>Sign in with Google</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-1 border-t border-slate-200/80">
              <span className="inline-flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-slate-500" />
                Firestore:{' '}
                <strong className={syncStatus.isFirestoreLive ? 'text-emerald-700' : 'text-slate-700'}>
                  {syncStatus.isFirestoreLive ? 'Live Isolated Sync' : 'Local Mode'}
                </strong>
              </span>
              <span>·</span>
              <span>
                Sheets OAuth Token:{' '}
                <strong className={syncStatus.hasSheetsToken ? 'text-emerald-700' : 'text-slate-700'}>
                  {syncStatus.hasSheetsToken ? 'Active (In-Memory)' : 'Not Authorized'}
                </strong>
              </span>
            </div>
          </div>

          {/* Step 2: Target Spreadsheet */}
          <div className="rounded-lg border border-slate-200 p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                2. Linked HotQube Google Spreadsheet
              </p>
              {config.linkedSpreadsheetUrl && (
                <a
                  href={config.linkedSpreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
                >
                  Open Spreadsheet
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            {config.linkedSpreadsheetId ? (
              <div className="rounded-lg border border-teal-200 bg-teal-50/60 px-4 py-3 text-sm">
                <div className="font-semibold text-slate-900">
                  {config.linkedSpreadsheetTitle || 'Linked HotQube Spreadsheet'}
                </div>
                <div className="mt-0.5 text-xs text-slate-600 font-mono truncate">
                  ID: {config.linkedSpreadsheetId}
                </div>
                {config.lastSheetSyncAt && (
                  <div className="mt-1 text-xs text-teal-800">
                    Last Sheet Sync: {new Date(config.lastSheetSyncAt).toLocaleString()}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-600">
                Create a brand-new HotQube ERP spreadsheet or link an existing Google Sheet by URL
                or ID. Required tabs ({HOTQUBE_SHEET_TABS.ENQUIRIES}, {HOTQUBE_SHEET_TABS.QUOTATIONS}
                , {HOTQUBE_SHEET_TABS.SUBSCRIPTIONS}) are created automatically.
              </p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                <label className="block text-xs font-medium text-slate-700">
                  Create New Spreadsheet
                </label>
                <input
                  type="text"
                  value={newSheetTitle}
                  onChange={(e) => setNewSheetTitle(e.target.value)}
                  placeholder="Spreadsheet title"
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-hidden"
                />
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleCreateSheet}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  {busyAction === 'create' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Create &amp; Link Sheet
                </button>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                <label className="block text-xs font-medium text-slate-700">
                  Link Existing Sheet URL or ID
                </label>
                <input
                  type="text"
                  value={existingSheetInput}
                  onChange={(e) => setExistingSheetInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-hidden"
                />
                <button
                  type="button"
                  disabled={busyAction !== null || !existingSheetInput.trim()}
                  onClick={handleLinkSheet}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                >
                  {busyAction === 'link' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                  Verify &amp; Link Sheet
                </button>
              </div>
            </div>
          </div>

          {/* Step 3: Push & Import Actions */}
          <div className="rounded-lg border border-slate-200 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              3. Sync Actions
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busyAction !== null || !config.linkedSpreadsheetId}
                onClick={() => setConfirmPushOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {busyAction === 'push' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UploadCloud className="h-4 w-4" />
                )}
                Push All Data to Google Sheets
              </button>

              <button
                type="button"
                disabled={busyAction !== null || !config.linkedSpreadsheetId}
                onClick={handleFetchImportPreview}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {busyAction === 'preview-import' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <DownloadCloud className="h-4 w-4" />
                )}
                Import Enquiries from Sheet
              </button>
            </div>

            {/* Explicit Push Confirmation Panel */}
            {confirmPushOpen && (
              <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-4 space-y-3">
                <div className="text-sm font-semibold text-amber-950">
                  Confirm Google Sheets Write
                </div>
                <p className="text-xs text-amber-900 leading-relaxed">
                  You are about to overwrite the following tabs in{' '}
                  <strong>{config.linkedSpreadsheetTitle || config.linkedSpreadsheetId}</strong>:
                </p>
                <ul className="text-xs text-amber-950 space-y-1 font-mono tabular-nums">
                  <li>
                    • {HOTQUBE_SHEET_TABS.ENQUIRIES}: {enquiries.length} row(s)
                  </li>
                  <li>
                    • {HOTQUBE_SHEET_TABS.QUOTATIONS}: {quotations.length} row(s)
                  </li>
                  <li>
                    • {HOTQUBE_SHEET_TABS.SUBSCRIPTIONS}: {activeCustomerSubsCount} row(s)
                  </li>
                </ul>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setConfirmPushOpen(false)}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmedPush}
                    className="rounded-md bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    Confirm &amp; Push Now
                  </button>
                </div>
              </div>
            )}

            {/* Explicit Import Confirmation Panel */}
            {importPreviewRows && (
              <div className="mt-3 rounded-lg border border-teal-300 bg-teal-50 p-4 space-y-3">
                <div className="text-sm font-semibold text-teal-950">
                  Confirm Import from &ldquo;{HOTQUBE_SHEET_TABS.ENQUIRIES}&rdquo;
                </div>
                <p className="text-xs text-teal-900">
                  Found <strong className="font-mono">{importPreviewRows.length}</strong> enquiry
                  row(s). Matching IDs or Enquiry Refs will be updated; new rows will be added
                  without deleting existing enquiries.
                </p>
                <div className="max-h-36 overflow-y-auto rounded border border-teal-200 bg-white divide-y divide-slate-100 text-xs">
                  {importPreviewRows.slice(0, 8).map((row) => (
                    <div key={row.id} className="flex items-center justify-between px-3 py-1.5">
                      <span className="font-medium text-slate-800 truncate">
                        {row.propertyName}
                      </span>
                      <span className="font-mono text-slate-500 shrink-0 ml-2">
                        {row.refNo} · {row.stage}
                      </span>
                    </div>
                  ))}
                  {importPreviewRows.length > 8 && (
                    <div className="px-3 py-1.5 text-slate-500">
                      + {importPreviewRows.length - 8} more row(s)
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setImportPreviewRows(null)}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmImport}
                    className="rounded-md bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    Import &amp; Merge Enquiries
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
