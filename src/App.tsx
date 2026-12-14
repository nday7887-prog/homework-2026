import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Code2,
  Crown,
  Edit3,
  Eye,
  FileDown,
  FileUp,
  FolderOpen,
  ImageDown,
  Loader2,
  Printer,
  Save,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { A4PreviewPanel } from './components/A4PreviewPanel';
import { AdminPortalModal } from './components/AdminPortalModal';
import { type AuthErrorState } from './components/AuthErrorBanner';
import { DuplicateFinderModal } from './components/DuplicateFinderModal';
import { EditorPanel } from './components/EditorPanel';
import { ImportModal } from './components/ImportModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PromptModal } from './components/PromptModal';
import { SavedWorksheetsModal } from './components/SavedWorksheetsModal';
import { ToastContainer } from './components/ToastContainer';
import { auth, googleProvider } from './firebase';
import firebaseConfig from '../firebase-applet-config.json';
import {
  AdminAccessState,
  fetchMyAdminAccess,
  listAdminRequestsForSuperAdmin,
} from './services/adminService';
import {
  SavedWorksheetRecord,
  createBlankWorksheet,
  deleteCloudWorksheet,
  deleteLocalWorksheet,
  getScopedAutosaveKey,
  getScopedCustomDocTypesKey,
  listCloudWorksheets,
  listLocalWorksheets,
  saveCloudWorksheet,
  saveLocalWorksheet,
  upsertCloudListRecord,
} from './services/worksheetStorage';
import {
  DEFAULT_DOC_TYPES,
  Question,
  QuestionType,
  ToastItem,
  WorksheetData,
  WorksheetMeta,
  getSampleData,
  normalizeSectionsToTen,
  rebalanceQuestionPoints,
} from './types/worksheet';
import { downloadWorksheetImage, downloadWorksheetPdf } from './utils/exportCapture';
import { findInternalDuplicates } from './utils/duplicateFinder';
import { exportStandaloneHTML } from './utils/worksheetIO';

const EMPTY_ADMIN_ACCESS: AdminAccessState = {
  isSuperAdmin: false,
  isApprovedAdmin: false,
  profile: null,
  request: null,
};

function isEmbeddedInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function formatGoogleAuthError(error: unknown): {
  state: AuthErrorState | null;
  toastMessage: string;
  toastType: 'error' | 'info';
} {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const hostname =
    typeof window !== 'undefined' ? window.location.hostname || window.location.origin : '';
  const isInIframe = typeof window !== 'undefined' ? isEmbeddedInIframe() : false;
  const consoleUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      state: null,
      toastMessage: 'ការចូលគណនី Google ត្រូវបានបោះបង់។',
      toastType: 'info',
    };
  }

  let message = 'មិនអាចភ្ជាប់គណនី Google បានទេ។ សូមពិនិត្យការតភ្ជាប់អ៊ីនធឺណិត ហើយសាកល្បងម្តងទៀត។';

  if (code === 'auth/unauthorized-domain') {
    message = `គេហទំព័រ (${hostname}) មិនទាន់ត្រូវបានអនុញ្ញាតក្នុង Firebase Authentication នៅឡើយទេ។`;
  } else if (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported'
  ) {
    message = isInIframe
      ? 'កម្មវិធីរុករកបានបិទផ្ទាំងចូលគណនី (Popup) នៅក្នុងផ្ទាំង Preview នេះ។ សូមអនុញ្ញាត Popup ឬបើកកម្មវិធីក្នុងផ្ទាំងពេញ។'
      : 'កម្មវិធីរុករកបានបិទផ្ទាំង Popup។ សូមអនុញ្ញាត Popup ឬចុចប៊ូតុងចូលតាមទំព័រពេញ (Redirect) ខាងក្រោម។';
  } else if (code === 'auth/network-request-failed') {
    message = 'ការតភ្ជាប់បណ្តាញមានបញ្ហា ឬកម្មវិធីទប់ស្កាត់ការផ្សាយពាណិជ្ជកម្មកំពុងរារាំង Google Sign-In។';
  } else if (code === 'auth/user-disabled') {
    message = 'គណនី Google នេះត្រូវបានបិទដំណើរការ។';
  }

  return {
    state: {
      code,
      message,
      hostname,
      isInIframe,
      consoleUrl,
    },
    toastMessage: code === 'auth/unauthorized-domain'
      ? `Domain (${hostname}) មិនទាន់បានអនុញ្ញាតក្នុង Firebase Auth ទេ។`
      : message,
    toastType: 'error',
  };
}

function loadScopedCustomDocTypes(uid?: string | null): string[] {
  try {
    const raw = localStorage.getItem(getScopedCustomDocTypesKey(uid));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
      }
    }
  } catch {
    // ignore
  }
  return [];
}

function loadScopedWorksheet(uid?: string | null): WorksheetData | null {
  try {
    const saved = localStorage.getItem(getScopedAutosaveKey(uid));
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && parsed.meta && Array.isArray(parsed.sections)) {
        return {
          ...(parsed as WorksheetData),
          sections: normalizeSectionsToTen(parsed.sections),
        };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function loadInitialWorksheet(): WorksheetData {
  return loadScopedWorksheet(null) || getSampleData();
}

export default function App() {
  const [worksheetState, setWorksheetState] = useState<WorksheetData>(loadInitialWorksheet);
  const [customDocTypes, setCustomDocTypes] = useState<string[]>(() => loadScopedCustomDocTypes(null));
  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [mobileTab, setMobileTab] = useState<'editor' | 'preview'>('editor');
  const [promptModalOpen, setPromptModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [savedModalOpen, setSavedModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [duplicateModalOpen, setDuplicateModalOpen] = useState(false);
  const [highlightedQuestionId, setHighlightedQuestionId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<AuthErrorState | null>(null);
  const [adminAccess, setAdminAccess] = useState<AdminAccessState>(EMPTY_ADMIN_ACCESS);
  const [loadingAccess, setLoadingAccess] = useState(false);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [cloudWorksheets, setCloudWorksheets] = useState<SavedWorksheetRecord[]>([]);
  const [localWorksheets, setLocalWorksheets] = useState<SavedWorksheetRecord[]>(() =>
    listLocalWorksheets(null)
  );
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [savingDoc, setSavingDoc] = useState(false);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [activeDocSource, setActiveDocSource] = useState<'cloud' | 'local' | null>(null);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'image' | null>(null);

  const documentRef = useRef<HTMLDivElement | null>(null);
  const latestWorksheetRef = useRef<WorksheetData>(worksheetState);
  const lastSyncedJsonRef = useRef<string>(JSON.stringify(worksheetState));
  const hasUserEditedRef = useRef<boolean>(false);
  const justSignedInRef = useRef<boolean>(false);
  const activeDocIdRef = useRef<string | null>(null);
  const activeDocSourceRef = useRef<'cloud' | 'local' | null>(null);
  const currentScopeUidRef = useRef<string | null>(null);

  latestWorksheetRef.current = worksheetState;
  activeDocIdRef.current = activeDocId;
  activeDocSourceRef.current = activeDocSource;

  useEffect(() => {
    if (!authReady && !hasUserEditedRef.current) return;
    try {
      localStorage.setItem(
        getScopedAutosaveKey(user?.uid ?? null),
        JSON.stringify(worksheetState)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [worksheetState, authReady, user]);

  useEffect(() => {
    if (!authReady) return;
    try {
      localStorage.setItem(
        getScopedCustomDocTypesKey(user?.uid ?? null),
        JSON.stringify(customDocTypes)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [customDocTypes, authReady, user]);

  const notify = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  const persistActiveCloudId = useCallback((uid: string, docId: string | null) => {
    try {
      const key = `khmer_worksheet_active_cloud_${uid}`;
      if (docId) {
        localStorage.setItem(key, docId);
      } else {
        localStorage.removeItem(key);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const readStoredActiveCloudId = useCallback((uid: string): string | null => {
    try {
      return localStorage.getItem(`khmer_worksheet_active_cloud_${uid}`);
    } catch {
      return null;
    }
  }, []);

  const refreshCloudWorksheets = useCallback(
    async (uid: string): Promise<SavedWorksheetRecord[]> => {
      setLoadingCloud(true);
      try {
        const items = await listCloudWorksheets(uid);
        setCloudWorksheets(items);
        return items;
      } catch {
        notify('មិនអាចទាញយកឯកសារពី Cloud បានទេ។', 'error');
        return [];
      } finally {
        setLoadingCloud(false);
      }
    },
    [notify]
  );

  const refreshPendingCount = useCallback(async (isSuperAdmin: boolean) => {
    if (!isSuperAdmin) {
      setPendingRequestCount(0);
      return;
    }
    try {
      const list = await listAdminRequestsForSuperAdmin();
      setPendingRequestCount(list.filter((r) => r.status === 'pending').length);
    } catch {
      // ignore badge count failure
    }
  }, []);

  const handleRefreshAdminAccess = useCallback(async () => {
    if (!user) return;
    setLoadingAccess(true);
    try {
      const access = await fetchMyAdminAccess(user);
      setAdminAccess(access);
      if (access.isSuperAdmin) {
        void refreshPendingCount(true);
      }
      if (access.isApprovedAdmin) {
        await refreshCloudWorksheets(user.uid);
        notify('គណនី Admin របស់អ្នកសកម្មរួចរាល់! ទិន្នន័យ Cloud ដំណើរការធម្មតា។');
      } else if (access.request?.status === 'pending') {
        notify('សំណើនៅកំពុងរង់ចាំការអនុម័តពី Super Admin។', 'info');
      } else if (access.request?.status === 'rejected') {
        notify('សំណើត្រូវបានបដិសេធ — សូមពិនិត្យកំណត់សម្គាល់។', 'info');
      }
    } catch {
      notify('មិនអាចពិនិត្យស្ថានភាព Admin បានទេ។', 'error');
    } finally {
      setLoadingAccess(false);
    }
  }, [user, refreshPendingCount, refreshCloudWorksheets, notify]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      const prevUid = currentScopeUidRef.current;
      const nextUid = nextUser?.uid ?? null;
      const accountChanged = prevUid !== nextUid;
      currentScopeUidRef.current = nextUid;

      setUser(nextUser);
      setAuthReady(true);
      setLocalWorksheets(listLocalWorksheets(nextUid));
      setCustomDocTypes(loadScopedCustomDocTypes(nextUid));

      if (!nextUser) {
        justSignedInRef.current = false;
        setCloudWorksheets([]);
        setAdminAccess(EMPTY_ADMIN_ACCESS);
        setPendingRequestCount(0);
        if (prevUid !== null) {
          const guestDraft = loadScopedWorksheet(null) || getSampleData();
          lastSyncedJsonRef.current = JSON.stringify(guestDraft);
          hasUserEditedRef.current = false;
          setWorksheetState(guestDraft);
          setActiveDocId(null);
          setActiveDocSource(null);
        }
        return;
      }

      setAuthError(null);
      setSigningIn(false);

      if (accountChanged) {
        setCloudWorksheets([]);
        setActiveDocId(null);
        setActiveDocSource(null);
      }

      void (async () => {
        setLoadingAccess(true);
        let access = EMPTY_ADMIN_ACCESS;
        try {
          access = await fetchMyAdminAccess(nextUser);
        } catch {
          access = EMPTY_ADMIN_ACCESS;
          notify(
            'មិនអាចផ្ទៀងផ្ទាត់សិទ្ធិ Admin ពី Cloud បានទេ សូមពិនិត្យអ៊ីនធឺណិត ឬចុច «ពិនិត្យស្ថានភាព»។',
            'error'
          );
        } finally {
          setLoadingAccess(false);
        }

        if (currentScopeUidRef.current !== nextUid) return;
        setAdminAccess(access);
        void refreshPendingCount(access.isSuperAdmin);

        if (!access.isApprovedAdmin) {
          setCloudWorksheets([]);
          const scopedDraft = loadScopedWorksheet(nextUid);
          if (prevUid === null && justSignedInRef.current) {
            justSignedInRef.current = false;
            setAdminModalOpen(true);
            notify(
              access.request?.status === 'pending'
                ? 'គណនីរបស់អ្នកកំពុងរង់ចាំការអនុម័ត Admin ពី Super Admin។'
                : 'សូមផ្ញើសំណើសុំគណនី Admin ដើម្បីបើកការរក្សាទុក Cloud ដាច់ដោយឡែក។',
              'info'
            );
          } else {
            justSignedInRef.current = false;
            const nextData = scopedDraft || createBlankWorksheet('', nextUser.displayName || '');
            lastSyncedJsonRef.current = JSON.stringify(nextData);
            hasUserEditedRef.current = false;
            setWorksheetState(nextData);
          }
          return;
        }

        const items = await refreshCloudWorksheets(nextUser.uid);
        if (currentScopeUidRef.current !== nextUid) return;

        const storedCloudId = readStoredActiveCloudId(nextUser.uid);
        const matchedCloudDoc = storedCloudId
          ? items.find((item) => item.id === storedCloudId)
          : undefined;
        if (storedCloudId && !matchedCloudDoc) {
          persistActiveCloudId(nextUser.uid, null);
        }

        const shouldSaveGuestEdits =
          prevUid === null && (justSignedInRef.current || hasUserEditedRef.current);
        justSignedInRef.current = false;

        if (shouldSaveGuestEdits) {
          const targetId =
            activeDocSourceRef.current === 'cloud' && activeDocIdRef.current
              ? activeDocIdRef.current
              : undefined;
          setSavingDoc(true);
          try {
            const currentData = latestWorksheetRef.current;
            const saved = await saveCloudWorksheet(
              nextUser.uid,
              currentData,
              targetId
            );
            setActiveDocId(saved.id);
            setActiveDocSource('cloud');
            persistActiveCloudId(nextUser.uid, saved.id);
            setCloudWorksheets((prev) => upsertCloudListRecord(prev, saved));
            lastSyncedJsonRef.current = JSON.stringify(currentData);
            hasUserEditedRef.current = false;
            notify('បានភ្ជាប់គណនី Admin និងរក្សាទុកឯកសារទៅ Cloud ផ្ទាល់ខ្លួនរួចរាល់!');
          } catch (err) {
            if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
              notify(
                'រូបភាពក្នុងឯកសារមានទំហំធំពេកសម្រាប់ Cloud — សូមបន្ថយទំហំរូបភាព ឬរក្សាទុកក្នុងឧបករណ៍។',
                'info'
              );
            }
          } finally {
            setSavingDoc(false);
          }
        } else {
          const scopedDraft = loadScopedWorksheet(nextUid);
          if (scopedDraft) {
            lastSyncedJsonRef.current = JSON.stringify(scopedDraft);
            hasUserEditedRef.current = false;
            setWorksheetState(scopedDraft);
            if (matchedCloudDoc) {
              setActiveDocId(matchedCloudDoc.id);
              setActiveDocSource('cloud');
            }
          } else if (matchedCloudDoc) {
            lastSyncedJsonRef.current = JSON.stringify(matchedCloudDoc.data);
            hasUserEditedRef.current = false;
            setWorksheetState(matchedCloudDoc.data);
            setActiveDocId(matchedCloudDoc.id);
            setActiveDocSource('cloud');
          } else if (items.length > 0) {
            lastSyncedJsonRef.current = JSON.stringify(items[0].data);
            hasUserEditedRef.current = false;
            setWorksheetState(items[0].data);
            setActiveDocId(items[0].id);
            setActiveDocSource('cloud');
            persistActiveCloudId(nextUser.uid, items[0].id);
          } else {
            const freshDoc = createBlankWorksheet(
              access.profile?.schoolName,
              access.profile?.displayName || nextUser.displayName || ''
            );
            lastSyncedJsonRef.current = JSON.stringify(freshDoc);
            hasUserEditedRef.current = false;
            setWorksheetState(freshDoc);
          }
        }
      })();
    });
    return unsubscribe;
  }, [
    refreshCloudWorksheets,
    refreshPendingCount,
    readStoredActiveCloudId,
    persistActiveCloudId,
    notify,
  ]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await getRedirectResult(auth);
        if (active && result?.user) {
          justSignedInRef.current = true;
          setAuthError(null);
        }
      } catch (err) {
        if (!active) return;
        const formatted = formatGoogleAuthError(err);
        setAuthError(formatted.state);
        notify(formatted.toastMessage, formatted.toastType);
      }
    })();
    return () => {
      active = false;
    };
  }, [notify]);

  // Automatic debounced Cloud saving while signed in as an approved Admin
  useEffect(() => {
    const serialized = JSON.stringify(worksheetState);
    if (serialized === lastSyncedJsonRef.current) {
      return;
    }

    hasUserEditedRef.current = true;
    if (!authReady || !user || !adminAccess.isApprovedAdmin) {
      return;
    }

    const timer = window.setTimeout(() => {
      void (async () => {
        const targetCloudId =
          activeDocSourceRef.current === 'cloud' && activeDocIdRef.current
            ? activeDocIdRef.current
            : undefined;
        setSavingDoc(true);
        try {
          const saved = await saveCloudWorksheet(
            user.uid,
            latestWorksheetRef.current,
            targetCloudId
          );
          setActiveDocId(saved.id);
          setActiveDocSource('cloud');
          persistActiveCloudId(user.uid, saved.id);
          setCloudWorksheets((prev) => upsertCloudListRecord(prev, saved));
          lastSyncedJsonRef.current = JSON.stringify(latestWorksheetRef.current);
          hasUserEditedRef.current = false;
        } catch (err) {
          if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
            notify(
              'រូបភាពក្នុងឯកសារមានទំហំធំពេកសម្រាប់ Cloud — បានរក្សាទុកក្នុងឧបករណ៍ជំនួសវិញ។',
              'info'
            );
            lastSyncedJsonRef.current = JSON.stringify(latestWorksheetRef.current);
          } else {
            notify('មិនអាចរក្សាទុកស្វ័យប្រវត្តិទៅ Cloud បានទេ។', 'error');
            lastSyncedJsonRef.current = JSON.stringify(latestWorksheetRef.current);
          }
        } finally {
          setSavingDoc(false);
        }
      })();
    }, 1600);

    return () => window.clearTimeout(timer);
  }, [
    worksheetState,
    authReady,
    user,
    adminAccess.isApprovedAdmin,
    persistActiveCloudId,
    notify,
  ]);

  const handleUpdateMeta = useCallback(
    <K extends keyof WorksheetMeta>(key: K, value: WorksheetMeta[K]) => {
      setWorksheetState((prev) => ({
        ...prev,
        meta: {
          ...prev.meta,
          [key]: value,
        },
      }));
    },
    []
  );

  const handleAddSection = useCallback(() => {
    setWorksheetState((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          id: `sec-${Date.now()}`,
          title: 'ផ្នែកថ្មី (ចូរឆ្លើយសំណួរខាងក្រោម)',
          questions: [],
        },
      ],
    }));
  }, []);

  const handleUpdateSectionTitle = useCallback((sIdx: number, title: string) => {
    setWorksheetState((prev) => {
      const nextSections = [...prev.sections];
      nextSections[sIdx] = { ...nextSections[sIdx], title };
      return { ...prev, sections: nextSections };
    });
  }, []);

  const handleMoveSection = useCallback((sIdx: number, dir: -1 | 1) => {
    setWorksheetState((prev) => {
      const target = sIdx + dir;
      if (target < 0 || target >= prev.sections.length) return prev;
      const nextSections = [...prev.sections];
      const temp = nextSections[sIdx];
      nextSections[sIdx] = nextSections[target];
      nextSections[target] = temp;
      return { ...prev, sections: nextSections };
    });
  }, []);

  const handleDeleteSection = useCallback((sIdx: number) => {
    setWorksheetState((prev) => ({
      ...prev,
      sections: normalizeSectionsToTen(
        prev.sections.filter((_, idx) => idx !== sIdx)
      ),
    }));
  }, []);

  const handleAddQuestion = useCallback((sIdx: number, type: QuestionType) => {
    const base: Question = {
      id: `q-${Date.now()}`,
      type,
      points: type === 'essay' || type === 'problem' ? 2 : 1,
      prompt: '',
    };
    if (type === 'mcq') {
      base.options = ['ចម្លើយ ក', 'ចម្លើយ ខ', 'ចម្លើយ គ', 'ចម្លើយ ឃ'];
      base.correctIndex = 0;
      base.answerExplanation = '';
    } else if (type === 'tf') {
      base.correctBool = true;
      base.answerExplanation = '';
    } else if (type === 'blank') {
      base.prompt = 'ចូរបំពេញពាក្យ ៖ ........................................ ។';
      base.answerText = '';
    } else if (type === 'essay') {
      base.spaceStyle = 'lines';
      base.spaceHeight = 4;
      base.answerText = '';
    } else if (type === 'problem') {
      base.prompt = 'ចំណោទ៖ ';
      base.spaceStyle = 'lines';
      base.spaceHeight = 4;
      base.problemShowExample = false;
      base.problemSteps = [
        {
          id: `step-${Date.now()}`,
          statement: '',
          equation: '',
          verticalTop: '',
          verticalOp: '+',
          verticalBottom: '',
          verticalResult: '',
        },
      ];
      base.problemAnswerPrefix = '';
      base.problemAnswerValue = '';
    }

    setWorksheetState((prev) => {
      const nextSections = [...prev.sections];
      nextSections[sIdx] = {
        ...nextSections[sIdx],
        questions: [...nextSections[sIdx].questions, base],
      };
      return { ...prev, sections: normalizeSectionsToTen(nextSections) };
    });
  }, []);

  const handleUpdateQuestion = useCallback(
    <K extends keyof Question>(
      sIdx: number,
      qIdx: number,
      field: K,
      value: Question[K]
    ) => {
      setWorksheetState((prev) => {
        if (field === 'points') {
          return {
            ...prev,
            sections: rebalanceQuestionPoints(
              prev.sections,
              sIdx,
              qIdx,
              Number(value) || 0
            ),
          };
        }

        const nextSections = [...prev.sections];
        const nextQuestions = [...nextSections[sIdx].questions];
        nextQuestions[qIdx] = { ...nextQuestions[qIdx], [field]: value };
        nextSections[sIdx] = { ...nextSections[sIdx], questions: nextQuestions };
        return { ...prev, sections: nextSections };
      });
    },
    []
  );

  const handleUpdateMcqOption = useCallback(
    (sIdx: number, qIdx: number, oIdx: number, value: string) => {
      setWorksheetState((prev) => {
        const nextSections = [...prev.sections];
        const nextQuestions = [...nextSections[sIdx].questions];
        const nextOptions = [...(nextQuestions[qIdx].options || ['', '', '', ''])];
        nextOptions[oIdx] = value;
        nextQuestions[qIdx] = { ...nextQuestions[qIdx], options: nextOptions };
        nextSections[sIdx] = { ...nextSections[sIdx], questions: nextQuestions };
        return { ...prev, sections: nextSections };
      });
    },
    []
  );

  const handleMoveQuestion = useCallback((sIdx: number, qIdx: number, dir: -1 | 1) => {
    setWorksheetState((prev) => {
      const list = [...prev.sections[sIdx].questions];
      const target = qIdx + dir;
      if (target < 0 || target >= list.length) return prev;
      const temp = list[qIdx];
      list[qIdx] = list[target];
      list[target] = temp;
      const nextSections = [...prev.sections];
      nextSections[sIdx] = { ...nextSections[sIdx], questions: list };
      return { ...prev, sections: nextSections };
    });
  }, []);

  const handleDeleteQuestion = useCallback((sIdx: number, qIdx: number) => {
    setWorksheetState((prev) => {
      const nextSections = [...prev.sections];
      nextSections[sIdx] = {
        ...nextSections[sIdx],
        questions: nextSections[sIdx].questions.filter((_, idx) => idx !== qIdx),
      };
      return { ...prev, sections: normalizeSectionsToTen(nextSections) };
    });
  }, []);

  const handleDeleteQuestionsBatch = useCallback(
    (targets: Array<{ sIdx: number; qIdx: number }>) => {
      if (targets.length === 0) return;
      const targetSet = new Set(targets.map((t) => `${t.sIdx}:${t.qIdx}`));
      setWorksheetState((prev) => {
        const nextSections = prev.sections.map((sec, sIdx) => ({
          ...sec,
          questions: sec.questions.filter((_, qIdx) => !targetSet.has(`${sIdx}:${qIdx}`)),
        }));
        return { ...prev, sections: normalizeSectionsToTen(nextSections) };
      });
      notify(`បានលុបសំណួរស្ទួនចំនួន ${targets.length} និងបែងចែក ១០ ពិន្ទុឡើងវិញរួចរាល់!`);
    },
    [notify]
  );

  const handleJumpToQuestion = useCallback(
    (_sIdx: number, _qIdx: number, questionId: string) => {
      setMobileTab('editor');
      setHighlightedQuestionId(questionId);
      window.setTimeout(() => {
        const el = document.getElementById(`editor-q-${questionId}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
      window.setTimeout(() => {
        setHighlightedQuestionId((curr) => (curr === questionId ? null : curr));
      }, 2400);
    },
    []
  );

  const duplicateSummary = useMemo(
    () => findInternalDuplicates(worksheetState.sections, 85),
    [worksheetState.sections]
  );
  const duplicateIssueCount =
    duplicateSummary.pairs.length + duplicateSummary.optionIssues.length;

  const combinedSavedRecords = useMemo(() => {
    const map = new Map<string, SavedWorksheetRecord>();
    cloudWorksheets.forEach((item) => map.set(`cloud:${item.id}`, item));
    localWorksheets.forEach((item) => map.set(`local:${item.id}`, item));
    return Array.from(map.values());
  }, [cloudWorksheets, localWorksheets]);

  const handleEqualizePoints = useCallback(() => {
    setWorksheetState((prev) => ({
      ...prev,
      sections: normalizeSectionsToTen(prev.sections, true),
    }));
    notify('បានចែកពិន្ទុសរុប ១០ ស្មើៗគ្នាដោយស្វ័យប្រវត្តិ!');
  }, [notify]);

  const handleAddCustomDocType = useCallback(
    (docType: string) => {
      const trimmed = docType.trim();
      if (!trimmed) return;
      const isDefault = DEFAULT_DOC_TYPES.some((d) => d.value === trimmed);
      if (!isDefault) {
        setCustomDocTypes((prev) =>
          prev.includes(trimmed) ? prev : [...prev, trimmed]
        );
      }
      setWorksheetState((prev) => ({
        ...prev,
        meta: { ...prev.meta, docType: trimmed },
      }));
      notify(`បានបន្ថែមប្រភេទឯកសារ «${trimmed}» រួចរាល់!`);
    },
    [notify]
  );

  const handleDeleteCustomDocType = useCallback(
    (docType: string) => {
      setCustomDocTypes((prev) => prev.filter((item) => item !== docType));
      setWorksheetState((prev) => ({
        ...prev,
        meta: {
          ...prev.meta,
          docType:
            prev.meta.docType === docType
              ? DEFAULT_DOC_TYPES[0].value
              : prev.meta.docType,
        },
      }));
      notify('បានលុបប្រភេទឯកសារផ្ទាល់ខ្លួនរួចរាល់!', 'info');
    },
    [notify]
  );

  const handleUpdateQuestionImage = useCallback(
    (
      sIdx: number,
      qIdx: number,
      image: string | undefined,
      imageWidth?: number,
      imageCaption?: string
    ) => {
      setWorksheetState((prev) => {
        const nextSections = [...prev.sections];
        const nextQuestions = [...nextSections[sIdx].questions];
        const current = nextQuestions[qIdx];
        if (!image) {
          nextQuestions[qIdx] = {
            ...current,
            image: undefined,
            imageWidth: undefined,
            imageCaption: undefined,
          };
        } else {
          nextQuestions[qIdx] = {
            ...current,
            image,
            imageWidth: imageWidth ?? current.imageWidth ?? 55,
            imageCaption: imageCaption ?? current.imageCaption ?? '',
          };
        }
        nextSections[sIdx] = { ...nextSections[sIdx], questions: nextQuestions };
        return { ...prev, sections: nextSections };
      });
    },
    []
  );

  const handleResetToSample = useCallback(() => {
    setWorksheetState(getSampleData());
    notify('បានផ្ទុកគំរូដើមឡើងវិញដោយជោគជ័យ!');
  }, [notify]);

  const handleClearAll = useCallback(() => {
    setWorksheetState((prev) => ({
      ...prev,
      sections: [
        {
          id: 'sec-1',
          title: 'ផ្នែកទី ១',
          questions: [],
        },
      ],
    }));
    notify('បានសម្អាតសំណួរទាំងអស់រួចរាល់!', 'info');
  }, [notify]);

  const handleExportHtml = useCallback(() => {
    const a4Html = documentRef.current?.innerHTML || '';
    exportStandaloneHTML(worksheetState, a4Html);
    notify('បានទាញយកឯកសារ HTML ដែលមានប៊ូតុង PDF & រូបភាពរួចរាល់!');
  }, [worksheetState, notify]);

  const ensureDocumentRendered = useCallback(async (): Promise<HTMLDivElement | null> => {
    if (documentRef.current && documentRef.current.offsetWidth > 0) {
      return documentRef.current;
    }
    setMobileTab('preview');
    await new Promise((resolve) => setTimeout(resolve, 260));
    return documentRef.current;
  }, []);

  const handleDownloadPdf = useCallback(async () => {
    if (exportingFormat) return;
    setExportingFormat('pdf');
    try {
      const el = await ensureDocumentRendered();
      if (!el || el.offsetWidth === 0) {
        notify('សូមបើកផ្ទាំង «ទម្រង់ A4» ជាមុនសិន ដើម្បីទាញយក PDF។', 'info');
        return;
      }
      await downloadWorksheetPdf(el, worksheetState.meta);
      notify('បានទាញយកឯកសារ PDF ភ្លាមៗដោយជោគជ័យ!');
    } catch {
      notify('មិនអាចបង្កើត PDF ដោយផ្ទាល់បានទេ កំពុងបើកមុខងារបោះពុម្ព...', 'info');
      window.print();
    } finally {
      setExportingFormat(null);
    }
  }, [exportingFormat, ensureDocumentRendered, worksheetState.meta, notify]);

  const handleDownloadImage = useCallback(async () => {
    if (exportingFormat) return;
    setExportingFormat('image');
    try {
      const el = await ensureDocumentRendered();
      if (!el || el.offsetWidth === 0) {
        notify('សូមបើកផ្ទាំង «ទម្រង់ A4» ជាមុនសិន ដើម្បីទាញយករូបភាព។', 'info');
        return;
      }
      await downloadWorksheetImage(el, worksheetState.meta);
      notify('បានទាញយករូបភាព PNG ភ្លាមៗដោយជោគជ័យ!');
    } catch {
      notify('មានបញ្ហាក្នុងការបង្កើតរូបភាព សូមសាកល្បងម្តងទៀត!', 'error');
    } finally {
      setExportingFormat(null);
    }
  }, [exportingFormat, ensureDocumentRendered, worksheetState.meta, notify]);

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  const handleSignIn = useCallback(
    async (preferRedirect = false) => {
      if (signingIn) return;
      const inIframe = isEmbeddedInIframe();
      setAuthError(null);
      setSigningIn(true);
      justSignedInRef.current = true;

      try {
        if (preferRedirect && !inIframe) {
          await signInWithRedirect(auth, googleProvider);
          return;
        }
        await signInWithPopup(auth, googleProvider);
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code ?? '')
            : '';

        const canFallbackToRedirect =
          !inIframe &&
          (code === 'auth/popup-blocked' ||
            code === 'auth/operation-not-supported-in-this-environment' ||
            code === 'auth/web-storage-unsupported' ||
            code === 'auth/internal-error');

        if (canFallbackToRedirect) {
          try {
            notify('កំពុងប្តូរទៅការចូលគណនី Google តាមទំព័រពេញ...', 'info');
            await signInWithRedirect(auth, googleProvider);
            return;
          } catch (redirectErr) {
            justSignedInRef.current = false;
            const formatted = formatGoogleAuthError(redirectErr);
            setAuthError(formatted.state);
            notify(formatted.toastMessage, formatted.toastType);
            return;
          }
        }

        justSignedInRef.current = false;
        const formatted = formatGoogleAuthError(err);
        setAuthError(formatted.state);
        notify(formatted.toastMessage, formatted.toastType);
      } finally {
        setSigningIn(false);
      }
    },
    [signingIn, notify]
  );

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      setActiveDocId(null);
      setActiveDocSource(null);
      notify('បានចាកចេញពីគណនី Google រួចរាល់។', 'info');
    } catch {
      notify('មិនអាចចាកចេញបានទេ។', 'error');
    }
  }, [notify]);

  const handleSaveWorksheet = useCallback(
    async (forceNewCopy = false) => {
      if (savingDoc) return;
      setSavingDoc(true);
      const scopeUid = user?.uid ?? null;
      try {
        if (user && adminAccess.isApprovedAdmin) {
          const targetCloudId =
            !forceNewCopy && activeDocSource === 'cloud' && activeDocId
              ? activeDocId
              : undefined;
          try {
            const saved = await saveCloudWorksheet(
              user.uid,
              worksheetState,
              targetCloudId
            );
            setActiveDocId(saved.id);
            setActiveDocSource('cloud');
            persistActiveCloudId(user.uid, saved.id);
            setCloudWorksheets((prev) => upsertCloudListRecord(prev, saved));
            lastSyncedJsonRef.current = JSON.stringify(worksheetState);
            hasUserEditedRef.current = false;
            notify(
              targetCloudId
                ? 'បានធ្វើបច្ចុប្បន្នភាពឯកសារលើ Cloud ផ្ទាល់ខ្លួនរួចរាល់!'
                : 'បានរក្សាទុកឯកសារទៅក្នុង Cloud ផ្ទាល់ខ្លួនរួចរាល់!'
            );
            return;
          } catch (err) {
            if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
              const localSaved = saveLocalWorksheet(worksheetState, undefined, scopeUid);
              setLocalWorksheets(listLocalWorksheets(scopeUid));
              setActiveDocId(localSaved.id);
              setActiveDocSource('local');
              lastSyncedJsonRef.current = JSON.stringify(worksheetState);
              hasUserEditedRef.current = false;
              notify(
                'រូបភាពក្នុងឯកសារមានទំហំធំពេកសម្រាប់ Cloud — បានរក្សាទុកក្នុងឧបករណ៍ជំនួសវិញ!',
                'info'
              );
              return;
            }
            throw err;
          }
        } else {
          const targetLocalId =
            !forceNewCopy && activeDocSource === 'local' && activeDocId
              ? activeDocId
              : undefined;
          const saved = saveLocalWorksheet(worksheetState, targetLocalId, scopeUid);
          setLocalWorksheets(listLocalWorksheets(scopeUid));
          setActiveDocId(saved.id);
          setActiveDocSource('local');
          lastSyncedJsonRef.current = JSON.stringify(worksheetState);
          hasUserEditedRef.current = false;
          notify(
            user && !adminAccess.isApprovedAdmin
              ? 'បានរក្សាទុកក្នុងឧបករណ៍ (Cloud នឹងដំណើរការក្រោយ Admin ត្រូវបានអនុម័ត)។'
              : targetLocalId
                ? 'បានធ្វើបច្ចុប្បន្នភាពឯកសារក្នុងឧបករណ៍រួចរាល់!'
                : 'បានរក្សាទុកឯកសារក្នុងឧបករណ៍រួចរាល់!'
          );
        }
      } catch {
        notify('មិនអាចរក្សាទុកឯកសារបានទេ សូមសាកល្បងម្តងទៀត។', 'error');
      } finally {
        setSavingDoc(false);
      }
    },
    [
      savingDoc,
      user,
      adminAccess.isApprovedAdmin,
      activeDocSource,
      activeDocId,
      worksheetState,
      persistActiveCloudId,
      notify,
    ]
  );

  const handleCreateNewWorksheet = useCallback(() => {
    const blank = createBlankWorksheet(
      adminAccess.profile?.schoolName,
      adminAccess.profile?.displayName
    );
    lastSyncedJsonRef.current = JSON.stringify(blank);
    hasUserEditedRef.current = false;
    setWorksheetState(blank);
    setActiveDocId(null);
    setActiveDocSource(null);
    if (user) {
      persistActiveCloudId(user.uid, null);
    }
    setSavedModalOpen(false);
    setMobileTab('editor');
    notify('បានបង្កើតឯកសារថ្មីទទេរួចរាល់!');
  }, [user, adminAccess.profile, persistActiveCloudId, notify]);

  const handleOpenSavedWorksheet = useCallback(
    (record: SavedWorksheetRecord) => {
      lastSyncedJsonRef.current = JSON.stringify(record.data);
      hasUserEditedRef.current = false;
      setWorksheetState(record.data);
      setActiveDocId(record.id);
      setActiveDocSource(record.source);
      if (user && record.source === 'cloud') {
        persistActiveCloudId(user.uid, record.id);
      }
      setSavedModalOpen(false);
      notify(`បានបើកឯកសារ «${record.title}» រួចរាល់!`);
    },
    [user, persistActiveCloudId, notify]
  );

  const handleDeleteSavedWorksheet = useCallback(
    async (record: SavedWorksheetRecord) => {
      const scopeUid = user?.uid ?? null;
      try {
        if (record.source === 'cloud') {
          await deleteCloudWorksheet(record.id);
          setCloudWorksheets((prev) => prev.filter((item) => item.id !== record.id));
        } else {
          deleteLocalWorksheet(record.id, scopeUid);
          setLocalWorksheets(listLocalWorksheets(scopeUid));
        }
        if (activeDocId === record.id && activeDocSource === record.source) {
          setActiveDocId(null);
          setActiveDocSource(null);
          if (user && record.source === 'cloud') {
            persistActiveCloudId(user.uid, null);
          }
        }
        notify(`បានលុបឯកសារ «${record.title}» រួចរាល់!`, 'info');
      } catch {
        notify('មិនអាចលុបឯកសារបានទេ។', 'error');
      }
    },
    [user, persistActiveCloudId, activeDocId, activeDocSource, notify]
  );

  return (
    <div className="h-dvh flex flex-col overflow-hidden bg-slate-100">
      <ToastContainer toasts={toasts} />

      {/* Top Navigation Bar */}
      <header className="bg-white border-b border-slate-200 px-3 sm:px-4 h-13 md:h-auto md:py-2.5 flex items-center justify-between gap-3 shrink-0 z-20 no-print">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <img
            src={`${import.meta.env.BASE_URL}icon.svg`}
            alt="Logo ប្រព័ន្ធបង្កើតកិច្ចការ និងវិញ្ញាសា"
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.dataset.fallback) {
                img.dataset.fallback = '1';
                img.src = `${import.meta.env.BASE_URL}pwa-192x192.png`;
              }
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl shadow-xs shrink-0"
          />
          <div className="min-w-0">
            <h1 className="font-bold text-slate-800 text-sm sm:text-base lg:text-lg leading-tight truncate">
              ប្រព័ន្ធបង្កើតកិច្ចការ និងវិញ្ញាសា
            </h1>
            <p className="text-xs text-slate-500 hidden md:block truncate">
              រៀបចំកិច្ចការផ្ទះ វិញ្ញាសាប្រឡង លំហាត់បន្ថែម ជាមួយ AI
            </p>
          </div>
        </div>

        {/* Tablet & Desktop Action Buttons */}
        <div className="hidden md:flex items-center gap-1.5 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => setAdminModalOpen(true)}
            className={`relative min-h-[40px] flex items-center gap-1.5 text-xs font-medium px-2.5 lg:px-3 py-2 rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              adminAccess.isSuperAdmin
                ? 'bg-slate-900 hover:bg-slate-800 text-white border-slate-900'
                : adminAccess.isApprovedAdmin
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                  : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
            }`}
            title="គណនី Admin និងការអនុម័ត"
          >
            {adminAccess.isSuperAdmin ? (
              <Crown className="w-4 h-4 text-amber-400" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            <span className="hidden lg:inline">
              {adminAccess.isSuperAdmin
                ? 'Super Admin'
                : adminAccess.isApprovedAdmin
                  ? 'គណនី Admin'
                  : 'ស្នើសុំ Admin'}
            </span>
            {adminAccess.isSuperAdmin && pendingRequestCount > 0 && (
              <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full tabular-nums">
                {pendingRequestCount}
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={savingDoc}
            onClick={() => void handleSaveWorksheet(false)}
            className="min-h-[40px] flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-medium px-2.5 lg:px-3 py-2 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="រក្សាទុកឯកសារ"
          >
            {savingDoc ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span className="hidden xl:inline">រក្សាទុក</span>
          </button>

          <button
            type="button"
            onClick={() => setSavedModalOpen(true)}
            className="min-h-[40px] flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-medium px-2.5 lg:px-3 py-2 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="ឯកសារបានរក្សាទុក / បង្កើតថ្មី"
          >
            <FolderOpen className="w-4 h-4 text-indigo-600" />
            <span className="hidden lg:inline">ឯកសារ</span>
          </button>

          <button
            type="button"
            onClick={() => setPromptModalOpen(true)}
            className="min-h-[40px] flex items-center gap-1.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white text-xs font-medium px-2.5 lg:px-3 py-2 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span className="hidden lg:inline">Prompt AI</span>
          </button>

          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="min-h-[40px] flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium px-2.5 lg:px-3 py-2 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileUp className="w-4 h-4" />
            <span className="hidden xl:inline">នាំចូល</span>
          </button>

          <button
            type="button"
            onClick={handleExportHtml}
            className="min-h-[40px] flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-medium px-2.5 lg:px-3 py-2 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="ទាញយក HTML (មាន PDF & រូបភាព)"
          >
            <Code2 className="w-4 h-4" />
            <span className="hidden xl:inline">HTML</span>
          </button>

          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => void handleDownloadImage()}
            className="min-h-[40px] flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-medium px-2.5 lg:px-3 py-2 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="ទាញយកជារូបភាព PNG ភ្លាមៗ"
          >
            {exportingFormat === 'image' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ImageDown className="w-4 h-4" />
            )}
            <span className="hidden xl:inline">រូបភាព</span>
          </button>

          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => void handleDownloadPdf()}
            className="min-h-[40px] flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-medium px-2.5 lg:px-3 py-2 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="ទាញយក PDF ភ្លាមៗ"
          >
            {exportingFormat === 'pdf' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileDown className="w-4 h-4" />
            )}
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="min-h-[40px] flex items-center gap-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-medium px-2.5 lg:px-3 py-2 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="បោះពុម្ព"
          >
            <Printer className="w-4 h-4" />
            <span className="hidden xl:inline">បោះពុម្ព</span>
          </button>
        </div>

        {/* Mobile Compact Quick Actions in Header */}
        <div className="flex md:hidden items-center gap-1.5 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => setAdminModalOpen(true)}
            className={`relative min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl border cursor-pointer ${
              adminAccess.isSuperAdmin
                ? 'bg-slate-900 text-white border-slate-900'
                : adminAccess.isApprovedAdmin
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-indigo-50 text-indigo-700 border-indigo-200'
            }`}
            title="គណនី Admin និងការអនុម័ត"
            aria-label="គណនី Admin"
          >
            {adminAccess.isSuperAdmin ? (
              <Crown className="w-4 h-4 text-amber-400" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            {adminAccess.isSuperAdmin && pendingRequestCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-amber-500 text-white text-[9px] font-bold min-w-[16px] h-[16px] px-1 rounded-full flex items-center justify-center tabular-nums">
                {pendingRequestCount}
              </span>
            )}
          </button>
          <button
            type="button"
            disabled={savingDoc}
            onClick={() => void handleSaveWorksheet(false)}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl shadow-xs cursor-pointer"
            title="រក្សាទុក"
            aria-label="រក្សាទុក"
          >
            {savingDoc ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={handleExportHtml}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center bg-amber-500 hover:bg-amber-600 text-white rounded-xl shadow-xs cursor-pointer"
            title="ទាញយក HTML"
            aria-label="ទាញយក HTML"
          >
            <Code2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => void handleDownloadPdf()}
            className="min-h-[38px] flex items-center gap-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold px-2.5 py-2 rounded-xl shadow-xs whitespace-nowrap cursor-pointer"
          >
            {exportingFormat === 'pdf' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileDown className="w-4 h-4" />
            )}
            <span>PDF</span>
          </button>
        </div>
      </header>

      {/* Tablet Portrait View Switcher (md only; phones use bottom bar, lg+ uses split view) */}
      <div className="hidden md:flex lg:hidden border-b border-slate-200 bg-white no-print shrink-0">
        <button
          type="button"
          onClick={() => setMobileTab('editor')}
          className={`flex-1 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            mobileTab === 'editor'
              ? 'text-indigo-600 border-b-2 border-indigo-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Edit3 className="w-4 h-4" />
          <span>កែសម្រួលសំណួរ</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('preview')}
          className={`flex-1 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            mobileTab === 'preview'
              ? 'text-indigo-600 border-b-2 border-indigo-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Eye className="w-4 h-4" />
          <span>មើលទម្រង់ A4</span>
        </button>
      </div>

      {/* Main Workspace Split View */}
      <main className="flex-1 flex overflow-hidden relative print-container">
        {/* LEFT PANEL: Editor */}
        <section
          className={`${
            mobileTab === 'editor' ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-[46%] xl:w-[44%] border-r border-slate-200 flex-col h-full overflow-hidden no-print`}
        >
          <EditorPanel
            data={worksheetState}
            customDocTypes={customDocTypes}
            onAddCustomDocType={handleAddCustomDocType}
            onDeleteCustomDocType={handleDeleteCustomDocType}
            onUpdateMeta={handleUpdateMeta}
            onAddSection={handleAddSection}
            onUpdateSectionTitle={handleUpdateSectionTitle}
            onMoveSection={handleMoveSection}
            onDeleteSection={handleDeleteSection}
            onAddQuestion={handleAddQuestion}
            onUpdateQuestion={handleUpdateQuestion}
            onUpdateQuestionImage={handleUpdateQuestionImage}
            onUpdateMcqOption={handleUpdateMcqOption}
            onMoveQuestion={handleMoveQuestion}
            onDeleteQuestion={handleDeleteQuestion}
            onEqualizePoints={handleEqualizePoints}
            onResetToSample={handleResetToSample}
            onClearAll={handleClearAll}
            onOpenDuplicateFinder={() => setDuplicateModalOpen(true)}
            duplicateIssueCount={duplicateIssueCount}
            highlightedQuestionId={highlightedQuestionId}
            onNotify={notify}
          />
        </section>

        {/* RIGHT PANEL: Live A4 Preview */}
        <section
          className={`${
            mobileTab === 'preview' ? 'flex' : 'hidden'
          } lg:flex flex-1 flex-col h-full overflow-hidden print-container`}
        >
          <A4PreviewPanel
            data={worksheetState}
            showAnswerKey={showAnswerKey}
            onToggleAnswerKey={setShowAnswerKey}
            documentRef={documentRef}
            onExportHtml={handleExportHtml}
            onDownloadPdf={() => void handleDownloadPdf()}
            onDownloadImage={() => void handleDownloadImage()}
            exportingFormat={exportingFormat}
            onPrint={handlePrint}
          />
        </section>
      </main>

      {/* Mobile Ergonomic Bottom Thumb-Zone Navigation Bar (< md) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center h-14 pb-safe no-print"
      >
        <button
          type="button"
          onClick={() => setMobileTab('editor')}
          className={`flex flex-col items-center justify-center min-h-[44px] transition-colors cursor-pointer ${
            mobileTab === 'editor' ? 'text-indigo-600' : 'text-slate-500'
          }`}
        >
          <Edit3 className="w-5 h-5" />
          <span className="text-[10px] font-semibold mt-0.5 whitespace-nowrap">
            កែសម្រួល
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('preview')}
          className={`flex flex-col items-center justify-center min-h-[44px] transition-colors cursor-pointer ${
            mobileTab === 'preview' ? 'text-indigo-600' : 'text-slate-500'
          }`}
        >
          <Eye className="w-5 h-5" />
          <span className="text-[10px] font-semibold mt-0.5 whitespace-nowrap">
            ទម្រង់ A4
          </span>
        </button>

        <button
          type="button"
          onClick={() => setPromptModalOpen(true)}
          className="flex flex-col items-center justify-center min-h-[44px] text-violet-600 transition-colors cursor-pointer"
        >
          <Sparkles className="w-5 h-5" />
          <span className="text-[10px] font-semibold mt-0.5 whitespace-nowrap">
            Prompt AI
          </span>
        </button>

        <button
          type="button"
          onClick={() => setImportModalOpen(true)}
          className="flex flex-col items-center justify-center min-h-[44px] text-emerald-600 transition-colors cursor-pointer"
        >
          <FileUp className="w-5 h-5" />
          <span className="text-[10px] font-semibold mt-0.5 whitespace-nowrap">
            នាំចូល AI
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSavedModalOpen(true)}
          className="flex flex-col items-center justify-center min-h-[44px] text-blue-600 transition-colors cursor-pointer"
        >
          <FolderOpen className="w-5 h-5" />
          <span className="text-[10px] font-semibold mt-0.5 whitespace-nowrap">
            ឯកសារ
          </span>
        </button>
      </nav>

      {/* Modals */}
      <PromptModal
        open={promptModalOpen}
        customDocTypes={customDocTypes}
        scopeUid={user?.uid ?? null}
        currentWorksheet={worksheetState}
        savedWorksheets={combinedSavedRecords}
        onClose={() => setPromptModalOpen(false)}
        onApplyWorksheet={(generated) => setWorksheetState(generated)}
        onNotify={notify}
      />

      <DuplicateFinderModal
        open={duplicateModalOpen}
        data={worksheetState}
        savedRecords={combinedSavedRecords}
        activeDocId={activeDocId}
        onClose={() => setDuplicateModalOpen(false)}
        onJumpToQuestion={handleJumpToQuestion}
        onDeleteQuestion={handleDeleteQuestion}
        onDeleteQuestionsBatch={handleDeleteQuestionsBatch}
      />

      <ImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImportSuccess={(imported) => setWorksheetState(imported)}
        onNotify={notify}
      />

      <SavedWorksheetsModal
        open={savedModalOpen}
        user={user}
        authReady={authReady}
        signingIn={signingIn}
        authError={authError}
        adminAccess={adminAccess}
        loadingCloud={loadingCloud}
        saving={savingDoc}
        activeDocId={activeDocId}
        activeDocSource={activeDocSource}
        cloudWorksheets={cloudWorksheets}
        localWorksheets={localWorksheets}
        onClose={() => setSavedModalOpen(false)}
        onSignIn={() => void handleSignIn(false)}
        onSignInRedirect={() => void handleSignIn(true)}
        onSignOut={() => void handleSignOut()}
        onOpenAdminPortal={() => {
          setSavedModalOpen(false);
          setAdminModalOpen(true);
        }}
        onSaveCurrent={() => void handleSaveWorksheet(false)}
        onSaveAsNew={() => void handleSaveWorksheet(true)}
        onCreateNew={handleCreateNewWorksheet}
        onOpenWorksheet={handleOpenSavedWorksheet}
        onDeleteWorksheet={(record) => void handleDeleteSavedWorksheet(record)}
      />

      <AdminPortalModal
        open={adminModalOpen}
        user={user}
        authReady={authReady}
        signingIn={signingIn}
        authError={authError}
        adminAccess={adminAccess}
        loadingAccess={loadingAccess}
        ownCloudCount={cloudWorksheets.length}
        ownLocalCount={localWorksheets.length}
        defaultSchoolName={worksheetState.meta.schoolName}
        defaultTeacherName={worksheetState.meta.teacherName}
        onClose={() => {
          setAdminModalOpen(false);
          if (adminAccess.isSuperAdmin) {
            void refreshPendingCount(true);
          }
        }}
        onSignIn={() => void handleSignIn(false)}
        onSignInRedirect={() => void handleSignIn(true)}
        onSignOut={() => void handleSignOut()}
        onRefreshAccess={handleRefreshAdminAccess}
        onAccessUpdated={(next) => {
          setAdminAccess(next);
          if (next.isSuperAdmin) {
            void refreshPendingCount(true);
          }
        }}
        onApplyProfileToWorksheet={(schoolName, teacherName) => {
          setWorksheetState((prev) => ({
            ...prev,
            meta: {
              ...prev.meta,
              ...(schoolName.trim() ? { schoolName: schoolName.trim() } : {}),
              ...(teacherName.trim() ? { teacherName: teacherName.trim() } : {}),
            },
          }));
        }}
        onNotify={notify}
      />
    </div>
  );
}
