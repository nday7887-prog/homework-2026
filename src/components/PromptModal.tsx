import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  ImagePlus,
  Layers,
  Loader2,
  Minus,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  CUSTOM_QUESTION_COUNTS_KEY,
  DEFAULT_DOC_TYPES,
  DEFAULT_QUESTION_COUNT_PRESETS,
  DIFFICULTY_LEVELS,
  WorksheetData,
  normalizeSectionsToTen,
  toKhmerNum,
} from '../types/worksheet';
import { readAndOptimizeImage } from '../utils/imageHelper';
import { buildAIPrompt } from '../utils/worksheetIO';

interface PromptModalProps {
  open: boolean;
  customDocTypes?: string[];
  onClose: () => void;
  onApplyWorksheet: (data: WorksheetData) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

interface AttachedReference {
  name: string;
  mimeType: string;
  sizeLabel: string;
  previewUrl?: string;
  dataBase64?: string;
  textContent?: string;
}

function loadCustomCountPresets(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_QUESTION_COUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is string => typeof item === 'string' && item.trim().length > 0
        );
      }
    }
  } catch {
    // ignore
  }
  return [];
}

function formatQuestionCounts(
  mcq: number,
  tf: number,
  blank: number,
  essay: number,
  problem: number
): string {
  const parts: string[] = [];
  if (mcq > 0) parts.push(`ពហុជ្រើសរើស ${toKhmerNum(mcq)}សំណួរ`);
  if (tf > 0) parts.push(`ត្រូវ/ខុស ${toKhmerNum(tf)}សំណួរ`);
  if (blank > 0) parts.push(`បំពេញចន្លោះ ${toKhmerNum(blank)}សំណួរ`);
  if (essay > 0) parts.push(`លំហាត់ដោះស្រាយ ${toKhmerNum(essay)}សំណួរ`);
  if (problem > 0) parts.push(`ចំណោទ ${toKhmerNum(problem)}សំណួរ`);
  return parts.join(', ');
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const PromptModal: React.FC<PromptModalProps> = ({
  open,
  customDocTypes = [],
  onClose,
  onApplyWorksheet,
  onNotify,
}) => {
  const [docType, setDocType] = useState('កិច្ចការផ្ទះ');
  const [subject, setSubject] = useState('គណិតវិទ្យា ថ្នាក់ទី៩');
  const [topic, setTopic] = useState('សមីការដឺក្រេទី២ មានមួយអញ្ញាត និងចំណោទ');

  // Multi-select mixable difficulty levels
  const [selectedDifficulties, setSelectedDifficulties] = useState<string[]>([
    'easy',
    'medium',
  ]);

  // Question count presets + custom creation
  const [customCountPresets, setCustomCountPresets] = useState<string[]>(
    loadCustomCountPresets
  );
  const [counts, setCounts] = useState<string>(DEFAULT_QUESTION_COUNT_PRESETS[0]);
  const [creatingCounts, setCreatingCounts] = useState(false);
  const [builderCounts, setBuilderCounts] = useState({
    mcq: 4,
    tf: 2,
    blank: 2,
    essay: 1,
    problem: 1,
  });
  const [customCountsDraft, setCustomCountsDraft] = useState<string>(() =>
    formatQuestionCounts(4, 2, 2, 1, 1)
  );

  // Reference image / document reading for exact or similar exercises
  const [referenceFile, setReferenceFile] = useState<AttachedReference | null>(null);
  const [referenceMode, setReferenceMode] = useState<'exact' | 'similar'>('similar');
  const [isGenerating, setIsGenerating] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        CUSTOM_QUESTION_COUNTS_KEY,
        JSON.stringify(customCountPresets)
      );
    } catch {
      // ignore
    }
  }, [customCountPresets]);

  const difficultyText = useMemo(() => {
    const selected = DIFFICULTY_LEVELS.filter((lvl) =>
      selectedDifficulties.includes(lvl.id)
    );
    if (selected.length === 0) return DIFFICULTY_LEVELS[1].label;
    if (selected.length === 1) return selected[0].label;
    return `ចម្រុះ (${selected.map((s) => s.label).join(' + ')})`;
  }, [selectedDifficulties]);

  const promptText = useMemo(
    () =>
      buildAIPrompt({
        docType,
        subject,
        topic,
        difficulty: difficultyText,
        counts,
        referenceMode,
        referenceFileName: referenceFile?.name,
        referenceTextContent: referenceFile?.textContent,
      }),
    [docType, subject, topic, difficultyText, counts, referenceMode, referenceFile]
  );

  const docTypeOptions = useMemo(() => {
    const base = DEFAULT_DOC_TYPES.map((d) => d.value);
    const extras = customDocTypes.filter((c) => !base.includes(c));
    return [...base, ...extras];
  }, [customDocTypes]);

  const allCountPresets = useMemo(() => {
    const extras = customCountPresets.filter(
      (c) => !DEFAULT_QUESTION_COUNT_PRESETS.includes(c)
    );
    const list = [...DEFAULT_QUESTION_COUNT_PRESETS, ...extras];
    if (counts && !list.includes(counts)) {
      list.push(counts);
    }
    return list;
  }, [customCountPresets, counts]);

  const isCurrentCountCustom =
    customCountPresets.includes(counts) &&
    !DEFAULT_QUESTION_COUNT_PRESETS.includes(counts);

  if (!open) return null;

  const toggleDifficulty = (id: string) => {
    setSelectedDifficulties((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  const selectAllDifficulties = () => {
    setSelectedDifficulties(DIFFICULTY_LEVELS.map((l) => l.id));
  };

  const adjustBuilderCount = (
    key: keyof typeof builderCounts,
    delta: number
  ) => {
    setBuilderCounts((prev) => {
      const next = {
        ...prev,
        [key]: Math.max(0, Math.min(30, prev[key] + delta)),
      };
      setCustomCountsDraft(
        formatQuestionCounts(
          next.mcq,
          next.tf,
          next.blank,
          next.essay,
          next.problem
        )
      );
      return next;
    });
  };

  const handleSaveNewCountPreset = () => {
    const trimmed = customCountsDraft.trim();
    if (!trimmed) {
      onNotify('សូមបញ្ចូល ឬជ្រើសរើសចំនួនសំណួរជាមុនសិន!', 'error');
      return;
    }
    if (
      !DEFAULT_QUESTION_COUNT_PRESETS.includes(trimmed) &&
      !customCountPresets.includes(trimmed)
    ) {
      setCustomCountPresets((prev) => [...prev, trimmed]);
    }
    setCounts(trimmed);
    setCreatingCounts(false);
    onNotify('បានបង្កើតជម្រើសចំនួនសំណួរថ្មីរួចរាល់!');
  };

  const handleDeleteCustomCountPreset = () => {
    setCustomCountPresets((prev) => prev.filter((item) => item !== counts));
    setCounts(DEFAULT_QUESTION_COUNT_PRESETS[0]);
    onNotify('បានលុបជម្រើសចំនួនសំណួរផ្ទាល់ខ្លួនរួចរាល់!', 'info');
  };

  const handleReferenceFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      if (file.type.startsWith('image/')) {
        const dataUrl = await readAndOptimizeImage(file, 1400, 0.88);
        const commaIdx = dataUrl.indexOf(',');
        const mimeMatch = dataUrl.match(/^data:([^;]+);base64,/);
        const dataBase64 = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : '';
        const mimeType = mimeMatch ? mimeMatch[1] : file.type;

        setReferenceFile({
          name: file.name,
          mimeType,
          sizeLabel: formatBytes(file.size),
          previewUrl: dataUrl,
          dataBase64,
        });
        onNotify('បានភ្ជាប់រូបភាពគំរូរួចរាល់!');
      } else if (file.type === 'application/pdf') {
        if (file.size > 12 * 1024 * 1024) {
          onNotify('ឯកសារ PDF ធំពេក! សូមជ្រើសរើសឯកសារតូចជាង 12MB។', 'error');
          e.target.value = '';
          return;
        }
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('Read error'));
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(file);
        });
        const commaIdx = dataUrl.indexOf(',');
        const dataBase64 = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : '';
        setReferenceFile({
          name: file.name,
          mimeType: 'application/pdf',
          sizeLabel: formatBytes(file.size),
          dataBase64,
        });
        onNotify('បានភ្ជាប់ឯកសារ PDF គំរូរួចរាល់!');
      } else {
        // Text-based files (.txt, .html, .md, .csv, .json)
        const textContent = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('Read error'));
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsText(file);
        });
        setReferenceFile({
          name: file.name,
          mimeType: file.type || 'text/plain',
          sizeLabel: formatBytes(file.size),
          textContent,
        });
        onNotify('បានភ្ជាប់ឯកសារគំរូរួចរាល់!');
      }
    } catch {
      onNotify('មិនអាចអានឯកសារនេះបានទេ! សូមសាកល្បងម្តងទៀត។', 'error');
    }

    e.target.value = '';
  };

  const handleGenerateDirectly = async () => {
    setIsGenerating(true);
    try {
      const response = await fetch('/api/generate-worksheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          docType,
          subject,
          topic,
          difficulty: difficultyText,
          counts,
          referenceMode,
          referenceFile: referenceFile
            ? {
                name: referenceFile.name,
                mimeType: referenceFile.mimeType,
                dataBase64: referenceFile.dataBase64,
                textContent: referenceFile.textContent,
              }
            : null,
        }),
      });

      const rawText = await response.text();
      let payload: { error?: string; worksheet?: WorksheetData } | null = null;
      try {
        payload = JSON.parse(rawText);
      } catch {
        payload = null;
      }

      if (!response.ok) {
        if (response.status === 404 || !payload) {
          onNotify(
            'គេហទំព័រ Static (ដូចជា GitHub Pages) មិនមានម៉ាស៊ីន AI ផ្ទាល់ទេ — សូមចុច «ចម្លង Prompt (Copy)» ទៅប្រើក្នុង ChatGPT/Gemini រួចនាំចូលវិញ!',
            'info'
          );
          return;
        }
        onNotify(
          payload?.error || 'មានបញ្ហាក្នុងការបង្កើតលំហាត់ដោយ AI។',
          'error'
        );
        return;
      }

      const raw = payload?.worksheet;
      if (!raw || !raw.meta || !Array.isArray(raw.sections)) {
        onNotify('ទិន្នន័យដែល AI បញ្ជូនមកមិនត្រឹមត្រូវទេ!', 'error');
        return;
      }

      const normalized: WorksheetData = {
        meta: {
          docType: raw.meta.docType || docType,
          schoolName: raw.meta.schoolName || 'វិទ្យាល័យ ព្រះស៊ីសុវត្ថិ',
          subject: raw.meta.subject || subject,
          grade: raw.meta.grade || 'ថ្នាក់ទី ៩',
          duration: raw.meta.duration || '៤៥ នាទី',
          academicYear: raw.meta.academicYear || '២០២៦-២០២៧',
          title: raw.meta.title || topic,
          instructions:
            raw.meta.instructions ||
            'ចូរអានសំណួរឱ្យបានច្បាស់លាស់មុននឹងឆ្លើយ។',
          showNationalHeader: raw.meta.showNationalHeader !== false,
          showStudentBox: raw.meta.showStudentBox !== false,
        },
        sections: normalizeSectionsToTen(raw.sections),
      };

      onApplyWorksheet(normalized);
      onClose();
      onNotify('AI បានអាន និងបង្កើតលំហាត់រួចរាល់! អ្នកអាចកែសម្រួលបន្តបាន។');
    } catch {
      onNotify(
        'មិនអាចភ្ជាប់ទៅម៉ាស៊ីន AI បានទេ។ សូមសាកល្បងម្តងទៀត ឬចម្លង Prompt។',
        'error'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(promptText);
      } else if (textareaRef.current) {
        textareaRef.current.select();
        textareaRef.current.setSelectionRange(0, 99999);
        document.execCommand('copy');
      }
      onNotify('បានចម្លង (Copy) Prompt ទុករួចរាល់! សូមយកទៅ Paste ក្នុង AI។');
    } catch {
      if (textareaRef.current) {
        textareaRef.current.select();
        try {
          document.execCommand('copy');
          onNotify('បានចម្លង (Copy) Prompt ទុករួចរាល់! សូមយកទៅ Paste ក្នុង AI។');
          return;
        } catch {
          // ignore
        }
      }
      onNotify('មិនអាចចម្លងដោយស្វ័យប្រវត្តិទេ សូមចុច Ctrl+C', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center sm:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isGenerating) onClose();
      }}
    >
      <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center bg-gradient-to-r from-violet-50 to-indigo-50">
          <div className="w-10 h-1.5 bg-slate-300 rounded-full" />
        </div>

        {/* Modal Header */}
        <div className="px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-violet-50 to-indigo-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-indigo-600 text-white p-2 rounded-xl shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-800 text-sm sm:text-base truncate">
                បង្កើតសំណួរជាមួយ AI ឬ ពីរូបភាព/ឯកសារ
              </h3>
              <p className="text-xs text-slate-500 truncate">
                ភ្ជាប់រូបភាព/ឯកសារគំរូ ឬកំណត់លក្ខខណ្ឌ ដើម្បីឱ្យ AI បង្កើតលំហាត់ភ្លាមៗ
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isGenerating}
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-slate-200/70 text-slate-500 shrink-0 cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Reference Image / Document Upload Card */}
          <div className="bg-indigo-50/50 border border-indigo-200 rounded-2xl p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                  <Upload className="w-4 h-4 text-indigo-600" />
                  <span>អានរូបភាព ឬ ឯកសារគំរូ (ស្រេចចិត្ត)</span>
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  គាំទ្ររូបភាពសន្លឹកកិច្ចការ/សៀវភៅពុម្ព, PDF, HTML, ឬឯកសារអត្ថបទ
                </p>
              </div>

              <label className="min-h-[38px] inline-flex items-center gap-1.5 bg-white hover:bg-indigo-50 border border-indigo-300 text-indigo-700 text-xs font-semibold px-3 py-1.5 rounded-xl cursor-pointer shadow-2xs transition-colors">
                <ImagePlus className="w-4 h-4" />
                <span>{referenceFile ? 'ប្តូរឯកសារ/រូបភាព' : 'ជ្រើសរើសរូបភាព ឬ ឯកសារ'}</span>
                <input
                  type="file"
                  accept="image/*,application/pdf,.txt,.md,.html,.htm,.csv,.json"
                  onChange={handleReferenceFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {referenceFile && (
              <div className="bg-white border border-indigo-200 rounded-xl p-3 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {referenceFile.previewUrl ? (
                      <img
                        src={referenceFile.previewUrl}
                        alt={referenceFile.name}
                        className="w-12 h-12 object-cover rounded-lg border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 truncate">
                        {referenceFile.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {referenceFile.sizeLabel}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReferenceFile(null)}
                    className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer shrink-0"
                    title="ដកឯកសារចេញ"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Mode selector: Exact vs Similar */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-slate-600">
                    របៀបបង្កើតលំហាត់ពីរូបភាព / ឯកសារនេះ៖
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setReferenceMode('exact')}
                      className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        referenceMode === 'exact'
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span>បង្កើតឱ្យដូចគ្នា (ស្រង់តាមគំរូ)</span>
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          referenceMode === 'exact'
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {referenceMode === 'exact' && <Check className="w-3 h-3" />}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setReferenceMode('similar')}
                      className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        referenceMode === 'similar'
                          ? 'bg-indigo-50 border-indigo-500 text-indigo-800'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span>បង្កើតឱ្យស្រដៀងគ្នា (លំហាត់ថ្មី)</span>
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          referenceMode === 'similar'
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {referenceMode === 'similar' && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                ប្រភេទកិច្ចការ
              </label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                {docTypeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                មុខវិជ្ជា និងកម្រិតថ្នាក់
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                ប្រធានបទ / មេរៀនដែលចង់ឱ្យ AI ចេញសំណួរ
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {/* Mixable Difficulty Levels */}
            <div className="sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  កម្រិតលំបាក (អាចជ្រើសរើសចម្រុះគ្នាបាន)
                </label>
                <button
                  type="button"
                  onClick={selectAllDifficulties}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                >
                  <Layers className="w-3 h-3" />
                  <span>ចម្រុះគ្រប់កម្រិត</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {DIFFICULTY_LEVELS.map((lvl) => {
                  const active = selectedDifficulties.includes(lvl.id);
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => toggleDifficulty(lvl.id)}
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 transition-colors text-left cursor-pointer ${
                        active
                          ? 'bg-indigo-50 border-indigo-500 text-indigo-800 font-semibold'
                          : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">{lvl.label}</span>
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          active
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Question Counts: Select Preset + Create New */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                ចំនួនសំណួរតាមប្រភេទ (ជ្រើសរើសជម្រើស ឬបង្កើតថ្មី)
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  value={counts}
                  onChange={(e) => setCounts(e.target.value)}
                  className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                >
                  {allCountPresets.map((preset) => (
                    <option key={preset} value={preset}>
                      {preset}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setCreatingCounts((v) => !v)}
                  className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition-colors shrink-0 cursor-pointer"
                  title="បង្កើតជម្រើសចំនួនសំណួរថ្មី"
                  aria-label="បង្កើតជម្រើសចំនួនសំណួរថ្មី"
                >
                  <Plus className="w-4 h-4" />
                </button>
                {isCurrentCountCustom && (
                  <button
                    type="button"
                    onClick={handleDeleteCustomCountPreset}
                    className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors shrink-0 cursor-pointer"
                    title="លុបជម្រើសចំនួនសំណួរនេះ"
                    aria-label="លុបជម្រើសចំនួនសំណួរ"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              {creatingCounts && (
                <div className="mt-2.5 bg-slate-50 border border-indigo-200 rounded-2xl p-3.5 space-y-3">
                  <div className="text-xs font-bold text-indigo-800">
                    បង្កើតជម្រើសចំនួនសំណួរថ្មី៖
                  </div>

                  {/* Quick steppers for 5 types */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {(
                      [
                        { key: 'mcq', label: 'ពហុជ្រើសរើស' },
                        { key: 'tf', label: 'ត្រូវ/ខុស' },
                        { key: 'blank', label: 'បំពេញចន្លោះ' },
                        { key: 'essay', label: 'ដោះស្រាយ' },
                        { key: 'problem', label: 'ចំណោទ' },
                      ] as const
                    ).map((item) => (
                      <div
                        key={item.key}
                        className="bg-white border border-slate-200 rounded-xl p-2 flex flex-col items-center gap-1.5"
                      >
                        <span className="text-[11px] font-medium text-slate-600 text-center">
                          {item.label}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => adjustBuilderCount(item.key, -1)}
                            className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
                            aria-label={`បន្ថយ ${item.label}`}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold tabular-nums text-slate-800">
                            {toKhmerNum(builderCounts[item.key])}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustBuilderCount(item.key, 1)}
                            className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
                            aria-label={`បន្ថែម ${item.label}`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={customCountsDraft}
                      onChange={(e) => setCustomCountsDraft(e.target.value)}
                      placeholder="វាយបញ្ចូលចំនួនសំណួរតាមប្រភេទ..."
                      className="flex-1 min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleSaveNewCountPreset}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>រក្សាទុកជម្រើស</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCreatingCounts(false)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        បោះបង់
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Direct AI Generation CTA + Copy Prompt Preview */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-indigo-700">
                អត្ថបទ Prompt ត្រៀមរួចរាល់សម្រាប់ Copy ឬ បង្កើតផ្ទាល់៖
              </label>
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[38px] flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-semibold px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>ចម្លង Prompt (Copy)</span>
              </button>
            </div>
            <textarea
              ref={textareaRef}
              rows={6}
              readOnly
              value={promptText}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs font-mono text-slate-800 focus:outline-none leading-relaxed"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap justify-between items-center gap-2 pb-safe">
          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerateDirectly}
            className="flex-1 sm:flex-initial min-h-[42px] flex items-center justify-center gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold px-4 py-2 rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>AI កំពុងអាន និងបង្កើតលំហាត់...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                <span>
                  {referenceFile
                    ? 'ឱ្យ AI អានឯកសារ និងបង្កើតលំហាត់ភ្លាមៗ'
                    : 'បង្កើតលំហាត់ដោយ AI ភ្លាមៗ'}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isGenerating}
            onClick={onClose}
            className="min-h-[42px] px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-40"
          >
            បិទ
          </button>
        </div>
      </div>
    </div>
  );
};
