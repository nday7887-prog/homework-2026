import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  FolderPlus,
  ImagePlus,
  Minus,
  PenTool,
  Plus,
  RotateCcw,
  Scale,
  SearchCheck,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_DOC_TYPES,
  KHMER_LETTERS,
  KHMER_ROMAN,
  MAX_TOTAL_SCORE,
  ProblemStep,
  Question,
  QuestionType,
  SpaceStyle,
  VerticalOperator,
  WorksheetData,
  WorksheetMeta,
  calculateTotalScore,
  formatKhmerSolarDate,
  getTodayIsoDate,
  round2,
  toKhmerNum,
} from '../types/worksheet';
import { readAndOptimizeImage } from '../utils/imageHelper';
import { MathText } from '../utils/mathText';
import { SignatureModalMode, SignaturePadModal } from './SignaturePadModal';
import { VisualMathInput } from './VisualMathInput';

interface EditorPanelProps {
  data: WorksheetData;
  customDocTypes: string[];
  onAddCustomDocType: (docType: string) => void;
  onDeleteCustomDocType: (docType: string) => void;
  onUpdateMeta: <K extends keyof WorksheetMeta>(key: K, value: WorksheetMeta[K]) => void;
  onAddSection: () => void;
  onUpdateSectionTitle: (sIdx: number, title: string) => void;
  onMoveSection: (sIdx: number, dir: -1 | 1) => void;
  onDeleteSection: (sIdx: number) => void;
  onAddQuestion: (sIdx: number, type: QuestionType) => void;
  onUpdateQuestion: <K extends keyof Question>(
    sIdx: number,
    qIdx: number,
    field: K,
    value: Question[K]
  ) => void;
  onUpdateQuestionImage: (
    sIdx: number,
    qIdx: number,
    image: string | undefined,
    imageWidth?: number,
    imageCaption?: string
  ) => void;
  onUpdateMcqOption: (sIdx: number, qIdx: number, oIdx: number, value: string) => void;
  onMoveQuestion: (sIdx: number, qIdx: number, dir: -1 | 1) => void;
  onDeleteQuestion: (sIdx: number, qIdx: number) => void;
  onEqualizePoints: () => void;
  onResetToSample: () => void;
  onClearAll: () => void;
  onOpenDuplicateFinder: () => void;
  duplicateIssueCount?: number;
  highlightedQuestionId?: string | null;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const IMAGE_SIZE_PRESETS = [
  { label: 'តូច 35%', value: 35 },
  { label: 'មធ្យម 55%', value: 55 },
  { label: 'ធំ 80%', value: 80 },
  { label: 'ពេញ 100%', value: 100 },
];

interface QuestionScoreControlProps {
  points: number;
  disabled?: boolean;
  onChangePoints: (nextPoints: number) => void;
}

const QuestionScoreControl: React.FC<QuestionScoreControlProps> = ({
  points,
  disabled = false,
  onChangePoints,
}) => {
  const [draft, setDraft] = useState<string>(String(round2(points)));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(round2(points)));
    }
  }, [points, focused]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setDraft(val);
    if (val === '' || val.endsWith('.')) return;
    const parsed = parseFloat(val);
    if (!Number.isNaN(parsed)) {
      const clamped = round2(Math.min(MAX_TOTAL_SCORE, Math.max(0, parsed)));
      onChangePoints(clamped);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const parsed = parseFloat(draft);
    if (Number.isNaN(parsed)) {
      setDraft(String(round2(points)));
      return;
    }
    const clamped = round2(Math.min(MAX_TOTAL_SCORE, Math.max(0, parsed)));
    onChangePoints(clamped);
    setDraft(String(clamped));
  };

  const stepScore = (delta: number) => {
    const next = round2(Math.min(MAX_TOTAL_SCORE, Math.max(0, (points || 0) + delta)));
    onChangePoints(next);
    setDraft(String(next));
  };

  return (
    <div className="flex items-center bg-slate-100 rounded-lg border border-slate-200 min-h-[34px] overflow-hidden">
      <button
        type="button"
        disabled={disabled || points <= 0}
        onClick={() => stepScore(-0.5)}
        className="w-7 h-[34px] flex items-center justify-center text-slate-600 hover:bg-slate-200 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        title="បន្ថយ 0.5 ពិន្ទុ"
        aria-label="បន្ថយពិន្ទុ"
      >
        <Minus className="w-3 h-3" />
      </button>
      <div className="flex items-center px-1 border-x border-slate-200 bg-white h-[34px]">
        <input
          type="number"
          min={0}
          max={MAX_TOTAL_SCORE}
          step="0.5"
          disabled={disabled}
          value={draft}
          onFocus={() => setFocused(true)}
          onBlur={handleBlur}
          onChange={handleInputChange}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              (e.currentTarget as HTMLInputElement).blur();
            }
          }}
          className="w-11 bg-transparent text-xs font-bold text-slate-800 text-center tabular-nums focus:outline-none disabled:opacity-60"
          aria-label="ពិន្ទុសំណួរ"
        />
      </div>
      <button
        type="button"
        disabled={disabled || points >= MAX_TOTAL_SCORE}
        onClick={() => stepScore(0.5)}
        className="w-7 h-[34px] flex items-center justify-center text-slate-600 hover:bg-slate-200 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        title="ដំឡើង 0.5 ពិន្ទុ"
        aria-label="ដំឡើងពិន្ទុ"
      >
        <Plus className="w-3 h-3" />
      </button>
    </div>
  );
};

export const EditorPanel: React.FC<EditorPanelProps> = ({
  data,
  customDocTypes,
  onAddCustomDocType,
  onDeleteCustomDocType,
  onUpdateMeta,
  onAddSection,
  onUpdateSectionTitle,
  onMoveSection,
  onDeleteSection,
  onAddQuestion,
  onUpdateQuestion,
  onUpdateQuestionImage,
  onUpdateMcqOption,
  onMoveQuestion,
  onDeleteQuestion,
  onEqualizePoints,
  onResetToSample,
  onClearAll,
  onOpenDuplicateFinder,
  duplicateIssueCount = 0,
  highlightedQuestionId = null,
  onNotify,
}) => {
  const [metaCollapsed, setMetaCollapsed] = useState(false);
  const [footerCollapsed, setFooterCollapsed] = useState(false);
  const [signatureModalOpen, setSignatureModalOpen] = useState(false);
  const [signatureModalMode, setSignatureModalMode] = useState<SignatureModalMode>('new');
  const [pendingSignatureFile, setPendingSignatureFile] = useState<File | null>(null);
  const [addingDocType, setAddingDocType] = useState(false);
  const [newDocTypeName, setNewDocTypeName] = useState('');
  const footerCardRef = useRef<HTMLDivElement | null>(null);

  const totalScore = calculateTotalScore(data);
  const totalQuestions = data.sections.reduce(
    (sum, sec) => sum + sec.questions.length,
    0
  );
  const m = data.meta;

  const isCurrentDocTypeCustom =
    customDocTypes.includes(m.docType) &&
    !DEFAULT_DOC_TYPES.some((d) => d.value === m.docType);

  const allDocTypeOptions = [
    ...DEFAULT_DOC_TYPES,
    ...customDocTypes
      .filter((ct) => !DEFAULT_DOC_TYPES.some((d) => d.value === ct))
      .map((ct) => ({ value: ct, label: `${ct} (បន្ថែមថ្មី)` })),
  ];

  if (
    m.docType &&
    !allDocTypeOptions.some((opt) => opt.value === m.docType)
  ) {
    allDocTypeOptions.push({ value: m.docType, label: m.docType });
  }

  const handleSaveNewDocType = () => {
    const trimmed = newDocTypeName.trim();
    if (!trimmed) {
      onNotify('សូមបញ្ចូលឈ្មោះប្រភេទឯកសារថ្មី!', 'error');
      return;
    }
    onAddCustomDocType(trimmed);
    setNewDocTypeName('');
    setAddingDocType(false);
  };

  const handleSchoolLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const optimized = await readAndOptimizeImage(file, 400, 0.88);
      onUpdateMeta('schoolLogo', optimized);
      onNotify('បានបញ្ចូលឡូហ្គោសាលារៀនរួចរាល់!');
    } catch {
      onNotify('មិនអាចអានឯកសាររូបភាពបានទេ!', 'error');
    }
    e.target.value = '';
  };

  const handleQuestionImageUpload = async (
    sIdx: number,
    qIdx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const optimized = await readAndOptimizeImage(file, 1000, 0.85);
      onUpdateQuestionImage(sIdx, qIdx, optimized);
      onNotify('បានបញ្ចូលរូបភាពក្នុងសំណួររួចរាល់!');
    } catch {
      onNotify('មិនអាចអានឯកសាររូបភាពបានទេ!', 'error');
    }
    e.target.value = '';
  };

  const openSignatureEditor = (mode: SignatureModalMode) => {
    setPendingSignatureFile(null);
    setSignatureModalMode(mode);
    setSignatureModalOpen(true);
  };

  const handleSignatureImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPendingSignatureFile(file);
    setSignatureModalMode('edit');
    setSignatureModalOpen(true);
  };

  const todayIso = getTodayIsoDate();
  const effectiveDateIso =
    m.dateMode === 'custom' && m.footerDateIso ? m.footerDateIso : todayIso;
  const formattedFooterDate = formatKhmerSolarDate(effectiveDateIso, {
    includeWeekday: Boolean(m.includeWeekday),
    location: m.footerLocation,
  });

  return (
    <div className="flex flex-col h-full bg-white overflow-hidden">
      {/* Editor Sub-toolbar */}
      <div className="px-3 sm:px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 flex-wrap">
        <div className="flex items-center gap-2 text-xs text-slate-600 min-w-0">
          <span className="font-semibold text-slate-500 shrink-0 hidden sm:inline">
            ផ្នែកកែសម្រួល
          </span>
          <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
            ·
          </span>
          <span className="font-bold text-indigo-700 tabular-nums whitespace-nowrap">
            ពិន្ទុសរុប៖ {toKhmerNum(totalScore)} / {toKhmerNum(MAX_TOTAL_SCORE)}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0 flex-wrap">
          {totalQuestions > 0 && (
            <button
              type="button"
              onClick={onEqualizePoints}
              className="min-h-[36px] text-xs text-indigo-700 hover:bg-indigo-50 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              title="ចែក ១០ ពិន្ទុស្មើៗគ្នាដោយស្វ័យប្រវត្តិ"
            >
              <Scale className="w-3.5 h-3.5" />
              <span>ចែកស្មើគ្នា (១០)</span>
            </button>
          )}
          {totalQuestions > 0 && (
            <button
              type="button"
              onClick={onOpenDuplicateFinder}
              className={`min-h-[36px] text-xs flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                duplicateIssueCount > 0
                  ? 'text-amber-700 bg-amber-50 hover:bg-amber-100 font-semibold'
                  : 'text-slate-600 hover:text-indigo-700 hover:bg-indigo-50'
              }`}
              title="រកសំណួរស្ទួន និងជម្រើសចម្លើយដូចគ្នា"
            >
              <SearchCheck className="w-3.5 h-3.5" />
              <span>
                រកសំណួរស្ទួន
                {duplicateIssueCount > 0 ? ` (${toKhmerNum(duplicateIssueCount)})` : ''}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setFooterCollapsed(false);
              requestAnimationFrame(() => {
                footerCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              });
            }}
            className="min-h-[36px] text-xs text-blue-700 hover:bg-blue-50 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            title="កាលបរិច្ឆេទ និងហត្ថលេខាគ្រូបង្រៀន"
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>ហត្ថលេខា/ថ្ងៃ</span>
          </button>
          <button
            type="button"
            onClick={onResetToSample}
            className="min-h-[36px] text-xs text-slate-600 hover:text-indigo-600 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-200/60 transition-colors whitespace-nowrap cursor-pointer"
            title="ផ្ទុកគំរូដើមឡើងវិញ"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>គំរូដើម</span>
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="min-h-[36px] text-xs text-rose-600 hover:bg-rose-50 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            title="លុបសំណួរទាំងអស់"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>សម្អាត</span>
          </button>
        </div>
      </div>

      {/* Scrollable Editor Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 pb-28 lg:pb-10">
        {/* Document Metadata Card */}
        <div className="bg-slate-50/80 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <button
            type="button"
            onClick={() => setMetaCollapsed((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left min-h-[32px] cursor-pointer"
          >
            <h2 className="font-bold text-slate-800 text-sm flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>ព័ត៌មានក្បាលទំព័រ (Header Settings)</span>
            </h2>
            {metaCollapsed ? (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>

          {!metaCollapsed && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
              {/* Document Type with Custom Type Creator */}
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  ប្រភេទឯកសារ
                </label>
                <div className="flex items-center gap-1.5">
                  <select
                    value={m.docType}
                    onChange={(e) => onUpdateMeta('docType', e.target.value)}
                    className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {allDocTypeOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setAddingDocType((v) => !v)}
                    className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition-colors shrink-0 cursor-pointer"
                    title="បង្កើតប្រភេទឯកសារថ្មី"
                    aria-label="បង្កើតប្រភេទឯកសារថ្មី"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  {isCurrentDocTypeCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomDocType(m.docType)}
                      className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors shrink-0 cursor-pointer"
                      title="លុបប្រភេទឯកសារផ្ទាល់ខ្លួននេះ"
                      aria-label="លុបប្រភេទឯកសារ"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {addingDocType && (
                  <div className="mt-2 flex items-center gap-1.5 bg-white p-2 rounded-xl border border-indigo-200">
                    <input
                      type="text"
                      value={newDocTypeName}
                      onChange={(e) => setNewDocTypeName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveNewDocType();
                        }
                      }}
                      placeholder="ឧ. ប្រឡងឆមាសទី១, កិច្ចការក្រុម..."
                      className="flex-1 min-w-0 min-h-[36px] rounded-lg border border-slate-300 px-2.5 py-1 text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleSaveNewDocType}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>បន្ថែម</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingDocType(false);
                        setNewDocTypeName('');
                      }}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 shrink-0 cursor-pointer"
                      aria-label="បោះបង់"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="sm:col-span-2 lg:col-span-1">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  ឈ្មោះសាលារៀន / គ្រឹះស្ថាន
                </label>
                <input
                  type="text"
                  value={m.schoolName}
                  onChange={(e) => onUpdateMeta('schoolName', e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  placeholder="ឧ. វិទ្យាល័យ ព្រះស៊ីសុវត្ថិ"
                />
              </div>

              {/* School Logo Upload */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  ឡូហ្គោសាលារៀន (ស្រេចចិត្ត)
                </label>
                <div className="flex flex-wrap items-center gap-3 bg-white border border-slate-200 rounded-xl px-3 py-2">
                  {m.schoolLogo ? (
                    <>
                      <img
                        src={m.schoolLogo}
                        alt="ឡូហ្គោសាលា"
                        className="w-10 h-10 object-contain rounded border border-slate-200 bg-slate-50 shrink-0"
                      />
                      <label className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg cursor-pointer transition-colors">
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>ប្តូររូបភាព</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleSchoolLogoUpload}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => onUpdateMeta('schoolLogo', '')}
                        className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>លុប</span>
                      </button>
                    </>
                  ) : (
                    <label className="min-h-[38px] inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-indigo-700 cursor-pointer w-full">
                      <ImagePlus className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>បញ្ចូលរូបភាពឡូហ្គោសាលា...</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleSchoolLogoUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  មុខវិជ្ជា
                </label>
                <input
                  type="text"
                  value={m.subject}
                  onChange={(e) => onUpdateMeta('subject', e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  placeholder="ឧ. គណិតវិទ្យា"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  កម្រិតថ្នាក់
                </label>
                <input
                  type="text"
                  value={m.grade}
                  onChange={(e) => onUpdateMeta('grade', e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  placeholder="ឧ. ថ្នាក់ទី ៩"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  រយៈពេល
                </label>
                <input
                  type="text"
                  value={m.duration}
                  onChange={(e) => onUpdateMeta('duration', e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  placeholder="ឧ. ៦០ នាទី"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  ឆ្នាំសិក្សា / កាលបរិច្ឆេទ
                </label>
                <input
                  type="text"
                  value={m.academicYear}
                  onChange={(e) => onUpdateMeta('academicYear', e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  placeholder="ឧ. ២០២៦-២០២៧"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  ចំណងជើងមេរៀន / ប្រធានបទ
                </label>
                <input
                  type="text"
                  value={m.title}
                  onChange={(e) => onUpdateMeta('title', e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  placeholder="ឧ. មេរៀនទី១៖ សមីការដឺក្រេទី២"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  សេចក្តីណែនាំផ្សេងៗ (ស្រេចចិត្ត)
                </label>
                <input
                  type="text"
                  value={m.instructions}
                  onChange={(e) => onUpdateMeta('instructions', e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  placeholder="ឧ. ចូរអានសំណួរឱ្យបានច្បាស់លាស់មុននឹងឆ្លើយ។"
                />
              </div>

              <div className="sm:col-span-2 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 pt-1">
                <label className="inline-flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={m.showNationalHeader !== false}
                    onChange={(e) => onUpdateMeta('showNationalHeader', e.target.checked)}
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>បង្ហាញបាវចនាជាតិ (ព្រះរាជាណាចក្រកម្ពុជា...)</span>
                </label>
                <label className="inline-flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={m.showMinistryHeader !== false}
                    onChange={(e) => onUpdateMeta('showMinistryHeader', e.target.checked)}
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>បង្ហាញ «ក្រសួងអប់រំ យុវជន និងកីឡា»</span>
                </label>
                <label className="inline-flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={m.showStudentBox !== false}
                    onChange={(e) => onUpdateMeta('showStudentBox', e.target.checked)}
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>បង្ហាញប្រអប់ឈ្មោះសិស្ស និងពិន្ទុ</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Sections & Questions List */}
        <div className="space-y-4">
          {data.sections.map((sec, sIdx) => (
            <div
              key={sec.id}
              className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden"
            >
              {/* Section Header */}
              <div className="bg-indigo-50/70 px-3.5 sm:px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span className="bg-indigo-600 text-white text-xs font-bold px-2.5 py-1 rounded-lg shrink-0">
                    ផ្នែក {KHMER_ROMAN[sIdx] || sIdx + 1}
                  </span>
                  <input
                    type="text"
                    value={sec.title}
                    onChange={(e) => onUpdateSectionTitle(sIdx, e.target.value)}
                    className="w-full min-h-[38px] bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                    placeholder="ចំណងជើងផ្នែក..."
                  />
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  {sIdx > 0 && (
                    <button
                      type="button"
                      onClick={() => onMoveSection(sIdx, -1)}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:text-indigo-600 rounded-lg hover:bg-white transition-colors cursor-pointer"
                      title="រំកិលឡើង"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                  )}
                  {sIdx < data.sections.length - 1 && (
                    <button
                      type="button"
                      onClick={() => onMoveSection(sIdx, 1)}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:text-indigo-600 rounded-lg hover:bg-white transition-colors cursor-pointer"
                      title="រំកិលចុះ"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteSection(sIdx)}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center text-rose-500 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer"
                    title="លុបផ្នែកនេះ"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Questions inside Section */}
              <div className="p-3 sm:p-4 space-y-3 bg-slate-50/40">
                {sec.questions.map((q, qIdx) => {
                  return (
                    <div
                      key={q.id}
                      id={`editor-q-${q.id}`}
                      className={`bg-white border rounded-xl p-3.5 shadow-2xs space-y-2.5 transition-shadow ${
                        highlightedQuestionId === q.id
                          ? 'border-indigo-500 ring-2 ring-indigo-500/30'
                          : 'border-slate-200'
                      }`}
                    >
                      {/* Question Header */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-slate-800">
                            សំណួរទី {toKhmerNum(qIdx + 1)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-slate-500">ពិន្ទុ៖</span>
                            <QuestionScoreControl
                              points={q.points || 0}
                              disabled={totalQuestions <= 1}
                              onChangePoints={(val) =>
                                onUpdateQuestion(sIdx, qIdx, 'points', val)
                              }
                            />
                          </div>

                          {qIdx > 0 && (
                            <button
                              type="button"
                              onClick={() => onMoveQuestion(sIdx, qIdx, -1)}
                              className="min-w-[34px] min-h-[34px] flex items-center justify-center text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-slate-100 cursor-pointer"
                              title="ឡើងលើ"
                            >
                              <ChevronUp className="w-4 h-4" />
                            </button>
                          )}
                          {qIdx < sec.questions.length - 1 && (
                            <button
                              type="button"
                              onClick={() => onMoveQuestion(sIdx, qIdx, 1)}
                              className="min-w-[34px] min-h-[34px] flex items-center justify-center text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-slate-100 cursor-pointer"
                              title="ចុះក្រោម"
                            >
                              <ChevronDown className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteQuestion(sIdx, qIdx)}
                            className="min-w-[34px] min-h-[34px] flex items-center justify-center text-rose-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                            title="លុបសំណួរ"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Prompt (Actual Rendered Format + Visual Math Editor) */}
                      <VisualMathInput
                        multiline
                        rows={2}
                        value={q.prompt}
                        onChange={(val) => onUpdateQuestion(sIdx, qIdx, 'prompt', val)}
                        placeholder="សរសេរប្រធានសំណួរនៅទីនេះ..."
                        ariaLabel={`ប្រធានសំណួរទី ${toKhmerNum(qIdx + 1)}`}
                      />

                      {/* Question Image Upload & Controls */}
                      {!q.image ? (
                        <div>
                          <label className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100/80 border border-indigo-200 px-3 py-1.5 rounded-xl cursor-pointer transition-colors">
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span>បញ្ចូលរូបភាព</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleQuestionImageUpload(sIdx, qIdx, e)}
                              className="hidden"
                            />
                          </label>
                        </div>
                      ) : (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                            <img
                              src={q.image}
                              alt={q.imageCaption || 'រូបភាពសំណួរ'}
                              className="w-24 h-20 object-contain rounded-lg border border-slate-200 bg-white shrink-0"
                            />
                            <div className="flex-1 min-w-0 space-y-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-medium text-slate-500 mr-1">
                                  ទំហំលើ A4៖
                                </span>
                                {IMAGE_SIZE_PRESETS.map((preset) => (
                                  <button
                                    key={preset.value}
                                    type="button"
                                    onClick={() =>
                                      onUpdateQuestionImage(
                                        sIdx,
                                        qIdx,
                                        q.image,
                                        preset.value,
                                        q.imageCaption
                                      )
                                    }
                                    className={`min-h-[30px] px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                                      (q.imageWidth || 55) === preset.value
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                                    }`}
                                  >
                                    {preset.label}
                                  </button>
                                ))}
                              </div>

                              <input
                                type="text"
                                value={q.imageCaption || ''}
                                onChange={(e) =>
                                  onUpdateQuestionImage(
                                    sIdx,
                                    qIdx,
                                    q.image,
                                    q.imageWidth || 55,
                                    e.target.value
                                  )
                                }
                                className="w-full min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs focus:border-indigo-500 focus:outline-none"
                                placeholder="ចំណងជើងក្រោមរូបភាព (ស្រេចចិត្ត)..."
                              />

                              <div className="flex flex-wrap items-center gap-2">
                                <label className="min-h-[32px] inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 bg-white border border-indigo-200 hover:bg-indigo-50 px-2.5 py-1 rounded-lg cursor-pointer">
                                  <ImagePlus className="w-3 h-3" />
                                  <span>ផ្លាស់ប្តូររូបភាព</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => handleQuestionImageUpload(sIdx, qIdx, e)}
                                    className="hidden"
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateQuestionImage(sIdx, qIdx, undefined)
                                  }
                                  className="min-h-[32px] inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 bg-white border border-rose-200 hover:bg-rose-50 px-2.5 py-1 rounded-lg cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>លុបរូបភាព</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Type-specific inputs */}
                      {q.type === 'mcq' && (
                        <div className="space-y-2 pt-0.5">
                          <label className="block text-[11px] font-semibold text-slate-500">
                            ជម្រើសចម្លើយ (ចុចរង្វង់ខាងឆ្វេងដើម្បីកំណត់ចម្លើយត្រូវ)៖
                          </label>
                          {(q.options || ['', '', '', '']).map((opt, oIdx) => (
                            <div key={oIdx} className="flex items-center gap-2">
                              <input
                                type="radio"
                                name={`mcq-${sec.id}-${q.id}`}
                                checked={q.correctIndex === oIdx}
                                onChange={() =>
                                  onUpdateQuestion(sIdx, qIdx, 'correctIndex', oIdx)
                                }
                                className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                                title="ចម្លើយត្រឹមត្រូវ"
                              />
                              <span className="text-xs font-bold text-slate-600 w-5 shrink-0">
                                {KHMER_LETTERS[oIdx] || oIdx}.
                              </span>
                              <div className="flex-1 min-w-0">
                                <VisualMathInput
                                  value={opt}
                                  onChange={(val) =>
                                    onUpdateMcqOption(sIdx, qIdx, oIdx, val)
                                  }
                                  placeholder={`ជម្រើស ${KHMER_LETTERS[oIdx] || ''}...`}
                                  inputClassName="w-full min-h-[38px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                                />
                              </div>
                            </div>
                          ))}
                          <VisualMathInput
                            value={q.answerExplanation || ''}
                            onChange={(val) =>
                              onUpdateQuestion(sIdx, qIdx, 'answerExplanation', val)
                            }
                            placeholder="ការពន្យល់ចម្លើយ (សម្រាប់អត្រាកំណែ - ស្រេចចិត្ត)"
                            renderClassName="border-emerald-200 bg-emerald-50/40 hover:border-emerald-400"
                            inputClassName="w-full min-h-[38px] rounded-lg border border-emerald-200 bg-emerald-50/40 px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-emerald-400"
                          />
                        </div>
                      )}

                      {q.type === 'tf' && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-4 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                            <span className="text-xs font-semibold text-slate-600">
                              ចម្លើយត្រឹមត្រូវ៖
                            </span>
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700 cursor-pointer min-h-[32px]">
                              <input
                                type="radio"
                                name={`tf-${sec.id}-${q.id}`}
                                checked={q.correctBool === true}
                                onChange={() => onUpdateQuestion(sIdx, qIdx, 'correctBool', true)}
                                className="w-4 h-4 text-emerald-600"
                              />
                              <span>ត្រូវ (True)</span>
                            </label>
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-rose-700 cursor-pointer min-h-[32px]">
                              <input
                                type="radio"
                                name={`tf-${sec.id}-${q.id}`}
                                checked={q.correctBool === false}
                                onChange={() => onUpdateQuestion(sIdx, qIdx, 'correctBool', false)}
                                className="w-4 h-4 text-rose-600"
                              />
                              <span>ខុស (False)</span>
                            </label>
                          </div>
                          <VisualMathInput
                            value={q.answerExplanation || ''}
                            onChange={(val) =>
                              onUpdateQuestion(sIdx, qIdx, 'answerExplanation', val)
                            }
                            placeholder="ការពន្យល់បន្ថែម (សម្រាប់អត្រាកំណែ)"
                            renderClassName="border-emerald-200 bg-emerald-50/40 hover:border-emerald-400"
                            inputClassName="w-full min-h-[38px] rounded-lg border border-emerald-200 bg-emerald-50/40 px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-emerald-400"
                          />
                        </div>
                      )}

                      {q.type === 'blank' && (
                        <div>
                          <label className="block text-[11px] font-semibold text-emerald-700 mb-1">
                            ចម្លើយសម្រាប់បំពេញចន្លោះ (អត្រាកំណែ)៖
                          </label>
                          <VisualMathInput
                            value={q.answerText || ''}
                            onChange={(val) =>
                              onUpdateQuestion(sIdx, qIdx, 'answerText', val)
                            }
                            placeholder="បញ្ចូលចម្លើយត្រឹមត្រូវ..."
                            renderClassName="border-emerald-300 bg-emerald-50/40 hover:border-emerald-500"
                            inputClassName="w-full min-h-[38px] rounded-lg border border-emerald-300 bg-emerald-50/40 px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      )}

                      {q.type === 'essay' && (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                ទម្រង់កន្លែងសរសេរចម្លើយ
                              </label>
                              <select
                                value={q.spaceStyle || 'lines'}
                                onChange={(e) =>
                                  onUpdateQuestion(
                                    sIdx,
                                    qIdx,
                                    'spaceStyle',
                                    e.target.value as SpaceStyle
                                  )
                                }
                                className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                              >
                                <option value="lines">បន្ទាត់សរសេរ (Lines)</option>
                                <option value="grid">ក្រឡាការ៉េ (Grid)</option>
                                <option value="blank">ចន្លោះទទេ (Blank Box)</option>
                                <option value="none">មិនបង្ហាញប្រអប់</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                កម្ពស់ប្រអប់ចម្លើយ (បន្ទាត់)
                              </label>
                              <input
                                type="number"
                                min="1"
                                max="20"
                                value={q.spaceHeight || 4}
                                onChange={(e) =>
                                  onUpdateQuestion(
                                    sIdx,
                                    qIdx,
                                    'spaceHeight',
                                    parseInt(e.target.value, 10) || 3
                                  )
                                }
                                className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-emerald-700 mb-1">
                              អត្រាកំណែ / ដំណោះស្រាយគំរូ៖
                            </label>
                            <VisualMathInput
                              multiline
                              rows={2}
                              value={q.answerText || ''}
                              onChange={(val) =>
                                onUpdateQuestion(sIdx, qIdx, 'answerText', val)
                              }
                              placeholder="សរសេរដំណោះស្រាយ ឬចម្លើយគំរូ..."
                              renderClassName="border-emerald-300 bg-emerald-50/40 hover:border-emerald-500"
                              inputClassName="w-full rounded-lg border border-emerald-300 bg-emerald-50/40 px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                        </div>
                      )}
                      {q.type === 'problem' && (() => {
                        const steps: ProblemStep[] =
                          q.problemSteps && q.problemSteps.length > 0
                            ? q.problemSteps
                            : [
                                {
                                  id: 'step-1',
                                  statement: '',
                                  equation: '',
                                  verticalTop: '',
                                  verticalOp: '+',
                                  verticalBottom: '',
                                  verticalResult: '',
                                },
                              ];

                        const updateStep = (
                          stepIdx: number,
                          field: keyof ProblemStep,
                          value: string
                        ) => {
                          const nextSteps = steps.map((st, idx) =>
                            idx === stepIdx ? { ...st, [field]: value } : st
                          );
                          onUpdateQuestion(sIdx, qIdx, 'problemSteps', nextSteps);
                        };

                        const addStep = () => {
                          const nextSteps: ProblemStep[] = [
                            ...steps,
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
                          onUpdateQuestion(sIdx, qIdx, 'problemSteps', nextSteps);
                        };

                        const removeStep = (stepIdx: number) => {
                          if (steps.length <= 1) return;
                          onUpdateQuestion(
                            sIdx,
                            qIdx,
                            'problemSteps',
                            steps.filter((_, idx) => idx !== stepIdx)
                          );
                        };

                        const fillSampleProblem = () => {
                          if (!q.prompt.trim() || q.prompt.trim() === 'ចំណោទ៖') {
                            onUpdateQuestion(
                              sIdx,
                              qIdx,
                              'prompt',
                              'ចំណោទ៖ កាលពីថ្ងៃអាទិត្យ ម៉ាក់បូណាលក់អង្ករពេលព្រឹកបាន 25គ.ក និងពេលរសៀលបាន 43គ.ក។ តើនៅថ្ងៃអាទិត្យ ម៉ាក់បូណាលក់អង្ករអស់ប៉ុន្មានគីឡូក្រាម?'
                            );
                          }
                          onUpdateQuestion(sIdx, qIdx, 'problemSteps', [
                            {
                              id: `step-${Date.now()}`,
                              statement: 'រកទម្ងន់អង្ករសរុបដែលម៉ាក់បូណាលក់អស់នៅថ្ងៃអាទិត្យ',
                              equation: '25គ.ក + 43គ.ក = 68គ.ក',
                              verticalTop: '25',
                              verticalOp: '+',
                              verticalBottom: '43',
                              verticalResult: '68',
                            },
                          ]);
                          onUpdateQuestion(sIdx, qIdx, 'problemAnswerPrefix', 'ម៉ាក់បូណាលក់អង្ករអស់');
                          onUpdateQuestion(sIdx, qIdx, 'problemAnswerValue', '68គ.ក');
                        };

                        return (
                          <div className="space-y-3 bg-teal-50/40 border border-teal-200 rounded-xl p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="inline-flex items-center gap-2 text-xs font-medium text-teal-900 cursor-pointer min-h-[32px]">
                                <input
                                  type="checkbox"
                                  checked={Boolean(q.problemShowExample)}
                                  onChange={(e) =>
                                    onUpdateQuestion(
                                      sIdx,
                                      qIdx,
                                      'problemShowExample',
                                      e.target.checked
                                    )
                                  }
                                  className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                                />
                                <span>បង្ហាញដំណោះស្រាយជានិច្ច (ឧទាហរណ៍មេរៀន)</span>
                              </label>
                              <button
                                type="button"
                                onClick={fillSampleProblem}
                                className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white hover:bg-teal-50 border border-teal-200 text-teal-700 text-[11px] font-semibold cursor-pointer"
                              >
                                បំពេញគំរូ
                              </button>
                            </div>

                            {!q.problemShowExample && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-white border border-teal-100 rounded-xl p-2.5">
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                    ទម្រង់កន្លែងសរសេរសិស្ស (ពេលមិនបង្ហាញចម្លើយ)
                                  </label>
                                  <select
                                    value={q.spaceStyle || 'lines'}
                                    onChange={(e) =>
                                      onUpdateQuestion(
                                        sIdx,
                                        qIdx,
                                        'spaceStyle',
                                        e.target.value as SpaceStyle
                                      )
                                    }
                                    className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs focus:border-teal-500 focus:outline-none"
                                  >
                                    <option value="lines">បន្ទាត់សរសេរ (Lines)</option>
                                    <option value="grid">ក្រឡាការ៉េ (Grid)</option>
                                    <option value="blank">ចន្លោះទទេ (Blank)</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                    កម្ពស់ប្រអប់សរសេរ (បន្ទាត់)
                                  </label>
                                  <input
                                    type="number"
                                    min="2"
                                    max="16"
                                    value={q.spaceHeight || 4}
                                    onChange={(e) =>
                                      onUpdateQuestion(
                                        sIdx,
                                        qIdx,
                                        'spaceHeight',
                                        parseInt(e.target.value, 10) || 4
                                      )
                                    }
                                    className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs tabular-nums focus:border-teal-500 focus:outline-none"
                                  />
                                </div>
                              </div>
                            )}

                            {/* Steps: ធ្វើប្រមាណវិធី + របៀបឆ្លើយ */}
                            <div className="space-y-2.5">
                              {steps.map((step, stepIdx) => (
                                <div
                                  key={step.id || stepIdx}
                                  className="bg-white border border-teal-200/80 rounded-xl p-2.5 space-y-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold text-teal-800">
                                      ជំហានទី {toKhmerNum(stepIdx + 1)} (ធ្វើប្រមាណវិធី និងរបៀបឆ្លើយ)
                                    </span>
                                    {steps.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => removeStep(stepIdx)}
                                        className="text-[11px] text-rose-500 hover:text-rose-700 px-1.5 py-0.5 rounded hover:bg-rose-50 cursor-pointer"
                                      >
                                        លុបជំហាន
                                      </button>
                                    )}
                                  </div>

                                  <div className="space-y-1.5">
                                    <VisualMathInput
                                      value={step.statement}
                                      onChange={(val) =>
                                        updateStep(stepIdx, 'statement', val)
                                      }
                                      placeholder="របៀបឆ្លើយ៖ ឧ. រកទម្ងន់អង្ករសរុបដែលម៉ាក់បូណាលក់អស់នៅថ្ងៃអាទិត្យ"
                                      inputClassName="w-full min-h-[36px] rounded-lg border border-slate-300 px-2.5 py-1 text-xs focus:border-teal-500 focus:outline-none"
                                    />
                                    <VisualMathInput
                                      value={step.equation}
                                      onChange={(val) =>
                                        updateStep(stepIdx, 'equation', val)
                                      }
                                      placeholder="ប្រមាណវិធីដេក៖ ឧ. 25គ.ក + 43គ.ក = 68គ.ក"
                                      inputClassName="w-full min-h-[36px] rounded-lg border border-slate-300 px-2.5 py-1 text-xs focus:border-teal-500 focus:outline-none"
                                    />
                                  </div>

                                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 space-y-1.5">
                                    <span className="block text-[11px] font-semibold text-slate-600">
                                      ធ្វើប្រមាណវិធីបញ្ឈរ (ប្រអប់ខាងឆ្វេង)៖
                                    </span>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                      <input
                                        type="text"
                                        value={step.verticalTop || ''}
                                        onChange={(e) =>
                                          updateStep(stepIdx, 'verticalTop', e.target.value)
                                        }
                                        placeholder="ចំនួនលើ (ឧ. 25)"
                                        className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-center tabular-nums focus:border-teal-500 focus:outline-none"
                                      />
                                      <select
                                        value={step.verticalOp || '+'}
                                        onChange={(e) =>
                                          updateStep(
                                            stepIdx,
                                            'verticalOp',
                                            e.target.value as VerticalOperator
                                          )
                                        }
                                        className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-center font-bold focus:border-teal-500 focus:outline-none"
                                        aria-label="សញ្ញាប្រមាណវិធី"
                                      >
                                        <option value="+">+ (បូក)</option>
                                        <option value="-">- (ដក)</option>
                                        <option value="×">× (គុណ)</option>
                                        <option value="÷">÷ (ចែក)</option>
                                        <option value="">គ្មានសញ្ញា</option>
                                      </select>
                                      <input
                                        type="text"
                                        value={step.verticalBottom || ''}
                                        onChange={(e) =>
                                          updateStep(stepIdx, 'verticalBottom', e.target.value)
                                        }
                                        placeholder="ចំនួនក្រោម (ឧ. 43)"
                                        className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-center tabular-nums focus:border-teal-500 focus:outline-none"
                                      />
                                      <input
                                        type="text"
                                        value={step.verticalResult || ''}
                                        onChange={(e) =>
                                          updateStep(stepIdx, 'verticalResult', e.target.value)
                                        }
                                        placeholder="លទ្ធផល (ឧ. 68)"
                                        className="min-h-[34px] rounded-lg border border-teal-300 bg-teal-50/40 px-2 py-1 text-xs text-center font-semibold tabular-nums focus:border-teal-500 focus:outline-none"
                                      />
                                    </div>
                                  </div>
                                </div>
                              ))}

                              <button
                                type="button"
                                onClick={addStep}
                                className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-teal-50 border border-teal-200 text-teal-700 text-[11px] font-semibold cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>បន្ថែមជំហានប្រមាណវិធី</span>
                              </button>
                            </div>

                            {/* Final ឆ្លើយថា៖ + Answer Box */}
                            <div className="bg-white border border-teal-200 rounded-xl p-2.5 space-y-1.5">
                              <span className="block text-[11px] font-bold text-teal-800">
                                បន្ទាត់ចុងក្រោយ (ឆ្លើយថា៖ ... [ប្រអប់ចម្លើយ])៖
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div className="sm:col-span-2">
                                  <VisualMathInput
                                    value={q.problemAnswerPrefix || ''}
                                    onChange={(val) =>
                                      onUpdateQuestion(
                                        sIdx,
                                        qIdx,
                                        'problemAnswerPrefix',
                                        val
                                      )
                                    }
                                    placeholder="ឃ្លាឆ្លើយថា៖ ឧ. ម៉ាក់បូណាលក់អង្ករអស់"
                                    inputClassName="w-full min-h-[36px] rounded-lg border border-slate-300 px-2.5 py-1 text-xs focus:border-teal-500 focus:outline-none"
                                  />
                                </div>
                                <VisualMathInput
                                  value={q.problemAnswerValue || ''}
                                  onChange={(val) =>
                                    onUpdateQuestion(
                                      sIdx,
                                      qIdx,
                                      'problemAnswerValue',
                                      val
                                    )
                                  }
                                  placeholder="ក្នុងប្រអប់៖ ឧ. 68គ.ក"
                                  inputClassName="w-full min-h-[36px] rounded-lg border border-slate-700 bg-slate-50 px-2.5 py-1 text-xs text-center font-bold focus:border-teal-500 focus:outline-none"
                                />
                              </div>
                            </div>

                            {/* Compact Live Actual Format Preview for ចំណោទ */}
                            {(steps.some(
                              (st) =>
                                st.statement ||
                                st.equation ||
                                st.verticalTop ||
                                st.verticalBottom ||
                                st.verticalResult
                            ) ||
                              q.problemAnswerPrefix ||
                              q.problemAnswerValue) && (
                              <div className="bg-white border border-teal-200 rounded-xl p-2.5 space-y-1.5">
                                <div className="text-[10px] font-bold text-teal-700">
                                  ទម្រង់ជាក់ស្ដែងលើក្រដាស A4៖
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-[29%_1fr] gap-2">
                                  <div className="rounded-lg border border-slate-300 bg-slate-100/90 px-2.5 py-2 flex flex-col">
                                    <div className="font-bold text-[11px] text-slate-900 mb-1">
                                      ធ្វើប្រមាណវិធី៖
                                    </div>
                                    <div className="space-y-2 flex flex-col items-center">
                                      {steps
                                        .filter(
                                          (st) =>
                                            st.verticalTop?.trim() ||
                                            st.verticalBottom?.trim() ||
                                            st.verticalResult?.trim()
                                        )
                                        .map((st, stIdx) =>
                                          st.verticalOp === '÷' ? (
                                            <div
                                              key={st.id || stIdx}
                                              className="inline-grid grid-cols-[auto_auto] text-xs leading-snug text-slate-900 tabular-nums"
                                            >
                                              <div className="pr-2 text-right border-r border-slate-900 pb-0.5 min-w-[26px]">
                                                {st.verticalTop || '\u00A0'}
                                              </div>
                                              <div className="pl-2 text-left border-b border-slate-900 pb-0.5 min-w-[26px]">
                                                {st.verticalBottom || '\u00A0'}
                                              </div>
                                              <div className="pr-2 border-r border-slate-900 pt-0.5">
                                                &nbsp;
                                              </div>
                                              <div className="pl-2 text-left pt-0.5 font-medium">
                                                {st.verticalResult || ''}
                                              </div>
                                            </div>
                                          ) : (
                                            <div
                                              key={st.id || stIdx}
                                              className="inline-grid grid-cols-[auto_1fr] items-baseline gap-x-1 text-xs leading-snug text-slate-900 tabular-nums"
                                            >
                                              <span />
                                              <span className="text-right">
                                                {st.verticalTop || ''}
                                              </span>
                                              <span className="font-semibold text-right">
                                                {st.verticalOp || ''}
                                              </span>
                                              <span className="text-right border-b border-slate-900 pb-0.5 min-w-[26px]">
                                                {st.verticalBottom || ''}
                                              </span>
                                              {st.verticalResult ? (
                                                <>
                                                  <span />
                                                  <span className="text-right pt-0.5 font-medium">
                                                    {st.verticalResult}
                                                  </span>
                                                </>
                                              ) : null}
                                            </div>
                                          )
                                        )}
                                    </div>
                                  </div>

                                  <div className="rounded-lg border border-slate-300 bg-slate-100/90 px-2.5 py-2 flex flex-col justify-between text-xs text-slate-900">
                                    <div>
                                      <div className="font-bold text-[11px] mb-1">
                                        របៀបឆ្លើយ៖
                                      </div>
                                      <div className="space-y-1">
                                        {steps.map((st, stIdx) => (
                                          <div key={st.id || stIdx}>
                                            {st.statement && (
                                              <div>
                                                <MathText text={st.statement} multiline />
                                              </div>
                                            )}
                                            {st.equation && (
                                              <div className="font-medium">
                                                <MathText text={st.equation} multiline />
                                              </div>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    </div>

                                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                                      <span className="font-bold underline decoration-slate-900 underline-offset-2 shrink-0">
                                        ឆ្លើយថា៖
                                      </span>
                                      {q.problemAnswerPrefix && (
                                        <span>
                                          <MathText text={q.problemAnswerPrefix} />
                                        </span>
                                      )}
                                      <span className="inline-flex items-center justify-center min-w-[64px] px-2 py-0.5 bg-white border border-slate-700 font-medium">
                                        {q.problemAnswerValue ? (
                                          <MathText text={q.problemAnswerValue} />
                                        ) : (
                                          '\u00A0'
                                        )}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}

                {/* Add Question Toolbar */}
                <div className="pt-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500 mr-1">
                    + បន្ថែមសំណួរ៖
                  </span>
                  <button
                    type="button"
                    onClick={() => onAddQuestion(sIdx, 'mcq')}
                    className="min-h-[38px] text-xs bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-1.5 rounded-xl font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    + ពហុជ្រើសរើស
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddQuestion(sIdx, 'tf')}
                    className="min-h-[38px] text-xs bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1.5 rounded-xl font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    + ត្រូវ/ខុស
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddQuestion(sIdx, 'blank')}
                    className="min-h-[38px] text-xs bg-white hover:bg-amber-50 text-amber-700 border border-amber-200 px-3 py-1.5 rounded-xl font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    + បំពេញចន្លោះ
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddQuestion(sIdx, 'essay')}
                    className="min-h-[38px] text-xs bg-white hover:bg-violet-50 text-violet-700 border border-violet-200 px-3 py-1.5 rounded-xl font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    + សរសេរ/លំហាត់
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddQuestion(sIdx, 'problem')}
                    className="min-h-[38px] text-xs bg-white hover:bg-teal-50 text-teal-700 border border-teal-200 px-3 py-1.5 rounded-xl font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    + ចំណោទ
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Add Section Button */}
        <div className="pt-1">
          <button
            type="button"
            onClick={onAddSection}
            className="w-full min-h-[48px] py-3 border-2 border-dashed border-indigo-300 hover:border-indigo-500 bg-indigo-50/50 hover:bg-indigo-50 text-indigo-700 font-semibold text-sm rounded-2xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <FolderPlus className="w-4 h-4" />
            <span>បន្ថែមផ្នែកថ្មី (Add Section)</span>
          </button>
        </div>

        {/* Footer Settings Card (Khmer Solar Date + Crisp Teacher Digital Signature) */}
        <div
          ref={footerCardRef}
          className="bg-slate-50/80 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5"
        >
          <button
            type="button"
            onClick={() => setFooterCollapsed((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left min-h-[32px] cursor-pointer"
          >
            <h2 className="font-bold text-slate-800 text-sm flex items-center gap-2">
              <PenTool className="w-4 h-4 text-blue-600 shrink-0" />
              <span>ផ្នែកខាងក្រោមទំព័រ (កាលបរិច្ឆេទ និងហត្ថលេខា)</span>
            </h2>
            {footerCollapsed ? (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>

          {!footerCollapsed && (
            <div className="space-y-4 pt-1">
              <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer min-h-[34px]">
                <input
                  type="checkbox"
                  checked={m.showFooter !== false}
                  onChange={(e) => onUpdateMeta('showFooter', e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>បង្ហាញផ្នែកខាងក្រោមលើក្រដាស A4</span>
              </label>

              {/* Khmer Solar Date Controls */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-indigo-600" />
                    <span>កាលបរិច្ឆេទសុរិយគតិ (អក្សរ និងលេខខ្មែរ)</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateMeta('dateMode', 'auto');
                        onUpdateMeta('footerDateIso', todayIso);
                      }}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        m.dateMode !== 'custom'
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      ស្វ័យប្រវត្តិ (ថ្ងៃនេះ)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateMeta('dateMode', 'custom');
                        if (!m.footerDateIso) {
                          onUpdateMeta('footerDateIso', todayIso);
                        }
                      }}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        m.dateMode === 'custom'
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      ជ្រើសរើសថ្ងៃ
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      រើសកាលបរិច្ឆេទ
                    </label>
                    <input
                      type="date"
                      value={effectiveDateIso}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val) {
                          onUpdateMeta('dateMode', 'custom');
                          onUpdateMeta('footerDateIso', val);
                        }
                      }}
                      className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      ទីកន្លែង (ស្រេចចិត្ត)
                    </label>
                    <input
                      type="text"
                      value={m.footerLocation || ''}
                      onChange={(e) => onUpdateMeta('footerLocation', e.target.value)}
                      placeholder="ឧ. រាជធានីភ្នំពេញ"
                      className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer min-h-[32px]">
                    <input
                      type="checkbox"
                      checked={Boolean(m.includeWeekday)}
                      onChange={(e) => onUpdateMeta('includeWeekday', e.target.checked)}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>បង្ហាញឈ្មោះថ្ងៃ (ចន្ទ-អាទិត្យ)</span>
                  </label>
                  <div className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg px-2.5 py-1">
                    {formattedFooterDate}
                  </div>
                </div>
              </div>

              {/* Digital Teacher Signature Controls */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <PenTool className="w-4 h-4 text-blue-600" />
                    <span>ហត្ថលេខាគ្រូបង្រៀនឌីជីថល</span>
                  </div>
                  {m.teacherSignature && (
                    <button
                      type="button"
                      onClick={() => openSignatureEditor('edit')}
                      className="text-[11px] font-semibold text-indigo-700 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>កែសម្រួលរូបភាព</span>
                    </button>
                  )}
                </div>

                {m.teacherSignature && (() => {
                  const sigHeight = Math.round(
                    Math.max(36, Math.min(120, m.signatureHeight ?? 64))
                  );
                  const sigGap = Math.round(sigHeight / 3);
                  return (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => openSignatureEditor('edit')}
                        className="w-full flex flex-col items-center justify-center p-3 pr-6 rounded-xl border border-slate-200 hover:border-indigo-300 bg-slate-50/70 hover:bg-indigo-50/30 transition-colors cursor-pointer group"
                        title="ចុចដើម្បីកែសម្រួលហត្ថលេខា"
                      >
                        <div className="inline-flex flex-col items-center">
                          <div className="relative inline-block">
                            <img
                              src={m.teacherSignature}
                              alt="ហត្ថលេខាគ្រូបង្រៀន"
                              style={{
                                height: `${sigHeight}px`,
                                maxWidth: `${Math.round(sigHeight * 2.8)}px`,
                              }}
                              className="block object-contain"
                            />
                            {m.teacherName && (
                              <div
                                style={{
                                  top: `calc(100% + ${sigGap}px)`,
                                  left: '83.333%',
                                  transform: 'translateX(-50%)',
                                }}
                                className="absolute text-xs font-bold text-slate-900 whitespace-nowrap px-1"
                              >
                                {m.teacherName}
                              </div>
                            )}
                          </div>
                          {m.teacherName && (
                            <div
                              aria-hidden="true"
                              style={{ marginTop: `${sigGap}px` }}
                              className="text-xs font-bold whitespace-nowrap px-1 invisible select-none pointer-events-none"
                            >
                              {m.teacherName}
                            </div>
                          )}
                        </div>
                      </button>

                      {/* Signature Display Size on A4 */}
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                        <span className="text-[11px] font-semibold text-slate-600">
                          ទំហំហត្ថលេខាលើ A4៖
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          {[
                            { label: 'តូច', value: 48 },
                            { label: 'មធ្យម', value: 64 },
                            { label: 'ធំ', value: 84 },
                            { label: 'ធំខ្លាំង', value: 104 },
                          ].map((preset) => (
                            <button
                              key={preset.value}
                              type="button"
                              onClick={() => onUpdateMeta('signatureHeight', preset.value)}
                              className={`min-h-[28px] px-2 py-0.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                sigHeight === preset.value
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                          <span className="text-[11px] font-bold text-indigo-700 tabular-nums ml-1">
                            {sigHeight}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={36}
                          max={120}
                          step={2}
                          value={sigHeight}
                          onChange={(e) =>
                            onUpdateMeta('signatureHeight', parseInt(e.target.value, 10))
                          }
                          className="w-full accent-indigo-600 cursor-pointer"
                          aria-label="ទំហំហត្ថលេខាលើក្រដាស A4"
                        />
                      </div>
                    </div>
                  );
                })()}

                <div className="flex flex-wrap items-center gap-2">
                  {m.teacherSignature && (
                    <button
                      type="button"
                      onClick={() => openSignatureEditor('edit')}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>កែសម្រួលហត្ថលេខា</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openSignatureEditor('new')}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      m.teacherSignature
                        ? 'bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700'
                        : 'bg-blue-600 hover:bg-blue-700 text-white shadow-2xs'
                    }`}
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    <span>{m.teacherSignature ? 'គូរថ្មី' : 'គូរហត្ថលេខាឌីជីថល'}</span>
                  </button>

                  <label className="min-h-[40px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>បញ្ចូលរូបភាព</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleSignatureImageUpload}
                      className="hidden"
                    />
                  </label>

                  {m.teacherSignature && (
                    <button
                      type="button"
                      onClick={() => onUpdateMeta('teacherSignature', '')}
                      className="min-h-[40px] px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>លុប</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      ឈ្មោះគ្រូបង្រៀន (ស្រេចចិត្ត)
                    </label>
                    <input
                      type="text"
                      value={m.teacherName || ''}
                      onChange={(e) => onUpdateMeta('teacherName', e.target.value)}
                      placeholder="ឧ. លោកគ្រូ សុខ ដារ៉ា"
                      className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      ពាក្យជូនពរផ្នែកខាងក្រោម
                    </label>
                    <input
                      type="text"
                      value={
                        m.footerWish ??
                        'ជូនពរសិស្សានុសិស្សទទួលបានជោគជ័យក្នុងការសិក្សា!'
                      }
                      onChange={(e) => onUpdateMeta('footerWish', e.target.value)}
                      placeholder="ជូនពរសិស្សានុសិស្សទទួលបានជោគជ័យក្នុងការសិក្សា!"
                      className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <SignaturePadModal
        open={signatureModalOpen}
        mode={signatureModalMode}
        initialSignature={m.teacherSignature}
        initialFile={pendingSignatureFile}
        teacherName={m.teacherName}
        signatureHeight={m.signatureHeight}
        onClose={() => {
          setSignatureModalOpen(false);
          setPendingSignatureFile(null);
        }}
        onSaveSignature={(sigDataUrl) => {
          onUpdateMeta('teacherSignature', sigDataUrl);
          onNotify('បានរក្សាទុកហត្ថលេខាឌីជីថលរួចរាល់!');
        }}
        onNotify={onNotify}
      />
    </div>
  );
};
