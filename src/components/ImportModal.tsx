import React, { useState } from 'react';
import { CheckCircle2, FileUp, FolderOpen, X } from 'lucide-react';
import { WorksheetData } from '../types/worksheet';
import { parseImportedWorksheet } from '../utils/worksheetIO';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onImportSuccess: (data: WorksheetData) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  open,
  onClose,
  onImportSuccess,
  onNotify,
}) => {
  const [pastedText, setPastedText] = useState('');

  if (!open) return null;

  const processRawText = (raw: string) => {
    const result = parseImportedWorksheet(raw);
    if (!result.ok) {
      onNotify(result.error, 'error');
      return;
    }
    onImportSuccess(result.data);
    setPastedText('');
    onClose();
    onNotify('នាំចូលទិន្នន័យបានជោគជ័យ! អ្នកអាចកែសម្រួលបន្តបានភ្លាមៗ។');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = typeof ev.target?.result === 'string' ? ev.target.result : '';
      processRawText(content);
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center sm:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center bg-emerald-50">
          <div className="w-10 h-1.5 bg-slate-300 rounded-full" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between bg-emerald-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-emerald-600 text-white p-2 rounded-xl shrink-0">
              <FileUp className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-800 text-sm sm:text-base truncate">
                នាំចូលទិន្នន័យពី AI ឬ ឯកសារ HTML
              </h3>
              <p className="text-xs text-slate-500 truncate">
                បិទភ្ជាប់កូដដែល AI បានបង្កើត ឬជ្រើសរើសឯកសារ .html ដែលធ្លាប់ទាញយក
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-slate-200/70 text-slate-500 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          <div className="border-2 border-dashed border-emerald-300 bg-emerald-50/40 rounded-2xl p-4 text-center">
            <p className="text-xs font-semibold text-slate-700 mb-2.5">
              ជម្រើសទី ១៖ បើកឯកសារ .html ដែលធ្លាប់បានទាញយកពីកម្មវិធីនេះ
            </p>
            <label className="min-h-[42px] inline-flex items-center gap-2 bg-white border border-emerald-500 text-emerald-700 hover:bg-emerald-50 font-semibold text-xs px-4 py-2 rounded-xl cursor-pointer shadow-xs transition-colors">
              <FolderOpen className="w-4 h-4" />
              <span>ជ្រើសរើសឯកសារ (.html / .json)</span>
              <input
                type="file"
                accept=".html,.htm,.json,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="flex-shrink mx-3 text-xs text-slate-400 font-medium">ឬ</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              ជម្រើសទី ២៖ បិទភ្ជាប់ (Paste) កូដ HTML ឬ JSON ដែល AI បានបង្កើត
            </label>
            <textarea
              rows={8}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="បិទភ្ជាប់កូដ HTML ឬ JSON ពី ChatGPT / Gemini / Claude នៅទីនេះ..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs font-mono text-slate-800 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold rounded-xl cursor-pointer"
          >
            បោះបង់
          </button>
          <button
            type="button"
            onClick={() => processRawText(pastedText)}
            className="min-h-[42px] flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl shadow-xs cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>នាំចូល និងបង្ហាញក្នុងកម្មវិធី</span>
          </button>
        </div>
      </div>
    </div>
  );
};
