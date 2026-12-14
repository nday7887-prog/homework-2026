import { WorksheetData, normalizeSectionsToTen } from '../types/worksheet';

export function escapeHtml(str: string | null | undefined): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export interface PromptGeneratorConfig {
  docType: string;
  subject: string;
  topic: string;
  difficulty: string;
  counts: string;
  referenceMode?: 'exact' | 'similar';
  referenceFileName?: string;
  referenceTextContent?: string;
}

export function buildAIPrompt(config: PromptGeneratorConfig): string {
  const {
    docType,
    subject,
    topic,
    difficulty,
    counts,
    referenceMode = 'similar',
    referenceFileName,
    referenceTextContent,
  } = config;

  let referenceBlock = '';
  if (referenceFileName) {
    const modeInstruction =
      referenceMode === 'exact'
        ? `សូមអានរូបភាព ឬឯកសារគំរូ ("${referenceFileName}") ដែលបានភ្ជាប់មកជាមួយ រួចស្រង់ និងបង្កើតលំហាត់ឱ្យ **ដូចគ្នា** ទៅនឹងលំហាត់ក្នុងឯកសារ/រូបភាពនោះ (រក្សាអត្ថន័យ ជម្រើស និងរូបមន្តឱ្យបានត្រឹមត្រូវ)។`
        : `សូមអាន និងវិភាគរូបភាព ឬឯកសារគំរូ ("${referenceFileName}") ដែលបានភ្ជាប់មកជាមួយ រួចបង្កើតលំហាត់ **ថ្មីដែលស្រដៀងគ្នា** ទាំងរចនាប័ទ្ម ទម្រង់សំណួរ និងកម្រិតលំបាក។`;

    referenceBlock = `\n\nការណែនាំសម្រាប់ឯកសារ/រូបភាពគំរូ៖\n${modeInstruction}`;
    if (referenceTextContent) {
      referenceBlock += `\n\nខ្លឹមសារឯកសារគំរូ៖\n"""\n${referenceTextContent.slice(0, 8000)}\n"""`;
    }
  }

  return `សូមដើរតួជាគ្រូបង្រៀនជំនាញនៅប្រទេសកម្ពុជា ហើយបង្កើត "${docType}" សម្រាប់មុខវិជ្ជា "${subject}" លើប្រធានបទ "${topic}" កម្រិត "${difficulty}"។
ចំនួនសំណួរដែលត្រូវបង្កើត៖ ${counts}។
ពិន្ទុសរុបនៃសំណួរទាំងអស់ត្រូវស្មើនឹង ១០ ពិន្ទុគត់។
ហាមដាក់ស្លាកកម្រិតលំបាក (ដូចជា [ងាយស្រួល], (កម្រិតមធ្យម), កម្រិត៖ លំបាក) នៅមុខសំណួរ ឬលំហាត់ឡើយ។${referenceBlock}

លក្ខខណ្ឌសំខាន់បំផុត (STRICT OUTPUT FORMAT)៖
សូមឆ្លើយតបតែកូដ HTML ដែលមានបង្កប់ទិន្នន័យ JSON ត្រឹមត្រូវតាមគំរូខាងក្រោមនេះប៉ុណ្ណោះ (កុំសរសេរអត្ថបទពន្យល់ក្រៅពីកូដ) ដើម្បីឱ្យខ្ញុំអាច Copy យកទៅនាំចូលក្នុងកម្មវិធីបង្កើតវិញ្ញាសាបានភ្លាមៗ។ រូបមន្តគណិតវិទ្យាត្រូវសរសេរជា LaTeX ក្នុងសញ្ញា $...$ ។

\`\`\`html
<!DOCTYPE html>
<html lang="km">
<head><meta charset="UTF-8"><title>${docType} - ${subject}</title></head>
<body>
<script id="worksheet-data" type="application/json">
{
  "meta": {
    "docType": "${docType}",
    "schoolName": "វិទ្យាល័យ ព្រះស៊ីសុវត្ថិ",
    "subject": "${subject}",
    "grade": "ថ្នាក់ទី...",
    "duration": "៤៥ នាទី",
    "academicYear": "២០២៦-២០២៧",
    "title": "${topic}",
    "instructions": "ចូរអានសំណួរឱ្យបានច្បាស់លាស់មុននឹងឆ្លើយ។",
    "showNationalHeader": true,
    "showMinistryHeader": true,
    "showStudentBox": true
  },
  "sections": [
    {
      "id": "sec-1",
      "title": "សំណួរពហុជ្រើសរើស",
      "questions": [
        {
          "id": "q-1",
          "type": "mcq",
          "points": 2,
          "prompt": "សំណួរ...",
          "options": ["ជម្រើស ក", "ជម្រើស ខ", "ជម្រើស គ", "ជម្រើស ឃ"],
          "correctIndex": 0,
          "answerExplanation": "ពន្យល់ចម្លើយ..."
        }
      ]
    },
    {
      "id": "sec-2",
      "title": "សំណួរត្រូវ ឬ ខុស",
      "questions": [
        {
          "id": "q-2",
          "type": "tf",
          "points": 2,
          "prompt": "ប្រយោគ...",
          "correctBool": true,
          "answerExplanation": "ពន្យល់..."
        }
      ]
    },
    {
      "id": "sec-3",
      "title": "បំពេញចន្លោះ",
      "questions": [
        {
          "id": "q-3",
          "type": "blank",
          "points": 2,
          "prompt": "ចូរបំពេញ ៖ ......................",
          "answerText": "ចម្លើយត្រឹមត្រូវ"
        }
      ]
    },
    {
      "id": "sec-4",
      "title": "សំណួរសរសេរ / លំហាត់ដោះស្រាយ",
      "questions": [
        {
          "id": "q-4",
          "type": "essay",
          "points": 2,
          "prompt": "ប្រធានលំហាត់...",
          "spaceStyle": "lines",
          "spaceHeight": 5,
          "answerText": "ដំណោះស្រាយលម្អិត..."
        }
      ]
    },
    {
      "id": "sec-5",
      "title": "ចំណោទ (ធ្វើប្រមាណវិធី និងរបៀបឆ្លើយ)",
      "questions": [
        {
          "id": "q-5",
          "type": "problem",
          "points": 2,
          "prompt": "ចំណោទ៖ ម៉ាក់បូណាលក់អង្ករពេលព្រឹកបាន 25គ.ក និងពេលរសៀលបាន 43គ.ក។ តើគាត់លក់អង្ករបានសរុបប៉ុន្មានគីឡូក្រាម?",
          "spaceStyle": "lines",
          "spaceHeight": 4,
          "problemShowExample": false,
          "problemSteps": [
            {
              "id": "step-1",
              "statement": "រកទម្ងន់អង្ករសរុបដែលម៉ាក់បូណាលក់អស់នៅថ្ងៃអាទិត្យ",
              "equation": "25គ.ក + 43គ.ក = 68គ.ក",
              "verticalTop": "25",
              "verticalOp": "+",
              "verticalBottom": "43",
              "verticalResult": "68"
            }
          ],
          "problemAnswerPrefix": "ម៉ាក់បូណាលក់អង្ករអស់",
          "problemAnswerValue": "68គ.ក"
        }
      ]
    }
  ]
}
</script>
</body>
</html>
\`\`\``;
}

export type OldExercisesPromptMode = 'similar' | 'revise' | 'upgrade';

export interface OldExercisesPromptConfig {
  worksheet: WorksheetData;
  selectedQuestionIds?: string[];
  mode: OldExercisesPromptMode;
  difficulty: string;
  extraInstruction?: string;
  docType?: string;
  subject?: string;
  topic?: string;
}

const KHMER_CHOICE_LABELS = ['ក', 'ខ', 'គ', 'ឃ', 'ង', 'ច'];

export function buildPromptFromOldWorksheet(
  config: OldExercisesPromptConfig
): string {
  const {
    worksheet,
    selectedQuestionIds,
    mode,
    difficulty,
    extraInstruction = '',
    docType = worksheet.meta.docType || 'កិច្ចការផ្ទះ',
    subject = [worksheet.meta.subject, worksheet.meta.grade].filter(Boolean).join(' ') || 'គណិតវិទ្យា',
    topic = worksheet.meta.title || 'លំហាត់ពីឯកសារចាស់',
  } = config;

  const selectedSet =
    selectedQuestionIds && selectedQuestionIds.length > 0
      ? new Set(selectedQuestionIds)
      : null;

  const lines: string[] = [];
  let qCounter = 0;

  worksheet.sections.forEach((sec, sIdx) => {
    const pickedQuestions = sec.questions.filter(
      (q) => !selectedSet || selectedSet.has(q.id)
    );
    if (pickedQuestions.length === 0) return;

    lines.push(`ផ្នែកទី ${sIdx + 1}៖ ${sec.title}`);
    pickedQuestions.forEach((q) => {
      qCounter += 1;
      lines.push(`  ${qCounter}. (${q.type}, ${q.points} ពិន្ទុ) ${q.prompt}`);
      if (q.type === 'mcq' && q.options?.length) {
        const optsText = q.options
          .map((opt, idx) => `${KHMER_CHOICE_LABELS[idx] || idx + 1}) ${opt}`)
          .join(' | ');
        lines.push(`     ជម្រើស៖ ${optsText}`);
        if (typeof q.correctIndex === 'number' && q.options[q.correctIndex]) {
          lines.push(`     ចម្លើយត្រូវ៖ ${KHMER_CHOICE_LABELS[q.correctIndex] || q.correctIndex + 1}) ${q.options[q.correctIndex]}`);
        }
      } else if (q.type === 'tf') {
        lines.push(`     ចម្លើយត្រូវ៖ ${q.correctBool ? 'ត្រូវ' : 'ខុស'}`);
      } else if (q.answerText) {
        lines.push(`     ដំណោះស្រាយ/ចម្លើយ៖ ${q.answerText}`);
      } else if (q.type === 'problem' && q.problemSteps?.length) {
        const stepSummary = q.problemSteps
          .map((st) => [st.statement, st.equation].filter(Boolean).join(' -> '))
          .filter(Boolean)
          .join(' ; ');
        if (stepSummary) {
          lines.push(`     ដំណោះស្រាយ៖ ${stepSummary}`);
        }
        if (q.problemAnswerValue) {
          lines.push(`     ចម្លើយ៖ ${q.problemAnswerPrefix || ''} ${q.problemAnswerValue}`.trim());
        }
      }
      if (q.answerExplanation) {
        lines.push(`     ពន្យល់៖ ${q.answerExplanation}`);
      }
    });
    lines.push('');
  });

  const modeDirective =
    mode === 'revise'
      ? `សូមកែសម្រួល និងកែលម្អលំហាត់ចាស់ៗខាងក្រោម (កែសម្រួលពាក្យពេចន៍ឱ្យកាន់តែច្បាស់លាស់ ផ្ទៀងផ្ទាត់ភាពត្រឹមត្រូវនៃរូបមន្ត និងបំពេញអត្រាកំណែឱ្យបានពេញលេញ)។`
      : mode === 'upgrade'
        ? `សូមយកលំហាត់ចាស់ៗខាងក្រោមជាគោល រួចបំប្លែងកម្រិតលំបាកទៅជា "${difficulty}" និងបន្ថែមលំហាត់ថ្មីដែលទាក់ទងគ្នាឱ្យកាន់តែសម្បូរបែប។`
        : `សូមវិភាគលំហាត់ចាស់ៗខាងក្រោម រួចបង្កើតលំហាត់ **ថ្មីដែលស្រដៀងគ្នា** (រក្សាទម្រង់ និងរចនាសម្ព័ន្ធលំហាត់ដដែល ប៉ុន្តែផ្លាស់ប្តូរលេខ ទិន្នន័យ ឬបរិបទឱ្យថ្មីទាំងស្រុង) សម្រាប់កម្រិត "${difficulty}"។`;

  const extraBlock = extraInstruction.trim()
    ? `\nការណែនាំបន្ថែមពីគ្រូ៖ ${extraInstruction.trim()}`
    : '';

  return `សូមដើរតួជាគ្រូបង្រៀនជំនាញនៅប្រទេសកម្ពុជា សម្រាប់ "${docType}" មុខវិជ្ជា "${subject}" ប្រធានបទ "${topic}"។
${modeDirective}${extraBlock}

លក្ខខណ្ឌតម្រូវ៖
- ពិន្ទុសរុបនៃសំណួរទាំងអស់ត្រូវស្មើនឹង ១០ ពិន្ទុគត់។
- ហាមដាក់ស្លាកកម្រិតលំបាក (ដូចជា [ងាយស្រួល], (មធ្យម), កម្រិត៖ ...) នៅមុខសំណួរ ឬលំហាត់ឡើយ។
- រូបមន្តគណិតវិទ្យាត្រូវសរសេរជា LaTeX ក្នុងសញ្ញា $...$ ។
- ឆ្លើយតបជា JSON ឬ HTML <script id="worksheet-data" type="application/json"> ត្រឹមត្រូវសម្រាប់នាំចូលក្នុងកម្មវិធី។

លំហាត់ចាស់ៗដើម (${qCounter} សំណួរ)៖
"""
${lines.join('\n').trim()}
"""`;
}

export type ParseResult =
  | { ok: true; data: WorksheetData }
  | { ok: false; error: string };

export function parseImportedWorksheet(rawText: string): ParseResult {
  if (!rawText || !rawText.trim()) {
    return { ok: false, error: 'សូមបញ្ចូលកូដ ឬជ្រើសរើសឯកសារជាមុនសិន!' };
  }

  let extractedJsonStr: string | null = null;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawText, 'text/html');
    const scriptTag = doc.getElementById('worksheet-data');
    if (scriptTag && scriptTag.textContent?.trim()) {
      extractedJsonStr = scriptTag.textContent.trim();
    }
  } catch {
    // Ignore DOMParser fallback
  }

  if (!extractedJsonStr) {
    const cleaned = rawText
      .replace(/```html/gi, '')
      .replace(/```json/gi, '')
      .replace(/```/g, '')
      .trim();

    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      extractedJsonStr = cleaned.substring(firstBrace, lastBrace + 1);
    }
  }

  if (!extractedJsonStr) {
    return {
      ok: false,
      error: 'រកមិនឃើញទម្រង់ទិន្នន័យត្រឹមត្រូវទេ! សូមពិនិត្យកូដម្តងទៀត។',
    };
  }

  try {
    const parsedData = JSON.parse(extractedJsonStr);
    if (!parsedData.meta || !Array.isArray(parsedData.sections)) {
      return { ok: false, error: 'កូដ JSON មានកំហុសទម្រង់ មិនអាចអានបានទេ!' };
    }

    const normalized: WorksheetData = {
      meta: {
        docType: parsedData.meta.docType || 'កិច្ចការផ្ទះ',
        schoolName: parsedData.meta.schoolName || '',
        schoolLogo: parsedData.meta.schoolLogo || '',
        subject: parsedData.meta.subject || '',
        grade: parsedData.meta.grade || '',
        duration: parsedData.meta.duration || '',
        academicYear: parsedData.meta.academicYear || '',
        title: parsedData.meta.title || '',
        instructions: parsedData.meta.instructions || '',
        showNationalHeader: parsedData.meta.showNationalHeader !== false,
        showMinistryHeader: parsedData.meta.showMinistryHeader !== false,
        showStudentBox: parsedData.meta.showStudentBox !== false,
        showFooter: parsedData.meta.showFooter !== false,
        dateMode: parsedData.meta.dateMode === 'custom' ? 'custom' : 'auto',
        footerDateIso: parsedData.meta.footerDateIso || '',
        footerLocation: parsedData.meta.footerLocation || '',
        includeWeekday: Boolean(parsedData.meta.includeWeekday),
        footerWish:
          parsedData.meta.footerWish ??
          'ជូនពរសិស្សានុសិស្សទទួលបានជោគជ័យក្នុងការសិក្សា!',
        teacherName: parsedData.meta.teacherName || '',
        teacherSignature: parsedData.meta.teacherSignature || '',
        ...(typeof parsedData.meta.signatureHeight === 'number'
          ? {
              signatureHeight: Math.round(
                Math.max(36, Math.min(120, parsedData.meta.signatureHeight))
              ),
            }
          : {}),
      },
      sections: normalizeSectionsToTen(parsedData.sections),
    };

    return { ok: true, data: normalized };
  } catch {
    return { ok: false, error: 'កូដ JSON មានកំហុសទម្រង់ មិនអាចអានបានទេ!' };
  }
}

export function exportStandaloneHTML(
  worksheetState: WorksheetData,
  a4HtmlContent: string
): void {
  const safeJsonState = JSON.stringify(worksheetState, null, 2).replace(
    /<\/script>/gi,
    '<\\/script>'
  );
  const docTitle = `${worksheetState.meta.docType || 'កិច្ចការ'} - ${worksheetState.meta.subject || 'ឯកសារ'}`;
  const baseFilename = `${(worksheetState.meta.docType || 'worksheet').replace(/[\\/:*?"<>|\s]+/g, '_')}_${(worksheetState.meta.subject || 'khmer').replace(/[\\/:*?"<>|\s]+/g, '_')}`;
  const safeBaseFilenameJson = JSON.stringify(baseFilename);

  const standaloneHtml = `<!DOCTYPE html>
<html lang="km">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0">
  <title>${escapeHtml(docTitle)}</title>
  <script src="https://cdn.tailwindcss.com"><\/script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Battambang:wght@400;700&family=Kantumruy+Pro:wght@400;600;700&family=Moul&display=swap" rel="stylesheet" crossorigin="anonymous">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css" crossorigin="anonymous">
  <script src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js"><\/script>
  <script src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js"><\/script>
  <script src="https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js"><\/script>
  <script src="https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js"><\/script>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      max-width: 100%;
      font-family: 'Battambang', 'Kantumruy Pro', serif;
      background: #e2e8f0;
      overflow-x: hidden;
    }
    .page-shell {
      width: 100%;
      padding: 8px 6px 28px;
    }
    @media (min-width: 640px) {
      .page-shell { padding: 16px 16px 36px; }
    }
    .font-moul { font-family: 'Moul', serif; }
    .toolbar-card {
      max-width: 794px;
      margin: 0 auto 10px;
      background: #ffffff;
      border: 1px solid #c7d2fe;
      border-radius: 16px;
      padding: 12px 14px;
      box-shadow: 0 1px 4px rgba(15, 23, 42, 0.06);
    }
    .sheet-viewport {
      width: 100%;
      overflow-x: auto;
      overflow-y: visible;
      -webkit-overflow-scrolling: touch;
      padding-bottom: 12px;
    }
    .sheet-scale-box {
      margin: 0 auto;
    }
    .sheet-scale-inner {
      width: 794px;
      transform-origin: top left;
    }
    .a4-sheet {
      width: 794px;
      min-height: 1123px;
      background: #ffffff;
      padding: 56px 68px;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
    }
    .answer-lines { background-image: repeating-linear-gradient(transparent, transparent 27px, #94a3b8 28px); line-height: 28px; }
    .answer-grid { background-size: 20px 20px; background-image: linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px); border: 1px solid #cbd5e1; }
    @media print {
      html, body { background: white !important; padding: 0 !important; margin: 0 !important; overflow: visible !important; }
      .page-shell { padding: 0 !important; }
      .no-print { display: none !important; }
      .sheet-viewport { overflow: visible !important; padding: 0 !important; }
      .sheet-scale-box { width: auto !important; height: auto !important; margin: 0 !important; }
      .sheet-scale-inner { width: 100% !important; transform: none !important; }
      .a4-sheet { width: 100% !important; min-height: auto !important; box-shadow: none !important; padding: 0 !important; margin: 0 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .a4-sheet * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      @page { size: A4 portrait; margin: 14mm 16mm; }
    }
  </style>
</head>
<body>
  <div class="page-shell">
    <div class="no-print toolbar-card flex flex-wrap items-center justify-between gap-2.5 text-xs text-slate-700">
      <div class="flex-1 min-w-[200px]">
        <div class="font-bold text-indigo-900 text-sm">ឯកសារវិញ្ញាសា / កិច្ចការផ្ទះ</div>
        <div class="text-slate-500 mt-0.5">អាចទាញយកជា PDF ឬរូបភាពភ្លាមៗ បោះពុម្ព ឬនាំចូលទៅក្នុងកម្មវិធីវិញដើម្បីកែសម្រួល។</div>
        <div id="export-status" class="text-indigo-600 font-semibold mt-1 hidden"></div>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
        <button id="btn-download-pdf" onclick="downloadStandalonePdf()" class="min-h-[38px] bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 rounded-xl font-semibold cursor-pointer shadow-xs transition-colors">ទាញយក PDF ភ្លាមៗ</button>
        <button id="btn-download-img" onclick="downloadStandaloneImage()" class="min-h-[38px] bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl font-semibold cursor-pointer shadow-xs transition-colors">ទាញយករូបភាព (PNG)</button>
        <button onclick="window.print()" class="min-h-[38px] bg-slate-800 hover:bg-slate-900 text-white px-3 py-1.5 rounded-xl font-semibold cursor-pointer shadow-xs transition-colors">បោះពុម្ព</button>
        <div class="flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-xl px-1.5 py-0.5 ml-auto sm:ml-0">
          <button type="button" id="btn-fit-screen" onclick="setFitMode()" class="px-2 py-1 rounded-lg bg-indigo-100 text-indigo-700 font-semibold cursor-pointer">សមអេក្រង់</button>
          <button type="button" onclick="stepZoom(-0.1)" class="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-200 font-bold cursor-pointer" title="បង្រួម">-</button>
          <span id="zoom-label" class="w-10 text-center font-semibold text-slate-700 tabular-nums">100%</span>
          <button type="button" onclick="stepZoom(0.1)" class="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-200 font-bold cursor-pointer" title="ពង្រីក">+</button>
        </div>
      </div>
    </div>

    <div id="sheet-viewport" class="sheet-viewport">
      <div id="sheet-scale-box" class="sheet-scale-box">
        <div id="sheet-scale-inner" class="sheet-scale-inner">
          <div id="worksheet-render" class="a4-sheet text-[14px] leading-relaxed text-slate-900">
            ${a4HtmlContent}
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Embedded Editable State for Re-importing into the Builder App -->
  <script id="worksheet-data" type="application/json">
${safeJsonState}
  <\/script>

  <script>
    var BASE_FILENAME = ${safeBaseFilenameJson};
    var A4_WIDTH_PX = 794;
    var fitToScreen = true;
    var manualZoom = 1;

    function computeFitScale() {
      var vp = document.getElementById('sheet-viewport');
      var vw = vp ? vp.clientWidth : (document.documentElement.clientWidth || window.innerWidth || A4_WIDTH_PX);
      var pad = vw < 640 ? 4 : 16;
      var avail = Math.max(240, vw - pad);
      return Math.min(1, avail / A4_WIDTH_PX);
    }

    function applySheetScale() {
      var box = document.getElementById('sheet-scale-box');
      var inner = document.getElementById('sheet-scale-inner');
      var sheet = document.getElementById('worksheet-render');
      var zoomLabel = document.getElementById('zoom-label');
      var fitBtn = document.getElementById('btn-fit-screen');
      if (!box || !inner || !sheet) return;

      var scale = fitToScreen ? computeFitScale() : manualZoom;
      inner.style.width = A4_WIDTH_PX + 'px';
      inner.style.transformOrigin = 'top left';
      inner.style.transform = 'scale(' + scale + ')';

      var rawHeight = Math.max(1123, sheet.scrollHeight || 1123);
      box.style.width = Math.round(A4_WIDTH_PX * scale) + 'px';
      box.style.height = Math.round(rawHeight * scale) + 'px';

      if (zoomLabel) {
        zoomLabel.textContent = Math.round(scale * 100) + '%';
      }
      if (fitBtn) {
        fitBtn.className = fitToScreen
          ? 'px-2 py-1 rounded-lg bg-indigo-100 text-indigo-700 font-semibold cursor-pointer'
          : 'px-2 py-1 rounded-lg text-slate-600 hover:bg-slate-200 font-semibold cursor-pointer';
      }
    }

    function setFitMode() {
      fitToScreen = true;
      manualZoom = 1;
      applySheetScale();
    }

    function stepZoom(delta) {
      var base = fitToScreen ? computeFitScale() : manualZoom;
      fitToScreen = false;
      manualZoom = Math.min(1.5, Math.max(0.35, Number((base + delta).toFixed(2))));
      applySheetScale();
    }

    applySheetScale();
    window.addEventListener('resize', applySheetScale);
    window.addEventListener('orientationchange', function() {
      setTimeout(applySheetScale, 120);
    });

    function setExportStatus(msg) {
      var el = document.getElementById('export-status');
      if (!el) return;
      if (msg) {
        el.textContent = msg;
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    }

    function setButtonsDisabled(disabled) {
      var pdfBtn = document.getElementById('btn-download-pdf');
      var imgBtn = document.getElementById('btn-download-img');
      if (pdfBtn) pdfBtn.disabled = disabled;
      if (imgBtn) imgBtn.disabled = disabled;
    }

    async function captureSheetCanvas(pixelRatio) {
      var el = document.getElementById('worksheet-render');
      var inner = document.getElementById('sheet-scale-inner');
      var box = document.getElementById('sheet-scale-box');
      if (!el || !window.htmlToImage || !window.htmlToImage.toCanvas) {
        throw new Error('LIB_UNAVAILABLE');
      }
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      var prevTransform = inner ? inner.style.transform : '';
      var prevBoxWidth = box ? box.style.width : '';
      var prevBoxHeight = box ? box.style.height : '';
      if (inner) inner.style.transform = 'none';
      if (box) {
        box.style.width = A4_WIDTH_PX + 'px';
        box.style.height = 'auto';
      }
      var opts = {
        width: el.offsetWidth || A4_WIDTH_PX,
        height: el.scrollHeight || 1123,
        pixelRatio: pixelRatio,
        backgroundColor: '#ffffff',
        cacheBust: false,
        style: { transform: 'none', margin: '0', boxShadow: 'none' }
      };
      try {
        try {
          return await window.htmlToImage.toCanvas(el, opts);
        } catch (e) {
          opts.skipFonts = true;
          return await window.htmlToImage.toCanvas(el, opts);
        }
      } finally {
        if (inner) inner.style.transform = prevTransform;
        if (box) {
          box.style.width = prevBoxWidth;
          box.style.height = prevBoxHeight;
        }
        applySheetScale();
      }
    }

    function crc32Bytes(bytes) {
      var c = 0xffffffff;
      for (var i = 0; i < bytes.length; i++) {
        c ^= bytes[i];
        for (var k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
      }
      return (c ^ 0xffffffff) >>> 0;
    }

    function pngChunk(type, data) {
      var out = new Uint8Array(12 + data.length);
      var view = new DataView(out.buffer);
      view.setUint32(0, data.length, false);
      for (var i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
      out.set(data, 8);
      view.setUint32(8 + data.length, crc32Bytes(out.subarray(4, 8 + data.length)), false);
      return out;
    }

    async function encodeCompactPngBlob(canvas) {
      if (typeof CompressionStream === 'undefined') {
        return await new Promise(function(resolve) {
          canvas.toBlob(resolve, 'image/png');
        });
      }
      var w = canvas.width, h = canvas.height;
      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      var d = ctx.getImageData(0, 0, w, h).data;
      var total = w * h;
      var counts = new Uint32Array(32768);
      var sumR = new Float64Array(32768), sumG = new Float64Array(32768), sumB = new Float64Array(32768);
      var bins = new Uint16Array(total);
      for (var i = 0, p = 0; p < total; i += 4, p++) {
        var r = d[i], g = d[i + 1], b = d[i + 2];
        if (r >= 250 && g >= 250 && b >= 250) { r = 255; g = 255; b = 255; }
        var bin = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
        bins[p] = bin;
        counts[bin]++; sumR[bin] += r; sumG[bin] += g; sumB[bin] += b;
      }
      var items = [];
      for (var bIdx = 0; bIdx < 32768; bIdx++) {
        if (counts[bIdx] > 0) {
          items.push({ bin: bIdx, r: Math.round(sumR[bIdx] / counts[bIdx]), g: Math.round(sumG[bIdx] / counts[bIdx]), b: Math.round(sumB[bIdx] / counts[bIdx]), count: counts[bIdx] });
        }
      }
      function makeBox(arr) {
        var minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0, tc = 0;
        for (var j = 0; j < arr.length; j++) {
          var it = arr[j];
          if (it.r < minR) minR = it.r; if (it.r > maxR) maxR = it.r;
          if (it.g < minG) minG = it.g; if (it.g > maxG) maxG = it.g;
          if (it.b < minB) minB = it.b; if (it.b > maxB) maxB = it.b;
          tc += it.count;
        }
        return { items: arr, minR: minR, maxR: maxR, minG: minG, maxG: maxG, minB: minB, maxB: maxB, totalCount: tc };
      }
      var boxes = [makeBox(items)];
      while (boxes.length < 256) {
        var bestIdx = -1, bestScore = -1;
        for (var k = 0; k < boxes.length; k++) {
          var bx = boxes[k];
          if (bx.items.length <= 1) continue;
          var span = Math.max(bx.maxR - bx.minR, bx.maxG - bx.minG, bx.maxB - bx.minB);
          var sc = span * Math.log2(bx.totalCount + 1);
          if (sc > bestScore && span > 0) { bestScore = sc; bestIdx = k; }
        }
        if (bestIdx === -1) break;
        var tgt = boxes[bestIdx];
        var rs = tgt.maxR - tgt.minR, gs = tgt.maxG - tgt.minG, bs = tgt.maxB - tgt.minB;
        tgt.items.sort(rs >= gs && rs >= bs ? function(a, b) { return a.r - b.r; } : gs >= rs && gs >= bs ? function(a, b) { return a.g - b.g; } : function(a, b) { return a.b - b.b; });
        var half = tgt.totalCount / 2, run = 0, split = 1;
        for (var m = 0; m < tgt.items.length - 1; m++) { run += tgt.items[m].count; if (run >= half) { split = m + 1; break; } }
        boxes.splice(bestIdx, 1, makeBox(tgt.items.slice(0, split)), makeBox(tgt.items.slice(split)));
      }
      var palette = new Uint8Array(boxes.length * 3), binMap = new Uint8Array(32768);
      for (var q = 0; q < boxes.length; q++) {
        var bq = boxes[q], wr = 0, wg = 0, wb = 0, wc = 0;
        for (var u = 0; u < bq.items.length; u++) {
          var iu = bq.items[u];
          wr += iu.r * iu.count; wg += iu.g * iu.count; wb += iu.b * iu.count; wc += iu.count;
          binMap[iu.bin] = q;
        }
        palette[q * 3] = Math.round(wr / wc); palette[q * 3 + 1] = Math.round(wg / wc); palette[q * 3 + 2] = Math.round(wb / wc);
      }
      var stride = w + 1, raw = new Uint8Array(stride * h);
      for (var y = 0; y < h; y++) {
        var ro = y * stride, ri = y * w;
        raw[ro] = 0;
        for (var x = 0; x < w; x++) raw[ro + 1 + x] = binMap[bins[ri + x]];
      }
      var ihdr = new Uint8Array(13), iv = new DataView(ihdr.buffer);
      iv.setUint32(0, w, false); iv.setUint32(4, h, false); ihdr[8] = 8; ihdr[9] = 3;
      var cs = new CompressionStream('deflate'), wrtr = cs.writable.getWriter();
      wrtr.write(raw); wrtr.close();
      var comp = new Uint8Array(await new Response(cs.readable).arrayBuffer());
      var sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
      var parts = [sig, pngChunk('IHDR', ihdr), pngChunk('PLTE', palette), pngChunk('IDAT', comp), pngChunk('IEND', new Uint8Array(0))];
      var totalLen = parts.reduce(function(acc, pt) { return acc + pt.length; }, 0);
      var out = new Uint8Array(totalLen), off = 0;
      parts.forEach(function(pt) { out.set(pt, off); off += pt.length; });
      return new Blob([out], { type: 'image/png' });
    }

    async function downloadStandaloneImage() {
      setButtonsDisabled(true);
      setExportStatus('កំពុងបង្កើតរូបភាព PNG ច្បាស់...');
      try {
        var canvas = await captureSheetCanvas(2.5);
        var blob = await encodeCompactPngBlob(canvas);
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = BASE_FILENAME + '.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
        setExportStatus('បានទាញយករូបភាពជោគជ័យ!');
        setTimeout(function() { setExportStatus(''); }, 2500);
      } catch (err) {
        setExportStatus('មិនអាចទាញយករូបភាពដោយស្វ័យប្រវត្តិទេ សូមពិនិត្យអ៊ីនធឺណិត ឬចុច «បោះពុម្ព»។');
      } finally {
        setButtonsDisabled(false);
      }
    }

    async function downloadStandalonePdf() {
      setButtonsDisabled(true);
      setExportStatus('កំពុងបង្កើតឯកសារ PDF ច្បាស់...');
      try {
        if (!window.jspdf || !window.jspdf.jsPDF) {
          throw new Error('JSPDF_UNAVAILABLE');
        }
        var el = document.getElementById('worksheet-render');
        var canvas = await captureSheetCanvas(3);
        var imgData = canvas.toDataURL('image/jpeg', 0.84);
        var jsPDF = window.jspdf.jsPDF;
        var pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
        var pageWidth = pdf.internal.pageSize.getWidth();
        var pageHeight = pdf.internal.pageSize.getHeight();
        var imgHeightMm = ((el.scrollHeight || 1123) * pageWidth) / (el.offsetWidth || A4_WIDTH_PX);
        var heightLeft = imgHeightMm;
        var position = 0;

        pdf.addImage(imgData, 'JPEG', 0, position, pageWidth, imgHeightMm, undefined, 'FAST');
        heightLeft -= pageHeight;
        while (heightLeft > 2) {
          position -= pageHeight;
          pdf.addPage();
          pdf.addImage(imgData, 'JPEG', 0, position, pageWidth, imgHeightMm, undefined, 'FAST');
          heightLeft -= pageHeight;
        }
        pdf.save(BASE_FILENAME + '.pdf');
        setExportStatus('បានទាញយក PDF ជោគជ័យ!');
        setTimeout(function() { setExportStatus(''); }, 2500);
      } catch (err) {
        setExportStatus('កំពុងបើកទម្រង់បោះពុម្ព / Save PDF...');
        window.print();
      } finally {
        setButtonsDisabled(false);
      }
    }

    window.addEventListener('DOMContentLoaded', applySheetScale);
    window.onload = function() {
      if (window.renderMathInElement) {
        renderMathInElement(document.getElementById('worksheet-render'), {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false }
          ],
          throwOnError: false
        });
      }
      applySheetScale();
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(applySheetScale);
      }
      if (window.ResizeObserver) {
        var sheetEl = document.getElementById('worksheet-render');
        if (sheetEl) {
          new ResizeObserver(applySheetScale).observe(sheetEl);
        }
      }
    };
  <\/script>
</body>
</html>`;

  const blob = new Blob([standaloneHtml], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const filename = `${baseFilename}.html`;
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
