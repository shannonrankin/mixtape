import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CopyPlus,
  Download,
  ExternalLink,
  FileUp,
  GitBranch,
  Maximize2,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Unlink2,
} from 'lucide-react';
import { validateAllWorkflowEdges } from '../../engine/compatibility';
import { triggerBrowserDownload } from '../../engine/exporters';
import { topologicalSortNodes } from '../../engine/layout';
import { useMixStore } from '../../store/useMixStore';
import { WorkflowDefinition } from '../../types/mixtape';
import { getCategoryIcon } from '../common/StatusAndCategoryBadges';

export const RightMixPanel: React.FC = () => {
  const {
    config,
    myMix,
    recentMix,
    catalog,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    communityWorkflows,
    updateMixMetadata,
    loadWorkflowIntoMix,
    loadRecentMixIntoMix,
    forkCurrentMix,
    clearCurrentMix,
    openFullMixInStudio,
    openMixNodeTab,
    openReviewAuditTab,
    removeNodeFromMix,
    pendingQaqcPrompt,
    dismissQaqcPromptAndDefer,
    openQaqcPickerModal,
    setExportModalOpen,
    isDirty,
  } = useMixStore();

  const [forkOpen, setForkOpen] = useState(false);
  const [forkName, setForkName] = useState('');
  const [confirmClearModal, setConfirmClearModal] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const catalogMap = useMemo(() => new Map(catalog.map((c) => [c.id, c])), [catalog]);

  const activeSchema = useMemo(
    () =>
      schemas.find(
        (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
      ) ?? schemas[0],
    [schemas, activeSchemaRef, activeSchemaVersion]
  );

  const orderedNodes = useMemo(
    () => topologicalSortNodes(myMix.nodes, myMix.edges),
    [myMix.nodes, myMix.edges]
  );

  const validations = useMemo(
    () => validateAllWorkflowEdges(myMix, catalogMap, activeSchema),
    [myMix, catalogMap, activeSchema]
  );

  const validationByEdgeId = useMemo(
    () => new Map(validations.map((v) => [v.edgeId, v])),
    [validations]
  );

  const invalidCount = validations.filter((v) => !v.valid).length;

  const handleImportMixJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result));
        const wf = (raw.workflow ?? raw) as WorkflowDefinition;
        if (wf.id && Array.isArray(wf.nodes) && Array.isArray(wf.edges)) {
          loadWorkflowIntoMix(wf);
        } else {
          alert('Expected a valid Workflow JSON containing nodes[] and edges[].');
        }
      } catch {
        alert('Invalid JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <aside className="w-80 xl:w-96 shrink-0 border-l border-slate-200 dark:border-slate-800/90 bg-slate-50/70 dark:bg-slate-950 flex flex-col h-full">
      {/* Panel Header */}
      <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-mix-500 shadow-[0_0_8px_rgba(245,158,11,0.65)]" />
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              {config.branding.panels.mix.title}
            </h2>
            <p className="text-[11px] text-mix-600 dark:text-mix-400 font-medium">
              {config.branding.panels.mix.subtitle}
            </p>
          </div>
        </div>

        <button
          onClick={openFullMixInStudio}
          className="inline-flex items-center gap-1 rounded-lg bg-mix-500/15 hover:bg-mix-500 text-mix-700 dark:text-mix-300 hover:text-slate-950 border border-mix-500/35 px-2.5 py-1 text-[11px] font-semibold transition"
        >
          <Maximize2 className="w-3 h-3" />
          Open Full Mix in Studio
        </button>
      </div>

      {/* Workflow Metadata & Management Controls */}
      <div className="p-3 border-b border-slate-200/80 dark:border-slate-800/80 space-y-2.5 bg-white/60 dark:bg-slate-900/40 text-xs">
        <div className="space-y-1">
          <input
            aria-label="Workflow Name"
            value={myMix.name}
            onChange={(e) => updateMixMetadata({ name: e.target.value })}
            className="w-full rounded-lg border border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-mix-500 bg-transparent px-1.5 py-0.5 font-bold text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
          />
          <div className="flex items-center justify-between px-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-mono">
              {activeSchemaRef}@v{activeSchemaVersion}
            </span>
            <span>
              {myMix.nodes.length} steps • {myMix.edges.length} wires
            </span>
          </div>
        </div>

        {/* Quick Action Toolbar */}
        <div className="grid grid-cols-4 gap-1.5">
          <button
            onClick={() => importRef.current?.click()}
            title="Import Workflow JSON"
            className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300"
          >
            <FileUp className="w-3 h-3" />
            Import
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportMixJson}
            className="hidden"
          />

          <button
            onClick={() =>
              triggerBrowserDownload(
                `${myMix.id}.json`,
                JSON.stringify(myMix, null, 2),
                'application/json'
              )
            }
            title="Download Workflow JSON"
            className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300"
          >
            <Download className="w-3 h-3" />
            JSON
          </button>

          <button
            onClick={() => {
              setForkName(`${myMix.name} (Fork)`);
              setForkOpen((v) => !v);
            }}
            title="Save As to fork this workflow"
            className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300"
          >
            <CopyPlus className="w-3 h-3" />
            Save As
          </button>

          <button
            onClick={() => {
              if (isDirty && config.features.promptExitReviewOnUnsavedChanges) {
                setConfirmClearModal(true);
              } else {
                clearCurrentMix();
              }
            }}
            title="Start a blank Mix"
            className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-rose-500/10 hover:text-rose-500 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400"
          >
            <Trash2 className="w-3 h-3" />
            New
          </button>
        </div>

        {/* Load Community Preset Selector */}
        <select
          aria-label="Load Community Mix Preset"
          value=""
          onChange={(e) => {
            const wf = communityWorkflows.find((w) => w.id === e.target.value);
            if (wf) loadWorkflowIntoMix(wf);
          }}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-700 dark:text-slate-300"
        >
          <option value="">Load a Community Mix Preset...</option>
          {communityWorkflows.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} ({w.nodes.length} steps)
            </option>
          ))}
        </select>

        {/* Save As (Fork) Inline Drawer */}
        {forkOpen && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              forkCurrentMix(forkName);
              setForkOpen(false);
            }}
            className="flex gap-1.5 pt-1"
          >
            <input
              autoFocus
              value={forkName}
              onChange={(e) => setForkName(e.target.value)}
              placeholder="New forked workflow title..."
              className="flex-1 rounded-lg border border-mix-500 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
            />
            <button
              type="submit"
              className="rounded-lg bg-mix-500 text-slate-950 font-semibold px-2.5 py-1 text-xs"
            >
              Fork
            </button>
          </form>
        )}

        {/* Gentle Review / Share Prompt before discarding unsaved Mix */}
        {confirmClearModal && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 space-y-2 text-[11px]">
            <div className="font-semibold text-amber-700 dark:text-amber-300">
              Unsaved changes in `{myMix.name}` — review or export before resetting?
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  setConfirmClearModal(false);
                  openReviewAuditTab();
                }}
                className="rounded bg-mix-500 text-slate-950 font-semibold px-2 py-1"
              >
                Review / Export First
              </button>
              <button
                onClick={() => {
                  setConfirmClearModal(false);
                  clearCurrentMix();
                }}
                className="rounded border border-rose-500/40 text-rose-600 dark:text-rose-300 px-2 py-1"
              >
                Reset Anyway
              </button>
              <button
                onClick={() => setConfirmClearModal(false)}
                className="text-slate-500 px-1.5 py-1"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* CONTEXTUAL NON-INTRUSIVE QAQC PROMPT */}
      {pendingQaqcPrompt && (
        <div className="mx-3 mt-3 rounded-xl border border-teal-500/40 bg-teal-500/10 p-3 space-y-2 text-xs shadow-sm">
          <div className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Recommended QAQC for `{pendingQaqcPrompt.sourceComponentName}`
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Add recommended QAQC now, or defer to final review?
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 pl-6">
            <button
              onClick={openQaqcPickerModal}
              className="rounded-lg bg-teal-500 hover:bg-teal-600 text-slate-950 font-semibold px-2.5 py-1 text-[11px] transition"
            >
              Add now ({pendingQaqcPrompt.recommendedQaqcIds.length})
            </button>
            <button
              onClick={dismissQaqcPromptAndDefer}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800"
            >
              Defer to final review
            </button>
          </div>
        </div>
      )}

      {/* LIVE WORKFLOW SEQUENCER & SCHEMA I/O COMPATIBILITY MONITOR */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {orderedNodes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 flex flex-col items-center justify-center text-center p-5 space-y-3 my-2">
            <GitBranch className="w-6 h-6 text-slate-400" />
            <div className="space-y-1">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Your Mix is Empty
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Add tracks from the left Catalog to start building.
              </p>
            </div>

            {recentMix && recentMix.nodes.length > 0 ? (
              <button
                type="button"
                onClick={loadRecentMixIntoMix}
                className="inline-flex items-center gap-1.5 rounded-xl border border-mix-500/40 bg-mix-500/15 hover:bg-mix-500 text-mix-700 dark:text-mix-300 hover:text-slate-950 px-3 py-1.5 text-[11px] font-semibold transition"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[200px]">
                  Load Recent: {recentMix.name}
                </span>
              </button>
            ) : communityWorkflows[0] ? (
              <button
                type="button"
                onClick={() => {
                  loadWorkflowIntoMix(communityWorkflows[0]);
                  openFullMixInStudio();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-mix-500/50 px-3 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 transition"
              >
                <RotateCcw className="w-3 h-3 text-mix-500 shrink-0" />
                <span className="truncate max-w-[200px]">
                  Try Sample: {communityWorkflows[0].name}
                </span>
              </button>
            ) : null}
          </div>
        ) : (
          orderedNodes.map((node, idx) => {
            const comp = catalogMap.get(node.component_id);
            if (!comp) return null;

            const incomingEdges = myMix.edges.filter((e) => e.target === node.node_id);
            const outgoingEdges = myMix.edges.filter((e) => e.source === node.node_id);
            const isOrphan =
              orderedNodes.length > 1 &&
              incomingEdges.length === 0 &&
              outgoingEdges.length === 0;

            return (
              <div
                key={node.node_id}
                onClick={() => openMixNodeTab(node.node_id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') openMixNodeTab(node.node_id);
                }}
                className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 hover:border-mix-500/60 p-3 space-y-2 shadow-sm transition cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-5 w-5 rounded-md bg-mix-500/15 text-mix-600 dark:text-mix-400 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="text-slate-400 shrink-0">
                      {getCategoryIcon(comp.category, 'w-3.5 h-3.5')}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-mix-600 dark:group-hover:text-mix-400">
                        {comp.short_name}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">{comp.category}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <ExternalLink className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100 transition" />
                    <button
                      type="button"
                      aria-label={`Remove ${comp.short_name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        removeNodeFromMix(node.node_id);
                      }}
                      className="p-1 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Live Connection Status Indicators (Green Valid vs Red Mismatch with Hover Tooltip) */}
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {isOrphan && (
                    <span
                      title="Disconnected orphan step: wire inputs or outputs in Studio Canvas"
                      className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300"
                    >
                      <Unlink2 className="w-2.5 h-2.5" />
                      Unwired Orphan
                    </span>
                  )}

                  {incomingEdges.map((edge) => {
                    const v = validationByEdgeId.get(edge.id);
                    const upstreamNode = myMix.nodes.find((n) => n.node_id === edge.source);
                    const upstreamComp = upstreamNode
                      ? catalogMap.get(upstreamNode.component_id)
                      : undefined;
                    const valid = v?.valid ?? true;

                    return (
                      <span
                        key={edge.id}
                        title={
                          valid
                            ? `Valid input from ${upstreamComp?.short_name}: ${v?.summary}`
                            : `MISMATCH from ${upstreamComp?.short_name}: ${v?.summary}`
                        }
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-mono ${
                          valid
                            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-500/15 border-rose-500/45 text-rose-700 dark:text-rose-300 font-semibold'
                        }`}
                      >
                        {valid ? (
                          <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                        )}
                        <span className="truncate max-w-[180px]">
                          ← {upstreamComp?.short_name ?? 'Step'}:{edge.targetHandle.replace(/^in:/, '')}
                        </span>
                      </span>
                    );
                  })}

                  {outgoingEdges.length > 1 && (
                    <span
                      title={`One-to-many fan-out feeding ${outgoingEdges.length} parallel branches`}
                      className="inline-flex items-center gap-1 rounded-md bg-teal-500/10 border border-teal-500/25 px-1.5 py-0.5 text-[10px] font-mono text-teal-700 dark:text-teal-300"
                    >
                      Fan-out ×{outgoingEdges.length}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Summary Footer */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800/90 bg-white/80 dark:bg-slate-900/80 space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-500 dark:text-slate-400">I/O Schema Status:</span>
          {invalidCount === 0 ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              All {validations.length} Connections Green
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-3.5 h-3.5" />
              {invalidCount} Red Mismatch{invalidCount > 1 ? 'es' : ''}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={openReviewAuditTab}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 transition"
          >
            Review Mix
          </button>
          <button
            onClick={() => setExportModalOpen(true)}
            className="rounded-xl bg-mix-500 hover:bg-mix-600 text-slate-950 py-2 text-xs font-bold shadow-sm transition"
          >
            Export Bundle
          </button>
        </div>
      </div>
    </aside>
  );
};
