import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="min-h-[40px] flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold px-2.5 lg:px-3 py-2 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        title="ដំឡើងកម្មវិធីលើអេក្រង់ដើម"
      >
        <Download className="w-4 h-4" />
        <span className="hidden lg:inline">ដំឡើងកម្មវិធី</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[40px] flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold px-2.5 py-2 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="ដំឡើងលើ iPhone / iPad"
        >
          <Share className="w-4 h-4" />
          <span className="hidden sm:inline">ដំឡើង App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 no-print">
            <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <img
                    src={`${import.meta.env.BASE_URL}pwa-192x192.png`}
                    alt="Logo កម្មវិធី"
                    className="w-10 h-10 rounded-xl shadow-xs"
                  />
                  <h3 className="font-bold text-slate-800 text-sm">
                    ដំឡើងលើ iPhone / iPad
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-xs text-slate-600 space-y-2 list-decimal pl-4 leading-relaxed">
                <li>
                  ចុចប៊ូតុង <strong>Share</strong> (រូបសញ្ញាព្រួញឡើង) នៅក្នុង Safari។
                </li>
                <li>
                  រំកិលចុះក្រោម រួចចុច <strong>Add to Home Screen</strong> ដើម្បីបង្ហាញ Logo លើអេក្រង់ដើម។
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
              >
                យល់ព្រម
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
