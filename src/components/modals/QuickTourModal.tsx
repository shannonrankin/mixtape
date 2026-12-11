import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Blocks, CheckSquare, GitBranch, Layers, X } from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';

const TOUR_STEPS = [
  {
    title: '1. Left Panel — Catalog (The Track Library)',
    icon: <Blocks className="w-5 h-5 text-catalog-500" />,
    body: 'Browse reusable scientific components by stage, explore shared Community Mixes, request Wishlist tools, or customize categories locally.',
  },
  {
    title: '2. Center Panel — Canvas (The Studio)',
    icon: <GitBranch className="w-5 h-5 text-mix-500" />,
    body: 'Compare component specs in Cerulean tabs alongside your interactive Draw.io-style workflow graph and Schema Mapper in Warm Amber/Teal tabs.',
  },
  {
    title: '3. Right Panel — My Mix (Workflow)',
    icon: <Layers className="w-5 h-5 text-teal-500" />,
    body: 'Monitor step order and real-time Green/Red schema port compatibility. Add recommended QAQC checks immediately or defer them to review.',
  },
  {
    title: '4. Audit, Dry-Run & Export Anywhere',
    icon: <CheckSquare className="w-5 h-5 text-emerald-500" />,
    body: 'Verify inputs against a sample manifest or read-only cloud metadata, then export JSON, Markdown, reactive Python Marimo notebooks, or PDF reports.',
  },
];

export const QuickTourModal: React.FC = () => {
  const { quickTourOpen, setQuickTourOpen, selectCategoryAndBrowse } = useMixStore();
  const [step, setStep] = useState(0);

  if (!quickTourOpen) return null;

  const current = TOUR_STEPS[step];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-catalog-500/15 text-catalog-600 dark:text-catalog-300 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
            Quick Tour ({step + 1} / {TOUR_STEPS.length})
          </span>
          <button
            onClick={() => {
              setQuickTourOpen(false);
              setStep(0);
            }}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800">{current.icon}</div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {current.title}
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {current.body}
          </p>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium disabled:opacity-35"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>

          {step < TOUR_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="inline-flex items-center gap-1 rounded-xl bg-catalog-500 hover:bg-catalog-600 text-white font-semibold px-4 py-1.5 text-xs"
            >
              Next
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setQuickTourOpen(false);
                setStep(0);
                selectCategoryAndBrowse('ALL');
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-mix-500 hover:bg-mix-600 text-slate-950 font-bold px-4 py-1.5 text-xs"
            >
              Start Exploring Tracks
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
