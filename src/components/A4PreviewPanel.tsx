import React, { useEffect, useRef, useState } from 'react';
import {
  Code2,
  FileCheck2,
  FileDown,
  ImageDown,
  Loader2,
  Maximize2,
  Printer,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  KHMER_LETTERS,
  KHMER_ROMAN,
  WorksheetData,
  calculateTotalScore,
  formatKhmerSolarDate,
  getTodayIsoDate,
  stripQuestionLevelPrefix,
  toKhmerNum,
} from '../types/worksheet';
import { MathText } from '../utils/mathText';

interface A4PreviewPanelProps {
  data: WorksheetData;
  showAnswerKey: boolean;
  onToggleAnswerKey: (checked: boolean) => void;
  documentRef: React.RefObject<HTMLDivElement | null>;
  onExportHtml: () => void;
  onDownloadPdf: () => void;
  onDownloadImage: () => void;
  exportingFormat: 'pdf' | 'image' | null;
  onPrint: () => void;
}

const A4_WIDTH_PX = 794; // ~210mm at 96dpi
const A4_MIN_HEIGHT_PX = 1123; // ~297mm at 96dpi

export const A4PreviewPanel: React.FC<A4PreviewPanelProps> = ({
  data,
  showAnswerKey,
  onToggleAnswerKey,
  documentRef,
  onExportHtml,
  onDownloadPdf,
  onDownloadImage,
  exportingFormat,
  onPrint,
}) => {
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(900);
  const [manualZoom, setManualZoom] = useState<number>(1.0);
  const [fitToWidth, setFitToWidth] = useState<boolean>(true);
  const [sheetHeight, setSheetHeight] = useState<number>(A4_MIN_HEIGHT_PX);

  useEffect(() => {
    const el = scrollAreaRef.current;
    if (!el) return;
    const updateSize = () => {
      setContainerWidth(el.clientWidth);
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const docEl = documentRef.current;
    if (!docEl) return;
    const updateHeight = () => {
      setSheetHeight(Math.max(A4_MIN_HEIGHT_PX, docEl.scrollHeight));
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(docEl);
    return () => observer.disconnect();
  }, [documentRef, data, showAnswerKey]);

  // Compute responsive auto-fit scale on phones & tablets when container is narrower than A4
  const horizontalPadding = containerWidth < 640 ? 24 : 48;
  const availableWidth = Math.max(260, containerWidth - horizontalPadding);
  const autoScale = Math.min(1, availableWidth / A4_WIDTH_PX);
  const effectiveScale = fitToWidth ? autoScale : manualZoom;

  const handleZoomStep = (delta: number) => {
    setFitToWidth(false);
    setManualZoom((prev) => {
      const base = fitToWidth ? autoScale : prev;
      return Math.min(1.4, Math.max(0.4, +(base + delta).toFixed(2)));
    });
  };

  const handleToggleFit = () => {
    setFitToWidth(true);
    setManualZoom(1.0);
  };

  const m = data.meta;
  const totalScore = calculateTotalScore(data);
  const effectiveDateIso =
    m.dateMode === 'custom' && m.footerDateIso ? m.footerDateIso : getTodayIsoDate();
  const formattedFooterDate = formatKhmerSolarDate(effectiveDateIso, {
    includeWeekday: Boolean(m.includeWeekday),
    location: m.footerLocation,
  });

  return (
    <div className="flex flex-col h-full bg-slate-200/80 overflow-hidden print-container">
      {/* Preview Toolbar */}
      <div className="bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 no-print">
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <span className="text-xs font-semibold text-slate-600 hidden sm:flex items-center gap-1.5 whitespace-nowrap">
            <FileCheck2 className="w-4 h-4 text-emerald-600" />
            <span>ទម្រង់ក្រដាស A4</span>
          </span>

          {/* Answer Key Toggle */}
          <label className="inline-flex items-center gap-2 bg-slate-100 hover:bg-slate-200/70 px-3 py-1.5 min-h-[38px] rounded-xl cursor-pointer transition-colors border border-slate-200">
            <input
              type="checkbox"
              checked={showAnswerKey}
              onChange={(e) => onToggleAnswerKey(e.target.checked)}
              className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
            />
            <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
              បង្ហាញអត្រាកំណែ / ចម្លើយ
            </span>
          </label>
        </div>

        {/* Zoom & Mobile Quick Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={handleToggleFit}
            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
              fitToWidth
                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                : 'text-slate-600 hover:bg-slate-200'
            }`}
            title="សមល្មមទំហំអេក្រង់"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">សមអេក្រង់</span>
          </button>

          <button
            type="button"
            onClick={() => handleZoomStep(-0.1)}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer"
            title="បង្រួម"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-medium text-slate-600 w-11 text-center tabular-nums">
            {Math.round(effectiveScale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => handleZoomStep(0.1)}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer"
            title="ពង្រីក"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          {/* Quick Instant Export Buttons inside Preview */}
          <div className="flex items-center gap-1 pl-1 border-l border-slate-200">
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={onDownloadImage}
              className="min-h-[36px] px-2 sm:px-2.5 flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              title="ទាញយកជារូបភាព PNG ភ្លាមៗ"
            >
              {exportingFormat === 'image' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ImageDown className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">PNG</span>
            </button>
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={onDownloadPdf}
              className="min-h-[36px] px-2 sm:px-2.5 flex items-center justify-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              title="ទាញយកជាឯកសារ PDF ភ្លាមៗ"
            >
              {exportingFormat === 'pdf' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">PDF</span>
            </button>
            <button
              type="button"
              onClick={onExportHtml}
              className="min-w-[36px] min-h-[36px] md:hidden flex items-center justify-center rounded-lg bg-amber-500 text-white hover:bg-amber-600 cursor-pointer"
              title="ទាញយក HTML"
            >
              <Code2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onPrint}
              className="min-w-[36px] min-h-[36px] md:hidden flex items-center justify-center rounded-lg bg-slate-800 text-white hover:bg-slate-900 cursor-pointer"
              title="បោះពុម្ព"
            >
              <Printer className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* A4 Scroll Container */}
      <div
        ref={scrollAreaRef}
        className="flex-1 overflow-auto p-3 sm:p-6 lg:p-8 pb-28 md:pb-8 print-container"
      >
        <div
          className="mx-auto print-scale-reset"
          style={{
            width: `${Math.round(A4_WIDTH_PX * effectiveScale)}px`,
            height: `${Math.round(sheetHeight * effectiveScale)}px`,
          }}
        >
          <div
            className="origin-top-left transition-transform duration-150 print-scale-reset"
            style={{
              transform: `scale(${effectiveScale})`,
              width: `${A4_WIDTH_PX}px`,
            }}
          >
            <div
              ref={documentRef}
              id="a4-document"
              className="a4-sheet font-battambang text-slate-900 text-[14px] leading-relaxed"
            >
              {/* National Header */}
              {m.showNationalHeader !== false && (
                <div className="text-center mb-3">
                  <div className="font-moul text-[13px] tracking-wide text-slate-900">
                    ព្រះរាជាណាចក្រកម្ពុជា
                  </div>
                  <div className="font-moul text-[12px] text-slate-900 mt-0.5">
                    ជាតិ សាសនា ព្រះមហាក្សត្រ
                  </div>
                  <div className="text-slate-600 text-xs tracking-widest mt-0.5">
                    ─────────❖─────────
                  </div>
                </div>
              )}

              {/* School & Exam Info Row */}
              <div className="flex justify-between items-start gap-4 border-b-2 border-slate-800 pb-3 mb-3">
                <div className="flex items-start gap-2.5 text-left">
                  {m.schoolLogo && (
                    <img
                      src={m.schoolLogo}
                      alt={m.schoolName || 'ឡូហ្គោសាលា'}
                      className="w-12 h-12 object-contain shrink-0"
                    />
                  )}
                  <div className="space-y-0.5">
                    {m.showMinistryHeader !== false && (
                      <div className="font-bold text-[13px]">ក្រសួងអប់រំ យុវជន និងកីឡា</div>
                    )}
                    {m.schoolName && (
                      <div className="font-bold text-[13px]">{m.schoolName}</div>
                    )}
                    {m.academicYear && (
                      <div className="text-xs text-slate-700">
                        ឆ្នាំសិក្សា៖ {m.academicYear}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right space-y-0.5">
                  <div className="font-moul text-[13px] text-slate-900">
                    {m.docType || 'កិច្ចការផ្ទះ'}
                  </div>
                  <div className="text-xs font-bold">
                    មុខវិជ្ជា៖ {m.subject || '...........'} ({m.grade || '......'})
                  </div>
                  <div className="text-xs text-slate-700">
                    រយៈពេល៖ {m.duration || '......'} | ពិន្ទុសរុប៖ {toKhmerNum(totalScore)} ពិន្ទុ
                  </div>
                </div>
              </div>

              {/* Student Info Box */}
              {m.showStudentBox !== false && (
                <div className="border border-slate-400 rounded-lg px-3 py-2 mb-3 flex items-center justify-between gap-2 text-xs bg-slate-50/40 whitespace-nowrap">
                  <div className="truncate">នាម និងគោត្តនាមសិស្ស៖ ......................................</div>
                  <div className="shrink-0">ថ្នាក់ទី៖ ...............</div>
                  <div className="shrink-0">លេខរៀង៖ ........</div>
                  <div className="border border-slate-400 px-2.5 py-0.5 rounded font-bold tabular-nums shrink-0 whitespace-nowrap bg-white">
                    ពិន្ទុ៖ ........ / {toKhmerNum(totalScore)}
                  </div>
                </div>
              )}

              {/* Topic Title */}
              {m.title && (
                <div className="text-center my-2.5">
                  <h2 className="font-bold text-[15px] underline decoration-slate-400 underline-offset-4">
                    <MathText text={m.title} />
                  </h2>
                </div>
              )}

              {/* Instructions */}
              {m.instructions && (
                <div className="text-xs italic text-slate-700 mb-3 bg-slate-50 px-3 py-2 rounded border border-slate-200">
                  <strong>សេចក្តីណែនាំ៖</strong> <MathText text={m.instructions} />
                </div>
              )}

              {/* Sections & Questions */}
              {data.sections.map((sec, sIdx) => (
                <div key={sec.id} className="mb-4">
                  <div className="font-bold text-[14px] text-slate-900 mb-2 flex items-baseline gap-1.5">
                    <span>{KHMER_ROMAN[sIdx] || sIdx + 1}.</span>
                    <span>
                      <MathText text={sec.title} />
                    </span>
                  </div>

                  <div className="space-y-3 pl-2">
                    {sec.questions.map((q, qIdx) => {
                      const lines = q.spaceHeight || 4;
                      const heightPx = lines * 28;
                      const cleanPrompt = stripQuestionLevelPrefix(q.prompt || '');

                      return (
                        <div key={q.id} className="avoid-break">
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-medium text-slate-900">
                              <span className="font-bold">{toKhmerNum(qIdx + 1)}.</span>{' '}
                              <MathText text={cleanPrompt} multiline />{' '}
                              {q.points ? (
                                <span className="text-xs font-normal text-slate-600 tabular-nums">
                                  ({toKhmerNum(q.points)} ពិន្ទុ)
                                </span>
                              ) : null}
                            </div>
                          </div>

                          {/* Question Image */}
                          {q.image && (
                            <figure
                              className="mt-2 ml-5 mb-2"
                              style={{ width: `${q.imageWidth || 55}%`, maxWidth: '100%' }}
                            >
                              <img
                                src={q.image}
                                alt={q.imageCaption || `រូបភាពសំណួរទី ${qIdx + 1}`}
                                className="w-full max-h-[380px] object-contain rounded border border-slate-200 bg-white"
                              />
                              {q.imageCaption && (
                                <figcaption className="text-[11px] text-slate-600 italic text-center mt-1">
                                  {q.imageCaption}
                                </figcaption>
                              )}
                            </figure>
                          )}

                          {/* MCQ */}
                          {q.type === 'mcq' && (
                            <>
                              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 mt-1.5 pl-5">
                                {(q.options || []).map((opt, oIdx) => {
                                  const isCorrect =
                                    showAnswerKey && q.correctIndex === oIdx;
                                  return (
                                    <div
                                      key={oIdx}
                                      className={`flex items-center gap-2 ${
                                        isCorrect
                                          ? 'text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded'
                                          : ''
                                      }`}
                                    >
                                      <span
                                        className={`inline-flex items-center justify-center w-4 h-4 border rounded-sm text-[11px] shrink-0 ${
                                          isCorrect
                                            ? 'border-emerald-600 bg-emerald-600 text-white'
                                            : 'border-slate-500'
                                        }`}
                                      >
                                        {isCorrect ? '✓' : ''}
                                      </span>
                                      <span>
                                        {KHMER_LETTERS[oIdx] || oIdx}.{' '}
                                        <MathText text={opt} />
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                              {showAnswerKey && q.answerExplanation && (
                                <div className="mt-1.5 ml-5 text-xs text-emerald-700 bg-emerald-50/80 border border-emerald-200 rounded px-2.5 py-1">
                                  <strong>ពន្យល់៖</strong>{' '}
                                  <MathText text={q.answerExplanation} multiline />
                                </div>
                              )}
                            </>
                          )}

                          {/* True / False */}
                          {q.type === 'tf' && (
                            <>
                              <div className="flex items-center gap-6 mt-1.5 pl-5 text-xs">
                                <div
                                  className={`flex items-center gap-1.5 ${
                                    showAnswerKey && q.correctBool === true
                                      ? 'text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded'
                                      : ''
                                  }`}
                                >
                                  <span
                                    className={`inline-flex items-center justify-center w-4 h-4 border rounded-sm text-[11px] ${
                                      showAnswerKey && q.correctBool === true
                                        ? 'border-emerald-600 bg-emerald-600 text-white'
                                        : 'border-slate-500'
                                    }`}
                                  >
                                    {showAnswerKey && q.correctBool === true ? '✓' : ''}
                                  </span>
                                  <span>ត្រូវ</span>
                                </div>
                                <div
                                  className={`flex items-center gap-1.5 ${
                                    showAnswerKey && q.correctBool === false
                                      ? 'text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded'
                                      : ''
                                  }`}
                                >
                                  <span
                                    className={`inline-flex items-center justify-center w-4 h-4 border rounded-sm text-[11px] ${
                                      showAnswerKey && q.correctBool === false
                                        ? 'border-emerald-600 bg-emerald-600 text-white'
                                        : 'border-slate-500'
                                    }`}
                                  >
                                    {showAnswerKey && q.correctBool === false ? '✓' : ''}
                                  </span>
                                  <span>ខុស</span>
                                </div>
                              </div>
                              {showAnswerKey && q.answerExplanation && (
                                <div className="mt-1.5 ml-5 text-xs text-emerald-700 bg-emerald-50/80 border border-emerald-200 rounded px-2.5 py-1">
                                  <strong>ពន្យល់៖</strong>{' '}
                                  <MathText text={q.answerExplanation} multiline />
                                </div>
                              )}
                            </>
                          )}

                          {/* Fill in the blank */}
                          {q.type === 'blank' && showAnswerKey && q.answerText && (
                            <div className="mt-1 ml-5 text-xs text-emerald-700 font-semibold bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1">
                              ចម្លើយ៖ <MathText text={q.answerText} multiline />
                            </div>
                          )}

                          {/* Essay / Math */}
                          {q.type === 'essay' && (
                            <>
                              {!showAnswerKey ? (
                                <>
                                  {q.spaceStyle === 'lines' && (
                                    <div
                                      className="answer-lines w-[calc(100%-1rem)] mt-1.5 ml-4"
                                      style={{ height: `${heightPx}px` }}
                                    />
                                  )}
                                  {q.spaceStyle === 'grid' && (
                                    <div
                                      className="answer-grid w-[calc(100%-1rem)] mt-2 ml-4 rounded"
                                      style={{ height: `${heightPx}px` }}
                                    />
                                  )}
                                  {q.spaceStyle === 'blank' && (
                                    <div
                                      className="border border-slate-300 w-[calc(100%-1rem)] mt-2 ml-4 rounded"
                                      style={{ height: `${heightPx}px` }}
                                    />
                                  )}
                                </>
                              ) : (
                                q.answerText && (
                                  <div className="mt-2 ml-4 bg-emerald-50/90 border border-emerald-300 rounded-lg p-2.5 text-xs text-emerald-900">
                                    <div className="font-bold text-emerald-700 mb-1">
                                      អត្រាកំណែ / ដំណោះស្រាយ៖
                                    </div>
                                    <div>
                                      <MathText text={q.answerText} multiline />
                                    </div>
                                  </div>
                                )
                              )}
                            </>
                          )}

                          {/* Khmer Word Problem (ចំណោទ៖ ធ្វើប្រមាណវិធី + របៀបឆ្លើយ) */}
                          {q.type === 'problem' && (() => {
                            const showSolution = showAnswerKey || Boolean(q.problemShowExample);
                            const steps = q.problemSteps || [];
                            const calcSteps = steps.filter(
                              (st) =>
                                Boolean(st.verticalTop?.trim()) ||
                                Boolean(st.verticalBottom?.trim()) ||
                                Boolean(st.verticalResult?.trim())
                            );
                            const studentHeightPx = Math.max(84, (q.spaceHeight || 4) * 28);

                            return (
                              <div className="mt-2 ml-4 grid grid-cols-[27%_1fr] gap-3 items-stretch avoid-break">
                                {/* Left Card: ធ្វើប្រមាណវិធី៖ */}
                                <div className="rounded-xl border border-slate-300 bg-slate-100/90 px-3 py-2.5 flex flex-col">
                                  <div className="font-bold text-[13px] text-slate-900 mb-2">
                                    ធ្វើប្រមាណវិធី៖
                                  </div>

                                  {showSolution ? (
                                    calcSteps.length > 0 ? (
                                      <div className="space-y-3 flex-1 flex flex-col justify-start">
                                        {calcSteps.map((st, stIdx) => {
                                          const isDivision = st.verticalOp === '÷';
                                          return (
                                            <div
                                              key={st.id || stIdx}
                                              className="flex flex-col items-center"
                                            >
                                              {calcSteps.length > 1 && (
                                                <div className="self-start text-[11px] font-semibold text-slate-500 mb-0.5">
                                                  {toKhmerNum(stIdx + 1)})
                                                </div>
                                              )}
                                              {isDivision ? (
                                                <div className="inline-grid grid-cols-[auto_auto] text-[14px] leading-snug text-slate-900 tabular-nums">
                                                  <div className="pr-2.5 text-right border-r-[1.5px] border-slate-900 pb-0.5 min-w-[32px]">
                                                    {st.verticalTop || '\u00A0'}
                                                  </div>
                                                  <div className="pl-2.5 text-left border-b-[1.5px] border-slate-900 pb-0.5 min-w-[32px]">
                                                    {st.verticalBottom || '\u00A0'}
                                                  </div>
                                                  <div className="pr-2.5 text-right border-r-[1.5px] border-slate-900 pt-0.5">
                                                    &nbsp;
                                                  </div>
                                                  <div className="pl-2.5 text-left pt-0.5 font-medium">
                                                    {st.verticalResult || ''}
                                                  </div>
                                                </div>
                                              ) : (
                                                <div className="inline-grid grid-cols-[auto_1fr] items-baseline gap-x-1.5 text-[14px] leading-snug text-slate-900 tabular-nums">
                                                  <span />
                                                  <span className="text-right tracking-wide">
                                                    {st.verticalTop || ''}
                                                  </span>
                                                  <span className="font-semibold text-right">
                                                    {st.verticalOp || ''}
                                                  </span>
                                                  <span className="text-right border-b-[1.5px] border-slate-900 pb-0.5 tracking-wide min-w-[32px]">
                                                    {st.verticalBottom || ''}
                                                  </span>
                                                  {st.verticalResult ? (
                                                    <>
                                                      <span />
                                                      <span className="text-right pt-0.5 tracking-wide font-medium">
                                                        {st.verticalResult}
                                                      </span>
                                                    </>
                                                  ) : null}
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    ) : (
                                      <div className="flex-1 min-h-[72px]" />
                                    )
                                  ) : (
                                    <div
                                      className={`flex-1 rounded ${
                                        q.spaceStyle === 'grid'
                                          ? 'answer-grid bg-white/70'
                                          : ''
                                      }`}
                                      style={{ minHeight: `${studentHeightPx}px` }}
                                    />
                                  )}
                                </div>

                                {/* Right Card: របៀបឆ្លើយ៖ */}
                                <div className="rounded-xl border border-slate-300 bg-slate-100/90 px-3.5 py-2.5 flex flex-col justify-between">
                                  <div>
                                    <div className="font-bold text-[13px] text-slate-900 mb-1.5">
                                      របៀបឆ្លើយ៖
                                    </div>

                                    {showSolution ? (
                                      <div className="space-y-2 text-[13.5px] text-slate-900 leading-relaxed">
                                        {steps.length > 0 ? (
                                          steps.map((st, stIdx) => (
                                            <div key={st.id || stIdx} className="space-y-0.5">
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
                                          ))
                                        ) : q.answerText ? (
                                          <MathText text={q.answerText} multiline />
                                        ) : null}
                                      </div>
                                    ) : (
                                      <div
                                        className={
                                          q.spaceStyle === 'grid'
                                            ? 'answer-grid bg-white/70 rounded'
                                            : q.spaceStyle === 'blank'
                                              ? ''
                                              : 'answer-lines'
                                        }
                                        style={{
                                          height: `${Math.max(56, studentHeightPx - 36)}px`,
                                        }}
                                      />
                                    )}
                                  </div>

                                  {/* Final Answer Line: ឆ្លើយថា៖ ... [ Box ] */}
                                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[13.5px] text-slate-900">
                                    <span className="font-bold underline decoration-slate-900 underline-offset-4 shrink-0">
                                      ឆ្លើយថា៖
                                    </span>
                                    {showSolution ? (
                                      <>
                                        {q.problemAnswerPrefix && (
                                          <span>
                                            <MathText text={q.problemAnswerPrefix} />
                                          </span>
                                        )}
                                        <span className="inline-flex items-center justify-center min-w-[84px] px-3 py-0.5 bg-white border border-slate-700 font-medium text-slate-900">
                                          {q.problemAnswerValue ? (
                                            <MathText text={q.problemAnswerValue} />
                                          ) : (
                                            '\u00A0'
                                          )}
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <span className="flex-1 min-w-[100px] border-b border-dotted border-slate-500 h-5" />
                                        <span className="inline-block min-w-[88px] h-7 bg-white border border-slate-700 shrink-0" />
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Footer */}
              {m.showFooter !== false && (() => {
                const sigHeight = Math.round(
                  Math.max(36, Math.min(120, m.signatureHeight ?? 64))
                );
                const sigGap = Math.round(sigHeight / 3);
                return (
                  <div className="mt-8 pt-3 border-t border-slate-300 flex justify-between items-end gap-6 text-xs text-slate-700 avoid-break">
                    <div className="text-slate-600 pb-1">
                      {m.footerWish ?? 'ជូនពរសិស្សានុសិស្សទទួលបានជោគជ័យក្នុងការសិក្សា!'}
                    </div>
                    <div className="text-center shrink-0 min-w-[220px] pr-3">
                      <div className="text-slate-700">{formattedFooterDate}</div>
                      <div className="mt-1 font-semibold text-slate-900">
                        ហត្ថលេខាគ្រូបង្រៀន
                      </div>
                      <div className="mt-1 inline-flex flex-col items-center justify-end min-w-[160px]">
                        {m.teacherSignature ? (
                          <div className="inline-flex flex-col items-center">
                            <div className="relative inline-block">
                              <img
                                src={m.teacherSignature}
                                alt={m.teacherName || 'ហត្ថលេខាគ្រូបង្រៀន'}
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
                                  className="absolute font-bold text-slate-900 leading-tight whitespace-nowrap px-1"
                                >
                                  {m.teacherName}
                                </div>
                              )}
                            </div>
                            {m.teacherName && (
                              <div
                                aria-hidden="true"
                                style={{ marginTop: `${sigGap}px` }}
                                className="font-bold leading-tight whitespace-nowrap px-1 invisible select-none pointer-events-none"
                              >
                                {m.teacherName}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="inline-flex flex-col items-center">
                            <div className="relative w-[150px] h-11">
                              {m.teacherName && (
                                <div
                                  style={{
                                    top: 'calc(100% + 2px)',
                                    left: '83.333%',
                                    transform: 'translateX(-50%)',
                                  }}
                                  className="absolute font-bold text-slate-900 leading-tight whitespace-nowrap px-1"
                                >
                                  {m.teacherName}
                                </div>
                              )}
                            </div>
                            {m.teacherName && (
                              <div
                                aria-hidden="true"
                                className="font-bold leading-tight whitespace-nowrap px-1 mt-0.5 invisible select-none pointer-events-none"
                              >
                                {m.teacherName}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
