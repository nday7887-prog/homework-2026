import React, { useState } from 'react';
import { AlertTriangle, Check, Copy, ExternalLink, LogIn } from 'lucide-react';

export interface AuthErrorState {
  code: string;
  message: string;
  hostname: string;
  isInIframe: boolean;
  consoleUrl: string;
}

interface AuthErrorBannerProps {
  error: AuthErrorState | null;
  signingIn?: boolean;
  onRetryRedirect?: () => void;
}

export const AuthErrorBanner: React.FC<AuthErrorBannerProps> = ({
  error,
  signingIn = false,
  onRetryRedirect,
}) => {
  const [copied, setCopied] = useState(false);

  if (!error) return null;

  const isUnauthorizedDomain = error.code === 'auth/unauthorized-domain';
  const isPopupBlocked =
    error.code === 'auth/popup-blocked' ||
    error.code === 'auth/operation-not-supported-in-this-environment';

  const handleCopyHost = async () => {
    try {
      await navigator.clipboard.writeText(error.hostname);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-left space-y-2.5">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-xs font-bold text-rose-900">
            មិនអាចចូលគណនី Google បានទេ
            {error.code ? (
              <span className="ml-1.5 font-mono text-[10px] font-semibold bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded">
                {error.code}
              </span>
            ) : null}
          </div>
          <p className="text-[11px] sm:text-xs text-rose-800 leading-relaxed">
            {error.message}
          </p>
        </div>
      </div>

      {isUnauthorizedDomain && (
        <div className="rounded-lg bg-white border border-rose-200 p-2.5 space-y-2 text-[11px] text-slate-700">
          <p className="leading-relaxed">
            សូមបន្ថែមឈ្មោះ Domain ខាងក្រោមទៅក្នុង{' '}
            <strong className="text-slate-900">
              Firebase Console → Authentication → Settings → Authorized domains
            </strong>
            ៖
          </p>
          <div className="flex items-center gap-1.5">
            <code className="flex-1 min-w-0 truncate bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono text-[11px] text-slate-900">
              {error.hostname}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyHost()}
              className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>បានចម្លង</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>ចម្លង</span>
                </>
              )}
            </button>
          </div>
          <a
            href={error.consoleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[36px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>បើក Firebase Authorized Domains</span>
          </a>
        </div>
      )}

      {isPopupBlocked && error.isInIframe && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <a
            href={typeof window !== 'undefined' ? window.location.href : '#'}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>បើកកម្មវិធីក្នុងផ្ទាំងពេញ (Tab ថ្មី)</span>
          </a>
        </div>
      )}

      {!error.isInIframe && !isUnauthorizedDomain && onRetryRedirect && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            disabled={signingIn}
            onClick={onRetryRedirect}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-[11px] font-semibold cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>សាកល្បងចូលតាមទំព័រពេញ (Redirect)</span>
          </button>
        </div>
      )}
    </div>
  );
};
