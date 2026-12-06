import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastItem {
  id: number;
  kind: 'success' | 'info' | 'error';
  message: string;
}

interface ToastNoticeProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

export const ToastNotice: React.FC<ToastNoticeProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-11 z-50 flex max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.kind === 'success'
            ? CheckCircle2
            : toast.kind === 'error'
              ? AlertCircle
              : Info;
        const accentClass =
          toast.kind === 'success'
            ? 'border-emerald-200/90 bg-white/95 text-[#1A1918] dark:border-emerald-800/50 dark:bg-[#1B1E26]/95 dark:text-[#F6F4EF]'
            : toast.kind === 'error'
              ? 'border-red-200/90 bg-red-50/95 text-red-900 dark:border-red-900/60 dark:bg-red-950/90 dark:text-red-200'
              : 'border-[#DDD9CE] bg-white/95 text-[#1A1918] dark:border-[#2C303C] dark:bg-[#1B1E26]/95 dark:text-[#F6F4EF]';
        const iconColor =
          toast.kind === 'success'
            ? 'text-emerald-600 dark:text-emerald-400'
            : toast.kind === 'error'
              ? 'text-red-600 dark:text-red-400'
              : 'text-[#1D4ED8] dark:text-[#60A5FA]';

        return (
          <div
            key={toast.id}
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className={`animate-notis-toast pointer-events-auto flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium shadow-lg backdrop-blur-md ${accentClass}`}
          >
            <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} />
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Bildirimi kapat"
              className="shrink-0 rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
