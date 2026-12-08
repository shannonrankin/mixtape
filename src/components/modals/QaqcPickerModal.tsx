import React, { useMemo, useState } from 'react';
import { Check, Plus, Search, ShieldCheck, X } from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import { StatusPill } from '../common/StatusAndCategoryBadges';

export const QaqcPickerModal: React.FC = () => {
  const {
    qaqcPickerModalOpen,
    closeQaqcPickerModal,
    pendingQaqcPrompt,
    catalog,
    myMix,
    addComponentToMix,
  } = useMixStore();

  const [query, setQuery] = useState('');
  const [filterScope, setFilterScope] = useState<'recommended' | 'all'>(
    pendingQaqcPrompt?.recommendedQaqcIds.length ? 'recommended' : 'all'
  );

  const qaqcComponents = useMemo(() => {
    const allQaqc = catalog.filter((c) => c.category.toLowerCase().includes('qaqc'));
    const recSet = new Set(pendingQaqcPrompt?.recommendedQaqcIds ?? []);
    const scoped =
      filterScope === 'recommended' && recSet.size > 0
        ? allQaqc.filter((c) => recSet.has(c.id))
        : allQaqc;

    const q = query.trim().toLowerCase();
    if (!q) return scoped;
    return scoped.filter(
      (c) =>
        c.short_name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.keywords.some((k) => k.toLowerCase().includes(q))
    );
  }, [catalog, pendingQaqcPrompt, filterScope, query]);

  if (!qaqcPickerModalOpen) return null;

  const presentIds = new Set(myMix.nodes.map((n) => n.component_id));
  const recSet = new Set(pendingQaqcPrompt?.recommendedQaqcIds ?? []);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/15 text-teal-500">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Select QAQC Modules for My Mix
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pendingQaqcPrompt
                  ? `Recommended quality checks linked to "${pendingQaqcPrompt.sourceComponentName}"`
                  : 'Auto-wires matching upstream audio/metadata outputs into QAQC branches'}
              </p>
            </div>
          </div>
          <button
            onClick={closeQaqcPickerModal}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search QAQC modules (clipping, clock drift, reconcile...)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs"
            />
          </div>

          {recSet.size > 0 && (
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-950 p-1 border border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setFilterScope('recommended')}
                className={`rounded-lg px-2.5 py-1 font-semibold ${
                  filterScope === 'recommended'
                    ? 'bg-white dark:bg-slate-800 text-teal-600 dark:text-teal-300 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                Recommended ({recSet.size})
              </button>
              <button
                onClick={() => setFilterScope('all')}
                className={`rounded-lg px-2.5 py-1 font-semibold ${
                  filterScope === 'all'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                All QAQC
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {qaqcComponents.map((q) => {
            const alreadyInMix = presentIds.has(q.id);
            const isRec = recSet.has(q.id);
            return (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 flex items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {q.short_name}
                    </span>
                    <StatusPill status={q.status} />
                    {isRec && (
                      <span className="rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 px-1.5 py-0.5 text-[10px] font-semibold">
                        Recommended
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{q.description}</p>
                  <div className="text-[10px] font-mono text-slate-400">
                    Inputs: {q.inputs.map((i) => i.schema_path).join(', ')}
                  </div>
                </div>

                <button
                  onClick={() => addComponentToMix(q.id, { skipQaqcPrompt: true })}
                  className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold shrink-0 transition ${
                    alreadyInMix
                      ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'bg-teal-500 hover:bg-teal-600 text-slate-950'
                  }`}
                >
                  {alreadyInMix ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Added
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" /> Add &amp; Wire
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            onClick={closeQaqcPickerModal}
            className="rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold px-4 py-1.5 text-xs"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
