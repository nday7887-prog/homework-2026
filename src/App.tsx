import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Code2,
  Edit3,
  Eye,
  FileDown,
  FileUp,
  FolderOpen,
  ImageDown,
  Loader2,
  Printer,
  Save,
  Sparkles,
} from 'lucide-react';
import { A4PreviewPanel } from './components/A4PreviewPanel';
import { EditorPanel } from './components/EditorPanel';
import { ImportModal } from './components/ImportModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PromptModal } from './components/PromptModal';
import { SavedWorksheetsModal } from './components/SavedWorksheetsModal';
import { ToastContainer } from './components/ToastContainer';
import { auth, googleProvider } from './firebase';
import {
  SavedWorksheetRecord,
  createBlankWorksheet,
  deleteCloudWorksheet,
  deleteLocalWorksheet,
  listCloudWorksheets,
  listLocalWorksheets,
  saveCloudWorksheet,
  saveLocalWorksheet,
  upsertCloudListRecord,
} from './services/worksheetStorage';
import {
  AUTOSAVE_KEY,
  CUSTOM_DOC_TYPES_KEY,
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
import { exportStandaloneHTML } from './utils/worksheetIO';

function loadCustomDocTypes(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_DOC_TYPES_KEY);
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

function loadInitialWorksheet(): WorksheetData {
  try {
    const saved = localStorage.getItem(AUTOSAVE_KEY);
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
    // Fallback to sample data
  }
  return getSampleData();
}

export default function App() {
  const [worksheetState, setWorksheetState] = useState<WorksheetData>(loadInitialWorksheet);
  const [customDocTypes, setCustomDocTypes] = useState<string[]>(loadCustomDocTypes);
  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [mobileTab, setMobileTab] = useState<'editor' | 'preview'>('editor');
  const [promptModalOpen, setPromptModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [savedModalOpen, setSavedModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudWorksheets, setCloudWorksheets] = useState<SavedWorksheetRecord[]>([]);
  const [localWorksheets, setLocalWorksheets] = useState<SavedWorksheetRecord[]>(() =>
    listLocalWorksheets()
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

  latestWorksheetRef.current = worksheetState;
  activeDocIdRef.current = activeDocId;
  activeDocSourceRef.current = activeDocSource;

  useEffect(() => {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(worksheetState));
    } catch {
      // Ignore storage quota errors
    }
  }, [worksheetState]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_DOC_TYPES_KEY, JSON.stringify(customDocTypes));
    } catch {
      // Ignore storage quota errors
    }
  }, [customDocTypes]);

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

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void (async () => {
          const items = await refreshCloudWorksheets(nextUser.uid);
          const storedCloudId = readStoredActiveCloudId(nextUser.uid);
          const matchedCloudDoc = storedCloudId
            ? items.find((item) => item.id === storedCloudId)
            : undefined;

          if (justSignedInRef.current || hasUserEditedRef.current) {
            justSignedInRef.current = false;
            const targetId =
              activeDocSourceRef.current === 'cloud' && activeDocIdRef.current
                ? activeDocIdRef.current
                : matchedCloudDoc?.id;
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
              notify('បានភ្ជាប់គណនី និងរក្សាទុកឯកសារស្វ័យប្រវត្តិទៅ Cloud រួចរាល់!');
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
          } else if (matchedCloudDoc && !activeDocIdRef.current) {
            setActiveDocId(matchedCloudDoc.id);
            setActiveDocSource('cloud');
          }
        })();
      } else {
        setCloudWorksheets([]);
      }
    });
    return unsubscribe;
  }, [refreshCloudWorksheets, readStoredActiveCloudId, persistActiveCloudId, notify]);

  // Automatic debounced Cloud saving while signed in
  useEffect(() => {
    const serialized = JSON.stringify(worksheetState);
    if (serialized === lastSyncedJsonRef.current) {
      return;
    }

    hasUserEditedRef.current = true;
    if (!authReady || !user) {
      return;
    }

    const timer = window.setTimeout(() => {
      void (async () => {
        const targetCloudId =
          activeDocSourceRef.current === 'cloud' && activeDocIdRef.current
            ? activeDocIdRef.current
            : readStoredActiveCloudId(user.uid) || undefined;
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
    readStoredActiveCloudId,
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
      points: type === 'essay' ? 2 : 1,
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

  const handleSignIn = useCallback(async () => {
    justSignedInRef.current = true;
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      justSignedInRef.current = false;
      notify('ការភ្ជាប់គណនី Google មិនបានសម្រេចទេ។', 'error');
    }
  }, [notify]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      if (activeDocSource === 'cloud') {
        setActiveDocId(null);
        setActiveDocSource(null);
      }
      notify('បានចាកចេញពីគណនី Google រួចរាល់។', 'info');
    } catch {
      notify('មិនអាចចាកចេញបានទេ។', 'error');
    }
  }, [activeDocSource, notify]);

  const handleSaveWorksheet = useCallback(
    async (forceNewCopy = false) => {
      if (savingDoc) return;
      setSavingDoc(true);
      try {
        if (user) {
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
                ? 'បានធ្វើបច្ចុប្បន្នភាពឯកសារលើ Cloud រួចរាល់!'
                : 'បានរក្សាទុកឯកសារទៅក្នុង Cloud រួចរាល់!'
            );
            return;
          } catch (err) {
            if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
              const localSaved = saveLocalWorksheet(worksheetState);
              setLocalWorksheets(listLocalWorksheets());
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
          const saved = saveLocalWorksheet(worksheetState, targetLocalId);
          setLocalWorksheets(listLocalWorksheets());
          setActiveDocId(saved.id);
          setActiveDocSource('local');
          lastSyncedJsonRef.current = JSON.stringify(worksheetState);
          hasUserEditedRef.current = false;
          notify(
            targetLocalId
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
      activeDocSource,
      activeDocId,
      worksheetState,
      persistActiveCloudId,
      notify,
    ]
  );

  const handleCreateNewWorksheet = useCallback(() => {
    const blank = createBlankWorksheet();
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
  }, [user, persistActiveCloudId, notify]);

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
      try {
        if (record.source === 'cloud') {
          await deleteCloudWorksheet(record.id);
          setCloudWorksheets((prev) => prev.filter((item) => item.id !== record.id));
        } else {
          deleteLocalWorksheet(record.id);
          setLocalWorksheets(listLocalWorksheets());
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
            disabled={savingDoc}
            onClick={() => void handleSaveWorksheet(false)}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl shadow-xs cursor-pointer"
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
            className="min-w-[40px] min-h-[40px] flex items-center justify-center bg-amber-500 hover:bg-amber-600 text-white rounded-xl shadow-xs cursor-pointer"
            title="ទាញយក HTML"
            aria-label="ទាញយក HTML"
          >
            <Code2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => void handleDownloadPdf()}
            className="min-h-[40px] flex items-center gap-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold px-2.5 py-2 rounded-xl shadow-xs whitespace-nowrap cursor-pointer"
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
        onClose={() => setPromptModalOpen(false)}
        onApplyWorksheet={(generated) => setWorksheetState(generated)}
        onNotify={notify}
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
        loadingCloud={loadingCloud}
        saving={savingDoc}
        activeDocId={activeDocId}
        activeDocSource={activeDocSource}
        cloudWorksheets={cloudWorksheets}
        localWorksheets={localWorksheets}
        onClose={() => setSavedModalOpen(false)}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
        onSaveCurrent={() => void handleSaveWorksheet(false)}
        onSaveAsNew={() => void handleSaveWorksheet(true)}
        onCreateNew={handleCreateNewWorksheet}
        onOpenWorksheet={handleOpenSavedWorksheet}
        onDeleteWorksheet={(record) => void handleDeleteSavedWorksheet(record)}
      />
    </div>
  );
}
