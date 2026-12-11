import React, { useState } from 'react';
import { Info, X } from 'lucide-react';

export const InfoDrawerTrigger: React.FC<{
  label?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ label, children, className = '' }) => {
  const [open, setOpen] = useState(false);

  return (
    <div className={`inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title={label || 'More information'}
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${
          open
            ? 'border-catalog-500/50 bg-catalog-500/15 text-catalog-700 dark:text-catalog-300'
            : 'border-slate-200 dark:border-slate-700/90 bg-slate-100/80 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 hover:text-catalog-600 dark:hover:text-catalog-300'
        }`}
      >
        <Info className="w-3.5 h-3.5 shrink-0" />
        {label && <span>{label}</span>}
      </button>

      {open && (
        <div className="mt-2.5 rounded-xl border border-slate-200 dark:border-slate-700/90 bg-slate-50/95 dark:bg-slate-900/95 p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-2 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 flex-1 leading-relaxed">{children}</div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Hide details"
              className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
