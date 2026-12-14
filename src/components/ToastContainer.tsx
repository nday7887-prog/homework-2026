import React from 'react';
import { ToastItem } from '../types/worksheet';

interface ToastContainerProps {
  toasts: ToastItem[];
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 right-4 left-4 sm:left-auto z-[70] flex flex-col gap-2 pointer-events-none no-print">
      {toasts.map((toast) => {
        const bgClass =
          toast.type === 'error'
            ? 'bg-rose-600'
            : toast.type === 'info'
            ? 'bg-indigo-600'
            : 'bg-emerald-600';

        return (
          <div
            key={toast.id}
            className={`${bgClass} text-white text-xs font-medium px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 pointer-events-auto transition-all duration-200`}
          >
            <span>{toast.message}</span>
          </div>
        );
      })}
    </div>
  );
};
