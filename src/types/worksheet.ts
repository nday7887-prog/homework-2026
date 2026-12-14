export type QuestionType = 'mcq' | 'tf' | 'blank' | 'essay' | 'problem';

export type SpaceStyle = 'lines' | 'grid' | 'blank' | 'none';

export type VerticalOperator = '+' | '-' | '×' | '÷' | '';

export interface ProblemStep {
  id: string;
  statement: string;
  equation: string;
  verticalTop?: string;
  verticalOp?: VerticalOperator;
  verticalBottom?: string;
  verticalResult?: string;
}

export interface WorksheetMeta {
  docType: string;
  schoolName: string;
  schoolLogo?: string;
  subject: string;
  grade: string;
  duration: string;
  academicYear: string;
  title: string;
  instructions: string;
  showNationalHeader: boolean;
  showMinistryHeader?: boolean;
  showStudentBox: boolean;
  showFooter?: boolean;
  dateMode?: 'auto' | 'custom';
  footerDateIso?: string;
  footerLocation?: string;
  includeWeekday?: boolean;
  footerWish?: string;
  teacherName?: string;
  teacherSignature?: string;
  signatureHeight?: number;
}

export interface SavedCustomPrompt {
  id: string;
  name: string;
  content: string;
  updatedAtMs: number;
}

export interface Question {
  id: string;
  type: QuestionType;
  points: number;
  prompt: string;
  image?: string;
  imageWidth?: number;
  imageCaption?: string;
  options?: string[];
  correctIndex?: number;
  correctBool?: boolean;
  answerExplanation?: string;
  answerText?: string;
  spaceStyle?: SpaceStyle;
  spaceHeight?: number;
  problemSteps?: ProblemStep[];
  problemAnswerPrefix?: string;
  problemAnswerValue?: string;
  problemShowExample?: boolean;
}

export interface WorksheetSection {
  id: string;
  title: string;
  questions: Question[];
}

export interface WorksheetData {
  meta: WorksheetMeta;
  sections: WorksheetSection[];
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export const MAX_TOTAL_SCORE = 10;

export const DEFAULT_DOC_TYPES: Array<{ value: string; label: string }> = [
  { value: 'កិច្ចការផ្ទះ', label: 'កិច្ចការផ្ទះ (Homework)' },
  { value: 'វិញ្ញាសាប្រឡង', label: 'វិញ្ញាសាប្រឡង (Exam Paper)' },
  { value: 'លំហាត់បន្ថែម', label: 'លំហាត់បន្ថែម (Extra Practice)' },
  { value: 'កិច្ចការស្រាវជ្រាវ', label: 'កិច្ចការស្រាវជ្រាវ (Assignment)' },
  { value: 'តេស្តប្រចាំខែ', label: 'តេស្តប្រចាំខែ (Monthly Test)' },
];

export const CUSTOM_DOC_TYPES_KEY = 'khmer_worksheet_custom_doc_types';

export const DIFFICULTY_LEVELS: Array<{ id: string; label: string; shortLabel: string }> = [
  { id: 'easy', label: 'ងាយស្រួល (កម្រិតមូលដ្ឋាន)', shortLabel: 'ងាយស្រួល' },
  { id: 'medium', label: 'មធ្យម (ស្តង់ដារកម្មវិធីសិក្សា)', shortLabel: 'មធ្យម' },
  { id: 'hard', label: 'លំបាក (សម្រាប់សិស្សពូកែ)', shortLabel: 'លំបាក' },
];

export const DEFAULT_QUESTION_COUNT_PRESETS: string[] = [
  'ពហុជ្រើសរើស ៤សំណួរ, ត្រូវ/ខុស ៣សំណួរ, បំពេញចន្លោះ ៣សំណួរ, លំហាត់ដោះស្រាយ ២សំណួរ',
  'ពហុជ្រើសរើស ៤សំណួរ, បំពេញចន្លោះ ២សំណួរ, ចំណោទ ២សំណួរ',
  'ពហុជ្រើសរើស ៥សំណួរ, ត្រូវ/ខុស ៥សំណួរ',
  'ពហុជ្រើសរើស ៥សំណួរ, បំពេញចន្លោះ ៣សំណួរ, លំហាត់ដោះស្រាយ ២សំណួរ',
  'ពហុជ្រើសរើស ១០សំណួរ',
  'ចំណោទ ៣សំណួរ (ធ្វើប្រមាណវិធី និងរបៀបឆ្លើយ)',
  'លំហាត់ដោះស្រាយ ៤សំណួរ (សរសេរលម្អិត)',
];

export const CUSTOM_QUESTION_COUNTS_KEY = 'khmer_worksheet_custom_question_counts';
export const CUSTOM_AI_PROMPTS_KEY = 'khmer_worksheet_custom_ai_prompts_v1';

export const KHMER_DIGITS = ['០', '១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩'];
export const KHMER_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
export const KHMER_LETTERS = ['ក', 'ខ', 'គ', 'ឃ', 'ង', 'ច'];
export const KHMER_SOLAR_MONTHS = [
  'មករា',
  'កុម្ភៈ',
  'មីនា',
  'មេសា',
  'ឧសភា',
  'មិថុនា',
  'កក្កដា',
  'សីហា',
  'កញ្ញា',
  'តុលា',
  'វិច្ឆិកា',
  'ធ្នូ',
];
export const KHMER_WEEKDAYS = [
  'អាទិត្យ',
  'ចន្ទ',
  'អង្គារ',
  'ពុធ',
  'ព្រហស្បតិ៍',
  'សុក្រ',
  'សៅរ៍',
];

export const AUTOSAVE_KEY = 'khmer_worksheet_autosave';

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function toKhmerNum(num: number | string): string {
  const formatted =
    typeof num === 'number' ? String(round2(num)) : String(num);
  return formatted
    .split('')
    .map((d) => (/\d/.test(d) ? KHMER_DIGITS[parseInt(d, 10)] : d))
    .join('');
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatKhmerSolarDate(
  isoDate?: string,
  options?: { includeWeekday?: boolean; location?: string }
): string {
  let dateObj: Date;
  if (isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    const [y, m, d] = isoDate.split('-').map((n) => parseInt(n, 10));
    dateObj = new Date(y, m - 1, d);
  } else {
    dateObj = new Date();
  }

  if (Number.isNaN(dateObj.getTime())) {
    dateObj = new Date();
  }

  const day = dateObj.getDate();
  const monthName = KHMER_SOLAR_MONTHS[dateObj.getMonth()] || KHMER_SOLAR_MONTHS[0];
  const year = dateObj.getFullYear();
  const weekdayName = KHMER_WEEKDAYS[dateObj.getDay()] || '';

  const dayPart = options?.includeWeekday
    ? `ថ្ងៃ${weekdayName} ទី${toKhmerNum(day)}`
    : `ថ្ងៃទី${toKhmerNum(day)}`;

  const coreDate = `${dayPart} ខែ${monthName} ឆ្នាំ${toKhmerNum(year)}`;
  const loc = options?.location?.trim();
  return loc ? `${loc}, ${coreDate}` : coreDate;
}

export function calculateTotalScore(data: WorksheetData): number {
  let total = 0;
  data.sections.forEach((sec) => {
    sec.questions.forEach((q) => {
      total += Number(q.points) || 0;
    });
  });
  return round2(total);
}

/**
 * Allocates `targetTotal` across items according to `weights` using largest-remainder
 * in clean increments (0.5 -> 0.25 -> 0.01) so the sum matches `targetTotal` exactly.
 */
function distributeTotalByWeights(weights: number[], targetTotal: number): number[] {
  const count = weights.length;
  if (count === 0) return [];
  const safeTarget = Math.max(0, round2(targetTotal));
  if (safeTarget === 0) return new Array(count).fill(0);

  const positiveWeights = weights.map((w) => (w > 0 ? w : 0));
  const weightSum = positiveWeights.reduce((acc, w) => acc + w, 0);
  const effectiveWeights =
    weightSum > 0 ? positiveWeights : new Array(count).fill(1);
  const effectiveSum = effectiveWeights.reduce((acc, w) => acc + w, 0);

  // Pick cleanest unit step that divides targetTotal cleanly
  let step = 0.01;
  if (Math.abs(safeTarget * 2 - Math.round(safeTarget * 2)) < 1e-6) {
    step = 0.5;
  } else if (Math.abs(safeTarget * 4 - Math.round(safeTarget * 4)) < 1e-6) {
    step = 0.25;
  }

  const totalUnits = Math.round(safeTarget / step);
  const exactUnits = effectiveWeights.map((w) => (w / effectiveSum) * totalUnits);
  const flooredUnits = exactUnits.map((u) => Math.floor(u));
  let remainder = totalUnits - flooredUnits.reduce((acc, u) => acc + u, 0);

  const indicesByRemainder = exactUnits
    .map((u, idx) => ({ idx, frac: u - flooredUnits[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainder; i++) {
    flooredUnits[indicesByRemainder[i % count].idx] += 1;
  }

  return flooredUnits.map((u) => round2(u * step));
}

export function stripQuestionLevelPrefix(text: string): string {
  if (!text) return '';
  let cleaned = text.trimStart();
  const levelPattern =
    /^(?:\[\s*(?:កម្រិត[^\]]*|ងាយស្រួល|មធ្យម|លំបាក|Easy|Medium|Hard)\s*\]|\(\s*(?:កម្រិត[^)]*|ងាយស្រួល|មធ្យម|លំបាក|Easy|Medium|Hard)\s*\)|(?:កម្រិត\s*[:៖]?\s*(?:ងាយស្រួល|មធ្យម|លំបាក|មូលដ្ឋាន|ស្តង់ដារ|សិស្សពូកែ)?|កម្រិត(?:ងាយស្រួល|ងាយ|មធ្យម|លំបាក))\s*[:៖\-–·]\s*)/i;

  for (let i = 0; i < 3; i++) {
    const next = cleaned.replace(levelPattern, '').trimStart();
    if (next === cleaned) break;
    cleaned = next;
  }
  return cleaned;
}

/**
 * Normalizes all question scores in `sections` so that the total score equals MAX_TOTAL_SCORE (10).
 */
export function normalizeSectionsToTen(
  sections: WorksheetSection[],
  equalize = false
): WorksheetSection[] {
  const flat: Array<{ sIdx: number; qIdx: number; points: number }> = [];
  sections.forEach((sec, sIdx) => {
    sec.questions.forEach((q, qIdx) => {
      flat.push({ sIdx, qIdx, points: Number(q.points) || 0 });
    });
  });

  if (flat.length === 0) return sections;
  if (flat.length === 1) {
    return sections.map((sec, sIdx) => ({
      ...sec,
      questions: sec.questions.map((q, qIdx) =>
        sIdx === flat[0].sIdx && qIdx === flat[0].qIdx
          ? {
              ...q,
              prompt: stripQuestionLevelPrefix(q.prompt || ''),
              points: MAX_TOTAL_SCORE,
            }
          : { ...q, prompt: stripQuestionLevelPrefix(q.prompt || '') }
      ),
    }));
  }

  const weights = equalize
    ? flat.map(() => 1)
    : flat.map((item) => item.points);
  const allocated = distributeTotalByWeights(weights, MAX_TOTAL_SCORE);

  let cursor = 0;
  return sections.map((sec) => ({
    ...sec,
    questions: sec.questions.map((q) => {
      const pts = allocated[cursor++];
      return {
        ...q,
        prompt: stripQuestionLevelPrefix(q.prompt || ''),
        points: pts,
      };
    }),
  }));
}

/**
 * Updates one question's score (clamped between 0 and 10) and automatically rebalances
 * all other questions so the overall total remains MAX_TOTAL_SCORE (10).
 */
export function rebalanceQuestionPoints(
  sections: WorksheetSection[],
  targetSIdx: number,
  targetQIdx: number,
  rawNewPoints: number
): WorksheetSection[] {
  const totalQuestions = sections.reduce((sum, sec) => sum + sec.questions.length, 0);
  if (totalQuestions === 0) return sections;

  if (totalQuestions === 1) {
    return sections.map((sec, sIdx) => ({
      ...sec,
      questions: sec.questions.map((q, qIdx) =>
        sIdx === targetSIdx && qIdx === targetQIdx
          ? { ...q, points: MAX_TOTAL_SCORE }
          : q
      ),
    }));
  }

  const clamped = round2(Math.min(MAX_TOTAL_SCORE, Math.max(0, rawNewPoints || 0)));
  const remainingTarget = round2(MAX_TOTAL_SCORE - clamped);

  const otherWeights: number[] = [];
  sections.forEach((sec, sIdx) => {
    sec.questions.forEach((q, qIdx) => {
      if (!(sIdx === targetSIdx && qIdx === targetQIdx)) {
        otherWeights.push(Number(q.points) || 0);
      }
    });
  });

  const allocatedOthers = distributeTotalByWeights(otherWeights, remainingTarget);
  let cursor = 0;

  return sections.map((sec, sIdx) => ({
    ...sec,
    questions: sec.questions.map((q, qIdx) => {
      if (sIdx === targetSIdx && qIdx === targetQIdx) {
        return { ...q, points: clamped };
      }
      return { ...q, points: allocatedOthers[cursor++] };
    }),
  }));
}

export function getSampleData(): WorksheetData {
  return {
    meta: {
      docType: 'កិច្ចការផ្ទះ',
      schoolName: 'វិទ្យាល័យ ព្រះស៊ីសុវត្ថិ',
      subject: 'គណិតវិទ្យា',
      grade: 'ថ្នាក់ទី ៩',
      duration: '៤៥ នាទី',
      academicYear: '២០២៦-២០២៧',
      title: 'មេរៀនទី៣៖ សមីការដឺក្រេទី២ មានមួយអញ្ញាត',
      instructions:
        'ចូរសិស្សានុសិស្សធ្វើលំហាត់ខាងក្រោមឱ្យបានត្រឹមត្រូវ និងបង្ហាញរបៀបដោះស្រាយឱ្យបានច្បាស់លាស់។',
      showNationalHeader: true,
      showMinistryHeader: true,
      showStudentBox: true,
      showFooter: true,
      dateMode: 'auto',
      footerWish: 'ជូនពរសិស្សានុសិស្សទទួលបានជោគជ័យក្នុងការសិក្សា!',
    },
    sections: [
      {
        id: 'sec-1',
        title: 'សំណួរពហុជ្រើសរើស (ចូរគូសសញ្ញា ✓ លើចម្លើយដែលត្រឹមត្រូវតែមួយគត់)',
        questions: [
          {
            id: 'q-101',
            type: 'mcq',
            points: 1,
            prompt: 'តើសមីការមួយណាខាងក្រោមជាសមីការដឺក្រេទី២ មានមួយអញ្ញាត?',
            options: [
              '$2x + 5 = 0$',
              '$x^2 - 4x + 3 = 0$',
              '$x^3 + 2x - 1 = 0$',
              '$x + y = 7$',
            ],
            correctIndex: 1,
            answerExplanation:
              'សមីការដឺក្រេទី២ មានទម្រង់ទូទៅ $ax^2 + bx + c = 0$ ($a \\neq 0$) គឺ $x^2 - 4x + 3 = 0$។',
          },
          {
            id: 'q-102',
            type: 'mcq',
            points: 1,
            prompt: 'ឌីសគ្រីមីណង់ $\\Delta$ នៃសមីការ $x^2 - 5x + 6 = 0$ ស្មើនឹងប៉ុន្មាន?',
            options: ['$\\Delta = 1$', '$\\Delta = 25$', '$\\Delta = 49$', '$\\Delta = -1$'],
            correctIndex: 0,
            answerExplanation:
              '$\\Delta = b^2 - 4ac = (-5)^2 - 4(1)(6) = 25 - 24 = 1$។',
          },
        ],
      },
      {
        id: 'sec-2',
        title: 'សំណួរត្រូវ ឬ ខុស (ចូរគូសសញ្ញា ✓ ក្នុងប្រអប់ ត្រូវ ឬ ខុស)',
        questions: [
          {
            id: 'q-201',
            type: 'tf',
            points: 1,
            prompt: 'ប្រសិនបើ $\\Delta < 0$ នោះសមីការដឺក្រេទី២ គ្មានឫសពិតទេ។',
            correctBool: true,
            answerExplanation:
              'ត្រូវ ព្រោះនៅពេល $\\Delta < 0$ សមីការគ្មានឫសក្នុងសំណុំចំនួនពិត $\\mathbb{R}$ ឡើយ។',
          },
          {
            id: 'q-202',
            type: 'tf',
            points: 1,
            prompt: 'សមីការ $x^2 - 9 = 0$ មានឫសតែមួយគត់គឺ $x = 3$។',
            correctBool: false,
            answerExplanation:
              'ខុស ព្រោះ $x^2 = 9 \\Rightarrow x = 3$ ឬ $x = -3$ (មានឫសពីរផ្សេងគ្នា)។',
          },
        ],
      },
      {
        id: 'sec-3',
        title: 'ចូរបំពេញចន្លោះខាងក្រោមឱ្យបានត្រឹមត្រូវ',
        questions: [
          {
            id: 'q-301',
            type: 'blank',
            points: 1,
            prompt:
              'ផលបូកឫសទាំងពីរនៃសមីការ $ax^2 + bx + c = 0$ កំណត់ដោយរូបមន្ត $S = x_1 + x_2 =$ .................... និងផលគុណឫស $P = x_1 \\cdot x_2 =$ ....................។',
            answerText: '$-\\frac{b}{a}$ និង $\\frac{c}{a}$',
          },
        ],
      },
      {
        id: 'sec-4',
        title: 'លំហាត់ដោះស្រាយ',
        questions: [
          {
            id: 'q-401',
            type: 'essay',
            points: 2.5,
            prompt:
              'ដោះស្រាយសមីការដឺក្រេទី២ ខាងក្រោមតាមរូបមន្តឌីសគ្រីមីណង់៖\nក) $x^2 - 7x + 10 = 0$\nខ) $2x^2 + 3x - 2 = 0$',
            spaceStyle: 'lines',
            spaceHeight: 5,
            answerText:
              'ក) $\\Delta = (-7)^2 - 4(1)(10) = 9 > 0 \\Rightarrow x_1 = 5, x_2 = 2$\nខ) $\\Delta = 3^2 - 4(2)(-2) = 25 > 0 \\Rightarrow x_1 = \\frac{1}{2}, x_2 = -2$',
          },
          {
            id: 'q-402',
            type: 'essay',
            points: 2.5,
            prompt:
              'ចំណោទ៖ ចតុកោណកែងមួយមានបណ្តោយវែងជាងទទឹង $3\\text{m}$ និងមានផ្ទៃក្រឡាស្មើនឹង $28\\text{m}^2$។ ចូរគណនាវិមាត្រ (បណ្តោយ និងទទឹង) នៃចតុកោណកែងនេះ។',
            spaceStyle: 'grid',
            spaceHeight: 5,
            answerText:
              'តាង $x$ ជាទទឹង ($x > 0$) នោះបណ្តោយគឺ $x + 3$។\nគេបានសមីការ៖ $x(x + 3) = 28 \\Leftrightarrow x^2 + 3x - 28 = 0$\nដោះស្រាយសមីការបាន $x = 4$ (យក) និង $x = -7$ (មិនយក)។\nដូចនេះ ទទឹងស្មើ $4\\text{m}$ និងបណ្តោយស្មើ $7\\text{m}$។',
          },
        ],
      },
    ],
  };
}
