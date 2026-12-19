import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  FileCode2,
  Play,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import { computeTopologicalOrder } from '../../engine/layout';
import { InfoDrawer } from '../common/InfoDrawer';
import { SharingCodeBadge } from '../common/Badges';

export const RightMixPanel: React.FC = () => {
  const {
    config,
    myMix,
    recentMix,
    workflows,
    catalog,
    edgeValidations,
    pendingQaqcPrompt,
    acceptQaqcPrompt,
    dismissQaqcPrompt,
    rightCollapsed,
    setRightCollapsed,
    loadWorkflowIntoMix,
    clearMyMix,
    saveCurrentMixToLibrary,
    openTab,
    setSelectedCanvasNodeId,
    setAppMode,
    startDeployForWorkflow
  } = useMixStore();

  if (rightCollapsed) {
    return (
      <aside className="no-print w-12 shrink-0 border-l border-bordercol bg-surface flex flex-col items-center py-3 gap-4">
        <button
          type="button"
          onClick={() => setRightCollapsed(false)}
          className="p-1.5 rounded-lg hover:bg-subtle text-secondary"
          title="Expand My Mix Sequencer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-[11px] font-bold tracking-widest uppercase text-ink [writing-mode:vertical-rl] rotate-180">
          {config.branding.panels.mix.title} ({myMix.nodes.length})
        </span>
      </aside>
    );
  }

  const featuredDemo =
    workflows.find((w) => w.id === config.defaults.featuredWorkflowId) ?? workflows[0];
  const orderedStages = computeTopologicalOrder(myMix);
  const redEdgeCount = Object.values(edgeValidations).filter((v) => !v.valid).length;

  return (
    <aside
      data-tour="right-mix-panel"
      className="no-print w-80 xl:w-88 shrink-0 border-l border-bordercol bg-surface flex flex-col h-[calc(100vh-57px)] overflow-hidden"
    >
      {/* Header */}
      <div className="p-3.5 border-b border-bordercol bg-subtle/40 flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <h2 className="font-bold text-sm text-ink">{config.branding.panels.mix.title}</h2>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-secondary/25 text-ink">
              {myMix.nodes.length} steps
            </span>
            <InfoDrawer title="Topological Workflow Sequencer" compact>
              <p>
                Automatically sequences linear, fan-out, and parallel branches. Schema mismatches appear in <strong>Red</strong> without blocking you from saving, exporting, or testing.
              </p>
            </InfoDrawer>
          </div>
          <p className="text-[11px] text-muted truncate max-w-[200px]">
            {myMix.nodes.length > 0 ? myMix.name : config.branding.panels.mix.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRightCollapsed(true)}
          className="p-1.5 rounded-lg hover:bg-subtle text-muted"
          title="Collapse My Mix"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Contextual QAQC Prompt */}
      {pendingQaqcPrompt && (
        <div className="m-3 p-3 rounded-xl bg-teal-50 border border-teal-300 text-xs space-y-2 shadow-sm">
          <div className="font-bold text-teal-950 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
            <span>Recommended QAQC Available</span>
          </div>
          <p className="text-[11px] text-teal-900">
            <strong>{pendingQaqcPrompt.stepName}</strong> links to{' '}
            <code>{pendingQaqcPrompt.qaqcIds.join(', ')}</code>. Add to your Mix now or defer to final audit?
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => acceptQaqcPrompt(pendingQaqcPrompt.qaqcIds)}
              className="mt-spring-btn px-2.5 py-1 rounded-lg bg-teal-700 text-white font-bold text-[11px]"
            >
              + Add QAQC Now
            </button>
            <button
              type="button"
              onClick={dismissQaqcPrompt}
              className="px-2.5 py-1 rounded-lg border border-teal-300 text-teal-900 text-[11px] font-semibold"
            >
              Defer
            </button>
          </div>
        </div>
      )}

      {/* Main Sequencer Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {myMix.nodes.length === 0 ? (
          <div className="mt-themed-card mt-card-grain p-5 text-center space-y-3.5 my-3">
            {/* Tactile Blank Cassette Illustration */}
            <div className="w-20 h-14 rounded-xl bg-gradient-to-br from-primary/15 via-subtle to-secondary/20 border border-bordercol mx-auto flex items-center justify-center shadow-inner">
              <svg viewBox="0 0 64 40" className="w-14 h-9 text-primary" fill="none">
                <rect x="3" y="4" width="58" height="32" rx="5" stroke="currentColor" strokeWidth="2.2" />
                <rect x="11" y="12" width="42" height="12" rx="6" fill="currentColor" fillOpacity="0.12" />
                <circle cx="20" cy="18" r="4" stroke="currentColor" strokeWidth="2" />
                <circle cx="44" cy="18" r="4" stroke="currentColor" strokeWidth="2" />
              </svg>
            </div>
            <div>
              <h3 className="font-display font-extrabold text-sm text-ink">Your Mix is Empty</h3>
              <p className="text-xs text-muted mt-1 leading-relaxed">
                Start calm: pick tracks from the Catalog on the left, or load a ready-to-run workflow in 1 click.
              </p>
            </div>

            {recentMix && (
              <button
                type="button"
                onClick={() => loadWorkflowIntoMix(recentMix)}
                className="mt-spring-btn w-full py-2 px-3 rounded-xl bg-primary text-white text-xs font-extrabold shadow-sm"
              >
                Load Recent: {recentMix.name}
              </button>
            )}

            {featuredDemo && (
              <button
                type="button"
                onClick={() => loadWorkflowIntoMix(featuredDemo)}
                className="mt-spring-btn w-full py-2 px-3 rounded-xl bg-secondary text-slate-950 text-xs font-extrabold shadow-sm flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Try Demo: {featuredDemo.name}</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Port Wire Health Summary */}
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-subtle text-[11px]">
              <span className="font-semibold text-muted">
                Schema: <code>{myMix.schema_ref}@{myMix.schema_version}</code>
              </span>
              {redEdgeCount === 0 ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {myMix.edges.length} Green
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {redEdgeCount} Check
                </span>
              )}
            </div>

            {orderedStages.map(({ stageIndex, node }, idx) => {
              const comp = catalog.find((c) => c.id === node.component_id);
              const incomingEdges = myMix.edges.filter((e) => e.target === node.node_id);
              const hasMismatch = incomingEdges.some((e) => edgeValidations[e.id] && !edgeValidations[e.id].valid);
              const isDb = node.intermediary_storage?.mode === 'official_database';
              const dbIncomplete =
                isDb &&
                (!node.intermediary_storage?.standardized_name.trim() ||
                  !node.intermediary_storage?.standardized_units.trim() ||
                  !node.intermediary_storage?.standardized_definition.trim());

              return (
                <div
                  key={node.node_id}
                  onClick={() => {
                    openTab({
                      id: 'tab-canvas',
                      kind: 'canvas',
                      title: 'Workflow Canvas',
                      badge: 'Mix'
                    });
                    setSelectedCanvasNodeId(node.node_id);
                  }}
                  className="mt-themed-card p-2.5 cursor-pointer hover:border-primary space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                      #{idx + 1} · Stage {stageIndex + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      {node.submix_name && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-tertiary/15 text-tertiary font-semibold">
                          Sub-Mix
                        </span>
                      )}
                      {hasMismatch ? (
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500" title="Port schema mismatch" />
                      ) : (
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" title="Ports compatible" />
                      )}
                    </div>
                  </div>

                  <div className="font-bold text-xs text-ink flex items-center gap-1">
                    {comp?.is_qaqc && <ShieldCheck className="w-3.5 h-3.5 text-tertiary shrink-0" />}
                    <span className="truncate">
                      {node.label_override || comp?.short_name || node.component_id}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-muted">
                    <span className="inline-flex items-center gap-1">
                      {isDb ? (
                        <Database className="w-3 h-3 text-primary" />
                      ) : (
                        <FileCode2 className="w-3 h-3 text-muted" />
                      )}
                      {isDb ? 'Official DB' : 'Temp File'}
                      {dbIncomplete && (
                        <span className="text-amber-700 font-bold">(Needs Units/Def)</span>
                      )}
                    </span>
                    {comp?.default_sharing_code && (
                      <SharingCodeBadge code={comp.default_sharing_code} />
                    )}
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>

      {/* Footer Actions */}
      {myMix.nodes.length > 0 && (
        <div className="p-3 border-t border-bordercol bg-subtle/40 space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                openTab({
                  id: 'tab-audit',
                  kind: 'audit-dryrun',
                  title: 'Audit & Dry-Run',
                  badge: 'Audit'
                });
              }}
              className="mt-spring-btn py-1.5 px-2 rounded-lg border border-bordercol bg-surface hover:border-primary text-xs font-bold text-ink flex items-center justify-center gap-1"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-tertiary" />
              Dry-Run / Audit
            </button>
            <button
              type="button"
              onClick={saveCurrentMixToLibrary}
              className="mt-spring-btn py-1.5 px-2 rounded-lg border border-bordercol bg-surface hover:border-primary text-xs font-bold text-ink flex items-center justify-center gap-1"
            >
              <Save className="w-3.5 h-3.5 text-primary" />
              Save Mix
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                startDeployForWorkflow(myMix);
                setAppMode('deploy');
              }}
              className="mt-spring-btn flex-1 py-2 px-3 rounded-xl bg-primary text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Play className="w-3.5 h-3.5" />
              Deploy in Play Mode
            </button>
            <button
              type="button"
              onClick={clearMyMix}
              className="p-2 rounded-xl border border-bordercol bg-surface hover:border-rose-400 text-rose-600"
              title="Clear My Mix"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
