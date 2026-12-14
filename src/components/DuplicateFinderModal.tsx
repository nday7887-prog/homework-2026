import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CopyCheck,
  FolderSearch,
  SearchCheck,
  Trash2,
  X,
} from 'lucide-react';
import { SavedWorksheetRecord } from '../services/worksheetStorage';
import { KHMER_LETTERS, WorksheetData, toKhmerNum } from '../types/worksheet';
import {
  findInternalDuplicates,
  findLibraryDuplicates,
} from '../utils/duplicateFinder';
import { MathText } from '../utils/mathText';

interface DuplicateFinderModalProps {
  open: boolean;
  data: WorksheetData;
  savedRecords: SavedWorksheetRecord[];
  activeDocId: string | null;
  onClose: () => void;
  onJumpToQuestion: (sIdx: number, qIdx: number, questionId: string) => void;
  onDeleteQuestion: (sIdx: number, qIdx: number) => void;
  onDeleteQuestionsBatch: (targets: Array<{ sIdx: number; qIdx: number }>) => void;
}

export const DuplicateFinderModal: React.FC<DuplicateFinderModalProps> = ({
  open,
  data,
  savedRecords,
  activeDocId,
  onClose,
  onJumpToQuestion,
  onDeleteQuestion,
  onDeleteQuestionsBatch,
}) => {
  const [activeTab, setActiveTab] = useState<'internal' | 'library'>('internal');
  const [minSimilarity, setMinSimilarity] = useState<number>(80);

  const internalResult = useMemo(
    () => findInternalDuplicates(data.sections, minSimilarity),
    [data.sections, minSimilarity]
  );

  const libraryMatches = useMemo(
    () =>
      findLibraryDuplicates(
        data.sections,
        savedRecords,
        activeDocId,
        Math.max(85, minSimilarity)
      ),
    [data.sections, savedRecords, activeDocId, minSimilarity]
  );

  if (!open) return null;

  const totalInternalIssues =
    internalResult.pairs.length + internalResult.optionIssues.length;

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center sm:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center bg-slate-50">
          <div className="w-10 h-1.5 bg-slate-300 rounded-full" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-indigo-600 text-white p-2 rounded-xl shrink-0">
              <SearchCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-800 text-sm sm:text-base truncate">
                ស្វែងរកសំណួរស្ទួន និងជម្រើសដូចគ្នា
              </h3>
              <p className="text-xs text-slate-500 truncate">
                ពិនិត្យសំណួរដូចគ្នា ឬស្រដៀងគ្នា ក្នុងឯកសារបច្ចុប្បន្ន និងឯកសារដែលបានរក្សាទុក
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-slate-200/70 text-slate-500 shrink-0 cursor-pointer"
            aria-label="បិទ"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls & Tabs */}
        <div className="px-5 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('internal')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'internal'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CopyCheck className="w-3.5 h-3.5" />
              <span>ក្នុងឯកសារនេះ</span>
              <span className="tabular-nums text-slate-500">
                ({toKhmerNum(totalInternalIssues)})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'library'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderSearch className="w-3.5 h-3.5" />
              <span>ធៀបនឹងឯកសារបានរក្សាទុក</span>
              <span className="tabular-nums text-slate-500">
                ({toKhmerNum(libraryMatches.length)})
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <label htmlFor="dup-sensitivity" className="font-medium whitespace-nowrap">
              កម្រិតភាពដូចគ្នា៖
            </label>
            <select
              id="dup-sensitivity"
              value={minSimilarity}
              onChange={(e) => setMinSimilarity(Number(e.target.value))}
              className="min-h-[36px] rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value={100}>ដូចគ្នាទាំងស្រុង (១០០%)</option>
              <option value={85}>ស្រដៀងខ្លាំង (≥ ៨៥%)</option>
              <option value={80}>ស្រដៀងមធ្យម (≥ ៨០%)</option>
              <option value={70}>ស្រដៀងទូលាយ (≥ ៧០%)</option>
            </select>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 bg-slate-50/50">
          {activeTab === 'internal' && (
            <>
              {internalResult.exactRedundantTargets.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-amber-900">
                    <span className="font-bold">
                      រកឃើញសំណួរស្ទួនដូចគ្នា ១០០% ចំនួន{' '}
                      <span className="tabular-nums">
                        {toKhmerNum(internalResult.exactRedundantTargets.length)}
                      </span>{' '}
                      សំណួរ
                    </span>
                    <span className="block text-[11px] text-amber-700 mt-0.5">
                      អ្នកអាចលុបសំណួរស្ទួនចេញដោយស្វ័យប្រវត្តិ (រក្សាទុកសំណួរទី១ និងបែងចែក ១០ ពិន្ទុឡើងវិញ)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onDeleteQuestionsBatch(internalResult.exactRedundantTargets)
                    }
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>លុបសំណួរស្ទួនទាំងអស់</span>
                  </button>
                </div>
              )}

              {totalInternalIssues === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <div className="text-sm font-bold text-slate-800">
                    មិនមានសំណួរស្ទួននៅក្នុងឯកសារនេះទេ
                  </div>
                  <p className="text-xs text-slate-500">
                    សំណួរ និងជម្រើសចម្លើយទាំងអស់មានលក្ខណៈផ្សេងៗគ្នាល្អប្រសើរ។
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {internalResult.pairs.map((pair) => (
                    <div
                      key={pair.key}
                      className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 text-slate-700">
                          <AlertTriangle
                            className={`w-4 h-4 shrink-0 ${
                              pair.matchKind === 'exact'
                                ? 'text-rose-600'
                                : 'text-amber-600'
                            }`}
                          />
                          <span className="font-bold text-slate-900">
                            {pair.matchKind === 'exact'
                              ? 'ស្ទួនគ្នាដូចបេះបិទ'
                              : 'សំណួរស្រដៀងគ្នា'}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="font-semibold tabular-nums text-indigo-700">
                            ដូចគ្នា {toKhmerNum(pair.similarity)}%
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {[pair.first, pair.second].map((loc, idx) => (
                          <div
                            key={`${pair.key}-${idx}`}
                            className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col justify-between gap-2.5"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                                <span className="font-semibold text-slate-700 truncate">
                                  សំណួរទី {toKhmerNum(loc.globalNumber)} · {loc.sectionTitle}
                                </span>
                                <span className="tabular-nums shrink-0">
                                  {toKhmerNum(loc.points)} ពិន្ទុ
                                </span>
                              </div>
                              <div className="text-xs text-slate-800 leading-relaxed line-clamp-4">
                                {loc.prompt ? (
                                  <MathText text={loc.prompt} multiline />
                                ) : (
                                  <span className="text-slate-400">(សំណួរទទេ)</span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onJumpToQuestion(loc.sIdx, loc.qIdx, loc.id);
                                  onClose();
                                }}
                                className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-indigo-400 text-slate-700 hover:text-indigo-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                                <span>ទៅកែសម្រួល</span>
                              </button>
                              {idx === 1 && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteQuestion(loc.sIdx, loc.qIdx)}
                                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>លុបសំណួរនេះ</span>
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                  {internalResult.optionIssues.map((issue) => (
                    <div
                      key={`opt-${issue.id}`}
                      className="bg-white border border-amber-200 rounded-xl p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span className="font-bold text-slate-900">
                            ជម្រើសចម្លើយស្ទួនក្នុងសំណួរទី {toKhmerNum(issue.globalNumber)}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-slate-500 truncate">{issue.sectionTitle}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToQuestion(issue.sIdx, issue.qIdx, issue.id);
                            onClose();
                          }}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-indigo-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                          <span>ទៅកែជម្រើស</span>
                        </button>
                      </div>
                      <div className="text-xs text-slate-600">
                        <MathText text={issue.prompt} />
                      </div>
                      <div className="space-y-1 text-xs text-amber-800">
                        {issue.duplicatedOptions.map((dup, dIdx) => (
                          <div key={dIdx}>
                            • ជម្រើស{' '}
                            <span className="font-bold">
                              {dup.indices
                                .map((idx) => KHMER_LETTERS[idx] || String(idx + 1))
                                .join(' និង ')}
                            </span>{' '}
                            ដូចគ្នា៖ «<MathText text={dup.text} />»
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'library' && (
            <>
              {savedRecords.filter((r) => r.id !== activeDocId).length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
                  <FolderSearch className="w-10 h-10 text-slate-400 mx-auto" />
                  <div className="text-sm font-bold text-slate-700">
                    មិនទាន់មានឯកសារផ្សេងទៀតសម្រាប់ប្រៀបធៀបទេ
                  </div>
                  <p className="text-xs text-slate-500">
                    រក្សាទុកឯកសារវិញ្ញាសារបស់អ្នកជាមុនសិន ដើម្បីឱ្យកម្មវិធីអាចពិនិត្យសំណួរស្ទួនឆ្លងឯកសារ។
                  </p>
                </div>
              ) : libraryMatches.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <div className="text-sm font-bold text-slate-800">
                    គ្មានសំណួរស្ទួនជាមួយឯកសារដែលបានរក្សាទុកទេ
                  </div>
                  <p className="text-xs text-slate-500">
                    សំណួរទាំងអស់ក្នុងឯកសារនេះមិនជាន់គ្នាជាមួយឯកសារចាស់ៗឡើយ។
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {libraryMatches.map((item) => (
                    <div
                      key={item.key}
                      className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <AlertTriangle
                            className={`w-4 h-4 shrink-0 ${
                              item.matchKind === 'exact'
                                ? 'text-rose-600'
                                : 'text-amber-600'
                            }`}
                          />
                          <span className="font-bold text-slate-900">
                            សំណួរទី {toKhmerNum(item.current.globalNumber)}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="font-semibold text-indigo-700 tabular-nums">
                            ដូចគ្នា {toKhmerNum(item.similarity)}%
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-slate-600 truncate">
                            ក្នុងឯកសារ «{item.savedRecordTitle}» ({item.savedRecordSource === 'cloud' ? 'Cloud' : 'ឧបករណ៍'})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToQuestion(
                              item.current.sIdx,
                              item.current.qIdx,
                              item.current.id
                            );
                            onClose();
                          }}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-indigo-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                          <span>ទៅកែសម្រួល</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                          <div className="text-[11px] font-semibold text-slate-500 mb-1">
                            សំណួរក្នុងឯកសារបច្ចុប្បន្ន
                          </div>
                          <MathText text={item.current.prompt} multiline />
                        </div>
                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                          <div className="text-[11px] font-semibold text-slate-500 mb-1">
                            សំណួរក្នុង «{item.savedRecordTitle}»
                          </div>
                          <MathText text={item.savedPrompt} multiline />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-3">
          <div className="text-xs text-slate-500 tabular-nums">
            {activeTab === 'internal'
              ? `រកឃើញបញ្ហាសរុប ${toKhmerNum(totalInternalIssues)} ករណី`
              : `រកឃើញសំណួរជាន់គ្នា ${toKhmerNum(libraryMatches.length)} ករណី`}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold cursor-pointer"
          >
            បិទ
          </button>
        </div>
      </div>
    </div>
  );
};
