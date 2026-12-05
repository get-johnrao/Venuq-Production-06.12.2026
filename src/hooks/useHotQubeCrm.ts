import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { PropertySubscriptionRecord } from '../types';
import type {
  HotQubeActivityType,
  HotQubeEnquiry,
  HotQubeLifecycleStage,
  HotQubeQuotation,
  HotQubeQuotationStatus,
  HotQubeWorkspaceConfig,
} from '../types/hotqubeCrm';
import {
  DEFAULT_HOTQUBE_WORKSPACE_CONFIG,
  generateNextEnquiryRef,
  generateNextQuotationRef,
} from '../utils/hotqubeCrmEngine';
import {
  isPrefilledHotQubeDemoQuotation,
  runOneTimeHotQubeCrmCleanup,
  stripPrefilledHotQubeEnquiries,
  stripPrefilledHotQubeQuotations,
} from '../utils/propertyCleanSlate';
import {
  getInMemorySheetsToken,
  isAuthorizedHotQubeGoogleUser,
  saveHotQubeConfigToFirestore,
  saveHotQubeEnquiryToFirestore,
  saveHotQubeQuotationToFirestore,
  deleteHotQubeQuotationFromFirestore,
  signInHotQubeWithGoogle,
  signOutHotQubeGoogle,
  subscribeHotQubeAuth,
  subscribeHotQubeCollections,
  testHotQubeFirestoreConnection,
} from '../utils/hotqubeFirebase';
import {
  SheetsApiError,
  createHotQubeSpreadsheet,
  extractSpreadsheetIdFromInput,
  fetchEnquiriesFromSheet,
  inspectAndEnsureHotQubeTabs,
  pushHotQubeDataToSheet,
  type SpreadsheetMetadataResult,
} from '../utils/hotqubeSheetsSync';

const STORAGE_KEY_ENQUIRIES = 'hotqube_erp_v1_enquiries';
const STORAGE_KEY_QUOTATIONS = 'hotqube_erp_v1_quotations';
const STORAGE_KEY_CONFIG = 'hotqube_erp_v1_config';

function getTodayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function loadJson<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback();
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

export interface HotQubeSyncStatus {
  googleUser: User | null;
  isAuthorizedCloudAdmin: boolean;
  isFirestoreLive: boolean;
  hasSheetsToken: boolean;
  cloudError: string | null;
  lastSyncedAt: string | null;
}

let hotQubeCleanupExecuted = false;
function ensureHotQubeCrmCleanupOnce() {
  if (hotQubeCleanupExecuted || typeof window === 'undefined') return;
  hotQubeCleanupExecuted = true;
  runOneTimeHotQubeCrmCleanup({
    storage: window.localStorage,
    enquiriesKey: STORAGE_KEY_ENQUIRIES,
    quotationsKey: STORAGE_KEY_QUOTATIONS,
  });
}

export function useHotQubeCrm(actorName = 'HotQube Proprietor') {
  const [enquiries, setEnquiries] = useState<HotQubeEnquiry[]>(() => {
    ensureHotQubeCrmCleanupOnce();
    return stripPrefilledHotQubeEnquiries(loadJson<HotQubeEnquiry[]>(STORAGE_KEY_ENQUIRIES, () => []));
  });
  const [quotations, setQuotations] = useState<HotQubeQuotation[]>(() => {
    ensureHotQubeCrmCleanupOnce();
    return stripPrefilledHotQubeQuotations(
      loadJson<HotQubeQuotation[]>(STORAGE_KEY_QUOTATIONS, () => [])
    );
  });
  const [config, setConfig] = useState<HotQubeWorkspaceConfig>(() =>
    loadJson(STORAGE_KEY_CONFIG, () => DEFAULT_HOTQUBE_WORKSPACE_CONFIG)
  );

  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [isFirestoreLive, setIsFirestoreLive] = useState(false);
  const [hasSheetsToken, setHasSheetsToken] = useState(Boolean(getInMemorySheetsToken()));
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const enquiriesRef = useRef(enquiries);
  const quotationsRef = useRef(quotations);
  const configRef = useRef(config);
  const hasSeededCloudRef = useRef(false);

  useEffect(() => {
    enquiriesRef.current = enquiries;
    try {
      localStorage.setItem(STORAGE_KEY_ENQUIRIES, JSON.stringify(enquiries));
    } catch {
      // ignore storage quota
    }
  }, [enquiries]);

  useEffect(() => {
    quotationsRef.current = quotations;
    try {
      localStorage.setItem(STORAGE_KEY_QUOTATIONS, JSON.stringify(quotations));
    } catch {
      // ignore storage quota
    }
  }, [quotations]);

  useEffect(() => {
    configRef.current = config;
    try {
      localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(config));
    } catch {
      // ignore storage quota
    }
  }, [config]);

  useEffect(() => {
    let active = true;
    testHotQubeFirestoreConnection().then((res) => {
      if (active && !res.reachable && res.message) {
        setCloudError(res.message);
      }
    });

    const unsubAuth = subscribeHotQubeAuth((user) => {
      setGoogleUser(user);
      setHasSheetsToken(Boolean(getInMemorySheetsToken()));
      if (!user) {
        setIsFirestoreLive(false);
      }
    });

    return () => {
      active = false;
      unsubAuth();
    };
  }, []);

  const isAuthorizedCloudAdmin = isAuthorizedHotQubeGoogleUser(googleUser);

  // Attach isolated Firestore real-time listeners only when authorized SuperAdmin is signed in
  useEffect(() => {
    if (!isAuthorizedCloudAdmin) {
      setIsFirestoreLive(false);
      return;
    }

    setCloudError(null);
    const unsub = subscribeHotQubeCollections({
      onEnquiries: (remoteEnquiries) => {
        setIsFirestoreLive(true);
        setLastSyncedAt(new Date().toISOString());
        const cleanedRemote = stripPrefilledHotQubeEnquiries(remoteEnquiries);
        if (cleanedRemote.length > 0) {
          setEnquiries(cleanedRemote);
        } else if (!hasSeededCloudRef.current && enquiriesRef.current.length > 0) {
          hasSeededCloudRef.current = true;
          Promise.all(enquiriesRef.current.map((e) => saveHotQubeEnquiryToFirestore(e))).catch(
            () => {}
          );
        } else {
          setEnquiries([]);
        }
      },
      onQuotations: (remoteQuotations) => {
        const legacyDemoQuotes = remoteQuotations.filter((q) => isPrefilledHotQubeDemoQuotation(q));
        if (legacyDemoQuotes.length > 0) {
          Promise.all(
            legacyDemoQuotes.map((q) => deleteHotQubeQuotationFromFirestore(q.id))
          ).catch(() => {});
        }
        const cleanedRemote = stripPrefilledHotQubeQuotations(remoteQuotations);
        if (cleanedRemote.length > 0) {
          setQuotations(cleanedRemote);
        } else if (quotationsRef.current.length > 0) {
          Promise.all(quotationsRef.current.map((q) => saveHotQubeQuotationToFirestore(q))).catch(
            () => {}
          );
        } else {
          setQuotations([]);
        }
      },
      onConfig: (remoteConfig) => {
        if (remoteConfig) {
          setConfig({
            ...DEFAULT_HOTQUBE_WORKSPACE_CONFIG,
            ...remoteConfig,
            plans: {
              ...DEFAULT_HOTQUBE_WORKSPACE_CONFIG.plans,
              ...(remoteConfig.plans || {}),
            },
          });
        } else {
          saveHotQubeConfigToFirestore(configRef.current).catch(() => {});
        }
      },
      onError: (info) => {
        setCloudError(
          info.error.includes('permission')
            ? 'Firestore permission denied. Verify you signed in with the authorized HotQube SuperAdmin Google account.'
            : info.error
        );
      },
    });

    return () => unsub();
  }, [isAuthorizedCloudAdmin]);

  const persistEnquiry = useCallback(
    async (record: HotQubeEnquiry) => {
      if (!isAuthorizedCloudAdmin) return;
      try {
        await saveHotQubeEnquiryToFirestore(record);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : 'Failed to sync enquiry to Firestore.');
      }
    },
    [isAuthorizedCloudAdmin]
  );

  const persistQuotation = useCallback(
    async (record: HotQubeQuotation) => {
      if (!isAuthorizedCloudAdmin) return;
      try {
        await saveHotQubeQuotationToFirestore(record);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : 'Failed to sync quotation to Firestore.');
      }
    },
    [isAuthorizedCloudAdmin]
  );

  const persistConfig = useCallback(
    async (record: HotQubeWorkspaceConfig) => {
      if (!isAuthorizedCloudAdmin) return;
      try {
        await saveHotQubeConfigToFirestore(record);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : 'Failed to sync settings to Firestore.');
      }
    },
    [isAuthorizedCloudAdmin]
  );

  const createEnquiry = useCallback(
    (
      draft: Omit<
        HotQubeEnquiry,
        'id' | 'refNo' | 'activities' | 'quotationIds' | 'createdAt' | 'updatedAt'
      >
    ): HotQubeEnquiry => {
      const nowIso = new Date().toISOString();
      const id = `hq-enq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const refNo = generateNextEnquiryRef(enquiriesRef.current);
      const created: HotQubeEnquiry = {
        ...draft,
        id,
        refNo,
        activities: [
          {
            id: `act-${Date.now()}`,
            timestamp: nowIso,
            type: 'ENQUIRY_CREATED',
            title: `Enquiry registered (${draft.leadSource})`,
            notes: draft.requirementsSummary ? draft.requirementsSummary.slice(0, 220) : undefined,
            actor: actorName,
          },
        ],
        quotationIds: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setEnquiries((prev) => [created, ...prev]);
      void persistEnquiry(created);
      return created;
    },
    [actorName, persistEnquiry]
  );

  const updateEnquiry = useCallback(
    (updated: HotQubeEnquiry) => {
      const next: HotQubeEnquiry = {
        ...updated,
        updatedAt: new Date().toISOString(),
      };
      setEnquiries((prev) => prev.map((e) => (e.id === next.id ? next : e)));
      void persistEnquiry(next);
    },
    [persistEnquiry]
  );

  const changeEnquiryStage = useCallback(
    (enquiryId: string, nextStage: HotQubeLifecycleStage, note?: string) => {
      const nowIso = new Date().toISOString();
      let updatedRecord: HotQubeEnquiry | null = null;
      setEnquiries((prev) =>
        prev.map((e) => {
          if (e.id !== enquiryId) return e;
          const prevStage = e.stage;
          const isHoldOrLost = ['On Hold', 'Lost', 'Not Interested', 'Future Prospect'].includes(
            nextStage
          );
          const next: HotQubeEnquiry = {
            ...e,
            stage: nextStage,
            lostOrHoldReason: isHoldOrLost && note ? note : e.lostOrHoldReason,
            trialStartDate:
              nextStage === 'Trial Active' && !e.trialStartDate ? getTodayIso() : e.trialStartDate,
            activities: [
              ...e.activities,
              {
                id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                timestamp: nowIso,
                type: 'STAGE_CHANGE',
                title: `Stage updated: ${prevStage} → ${nextStage}`,
                notes: note || undefined,
                actor: actorName,
              },
            ],
            updatedAt: nowIso,
          };
          updatedRecord = next;
          return next;
        })
      );
      if (updatedRecord) {
        void persistEnquiry(updatedRecord);
      }
    },
    [actorName, persistEnquiry]
  );

  const logEnquiryActivity = useCallback(
    (
      enquiryId: string,
      payload: {
        type: HotQubeActivityType;
        title: string;
        notes?: string;
        nextFollowUpDate?: string;
        nextFollowUpTime?: string;
        nextFollowUpAction?: string;
        demoDate?: string;
      }
    ) => {
      const nowIso = new Date().toISOString();
      const todayIso = getTodayIso();
      let updatedRecord: HotQubeEnquiry | null = null;
      setEnquiries((prev) =>
        prev.map((e) => {
          if (e.id !== enquiryId) return e;
          const next: HotQubeEnquiry = {
            ...e,
            lastContactDate: todayIso,
            nextFollowUpDate:
              payload.nextFollowUpDate !== undefined
                ? payload.nextFollowUpDate || undefined
                : e.nextFollowUpDate,
            nextFollowUpTime:
              payload.nextFollowUpTime !== undefined
                ? payload.nextFollowUpTime || undefined
                : e.nextFollowUpTime,
            nextFollowUpAction:
              payload.nextFollowUpAction !== undefined
                ? payload.nextFollowUpAction || undefined
                : e.nextFollowUpAction,
            demoDate: payload.demoDate !== undefined ? payload.demoDate || undefined : e.demoDate,
            activities: [
              ...e.activities,
              {
                id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                timestamp: nowIso,
                type: payload.type,
                title: payload.title,
                notes: payload.notes || undefined,
                actor: actorName,
              },
            ],
            updatedAt: nowIso,
          };
          updatedRecord = next;
          return next;
        })
      );
      if (updatedRecord) {
        void persistEnquiry(updatedRecord);
      }
    },
    [actorName, persistEnquiry]
  );

  const saveQuotation = useCallback(
    (
      draft: Omit<HotQubeQuotation, 'id' | 'refNo' | 'createdAt' | 'updatedAt'> & {
        id?: string;
        refNo?: string;
        createdAt?: string;
      },
      options?: { bumpRevision?: boolean }
    ): HotQubeQuotation => {
      const nowIso = new Date().toISOString();
      const isExisting = Boolean(draft.id && quotationsRef.current.some((q) => q.id === draft.id));
      const existingQ = isExisting
        ? quotationsRef.current.find((q) => q.id === draft.id)
        : undefined;

      const id =
        isExisting && draft.id
          ? draft.id
          : `hq-qtn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const refNo =
        draft.refNo || existingQ?.refNo || generateNextQuotationRef(quotationsRef.current);
      const revision = options?.bumpRevision
        ? (existingQ?.revision || draft.revision || 1) + 1
        : draft.revision || existingQ?.revision || 1;

      const record: HotQubeQuotation = {
        ...draft,
        id,
        refNo,
        revision,
        createdAt: existingQ?.createdAt || draft.createdAt || nowIso,
        updatedAt: nowIso,
      };

      setQuotations((prev) => {
        const exists = prev.some((q) => q.id === record.id);
        return exists ? prev.map((q) => (q.id === record.id ? record : q)) : [record, ...prev];
      });
      void persistQuotation(record);

      // Link quotation to parent enquiry and log activity
      if (record.enquiryId) {
        let linkedEnquiry: HotQubeEnquiry | null = null;
        setEnquiries((prev) =>
          prev.map((e) => {
            if (e.id !== record.enquiryId) return e;
            const hasId = (e.quotationIds || []).includes(record.id);
            const shouldAdvanceStage =
              record.status === 'Sent' &&
              ['Enquiry Received', 'Lead Qualification', 'Demonstration'].includes(e.stage);
            const next: HotQubeEnquiry = {
              ...e,
              stage: shouldAdvanceStage ? 'Quotation Sent' : e.stage,
              estimatedMonthlyValue: record.summary.effectiveMonthlySubscription,
              quotationIds: hasId ? e.quotationIds : [...(e.quotationIds || []), record.id],
              activities: [
                ...e.activities,
                {
                  id: `act-qtn-${Date.now()}`,
                  timestamp: nowIso,
                  type: 'QUOTATION',
                  title: `${record.status === 'Sent' ? 'Quotation sent' : 'Quotation saved'}: ${
                    record.refNo
                  } (Rev ${record.revision})`,
                  notes: `${record.tier} Plan · ${record.hallCount} halls · ${record.billingPeriodMonths}M`,
                  actor: actorName,
                },
              ],
              updatedAt: nowIso,
            };
            linkedEnquiry = next;
            return next;
          })
        );
        if (linkedEnquiry) {
          void persistEnquiry(linkedEnquiry);
        }
      }

      return record;
    },
    [actorName, persistEnquiry, persistQuotation]
  );

  const updateQuotationStatus = useCallback(
    (quotationId: string, status: HotQubeQuotationStatus) => {
      const nowIso = new Date().toISOString();
      let updatedQ: HotQubeQuotation | null = null;
      setQuotations((prev) =>
        prev.map((q) => {
          if (q.id !== quotationId) return q;
          updatedQ = { ...q, status, updatedAt: nowIso };
          return updatedQ;
        })
      );
      if (updatedQ) {
        void persistQuotation(updatedQ);
      }
    },
    [persistQuotation]
  );

  const deleteQuotation = useCallback(
    async (quotationId: string) => {
      setQuotations((prev) => prev.filter((q) => q.id !== quotationId));
      if (isAuthorizedCloudAdmin) {
        try {
          await deleteHotQubeQuotationFromFirestore(quotationId);
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Failed to remove quotation.');
        }
      }
    },
    [isAuthorizedCloudAdmin]
  );

  const updateWorkspaceConfig = useCallback(
    (updater: (prev: HotQubeWorkspaceConfig) => HotQubeWorkspaceConfig) => {
      const next: HotQubeWorkspaceConfig = {
        ...updater(configRef.current),
        updatedAt: new Date().toISOString(),
      };
      setConfig(next);
      void persistConfig(next);
    },
    [persistConfig]
  );

  const connectGoogleWorkspace = useCallback(async () => {
    setCloudError(null);
    const res = await signInHotQubeWithGoogle(true);
    setGoogleUser(res.user);
    setHasSheetsToken(Boolean(res.sheetsAccessToken));
    if (!res.isAuthorizedSuperAdmin) {
      setCloudError(
        `Signed in as ${res.user.email || 'unknown'}. Google Sheets sync works with your account, while Firestore cloud sync requires Get.johnrao@gmail.com.`
      );
    }
    return res;
  }, []);

  const disconnectGoogleWorkspace = useCallback(async () => {
    await signOutHotQubeGoogle();
    setGoogleUser(null);
    setHasSheetsToken(false);
    setIsFirestoreLive(false);
  }, []);

  const requireSheetsToken = useCallback(async (): Promise<string> => {
    const existing = getInMemorySheetsToken();
    if (existing) return existing;
    const res = await connectGoogleWorkspace();
    if (!res.sheetsAccessToken) {
      throw new Error('Google Sheets permission was not granted. Please sign in and allow Sheets access.');
    }
    return res.sheetsAccessToken;
  }, [connectGoogleWorkspace]);

  const createAndLinkSpreadsheet = useCallback(
    async (title: string): Promise<SpreadsheetMetadataResult> => {
      const token = await requireSheetsToken();
      const created = await createHotQubeSpreadsheet(token, title);
      updateWorkspaceConfig((prev) => ({
        ...prev,
        linkedSpreadsheetId: created.spreadsheetId,
        linkedSpreadsheetTitle: created.title,
        linkedSpreadsheetUrl: created.spreadsheetUrl,
      }));
      return created;
    },
    [requireSheetsToken, updateWorkspaceConfig]
  );

  const linkExistingSpreadsheet = useCallback(
    async (urlOrId: string): Promise<SpreadsheetMetadataResult> => {
      const spreadsheetId = extractSpreadsheetIdFromInput(urlOrId);
      if (!spreadsheetId) {
        throw new Error('Please paste a valid Google Spreadsheet URL or Spreadsheet ID.');
      }
      const token = await requireSheetsToken();
      const meta = await inspectAndEnsureHotQubeTabs(token, spreadsheetId);
      updateWorkspaceConfig((prev) => ({
        ...prev,
        linkedSpreadsheetId: meta.spreadsheetId,
        linkedSpreadsheetTitle: meta.title,
        linkedSpreadsheetUrl: meta.spreadsheetUrl,
      }));
      return meta;
    },
    [requireSheetsToken, updateWorkspaceConfig]
  );

  const executePushToGoogleSheets = useCallback(
    async (
      subscriptions: PropertySubscriptionRecord[],
      propertyNamesByUnitCode?: Record<string, string>
    ) => {
      const spreadsheetId = configRef.current.linkedSpreadsheetId;
      if (!spreadsheetId) {
        throw new Error('No Google Spreadsheet is linked yet.');
      }
      const token = await requireSheetsToken();
      try {
        const result = await pushHotQubeDataToSheet(token, spreadsheetId, {
          enquiries: enquiriesRef.current,
          quotations: quotationsRef.current,
          subscriptions,
          propertyNamesByUnitCode,
        });
        const syncedIso = new Date().toISOString();
        updateWorkspaceConfig((prev) => ({
          ...prev,
          linkedSpreadsheetTitle: result.metadata.title,
          linkedSpreadsheetUrl: result.metadata.spreadsheetUrl,
          lastSheetSyncAt: syncedIso,
        }));
        return result;
      } catch (err) {
        if (err instanceof SheetsApiError && (err.status === 401 || err.status === 403)) {
          setHasSheetsToken(false);
        }
        throw err;
      }
    },
    [requireSheetsToken, updateWorkspaceConfig]
  );

  const previewImportFromGoogleSheets = useCallback(async () => {
    const spreadsheetId = configRef.current.linkedSpreadsheetId;
    if (!spreadsheetId) {
      throw new Error('No Google Spreadsheet is linked yet.');
    }
    const token = await requireSheetsToken();
    try {
      return await fetchEnquiriesFromSheet(token, spreadsheetId);
    } catch (err) {
      if (err instanceof SheetsApiError && (err.status === 401 || err.status === 403)) {
        setHasSheetsToken(false);
      }
      throw err;
    }
  }, [requireSheetsToken]);

  const commitImportEnquiriesFromSheet = useCallback(
    (importedEnquiries: HotQubeEnquiry[]) => {
      const existingById = new Map<string, HotQubeEnquiry>(
        enquiriesRef.current.map((e) => [e.id, e])
      );
      const existingByRef = new Map<string, HotQubeEnquiry>(
        enquiriesRef.current.map((e) => [e.refNo, e])
      );
      const mergedList = [...enquiriesRef.current];
      const changed: HotQubeEnquiry[] = [];

      for (const imp of importedEnquiries) {
        const match = existingById.get(imp.id) || existingByRef.get(imp.refNo);
        if (match) {
          const merged: HotQubeEnquiry = {
            ...match,
            ...imp,
            id: match.id,
            activities: match.activities,
            attachments: match.attachments,
            quotationIds: match.quotationIds,
            createdAt: match.createdAt,
            updatedAt: new Date().toISOString(),
          };
          const idx = mergedList.findIndex((x) => x.id === match.id);
          if (idx >= 0) mergedList[idx] = merged;
          changed.push(merged);
        } else {
          mergedList.unshift(imp);
          changed.push(imp);
        }
      }

      setEnquiries(mergedList);
      changed.forEach((rec) => {
        void persistEnquiry(rec);
      });
      updateWorkspaceConfig((prev) => ({
        ...prev,
        lastSheetSyncAt: new Date().toISOString(),
      }));
      return { mergedCount: changed.length };
    },
    [persistEnquiry, updateWorkspaceConfig]
  );

  const syncStatus: HotQubeSyncStatus = {
    googleUser,
    isAuthorizedCloudAdmin,
    isFirestoreLive,
    hasSheetsToken,
    cloudError,
    lastSyncedAt,
  };

  return {
    enquiries,
    quotations,
    config,
    syncStatus,
    createEnquiry,
    updateEnquiry,
    changeEnquiryStage,
    logEnquiryActivity,
    saveQuotation,
    updateQuotationStatus,
    deleteQuotation,
    updateWorkspaceConfig,
    connectGoogleWorkspace,
    disconnectGoogleWorkspace,
    createAndLinkSpreadsheet,
    linkExistingSpreadsheet,
    executePushToGoogleSheets,
    previewImportFromGoogleSheets,
    commitImportEnquiriesFromSheet,
  };
}
