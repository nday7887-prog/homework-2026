import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  ProblemStep,
  Question,
  VerticalOperator,
  WorksheetData,
  WorksheetMeta,
  WorksheetSection,
  normalizeSectionsToTen,
} from '../types/worksheet';

export const LOCAL_SAVED_WORKSHEETS_KEY = 'khmer_worksheet_saved_library';
const MAX_FIRESTORE_DOC_BYTES = 880_000;
const WORKSHEETS_COLLECTION = 'worksheets';

export function getScopedLocalLibraryKey(uid?: string | null): string {
  return uid ? `${LOCAL_SAVED_WORKSHEETS_KEY}_${uid}` : LOCAL_SAVED_WORKSHEETS_KEY;
}

export function getScopedAutosaveKey(uid?: string | null): string {
  return uid ? `khmer_worksheet_autosave_v1_${uid}` : 'khmer_worksheet_autosave_v1';
}

export function getScopedCustomDocTypesKey(uid?: string | null): string {
  return uid ? `khmer_worksheet_custom_doctypes_v1_${uid}` : 'khmer_worksheet_custom_doctypes_v1';
}

export function getScopedCustomPromptsKey(uid?: string | null): string {
  return uid ? `khmer_worksheet_custom_prompts_v1_${uid}` : 'khmer_worksheet_custom_prompts_v1';
}

export interface SavedWorksheetRecord {
  id: string;
  source: 'cloud' | 'local';
  title: string;
  docType: string;
  subject: string;
  grade: string;
  questionCount: number;
  updatedAtMs: number;
  data: WorksheetData;
}

function cleanString(value: unknown, maxLen: number): string {
  return String(value ?? '').slice(0, maxLen);
}

function cleanId(value: unknown, fallback: string): string {
  const normalized = String(value ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 128);
  return normalized || fallback;
}

function sanitizeMeta(meta: WorksheetMeta): WorksheetMeta {
  const sanitized: WorksheetMeta = {
    docType: cleanString(meta.docType || 'កិច្ចការផ្ទះ', 120) || 'កិច្ចការផ្ទះ',
    schoolName: cleanString(meta.schoolName, 200),
    subject: cleanString(meta.subject, 120),
    grade: cleanString(meta.grade, 80),
    duration: cleanString(meta.duration, 80),
    academicYear: cleanString(meta.academicYear, 80),
    title: cleanString(meta.title, 300),
    instructions: cleanString(meta.instructions, 2000),
    showNationalHeader: meta.showNationalHeader !== false,
    showMinistryHeader: meta.showMinistryHeader !== false,
    showStudentBox: meta.showStudentBox !== false,
    showFooter: meta.showFooter !== false,
    dateMode: meta.dateMode === 'custom' ? 'custom' : 'auto',
    includeWeekday: Boolean(meta.includeWeekday),
  };
  if (typeof meta.schoolLogo === 'string' && meta.schoolLogo.length > 0) {
    sanitized.schoolLogo = meta.schoolLogo.slice(0, 350000);
  }
  if (typeof meta.footerDateIso === 'string' && meta.footerDateIso.length > 0) {
    sanitized.footerDateIso = cleanString(meta.footerDateIso, 20);
  }
  if (typeof meta.footerLocation === 'string' && meta.footerLocation.length > 0) {
    sanitized.footerLocation = cleanString(meta.footerLocation, 120);
  }
  if (typeof meta.footerWish === 'string') {
    sanitized.footerWish = cleanString(meta.footerWish, 300);
  }
  if (typeof meta.teacherName === 'string' && meta.teacherName.length > 0) {
    sanitized.teacherName = cleanString(meta.teacherName, 120);
  }
  if (typeof meta.teacherSignature === 'string' && meta.teacherSignature.length > 0) {
    sanitized.teacherSignature = meta.teacherSignature.slice(0, 200000);
  }
  if (
    typeof meta.signatureHeight === 'number' &&
    Number.isFinite(meta.signatureHeight)
  ) {
    sanitized.signatureHeight = Math.round(
      Math.max(36, Math.min(120, meta.signatureHeight))
    );
  }
  return sanitized;
}

function normalizeOperator(op: unknown): VerticalOperator {
  const s = String(op ?? '').trim();
  if (s === '+' || s === '-' || s === '×' || s === '÷') return s;
  if (s === '*' || s === 'x' || s === 'X') return '×';
  if (s === '/') return '÷';
  return '';
}

function sanitizeProblemSteps(steps: unknown): ProblemStep[] {
  if (!Array.isArray(steps)) return [];
  return steps.slice(0, 10).map((raw, idx) => {
    const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    return {
      id: cleanString(s.id || `step-${idx + 1}`, 64) || `step-${idx + 1}`,
      statement: cleanString(s.statement, 500),
      equation: cleanString(s.equation, 300),
      verticalTop: cleanString(s.verticalTop, 60),
      verticalOp: normalizeOperator(s.verticalOp),
      verticalBottom: cleanString(s.verticalBottom, 60),
      verticalResult: cleanString(s.verticalResult, 60),
    };
  });
}

function sanitizeQuestion(q: Question, idx: number): Question {
  const clean: Question = {
    id: cleanId(q.id, `q-${Date.now()}-${idx}`),
    type: q.type,
    points: Number(q.points) || 0,
    prompt: String(q.prompt ?? ''),
  };
  if (q.image) {
    clean.image = q.image;
    clean.imageWidth = typeof q.imageWidth === 'number' ? q.imageWidth : 55;
    if (q.imageCaption) clean.imageCaption = String(q.imageCaption);
  }
  if (q.type === 'mcq') {
    clean.options = Array.isArray(q.options) ? q.options.map((o) => String(o ?? '')) : ['', '', '', ''];
    clean.correctIndex = typeof q.correctIndex === 'number' ? q.correctIndex : 0;
    if (q.answerExplanation) clean.answerExplanation = String(q.answerExplanation);
  } else if (q.type === 'tf') {
    clean.correctBool = Boolean(q.correctBool);
    if (q.answerExplanation) clean.answerExplanation = String(q.answerExplanation);
  } else if (q.type === 'blank') {
    if (q.answerText) clean.answerText = String(q.answerText);
  } else if (q.type === 'essay') {
    clean.spaceStyle = q.spaceStyle || 'lines';
    clean.spaceHeight = typeof q.spaceHeight === 'number' ? q.spaceHeight : 4;
    if (q.answerText) clean.answerText = String(q.answerText);
  } else if (q.type === 'problem') {
    clean.spaceStyle = q.spaceStyle || 'lines';
    clean.spaceHeight = typeof q.spaceHeight === 'number' ? q.spaceHeight : 4;
    clean.problemSteps = sanitizeProblemSteps(q.problemSteps);
    clean.problemAnswerPrefix = cleanString(q.problemAnswerPrefix, 300);
    clean.problemAnswerValue = cleanString(q.problemAnswerValue, 120);
    clean.problemShowExample = Boolean(q.problemShowExample);
    if (q.answerText) clean.answerText = String(q.answerText);
  }
  return clean;
}

function sanitizeSections(sections: WorksheetSection[]): WorksheetSection[] {
  let remainingQuestions = 200;
  return sections.slice(0, 30).map((sec, sIdx) => {
    const rawQuestions = Array.isArray(sec.questions) ? sec.questions : [];
    const allowedCount = Math.min(100, Math.max(0, remainingQuestions));
    const sliced = rawQuestions.slice(0, allowedCount);
    remainingQuestions -= sliced.length;
    return {
      id: cleanId(sec.id, `sec-${Date.now()}-${sIdx}`),
      title: cleanString(sec.title || `ផ្នែកទី ${sIdx + 1}`, 300),
      questions: sliced.map((q, qIdx) => sanitizeQuestion(q, qIdx)),
    };
  });
}

function computeDisplayTitle(meta: WorksheetMeta): string {
  const raw =
    meta.title.trim() ||
    [meta.docType.trim(), meta.subject.trim()].filter(Boolean).join(' - ') ||
    'ឯកសារគ្មានចំណងជើង';
  return raw.slice(0, 300);
}

function countQuestions(sections: WorksheetSection[]): number {
  return sections.reduce((sum, sec) => sum + sec.questions.length, 0);
}

export function createBlankWorksheet(schoolName?: string, teacherName?: string): WorksheetData {
  return {
    meta: {
      docType: 'កិច្ចការផ្ទះ',
      schoolName: schoolName?.trim() || 'វិទ្យាល័យ ព្រះស៊ីសុវត្ថិ',
      subject: '',
      grade: '',
      duration: '៤៥ នាទី',
      academicYear: '២០២៦-២០២៧',
      title: '',
      instructions: 'ចូរសិស្សានុសិស្សអានសំណួរឱ្យបានច្បាស់លាស់មុននឹងឆ្លើយ។',
      showNationalHeader: true,
      showMinistryHeader: true,
      showStudentBox: true,
      ...(teacherName?.trim() ? { teacherName: teacherName.trim() } : {}),
    },
    sections: [
      {
        id: `sec-${Date.now()}`,
        title: 'ផ្នែកទី ១',
        questions: [],
      },
    ],
  };
}

export function generateSafeWorksheetId(): string {
  return `ws-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// ---------- Local Storage Library ----------

export function listLocalWorksheets(uid?: string | null): SavedWorksheetRecord[] {
  try {
    const raw = localStorage.getItem(getScopedLocalLibraryKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && item.id && item.data && item.data.meta && Array.isArray(item.data.sections))
      .map((item) => ({
        id: String(item.id),
        source: 'local' as const,
        title: String(item.title || 'ឯកសារគ្មានចំណងជើង'),
        docType: String(item.docType || item.data.meta.docType || 'កិច្ចការផ្ទះ'),
        subject: String(item.subject || item.data.meta.subject || ''),
        grade: String(item.grade || item.data.meta.grade || ''),
        questionCount: Number(item.questionCount) || countQuestions(item.data.sections),
        updatedAtMs: Number(item.updatedAtMs) || Date.now(),
        data: {
          meta: sanitizeMeta(item.data.meta),
          sections: normalizeSectionsToTen(item.data.sections),
        },
      }))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch {
    return [];
  }
}

export function saveLocalWorksheet(
  worksheet: WorksheetData,
  existingId?: string,
  uid?: string | null
): SavedWorksheetRecord {
  const existingList = listLocalWorksheets(uid);
  const id = existingId || generateSafeWorksheetId();
  const cleanMeta = sanitizeMeta(worksheet.meta);
  const cleanSections = sanitizeSections(worksheet.sections);
  const record: SavedWorksheetRecord = {
    id,
    source: 'local',
    title: computeDisplayTitle(cleanMeta),
    docType: cleanMeta.docType,
    subject: cleanMeta.subject,
    grade: cleanMeta.grade,
    questionCount: countQuestions(cleanSections),
    updatedAtMs: Date.now(),
    data: {
      meta: cleanMeta,
      sections: cleanSections,
    },
  };

  const nextList = [record, ...existingList.filter((item) => item.id !== id)].slice(0, 60);
  localStorage.setItem(getScopedLocalLibraryKey(uid), JSON.stringify(nextList));
  return record;
}

export function deleteLocalWorksheet(id: string, uid?: string | null): void {
  const existingList = listLocalWorksheets(uid);
  const nextList = existingList.filter((item) => item.id !== id);
  localStorage.setItem(getScopedLocalLibraryKey(uid), JSON.stringify(nextList));
}

// ---------- Cloud Firestore Library ----------

export async function listCloudWorksheets(uid: string): Promise<SavedWorksheetRecord[]> {
  try {
    const q = query(
      collection(db, WORKSHEETS_COLLECTION),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snapshot = await getDocs(q);
    const items: SavedWorksheetRecord[] = [];
    snapshot.forEach((docSnap) => {
      const d = docSnap.data();
      if (!d || !d.meta || !Array.isArray(d.sections)) return;
      const updatedTs = d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : Date.now();
      items.push({
        id: docSnap.id,
        source: 'cloud',
        title: String(d.title || 'ឯកសារគ្មានចំណងជើង'),
        docType: String(d.docType || d.meta.docType || 'កិច្ចការផ្ទះ'),
        subject: String(d.subject || d.meta.subject || ''),
        grade: String(d.grade || d.meta.grade || ''),
        questionCount: Number(d.questionCount) || countQuestions(d.sections),
        updatedAtMs: updatedTs,
        data: {
          meta: sanitizeMeta(d.meta as WorksheetMeta),
          sections: normalizeSectionsToTen(d.sections as WorksheetSection[]),
        },
      });
    });
    return items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, WORKSHEETS_COLLECTION);
  }
}

export async function saveCloudWorksheet(
  uid: string,
  worksheet: WorksheetData,
  existingCloudId?: string
): Promise<SavedWorksheetRecord> {
  const cleanMeta = sanitizeMeta(worksheet.meta);
  const cleanSections = sanitizeSections(worksheet.sections);
  const title = computeDisplayTitle(cleanMeta);
  const docType = cleanMeta.docType;
  const subject = cleanMeta.subject;
  const grade = cleanMeta.grade;
  const questionCount = countQuestions(cleanSections);

  const payload = {
    ownerId: uid,
    title,
    docType,
    subject,
    grade,
    questionCount,
    meta: cleanMeta,
    sections: cleanSections,
  };

  const payloadBytes = new Blob([JSON.stringify(payload)]).size;
  if (payloadBytes > MAX_FIRESTORE_DOC_BYTES) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }

  let savedId = existingCloudId ? cleanId(existingCloudId, generateSafeWorksheetId()) : generateSafeWorksheetId();
  const docPath = `${WORKSHEETS_COLLECTION}/${savedId}`;

  if (existingCloudId) {
    try {
      await updateDoc(doc(db, WORKSHEETS_COLLECTION, savedId), {
        title,
        docType,
        subject,
        grade,
        questionCount,
        meta: cleanMeta,
        sections: cleanSections,
        updatedAt: serverTimestamp(),
      });
    } catch (error: unknown) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'not-found') {
        try {
          await setDoc(doc(db, WORKSHEETS_COLLECTION, savedId), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (createErr) {
          handleFirestoreError(createErr, OperationType.CREATE, docPath);
        }
      } else if (code === 'permission-denied') {
        // Firestore returns permission-denied when updateDoc targets a missing/deleted doc
        // (because resource.data is null). Recover by creating a fresh document for this user;
        // if permissions or schema actually deny writes, setDoc will still fail and report cleanly.
        const freshId = generateSafeWorksheetId();
        const freshPath = `${WORKSHEETS_COLLECTION}/${freshId}`;
        try {
          await setDoc(doc(db, WORKSHEETS_COLLECTION, freshId), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          savedId = freshId;
        } catch (createErr) {
          handleFirestoreError(createErr, OperationType.CREATE, freshPath);
        }
      } else {
        handleFirestoreError(error, OperationType.UPDATE, docPath);
      }
    }
  } else {
    try {
      await setDoc(doc(db, WORKSHEETS_COLLECTION, savedId), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }

  return {
    id: savedId,
    source: 'cloud',
    title,
    docType,
    subject,
    grade,
    questionCount,
    updatedAtMs: Date.now(),
    data: {
      meta: cleanMeta,
      sections: cleanSections,
    },
  };
}

export function upsertCloudListRecord(
  prev: SavedWorksheetRecord[],
  record: SavedWorksheetRecord
): SavedWorksheetRecord[] {
  return [record, ...prev.filter((item) => item.id !== record.id)].sort(
    (a, b) => b.updatedAtMs - a.updatedAtMs
  );
}

export async function deleteCloudWorksheet(worksheetId: string): Promise<void> {
  const docPath = `${WORKSHEETS_COLLECTION}/${worksheetId}`;
  try {
    await deleteDoc(doc(db, WORKSHEETS_COLLECTION, worksheetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
