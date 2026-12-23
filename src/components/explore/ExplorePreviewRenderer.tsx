import React, { useEffect, useState } from 'react';
import { Minimize2, Plus, Search } from 'lucide-react';
import { useMixStore, EXPLORE_SYNC_CHANNEL } from '../../store/useMixStore';
import type { ExploreNotebookDraft } from '../../types/mixtape';
import {
  buildSchemaOnlyDraftDataset,
  detectCheckpointCallInCode,
  parseMarimoCells
} from '../../engine/explore';
import { InfoDrawer } from '../common/InfoDrawer';
import { SharingCodeBadge } from '../common/Badges';

interface ExplorePreviewPaneProps {
  draft: ExploreNotebookDraft;
  deferredCode: string;
  isStandaloneWindow?: boolean;
}

/**
 * Reusable Live Sandbox / Quarto Preview Renderer:
 * Shared across the inline resizable Split-Pane, the in-app Floating Pop-out Window,
 * and the standalone `?fullscreen=explore-preview` new browser window!
 */
export const ExplorePreviewPane: React.FC<ExplorePreviewPaneProps> = ({
  draft,
  deferredCode,
  isStandaloneWindow = false
}) => {
  const { schemas, bindExploreDatasetPreview, triggerExploreHumanCheckpoint } = useMixStore();
  const [sliderVal, setSliderVal] = useState(0.65);

  const activeSchema = schemas.find(
    (s) => s.schema_ref === draft.schema_ref && s.schema_version === draft.schema_version
  );
  const parsedCells = draft.kind === 'marimo' ? parseMarimoCells(deferredCode) : [];

  if (draft.kind === 'quarto') {
    return (
      <div className="mt-themed-card p-5 space-y-3 h-full overflow-y-auto text-xs">
        <div className="pb-2 border-b border-bordercol flex items-start justify-between gap-2">
          <div>
            <div className="text-[10px] font-mono uppercase text-primary font-bold">
              Live Quarto Preview ({draft.quarto_frontmatter?.format ?? 'html'})
            </div>
            <h2 className="font-display text-lg font-extrabold text-ink">
              {draft.quarto_frontmatter?.title || draft.title}
            </h2>
            <div className="text-[11px] text-muted">
              {draft.quarto_frontmatter?.author || draft.author} ·{' '}
              {draft.quarto_frontmatter?.date || draft.date_initiated}
            </div>
          </div>
          <SharingCodeBadge code={draft.sharing_code} />
        </div>

        <div className="space-y-3">
          {deferredCode.split(/\n(?=```|\$\$|##?\s)/).map((block, idx) => {
            const trimmed = block.trim();
            if (!trimmed) return null;
            if (trimmed.startsWith('```{mermaid}')) {
              const body = trimmed.replace(/^```\{mermaid\}\s*/, '').replace(/```$/, '').trim();
              return (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-primary/5 border border-primary/30 space-y-1"
                >
                  <div className="text-[10px] font-mono font-bold text-primary">
                    Mermaid Flowchart Block
                  </div>
                  <pre className="font-mono text-[11px] text-ink whitespace-pre-wrap">{body}</pre>
                </div>
              );
            }
            if (trimmed.startsWith('```')) {
              return (
                <pre
                  key={idx}
                  className="p-3 rounded-xl bg-slate-900 text-emerald-200 font-mono text-[11px] overflow-x-auto"
                >
                  {trimmed}
                </pre>
              );
            }
            if (trimmed.startsWith('$$')) {
              return (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-subtle/70 border border-bordercol text-center font-mono text-xs text-ink"
                >
                  {trimmed.replace(/^\$\$|\$\$$/g, '').trim()}
                </div>
              );
            }
            if (trimmed.startsWith('##')) {
              return (
                <h3 key={idx} className="font-display font-extrabold text-sm text-ink pt-1">
                  {trimmed.replace(/^#+\s*/, '')}
                </h3>
              );
            }
            return (
              <p key={idx} className="text-xs text-ink leading-relaxed whitespace-pre-line">
                {trimmed}
              </p>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 h-full overflow-y-auto text-xs">
      <div className="flex items-center justify-between">
        <span className="font-bold text-ink">
          {draft.execution_mode === 'wasm_sandbox'
            ? 'In-Browser Sandbox Preview'
            : 'Local Handoff Kit Preview'}
        </span>
        <div className="flex items-center gap-1.5">
          {isStandaloneWindow && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-bold">
              Live Synced
            </span>
          )}
          <InfoDrawer title="Sandbox Preview & Dual Execution" compact>
            <p>
              Previews interactive <code>anywidget</code> sliders, row-capped DataFrame samples, and reactive cells directly in your browser. Changes in your editor sync here automatically!
            </p>
          </InfoDrawer>
        </div>
      </div>

      {/* Interactive Slider Widget */}
      {parsedCells.some((c) => c.hasSlider) && (
        <div className="mt-themed-card p-3.5 space-y-2">
          <div className="flex items-center justify-between font-bold text-ink">
            <span>
              Interactive <code>anywidget</code> / Slider
            </span>
            <span className="font-mono text-primary">{sliderVal.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0.1}
            max={0.95}
            step={0.05}
            value={sliderVal}
            onChange={(e) => setSliderVal(Number(e.target.value))}
            className="w-full accent-primary"
          />
          <div className="text-[11px] text-muted">
            Simulated records above cutoff ({sliderVal.toFixed(2)}):{' '}
            <strong className="text-ink">
              {Math.max(1, Math.round((1 - sliderVal) * 24))} events
            </strong>
          </div>
        </div>
      )}

      {/* Bound Dataset Preview Table */}
      <div className="mt-themed-card p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-bold text-ink">
            Dataset Preview {draft.dataset_preview ? `(${draft.dataset_preview.name})` : '(Unbound)'}
          </span>
          {draft.dataset_preview?.truncated && (
            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono text-[10px] font-bold">
              First {draft.dataset_preview.loadedRowLimit} of {draft.dataset_preview.totalRows}
            </span>
          )}
        </div>

        {!draft.dataset_preview ? (
          <button
            type="button"
            onClick={() => bindExploreDatasetPreview(buildSchemaOnlyDraftDataset(activeSchema))}
            className="mt-spring-btn w-full py-2 rounded-xl border border-dashed border-primary/50 text-primary font-bold"
          >
            <Plus className="w-3.5 h-3.5 inline mr-1" />
            Generate 0-Cost Schema Draft Table
          </button>
        ) : (
          <div className="overflow-x-auto max-h-56">
            <table className="w-full text-left border-collapse font-mono text-[10px]">
              <thead>
                <tr className="border-b border-bordercol bg-subtle">
                  {draft.dataset_preview.columns.slice(0, 6).map((c) => (
                    <th key={c} className="p-1.5 font-bold text-ink">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-bordercol/50">
                {draft.dataset_preview.sampleRows.slice(0, 8).map((row, ri) => (
                  <tr key={ri}>
                    {draft.dataset_preview!.columns.slice(0, 6).map((c) => (
                      <td key={c} className="p-1.5 text-muted truncate max-w-[110px]">
                        {row[c]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reactive Cells Map */}
      <div className="space-y-1.5">
        {parsedCells.map((cell) => (
          <div
            key={cell.index}
            className="p-2.5 rounded-xl bg-subtle/50 border border-bordercol flex items-center justify-between gap-2"
          >
            <span className="font-mono font-bold text-ink">
              Cell {cell.index}: {cell.fnName}()
            </span>
            <div className="flex items-center gap-1">
              {cell.hasQaqc && (
                <span className="px-1.5 py-0.5 rounded bg-tertiary/15 text-tertiary text-[10px] font-bold">
                  QAQC
                </span>
              )}
              {cell.hasCheckpoint && (
                <button
                  type="button"
                  onClick={() => {
                    const cp = detectCheckpointCallInCode(cell.body);
                    if (cp) triggerExploreHumanCheckpoint(cp.stepName, cp.flaggedCount, cp.reason);
                  }}
                  className="px-1.5 py-0.5 rounded bg-amber-500/20 text-ink text-[10px] font-bold hover:bg-amber-500/30"
                >
                  Trigger Gate
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Standalone Browser Window View (`?fullscreen=explore-preview&draftId=...`):
 * Subscribes to `BroadcastChannel` so edits in the main Explore editor update this window in real time!
 */
export const StandaloneExplorePreviewWindow: React.FC = () => {
  const { exploreDrafts, activeExploreDraftId } = useMixStore();
  const baseDraft = exploreDrafts.find((d) => d.id === activeExploreDraftId) ?? exploreDrafts[0] ?? null;
  const [liveDraft, setLiveDraft] = useState<ExploreNotebookDraft | null>(baseDraft);

  useEffect(() => {
    if (baseDraft && !liveDraft) setLiveDraft(baseDraft);
  }, [baseDraft, liveDraft]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const ch = new BroadcastChannel(EXPLORE_SYNC_CHANNEL);
    ch.onmessage = (ev) => {
      if (ev.data?.type === 'draft_updated' && ev.data.draft) {
        const incoming = ev.data.draft as ExploreNotebookDraft;
        if (!activeExploreDraftId || incoming.id === activeExploreDraftId) {
          setLiveDraft(incoming);
        }
      }
    };
    return () => ch.close();
  }, [activeExploreDraftId]);

  if (!liveDraft) {
    return (
      <div className="h-screen flex items-center justify-center bg-canvas text-muted text-sm font-bold">
        No active Explore notebook found for preview.
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-canvas text-ink overflow-hidden">
      <div className="px-4 py-1.5 border-b border-bordercol bg-surface flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="./mixtape_logo.png"
            alt="MixTape"
            className="w-11 h-6 rounded-md object-cover scale-125 bg-slate-950 border border-slate-700/70 shrink-0"
          />
          <span className="inline-flex items-center gap-1.5 font-display font-extrabold text-ink shrink-0">
            <Search className="w-3.5 h-3.5 text-tertiary" />
            <span>Explore · Preview</span>
          </span>
          <span className="px-2 py-0.5 rounded bg-primary/15 text-primary font-mono font-extrabold text-[10px] uppercase shrink-0">
            {liveDraft.kind}
          </span>
          <span className="font-mono font-bold text-ink truncate">{liveDraft.name}</span>
        </div>
        <button
          type="button"
          onClick={() => window.close()}
          className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border border-bordercol bg-subtle text-xs font-bold text-ink hover:border-primary shrink-0"
        >
          <Minimize2 className="w-3.5 h-3.5 text-primary" />
          <span>Close Window</span>
        </button>
      </div>
      <div className="flex-1 p-5 overflow-y-auto">
        <ExplorePreviewPane
          draft={liveDraft}
          deferredCode={liveDraft.code_content}
          isStandaloneWindow
        />
      </div>
    </div>
  );
};
