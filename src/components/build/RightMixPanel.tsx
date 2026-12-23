import React, { useMemo, useRef } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Disc3,
  Download,
  ExternalLink,
  FolderOpen,
  Play,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Workflow,
  X
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import { computeTopologicalOrder } from '../../engine/layout';
import { triggerFileDownload } from '../../engine/exporters';
import { InfoDrawer } from '../common/InfoDrawer';
import { getCategoryIcon, StatusPill } from '../common/Badges';

export const RightMixPanel: React.FC = () => {
  const {
    config,
    catalog,
    workflows,
    myMix,
    recentMix,
    edgeValidations,
    pendingQaqcPrompt,
    dismissQaqcPrompt,
    acceptQaqcPrompt,
    rightCollapsed,
    setRightCollapsed,
    updateMixMetadata,
    loadWorkflowIntoMix,
    clearMyMix,
    removeNodeFromMix,
    saveCurrentMixToLibrary,
    importUniversalJsonOrYaml,
    openTab,
    setSelectedCanvasNodeId,
    setExportModalOpen,
    setAppMode,
    startDeployForWorkflow
  } = useMixStore();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const ordered = useMemo(() => computeTopologicalOrder(myMix), [myMix]);
  const compById = useMemo(() => new Map(catalog.map((c) => [c.id, c])), [catalog]);

  const invalidEdgeCount = useMemo(
    () => Object.values(edgeValidations).filter((v) => !v.valid).length,
    [edgeValidations]
  );

  const featuredSample =
    workflows.find((w) => w.id === config.defaults.featuredWorkflowId) ?? workflows[0];

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      importUniversalJsonOrYaml(String(reader.result ?? ''));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  if (rightCollapsed) {
    return (
      <aside
        data-tour="right-mix-panel"
        className="no-print w-12 shrink-0 border-l border-bordercol bg-surface flex flex-col items-center py-3 gap-3"
      >
        <button
          type="button"
          onClick={() => setRightCollapsed(false)}
          title="Expand My Mix Panel"
          className="p-2 rounded-xl hover:bg-subtle text-secondary"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="[writing-mode:vertical-rl] text-[10px] font-extrabold uppercase tracking-widest text-secondary">
          {config.branding.panels.mix.title} ({myMix.nodes.length})
        </span>
      </aside>
    );
  }

  return (
    <aside
      data-tour="right-mix-panel"
      className="no-print w-88 shrink-0 border-l border-bordercol border-t-[3px] border-t-secondary bg-surface flex flex-col h-full overflow-hidden"
    >
      {/* Header (beta-mixtape pattern) */}
      <div className="px-3.5 py-2.5 border-b border-bordercol bg-secondary/5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="h-2.5 w-2.5 rounded-full bg-secondary ring-4 ring-secondary/20 shrink-0" />
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink truncate">
            {config.branding.panels.mix.title}
          </h2>
          <span className="text-[11px] font-medium text-muted truncate">
            {config.branding.panels.mix.subtitle}
          </span>
          <InfoDrawer title="My Mix Workflow Sequencer" compact>
            <p>
              Inspect ordered steps and upstream port status (green = valid match, red = mismatch, amber = external dataset input). Click <strong>Open Full Mix</strong> to wire branches visually on the Studio Canvas.
            </p>
          </InfoDrawer>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              openTab({ id: 'tab-canvas', kind: 'canvas', title: 'Workflow Canvas', badge: 'Mix' })
            }
            className="mt-spring-btn inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-secondary/20 hover:bg-secondary/30 text-ink text-[11px] font-bold border border-secondary/40"
          >
            <Workflow className="w-3 h-3 text-secondary" />
            <span>Open Full Mix</span>
          </button>
          <button
            type="button"
            onClick={() => setRightCollapsed(true)}
            title="Collapse My Mix"
            className="p-1 rounded-lg hover:bg-subtle text-muted hover:text-ink"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Metadata & 4-Button Quick Toolbar */}
      <div className="p-3 border-b border-bordercol bg-subtle/35 space-y-2 text-xs">
        <input
          type="text"
          value={myMix.name}
          onChange={(e) => updateMixMetadata({ name: e.target.value })}
          aria-label="Workflow Mix Title"
          className="w-full px-2.5 py-1.5 rounded-xl border border-bordercol bg-canvas font-bold text-ink focus:outline-none focus:border-secondary"
        />

        <div className="flex items-center justify-between text-[11px] text-muted font-mono">
          <span>
            {myMix.schema_ref}@{myMix.schema_version}
          </span>
          <span>
            {myMix.nodes.length} steps • {myMix.edges.length} wires
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1 text-[11px]">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.yaml,.yml"
            onChange={handleFileImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="py-1 px-1.5 rounded-lg border border-bordercol bg-surface hover:border-secondary font-semibold flex items-center justify-center gap-1 text-ink"
            title="Import Mix JSON or YAML"
          >
            <Upload className="w-3 h-3" />
            <span>Import</span>
          </button>
          <button
            type="button"
            onClick={() =>
              triggerFileDownload(
                `${myMix.id}.json`,
                JSON.stringify(myMix, null, 2),
                'application/json'
              )
            }
            className="py-1 px-1.5 rounded-lg border border-bordercol bg-surface hover:border-secondary font-semibold flex items-center justify-center gap-1 text-ink"
            title="Download Mix JSON"
          >
            <Download className="w-3 h-3" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            disabled={myMix.nodes.length === 0}
            onClick={saveCurrentMixToLibrary}
            className="py-1 px-1.5 rounded-lg border border-bordercol bg-surface hover:border-secondary font-semibold flex items-center justify-center gap-1 text-ink disabled:opacity-40"
            title="Save to local Mix library"
          >
            <Save className="w-3 h-3" />
            <span>Save As</span>
          </button>
          <button
            type="button"
            onClick={clearMyMix}
            className="py-1 px-1.5 rounded-lg border border-bordercol bg-surface hover:border-rose-400 font-semibold flex items-center justify-center gap-1 text-ink hover:text-rose-600"
            title="Reset to empty Mix"
          >
            <RotateCcw className="w-3 h-3" />
            <span>New</span>
          </button>
        </div>

        {workflows.length > 0 && (
          <select
            value=""
            onChange={(e) => {
              const found = workflows.find((w) => w.id === e.target.value);
              if (found) loadWorkflowIntoMix(found);
            }}
            className="w-full px-2.5 py-1.5 rounded-xl border border-bordercol bg-canvas text-[11px] font-semibold text-muted focus:outline-none focus:border-secondary"
          >
            <option value="" disabled>
              Load a Community Mix Preset...
            </option>
            {workflows.map((wf) => (
              <option key={wf.id} value={wf.id}>
                {wf.name} ({wf.nodes.length} steps)
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Contextual QAQC Prompt */}
      {pendingQaqcPrompt && (
        <div className="mx-3 mt-2.5 p-2.5 rounded-xl bg-tertiary/10 border border-tertiary/40 space-y-1.5 text-[11px]">
          <div className="flex items-start justify-between gap-1.5">
            <span className="font-bold text-ink flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-tertiary shrink-0" />
              Add linked QAQC for {pendingQaqcPrompt.stepName}?
            </span>
            <button
              type="button"
              onClick={dismissQaqcPrompt}
              className="p-0.5 rounded hover:bg-subtle text-muted"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => acceptQaqcPrompt(pendingQaqcPrompt.qaqcIds)}
              className="flex-1 py-1 px-2 rounded-lg bg-tertiary text-white font-bold"
            >
              + Add QAQC Step
            </button>
            <button
              type="button"
              onClick={dismissQaqcPrompt}
              className="py-1 px-2 rounded-lg border border-bordercol bg-surface text-muted font-semibold"
            >
              Skip
            </button>
          </div>
        </div>
      )}

      {/* Ordered Sequencer Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
        {ordered.length === 0 ? (
          <div className="mt-themed-card border-dashed p-5 text-center space-y-3 mt-2">
            <div className="mx-auto w-10 h-10 rounded-full bg-secondary/15 text-secondary flex items-center justify-center">
              <Disc3 className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-xs text-ink">Your Mix is Empty</h3>
              <p className="text-[11px] text-muted">
                Add tracks from the left Catalog or load a recent or sample Mix below.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
              {recentMix && (
                <button
                  type="button"
                  onClick={() => loadWorkflowIntoMix(recentMix)}
                  className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-secondary text-slate-950 font-bold text-[11px]"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Load Recent
                </button>
              )}
              {featuredSample && (
                <button
                  type="button"
                  onClick={() => loadWorkflowIntoMix(featuredSample)}
                  className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-bordercol bg-surface hover:border-secondary font-bold text-[11px]"
                >
                  <Sparkles className="w-3.5 h-3.5 text-secondary" />
                  Try Sample
                </button>
              )}
            </div>
          </div>
        ) : (
          ordered.map(({ node }, idx) => {
            const comp = compById.get(node.component_id);
            if (!comp) return null;
            const incoming = myMix.edges.filter((e) => e.target === node.node_id);
            const outgoing = myMix.edges.filter((e) => e.source === node.node_id);

            return (
              <div
                key={node.node_id}
                className="mt-themed-card p-2.5 space-y-1.5 hover:border-secondary/60 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-secondary/20 text-ink font-mono text-[10px] font-extrabold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-ink truncate">
                        {node.label_override || comp.short_name}
                      </div>
                      <div className="text-[10px] text-muted flex items-center gap-1 truncate">
                        {getCategoryIcon(comp.category, 'w-3 h-3')}
                        <span className="truncate">{comp.category}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCanvasNodeId(node.node_id);
                        openTab({
                          id: `comp-${comp.id}`,
                          kind: 'component-detail',
                          title: comp.short_name,
                          badge: 'Lib',
                          componentId: comp.id
                        });
                      }}
                      title="Inspect component spec"
                      className="p-1 rounded hover:bg-subtle text-muted hover:text-primary"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeNodeFromMix(node.node_id)}
                      title="Remove step"
                      className="p-1 rounded hover:bg-rose-500/15 text-muted hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Upstream Port Badges & Status */}
                <div className="flex flex-wrap items-center justify-between gap-1 pt-1 border-t border-bordercol/60">
                  <div className="flex flex-wrap items-center gap-1">
                    {incoming.length === 0 ? (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-200 text-[10px] font-mono">
                        External Input ({comp.inputs.length})
                      </span>
                    ) : (
                      incoming.map((edge) => {
                        const v = edgeValidations[edge.id];
                        const srcNode = myMix.nodes.find((n) => n.node_id === edge.source);
                        const srcComp = srcNode ? compById.get(srcNode.component_id) : undefined;
                        const ok = v?.valid ?? true;
                        return (
                          <span
                            key={edge.id}
                            title={v?.reasons.join(' | ') || 'Compatible schema link'}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                              ok
                                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-800 dark:text-emerald-200'
                                : 'bg-rose-500/15 border-rose-400/50 text-rose-800 dark:text-rose-200'
                            }`}
                          >
                            {ok ? (
                              <CheckCircle2 className="w-2.5 h-2.5" />
                            ) : (
                              <AlertTriangle className="w-2.5 h-2.5" />
                            )}
                            <span className="truncate max-w-[115px]">
                              ← {srcComp?.short_name ?? 'Step'}
                            </span>
                          </span>
                        );
                      })
                    )}
                    {outgoing.length > 1 && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-800 dark:text-sky-200 text-[10px] font-mono">
                        Fan-out ×{outgoing.length}
                      </span>
                    )}
                  </div>
                  <StatusPill status={comp.status} />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Status & Action Footer */}
      <div className="p-3 border-t border-bordercol bg-subtle/45 space-y-2 text-xs">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-muted">I/O Schema Status:</span>
          {myMix.nodes.length === 0 ? (
            <span className="text-muted">Idle</span>
          ) : invalidEdgeCount > 0 ? (
            <span className="font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              {invalidEdgeCount} Mismatch{invalidEdgeCount > 1 ? 'es' : ''}
            </span>
          ) : (
            <span className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Ready
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() =>
              openTab({
                id: 'tab-audit',
                kind: 'audit-dryrun',
                title: 'Audit & Dry-Run',
                badge: 'Audit'
              })
            }
            className="mt-spring-btn py-1.5 px-2 rounded-xl border border-bordercol bg-surface hover:border-tertiary font-bold text-[11px] flex items-center justify-center gap-1"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-tertiary" />
            <span>Review</span>
          </button>
          <button
            type="button"
            disabled={myMix.nodes.length === 0}
            onClick={() => {
              startDeployForWorkflow(myMix);
              setAppMode('deploy');
            }}
            className="mt-spring-btn py-1.5 px-2 rounded-xl bg-tertiary text-white font-bold text-[11px] flex items-center justify-center gap-1 disabled:opacity-40"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Play</span>
          </button>
          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="mt-spring-btn py-1.5 px-2 rounded-xl bg-secondary text-slate-950 font-extrabold text-[11px] flex items-center justify-center gap-1"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
