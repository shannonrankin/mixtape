import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns,
  Compass,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileCode,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GitFork,
  History,
  Kanban,
  Lightbulb,
  Maximize2,
  PanelRightOpen,
  PauseCircle,
  Play,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  X
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import type {
  ExploreArtifactKind,
  ExploreNotebookDraft,
  ExploreStarterTemplate
} from '../../types/mixtape';
import {
  buildExploreRunKitFiles,
  buildSchemaOnlyDraftDataset,
  detectCheckpointCallInCode,
  parseDatasetWithRowGuardrail,
  parseMarimoCells
} from '../../engine/explore';
import { InfoDrawer } from '../common/InfoDrawer';
import { SharingCodeBadge } from '../common/Badges';
import { ExploreRightAssistant } from './ExploreRightAssistant';
import { ExplorePreviewPane } from './ExplorePreviewRenderer';
import {
  ForkExploreModal,
  NewExploreNotebookModal,
  PublishTrackPreflightModal
} from './ExploreModals';

const EXPLORE_TIPS = [
  'Switch between Source, resizable Split, or Preview — or pop Sandbox out into a live window.',
  'Add `# @mixtape_input:` and `# @mixtape_output:` tags for automatic Track port extraction.',
  'Use Row Cap (100 rows) or Schema Draft to protect browser RAM and cloud archive budgets.',
  'Click "Snapshot" before major edits to revert in 1 click without Git commands.',
  'Forking any starter notebook strips old run receipts for clean provenance.'
];

function parseRepoSlug(raw?: string): { owner: string; repo: string } | null {
  if (!raw) return null;
  const clean = raw.trim().replace(/\/+$/, '');
  const m = clean.match(/^(?:https?:\/\/github\.com\/)?([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  return m ? { owner: m[1], repo: m[2].replace(/\.git$/i, '') } : null;
}

export const ExploreModeView: React.FC<{ hideSidebars?: boolean }> = ({ hideSidebars = false }) => {
  const {
    config,
    workingEnvironment,
    cloudBridgeHealth,
    setUserSpecsWizardOpen,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    defaultGithubRepo,
    exploreTemplates,
    exploreDrafts,
    exploreOpenTabIds,
    activeExploreTabId,
    openExploreDraftTab,
    closeExploreTab,
    setActiveExploreTab,
    updateActiveExploreDraft,
    deleteExploreDraft,
    saveExploreSnapshot,
    restoreExploreSnapshot,
    bindExploreDatasetPreview,
    triggerExploreHumanCheckpoint,
    resolveExploreHumanCheckpoint,
    recordExploreDownload,
    launchTour,
    openCenterFullScreenInNewPage,
    openExploreSandboxPreviewWindow,
    setAppMode
  } = useMixStore();

  const [leftSearch, setLeftSearch] = useState('');
  const [schemaSearch, setSchemaSearch] = useState('');
  const [rowLimitInput, setRowLimitInput] = useState<number>(100);
  const [pendingLargeFile, setPendingLargeFile] = useState<{
    name: string;
    sizeBytes: number;
    rawText: string;
  } | null>(null);

  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newModalKind, setNewModalKind] = useState<ExploreArtifactKind>('marimo');
  const [forkSource, setForkSource] = useState<ExploreStarterTemplate | ExploreNotebookDraft | null>(
    null
  );
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [showOtherDrawer, setShowOtherDrawer] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);
  const [tipPaused, setTipPaused] = useState(false);

  // Editor Layout & Resizable Split Width + Floating Pop-out Preview
  const [editorLayout, setEditorLayout] = useState<'source' | 'split' | 'preview'>('split');
  const [sourceWidthPct, setSourceWidthPct] = useState<number>(56);
  const [floatingPopoutOpen, setFloatingPopoutOpen] = useState<boolean>(false);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const isDraggingSplit = useRef<boolean>(false);

  const [checkpointNote, setCheckpointNote] = useState('Reviewed marginal outliers; approved.');
  const [leftRailCollapsed, setLeftRailCollapsed] = useState(false);
  const [snapshotSavedToast, setSnapshotSavedToast] = useState(false);
  const draftImportRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (tipPaused) return undefined;
    const id = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % EXPLORE_TIPS.length);
    }, 8500);
    return () => window.clearInterval(id);
  }, [tipPaused]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!isDraggingSplit.current || !splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSourceWidthPct(Math.max(25, Math.min(75, Math.round(pct))));
    };
    const onUp = () => {
      isDraggingSplit.current = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const activeDraft = useMemo(
    () =>
      activeExploreTabId === 'explore-home'
        ? null
        : exploreDrafts.find((d) => d.id === activeExploreTabId) ?? null,
    [exploreDrafts, activeExploreTabId]
  );

  const activeSchema = useMemo(
    () =>
      schemas.find(
        (s) =>
          s.schema_ref === (activeDraft?.schema_ref ?? activeSchemaRef) &&
          s.schema_version === (activeDraft?.schema_version ?? activeSchemaVersion)
      ),
    [schemas, activeDraft, activeSchemaRef, activeSchemaVersion]
  );

  const qLeft = leftSearch.trim().toLowerCase();
  const filteredTemplates = exploreTemplates.filter(
    (t) => !qLeft || `${t.title} ${t.name} ${t.tags.join(' ')}`.toLowerCase().includes(qLeft)
  );
  const filteredDrafts = exploreDrafts.filter(
    (d) => !qLeft || `${d.name} ${d.description}`.toLowerCase().includes(qLeft)
  );

  const qSchema = schemaSearch.trim().toLowerCase();
  const filteredSchemaFields = (activeSchema?.fields ?? []).filter(
    (f) => !qSchema || `${f.path} ${f.description} ${f.data_type}`.toLowerCase().includes(qSchema)
  );

  const deferredCode = useDeferredValue(activeDraft?.code_content ?? '');

  const parsedCells = useMemo(
    () => (activeDraft?.kind === 'marimo' ? parseMarimoCells(deferredCode) : []),
    [activeDraft?.kind, deferredCode]
  );

  const handleOpenNew = (kind: ExploreArtifactKind) => {
    setNewModalKind(kind);
    setNewModalOpen(true);
  };

  const handleAppendSnippet = (snippet: string) => {
    if (!activeDraft) return;
    updateActiveExploreDraft({
      code_content: `${activeDraft.code_content.trimEnd()}\n\n${snippet.trim()}\n`
    });
  };

  const handleDatasetFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const sliceBlob = file.slice(0, 2 * 1024 * 1024);
    const rawText = await sliceBlob.text();
    const lineEstimate = rawText.split(/\r?\n/).length;

    if (file.size > 40 * 1024 || lineEstimate > rowLimitInput) {
      setPendingLargeFile({ name: file.name, sizeBytes: file.size, rawText });
    } else {
      const preview = parseDatasetWithRowGuardrail(rawText, file.name, file.size, rowLimitInput);
      bindExploreDatasetPreview(preview);
    }
  };

  const handleImportDraftFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const isQmd = file.name.toLowerCase().endsWith('.qmd');
    const baseSlug = file.name.replace(/\.[^.]+$/, '');
    setForkSource({
      id: `imported-${Date.now().toString(36)}`,
      name: `${baseSlug}-${new Date().toISOString().slice(0, 10)}`,
      title: file.name,
      author: 'Local Researcher',
      date_initiated: new Date().toISOString().slice(0, 10),
      description: `Imported from local file ${file.name}`,
      kind: isQmd ? 'quarto' : 'marimo',
      execution_mode: isQmd ? 'handoff_kit' : 'wasm_sandbox',
      schema_ref: activeSchemaRef,
      schema_version: activeSchemaVersion,
      sharing_code: 'ORG_INTERNAL',
      tags: ['imported'],
      code_content: text
    });
  };

  const isSandboxLocked = config.templateSandboxMode && workingEnvironment === 'sandbox';

  const checkpointGithubPingUrl = useMemo(() => {
    if (!activeDraft?.checkpoint_state || isSandboxLocked) return null;
    const slug = parseRepoSlug(activeDraft.target_github_repo || defaultGithubRepo);
    if (!slug || slug.owner === 'YOUR_GITHUB_ORG_OR_USER') return null;
    const cp = activeDraft.checkpoint_state;
    const title = `[Explore Review Checkpoint] ${cp.stepName} (${cp.flaggedCount} flagged)`;
    const body = `## Human-in-the-Loop Outlier / QAQC Checkpoint\n- **Notebook:** \`${activeDraft.name}\`\n- **Author:** ${activeDraft.author}\n- **Sharing Scope:** \`${activeDraft.sharing_code}\`\n- **Flagged Count:** ${cp.flaggedCount}\n- **Reason:** ${cp.reason}\n- **Paused At:** ${cp.pausedAt}\n`;
    return `https://github.com/${encodeURIComponent(slug.owner)}/${encodeURIComponent(
      slug.repo
    )}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  }, [activeDraft, defaultGithubRepo, isSandboxLocked]);

  return (
    <div
      data-tour="explore-workbench"
      className="flex flex-1 min-h-0 overflow-hidden bg-canvas text-xs relative"
    >
      {/* ==================== LEFT PANEL: EXPLORE LIBRARY & CONNECTOR ==================== */}
      {!hideSidebars &&
        (leftRailCollapsed ? (
          <aside
            data-tour="explore-left-panel"
            className="no-print w-12 shrink-0 border-r border-bordercol bg-surface flex flex-col items-center py-3 gap-3"
          >
            <button
              type="button"
              onClick={() => setLeftRailCollapsed(false)}
              title="Expand Explore Library"
              className="p-2 rounded-xl hover:bg-subtle text-primary"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="[writing-mode:vertical-rl] rotate-180 text-[10px] font-extrabold uppercase tracking-widest text-primary">
              Explore Library
            </span>
          </aside>
        ) : (
          <aside
            data-tour="explore-left-panel"
            className="no-print w-80 shrink-0 border-r border-bordercol border-t-[3px] border-t-primary bg-surface flex flex-col h-full overflow-hidden"
          >
            <div className="px-3.5 py-2.5 border-b border-bordercol bg-primary/5 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <span className="h-2.5 w-2.5 rounded-full bg-primary ring-4 ring-primary/20 shrink-0" />
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink truncate">
                  Explore Library
                </h2>
                <InfoDrawer title="Explore Tools, Starters & Row Guardrail" compact>
                  <p>
                    Launch a reactive <strong>Marimo Notebook</strong> (pinned #1) or <strong>Quarto Document</strong>, fork community starters (old receipts stripped automatically), or connect a row-capped dataset preview.
                  </p>
                </InfoDrawer>
              </div>
              <button
                type="button"
                onClick={() => setLeftRailCollapsed(true)}
                title="Collapse Explore Library"
                className="p-1 rounded-lg hover:bg-subtle text-muted hover:text-ink"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            <div className="p-2.5 border-b border-bordercol bg-subtle/35">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={leftSearch}
                  onChange={(e) => setLeftSearch(e.target.value)}
                  placeholder="Search tools, starters, drafts..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-bordercol bg-canvas text-xs"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {/* Pinned Authoring Tools */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                    Workbenches
                  </span>
                  <InfoDrawer title="Marimo vs. Quarto Workbenches" compact>
                    <p>
                      <strong>Marimo (.py):</strong> Reactive Python cells with browser WASM sandbox preview and downloadable local Run Kits.
                    </p>
                    <p>
                      <strong>Quarto (.qmd):</strong> YAML frontmatter + live Markdown, math, and Mermaid preview with 1-click <code>_quarto.yml</code> Run Kit export.
                    </p>
                  </InfoDrawer>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenNew('marimo')}
                  className="w-full text-left mt-themed-card mt-hover-lift p-2.5 border-primary/40 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="p-1.5 rounded-lg bg-primary/15 text-primary shrink-0">
                      <FileCode className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="font-extrabold text-ink truncate">Marimo Notebook</div>
                      <div className="text-[10px] text-muted font-mono">WASM · .py Kit</div>
                    </div>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-primary/15 text-primary text-[9px] font-mono font-bold shrink-0">
                    Pinned
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenNew('quarto')}
                  className="w-full text-left mt-themed-card mt-hover-lift p-2.5 flex items-center gap-2.5"
                >
                  <span className="p-1.5 rounded-lg bg-tertiary/15 text-tertiary shrink-0">
                    <FileText className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-extrabold text-ink truncate">Quarto Document</div>
                    <div className="text-[10px] text-muted font-mono">YAML · .qmd Kit</div>
                  </div>
                </button>
              </div>

              {/* Starter Examples */}
              <div className="space-y-1.5 pt-2 border-t border-bordercol">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                    Community Starters (Forkable)
                  </span>
                  <InfoDrawer title="1-Click Fork & Receipt Stripping" compact>
                    <p>
                      Forking duplicates the example into your personal workspace, strips any old <code>run_receipt</code>, and prompts for a clean <code>&lt;topic&gt;-&lt;data&gt;-&lt;date&gt;</code> name.
                    </p>
                  </InfoDrawer>
                </div>

                {filteredTemplates.map((tpl) => (
                  <div key={tpl.id} className="mt-themed-card p-2.5 space-y-1.5">
                    <div className="font-bold text-ink leading-snug">{tpl.title}</div>
                    <div className="text-[10px] font-mono text-muted">
                      {tpl.kind.toUpperCase()} · {tpl.schema_ref}@{tpl.schema_version}
                    </div>
                    <button
                      type="button"
                      onClick={() => setForkSource(tpl)}
                      className="mt-spring-btn w-full py-1 px-2 rounded-lg bg-primary/12 hover:bg-primary/20 text-primary font-bold text-[11px] flex items-center justify-center gap-1"
                    >
                      <GitFork className="w-3 h-3" />
                      Fork / Clone Example
                    </button>
                  </div>
                ))}
              </div>

              {/* User's Local Drafts */}
              {filteredDrafts.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-bordercol">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-muted px-1">
                    My Local Drafts ({filteredDrafts.length})
                  </div>
                  {filteredDrafts.map((d) => {
                    const isSelected = d.id === activeExploreTabId;
                    return (
                      <div
                        key={d.id}
                        onClick={() => openExploreDraftTab(d.id)}
                        className={`mt-themed-card p-2.5 space-y-1 cursor-pointer ${
                          isSelected ? 'ring-2 ring-primary border-primary bg-primary/5' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono font-bold text-ink truncate">{d.name}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteExploreDraft(d.id);
                            }}
                            className="p-0.5 rounded hover:bg-rose-500/15 text-muted hover:text-rose-500"
                            title="Delete local draft"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="text-[10px] text-muted flex items-center justify-between">
                          <span>{d.kind.toUpperCase()}</span>
                          <span>{d.snapshots.length} snapshot(s)</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Schema & Dataset Connector + Row Guardrail */}
              <div className="space-y-2 pt-2 border-t border-bordercol">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted flex items-center gap-1">
                    <Database className="w-3 h-3 text-tertiary" />
                    Dataset & Schema
                  </span>
                  <InfoDrawer title="Memory & Cloud Cost Guardrail" compact>
                    <p>
                      Protects browser memory and avoids cloud retrieval bills by loading only the first <code>N</code> rows (default 100) or generating a 0-byte schema-only draft table.
                    </p>
                  </InfoDrawer>
                </div>

                <div className="p-2.5 rounded-xl bg-amber-500/12 border border-amber-400/45 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-ink">Row Cap:</label>
                    <input
                      type="number"
                      min={5}
                      max={5000}
                      value={rowLimitInput}
                      onChange={(e) => setRowLimitInput(Number(e.target.value) || 100)}
                      className="w-20 px-2 py-0.5 rounded border border-bordercol bg-surface font-mono font-bold text-right"
                    />
                  </div>

                  {pendingLargeFile && (
                    <div className="p-2 rounded-lg bg-surface border border-amber-400 space-y-1.5">
                      <div className="font-bold text-ink flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="truncate">Large File: {pendingLargeFile.name}</span>
                      </div>
                      <p className="text-[10px] text-muted">
                        ({(pendingLargeFile.sizeBytes / 1024).toFixed(1)} KB) Load first{' '}
                        <strong>{rowLimitInput}</strong> rows or use a schema-only draft?
                      </p>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const prev = parseDatasetWithRowGuardrail(
                              pendingLargeFile.rawText,
                              pendingLargeFile.name,
                              pendingLargeFile.sizeBytes,
                              rowLimitInput
                            );
                            bindExploreDatasetPreview(prev);
                            setPendingLargeFile(null);
                          }}
                          className="flex-1 py-1 rounded bg-primary text-white font-bold text-[10px]"
                        >
                          First {rowLimitInput} Rows
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            bindExploreDatasetPreview(buildSchemaOnlyDraftDataset(activeSchema));
                            setPendingLargeFile(null);
                          }}
                          className="py-1 px-2 rounded border border-bordercol bg-subtle font-bold text-[10px]"
                        >
                          Schema-Only
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="mt-spring-btn py-1.5 px-2 rounded-lg bg-surface border border-bordercol hover:border-primary font-bold text-[11px] text-center cursor-pointer">
                      <FileSpreadsheet className="w-3 h-3 inline mr-1 text-primary" />
                      Load CSV/TSV
                      <input
                        type="file"
                        accept=".csv,.tsv,.json"
                        onChange={handleDatasetFileSelect}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={!activeDraft}
                      onClick={() =>
                        bindExploreDatasetPreview(buildSchemaOnlyDraftDataset(activeSchema))
                      }
                      className="mt-spring-btn py-1.5 px-2 rounded-lg bg-surface border border-bordercol hover:border-tertiary font-bold text-[11px] disabled:opacity-40"
                    >
                      Schema Draft
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setUserSpecsWizardOpen(true)}
                    className="mt-spring-btn w-full py-1.5 px-2 rounded-lg bg-surface border border-primary/40 hover:border-primary font-bold text-[11px] text-ink flex items-center justify-center gap-1.5"
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        cloudBridgeHealth?.dbConnected || cloudBridgeHealth?.gcloudSignedIn
                          ? 'bg-emerald-500'
                          : 'bg-primary'
                      }`}
                    />
                    <span>
                      {cloudBridgeHealth?.dbConnected
                        ? 'VPN DB Connected · Load Sample'
                        : 'Link Cloud / VPN Database'}
                    </span>
                  </button>
                </div>

                <input
                  type="search"
                  value={schemaSearch}
                  onChange={(e) => setSchemaSearch(e.target.value)}
                  placeholder={`Search ${activeSchema?.schema_ref || 'schema'} fields...`}
                  className="w-full px-2.5 py-1 rounded-lg border border-bordercol bg-canvas text-[11px]"
                />
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {filteredSchemaFields.map((f) => (
                    <div
                      key={f.path}
                      className="p-1.5 rounded-lg bg-subtle/50 border border-bordercol flex items-center justify-between gap-1"
                    >
                      <span className="font-mono text-[10px] text-ink truncate" title={f.path}>
                        {f.path}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (activeDraft) {
                            handleAppendSnippet(`# @mixtape_input: ${f.path} (${f.data_type})`);
                          } else {
                            void navigator.clipboard?.writeText(f.path);
                          }
                        }}
                        className="px-1.5 py-0.5 rounded bg-surface border border-bordercol text-[9px] font-bold text-primary shrink-0"
                        title="Insert @mixtape_input contract tag or copy path"
                      >
                        {activeDraft ? '+ Tag' : <Copy className="w-2.5 h-2.5" />}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        ))}

      {/* ==================== CENTER PANEL: MULTI-TAB BAR + HOME OR WORKSPACE ==================== */}
      <main
        data-tour="explore-center-panel"
        className="flex-1 flex flex-col h-full min-h-0 overflow-hidden bg-canvas"
      >
        {/* Multi-Tab Studio Bar + Full Screen ↗ */}
        <div className="no-print px-3 pt-2 border-b border-bordercol bg-surface flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-1">
            {exploreOpenTabIds.map((tabId) => {
              const isHome = tabId === 'explore-home';
              const draftObj = isHome ? null : exploreDrafts.find((d) => d.id === tabId);
              if (!isHome && !draftObj) return null;
              const isActive = tabId === activeExploreTabId;
              const badge = isHome ? 'Home' : draftObj?.kind === 'quarto' ? 'Qmd' : 'Py';
              const badgeCls = isHome
                ? 'bg-primary/15 text-primary'
                : draftObj?.kind === 'quarto'
                  ? 'bg-tertiary/15 text-tertiary'
                  : 'bg-secondary/20 text-ink';
              return (
                <div
                  key={tabId}
                  onClick={() => setActiveExploreTab(tabId)}
                  className={`group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-t-xl border-t border-x text-xs font-semibold cursor-pointer transition-all ${
                    isActive
                      ? 'bg-canvas border-bordercol text-ink shadow-sm'
                      : 'bg-subtle/50 border-transparent text-muted hover:text-ink'
                  }`}
                >
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${badgeCls}`}>
                    {badge}
                  </span>
                  <span className="truncate max-w-[150px]">
                    {isHome ? 'Explore Home' : draftObj?.name}
                  </span>
                  {!isHome && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeExploreTab(tabId);
                      }}
                      className="p-0.5 rounded hover:bg-subtle text-muted"
                      aria-label="Close tab"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 pb-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleOpenNew('marimo')}
              className="hidden sm:inline-flex px-2 py-1 rounded-lg text-[11px] font-semibold text-muted hover:text-ink hover:bg-subtle"
            >
              + Marimo
            </button>
            <button
              type="button"
              onClick={() => handleOpenNew('quarto')}
              className="hidden sm:inline-flex px-2 py-1 rounded-lg text-[11px] font-semibold text-muted hover:text-ink hover:bg-subtle"
            >
              + Quarto
            </button>
            <button
              type="button"
              onClick={() => openCenterFullScreenInNewPage('explore')}
              title="Open Explore Center Panel full-screen in a new browser page"
              className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-bordercol bg-subtle/80 hover:border-primary text-[11px] font-bold text-ink"
            >
              <Maximize2 className="w-3 h-3 text-primary" />
              <span>Full Screen ↗</span>
            </button>
          </div>
        </div>

        {/* Center Body */}
        <div className="flex-1 overflow-y-auto">
          {!activeDraft ? (
            /* EXPLORE HOME TAB (Matching Mix Studio Home: Quick Tour + Shortcuts + Tips & Tricks) */
            <div className="max-w-2xl mx-auto py-10 px-6 space-y-7">
              <div className="text-center space-y-3">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-bordercol bg-surface text-xs text-muted shadow-sm">
                  <span className="h-2 w-2 rounded-full bg-tertiary" />
                  <span className="font-semibold text-ink">
                    Explore Workbench · {config.branding.domainTitle}
                  </span>
                  <InfoDrawer title="Explore → Review → Graduate Lifecycle" compact>
                    <p>
                      Experiment with datasets, figures, <code>anywidget</code> controls, and <code>pointblank</code> QAQC in a sandboxed notebook — then graduate your work into a reusable <strong>Mix Catalog Track</strong> in one click.
                    </p>
                  </InfoDrawer>
                </div>

                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                  Explore · R&D Workbench
                </h1>
                <p className="text-xs sm:text-sm text-muted max-w-lg mx-auto">
                  Prototype notebooks, check safety & QAQC, and graduate reusable Tracks.
                </p>

                {/* Primary Quick-Action Row */}
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1.5">
                  <button
                    type="button"
                    onClick={() => launchTour('explore')}
                    className="mt-spring-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-white text-xs font-extrabold shadow-sm"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Quick Tour</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenNew('marimo')}
                    className="mt-spring-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-secondary text-slate-950 text-xs font-extrabold shadow-sm"
                  >
                    <FileCode className="w-3.5 h-3.5" />
                    <span>Marimo Notebook</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenNew('quarto')}
                    className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-bordercol bg-surface hover:border-tertiary text-xs font-bold text-ink"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-tertiary" />
                    <span>Quarto (.qmd)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowOtherDrawer((v) => !v)}
                    className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-bordercol bg-surface hover:border-primary text-xs font-bold text-ink"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-primary" />
                    <span>Other</span>
                  </button>
                </div>
              </div>

              {showOtherDrawer && (
                <div className="mt-themed-card p-4 space-y-3 animate-popover-in">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-ink flex items-center gap-1.5">
                      <span>Fork Starter or Import Draft</span>
                      <InfoDrawer title="Forking & Importing" compact>
                        <p>
                          Forking a starter strips old run receipts and prompts for a clean <code>&lt;topic&gt;-&lt;data&gt;-&lt;date&gt;</code> name. You can also import any local <code>.py</code>, <code>.qmd</code>, or <code>.md</code> file.
                        </p>
                      </InfoDrawer>
                    </span>
                    <input
                      ref={draftImportRef}
                      type="file"
                      accept=".py,.qmd,.md"
                      onChange={handleImportDraftFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => draftImportRef.current?.click()}
                      className="mt-spring-btn px-3 py-1 rounded-xl border border-bordercol bg-subtle font-bold text-primary"
                    >
                      Import File
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {exploreTemplates.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="p-3 rounded-xl bg-subtle/50 border border-bordercol space-y-2 flex flex-col justify-between"
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="font-bold text-ink">{tpl.title}</div>
                          <InfoDrawer title={tpl.title} compact>
                            <p>{tpl.description}</p>
                          </InfoDrawer>
                        </div>
                        <button
                          type="button"
                          onClick={() => setForkSource(tpl)}
                          className="mt-spring-btn py-1.5 px-2.5 rounded-lg bg-primary text-white font-bold text-[11px] flex items-center justify-center gap-1"
                        >
                          <GitFork className="w-3 h-3" />
                          Fork Copy
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Symmetrical Low-Noise "What do you want to do?" Action Cards */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
                    What do you want to do?
                  </h2>
                  <InfoDrawer title="Explore · R&D Workbench Flow" compact>
                    <p>
                      Start or fork a notebook, connect a row-capped dataset preview, run the deterministic Red/Yellow/Green Code Check, and publish directly into your Mix Catalog.
                    </p>
                  </InfoDrawer>
                </div>
                {[
                  {
                    id: 'exp-marimo',
                    icon: <FileCode className="w-3.5 h-3.5 text-primary" />,
                    title: 'Open a Reactive Marimo Notebook',
                    detail:
                      'Write Python cells, test interactive anywidget sliders & row-capped tables in browser WASM, or export a local .py + pyproject.toml Run Kit.',
                    actionLabel: 'Marimo →',
                    onAction: () => handleOpenNew('marimo')
                  },
                  {
                    id: 'exp-quarto',
                    icon: <BookOpen className="w-3.5 h-3.5 text-tertiary" />,
                    title: 'Open a Quarto Document (.qmd)',
                    detail:
                      'Edit structured YAML frontmatter with live Markdown, LaTeX math, and Mermaid preview plus 1-click Quarto Run Kit export.',
                    actionLabel: 'Quarto →',
                    onAction: () => handleOpenNew('quarto')
                  },
                  {
                    id: 'exp-fork',
                    icon: <GitFork className="w-3.5 h-3.5 text-secondary" />,
                    title: 'Fork a Vetted Starter Example',
                    detail:
                      'Clone a profile starter notebook into your personal workspace with historical run receipts stripped automatically.',
                    actionLabel: 'Fork →',
                    onAction: () =>
                      exploreTemplates[0] ? setForkSource(exploreTemplates[0]) : setShowOtherDrawer(true)
                  },
                  {
                    id: 'exp-mix',
                    icon: <Sliders className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />,
                    title: 'Wire Graduated Tracks in Mix',
                    detail:
                      'Jump to Mix · Build Studio to connect your published Explore tracks into a complete scientific workflow.',
                    actionLabel: 'Mix →',
                    onAction: () => setAppMode('build')
                  }
                ].map((topic) => (
                  <div
                    key={topic.id}
                    className="mt-themed-card px-3.5 py-2.5 flex items-center justify-between gap-3 hover:border-primary/45 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="p-1.5 rounded-lg bg-subtle border border-bordercol/70 shrink-0">
                        {topic.icon}
                      </span>
                      <span className="text-xs font-bold text-ink truncate">{topic.title}</span>
                      <InfoDrawer title={topic.title} compact>
                        <p>{topic.detail}</p>
                      </InfoDrawer>
                    </div>
                    <button
                      type="button"
                      onClick={topic.onAction}
                      className="mt-spring-btn px-2.5 py-1 rounded-lg bg-subtle hover:bg-primary hover:text-white border border-bordercol hover:border-primary text-[11px] font-bold text-ink shrink-0"
                    >
                      {topic.actionLabel}
                    </button>
                  </div>
                ))}
              </div>

              {/* Tips & Tricks Card */}
              <div
                onMouseEnter={() => setTipPaused(true)}
                onMouseLeave={() => setTipPaused(false)}
                className="mt-themed-card p-4 bg-subtle/45 flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="p-1.5 rounded-xl bg-secondary/20 text-secondary shrink-0 mt-0.5">
                    <Lightbulb className="w-4 h-4" />
                  </span>
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                      Tips & Tricks ({tipIndex + 1}/{EXPLORE_TIPS.length})
                    </div>
                    <p className="text-xs text-ink leading-relaxed">{EXPLORE_TIPS[tipIndex]}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setTipIndex((i) => (i - 1 + EXPLORE_TIPS.length) % EXPLORE_TIPS.length)
                    }
                    className="p-1.5 rounded-lg hover:bg-surface text-muted hover:text-ink"
                    aria-label="Previous Explore tip"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipIndex((i) => (i + 1) % EXPLORE_TIPS.length)}
                    className="p-1.5 rounded-lg hover:bg-surface text-muted hover:text-ink"
                    aria-label="Next Explore tip"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* ==================== ACTIVE INTERACTIVE WORKBENCH ==================== */
            <div className="flex-1 flex flex-col min-h-full">
              {/* Top Document Metadata & View/Snapshot Controls */}
              <div className="px-4 py-2.5 border-b border-bordercol bg-surface flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-primary/15 text-primary font-mono font-extrabold text-[10px] uppercase">
                    {activeDraft.kind}
                  </span>
                  <input
                    type="text"
                    value={activeDraft.name}
                    onChange={(e) => updateActiveExploreDraft({ name: e.target.value })}
                    className="font-mono font-bold text-xs text-ink bg-subtle/60 px-2.5 py-1 rounded-lg border border-bordercol focus:outline-none focus:border-primary"
                  />
                  <SharingCodeBadge code={activeDraft.sharing_code} />
                  {activeDraft.stripped_prior_receipt && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                      Clean Fork
                    </span>
                  )}
                </div>

                {/* Source / Split (Resizable Width) / Preview + Pop-out + New Window */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex items-center rounded-xl bg-subtle p-0.5 border border-bordercol">
                    <button
                      type="button"
                      onClick={() => setEditorLayout('source')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                        editorLayout === 'source'
                          ? 'bg-primary text-white shadow-sm'
                          : 'text-muted hover:text-ink'
                      }`}
                      title="Show Source Editor Only"
                    >
                      <FileCode className="w-3 h-3" />
                      <span>Source</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorLayout('split')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                        editorLayout === 'split'
                          ? 'bg-primary text-white shadow-sm'
                          : 'text-muted hover:text-ink'
                      }`}
                      title="Show Resizable Source + Preview Split"
                    >
                      <Columns className="w-3 h-3" />
                      <span>Split</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorLayout('preview')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                        editorLayout === 'preview'
                          ? 'bg-primary text-white shadow-sm'
                          : 'text-muted hover:text-ink'
                      }`}
                      title="Show Sandbox / Live Preview Only"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Preview</span>
                    </button>
                  </div>

                  {editorLayout === 'split' && (
                    <div
                      className="hidden xl:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-subtle/70 border border-bordercol"
                      title="Adjust Source vs. Preview column width"
                    >
                      <span className="font-mono text-[10px] text-muted">{sourceWidthPct}%</span>
                      <input
                        type="range"
                        min={25}
                        max={75}
                        step={5}
                        value={sourceWidthPct}
                        onChange={(e) => setSourceWidthPct(Number(e.target.value))}
                        className="w-16 accent-primary"
                        aria-label="Source column width percentage"
                      />
                    </div>
                  )}

                  {/* Pop-out Floating Overlay + New Browser Window */}
                  <button
                    type="button"
                    onClick={() => setFloatingPopoutOpen((v) => !v)}
                    className={`mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-bold text-[11px] ${
                      floatingPopoutOpen
                        ? 'border-tertiary bg-tertiary/15 text-tertiary'
                        : 'border-bordercol bg-surface text-ink hover:border-tertiary'
                    }`}
                    title="Toggle floating Pop-out Sandbox Preview card"
                  >
                    <PanelRightOpen className="w-3.5 h-3.5 text-tertiary" />
                    <span>Pop-out</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openExploreSandboxPreviewWindow(activeDraft.id)}
                    className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-bordercol bg-surface hover:border-primary font-bold text-[11px] text-ink"
                    title="Open live-synced Sandbox Preview in a standalone browser window"
                  >
                    <span>Window</span>
                    <ExternalLink className="w-3 h-3 text-primary" />
                  </button>

                  <InfoDrawer title="Layout, Resizer & Live Preview Window" compact>
                    <p>
                      Switch between <strong>Source</strong>, draggable <strong>Split</strong> (25%–75% width), or <strong>Preview</strong>. Use <strong>Pop-out</strong> for a floating card or <strong>Window ↗</strong> for a live-synced second browser window.
                    </p>
                  </InfoDrawer>
                </div>
              </div>

              {/* Secondary Execution, Snapshot & Quick-Insert Bar */}
              <div className="px-4 py-2 border-b border-bordercol bg-subtle/35 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleAppendSnippet(
                        `@app.cell\ndef widget_control():\n    slider = mo.ui.slider(start=0.0, stop=1.0, step=0.05, value=0.65, label="Parameter")\n    return (slider,)`
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-surface border border-bordercol hover:border-primary font-bold text-[11px]"
                  >
                    <Sliders className="w-3 h-3 inline mr-1 text-primary" />+ Widget
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleAppendSnippet(
                        `@app.cell\ndef qaqc_check(df):\n    pb.Validate(data=df).col_vals_not_null(columns=list(df.columns[:1])).interrogate()\n    return ()`
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-surface border border-bordercol hover:border-tertiary font-bold text-[11px]"
                  >
                    <ShieldCheck className="w-3 h-3 inline mr-1 text-tertiary" />+ QAQC
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleAppendSnippet(
                        `@app.cell\ndef review_gate(df):\n    human_review_checkpoint(step_name="Review Subset Outliers", flagged_count=4, reason="Inspect flagged points before Track export")\n    return ()`
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-surface border border-bordercol hover:border-secondary font-bold text-[11px]"
                  >
                    <PauseCircle className="w-3 h-3 inline mr-1 text-secondary" />+ Gate
                  </button>
                  <InfoDrawer title="Authoring Blocks & Snapshots" compact>
                    <p>
                      Insert interactive <code>anywidget</code> controls, <code>pointblank</code> QAQC assertions, or <code>human_review_checkpoint</code> gates synced to <strong>Manage</strong>. Click <strong>Snapshot</strong> anytime to save a local restore point.
                    </p>
                  </InfoDrawer>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={activeDraft.execution_mode}
                    onChange={(e) =>
                      updateActiveExploreDraft({
                        execution_mode: e.target.value as 'wasm_sandbox' | 'handoff_kit'
                      })
                    }
                    className="px-2 py-1 rounded-lg border border-bordercol bg-surface font-mono font-bold text-[11px]"
                  >
                    <option value="wasm_sandbox">wasm_sandbox</option>
                    <option value="handoff_kit">handoff_kit</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      saveExploreSnapshot();
                      setSnapshotSavedToast(true);
                      window.setTimeout(() => setSnapshotSavedToast(false), 1800);
                    }}
                    className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-bordercol bg-surface hover:border-emerald-500 font-bold text-ink"
                  >
                    <History className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{snapshotSavedToast ? '✓ Saved!' : 'Snapshot'}</span>
                  </button>

                  {activeDraft.snapshots.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) restoreExploreSnapshot(e.target.value);
                      }}
                      className="px-2 py-1 rounded-lg border border-bordercol bg-surface text-[11px] font-semibold text-muted"
                    >
                      <option value="" disabled>
                        Undo ({activeDraft.snapshots.length})…
                      </option>
                      {activeDraft.snapshots.map((sn) => (
                        <option key={sn.id} value={sn.id}>
                          {sn.saved_at.slice(11, 19)} — {sn.label}
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => setForkSource(activeDraft)}
                    className="mt-spring-btn inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-bordercol bg-surface hover:border-primary font-bold"
                  >
                    <GitFork className="w-3 h-3 text-primary" />
                    <span>Fork</span>
                  </button>

                  {activeDraft.kind === 'marimo' ? (
                    <button
                      type="button"
                      onClick={() => {
                        const cp = detectCheckpointCallInCode(activeDraft.code_content);
                        if (cp) {
                          triggerExploreHumanCheckpoint(cp.stepName, cp.flaggedCount, cp.reason);
                        }
                      }}
                      className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-primary text-white font-extrabold text-[11px]"
                    >
                      <Play className="w-3 h-3" />
                      Run Sandbox
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const files = buildExploreRunKitFiles(activeDraft, activeSchema);
                        files.forEach((f) =>
                          recordExploreDownload(f.filename, f.mimeType, f.content, 'Quarto Run Kit')
                        );
                      }}
                      className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-tertiary text-white font-extrabold text-[11px]"
                    >
                      <Download className="w-3 h-3" />
                      Quarto Run Kit
                    </button>
                  )}
                </div>
              </div>

              {/* Quarto YAML Frontmatter Bar (when kind === 'quarto' and Source is visible) */}
              {activeDraft.kind === 'quarto' && editorLayout !== 'preview' && (
                <div className="mx-4 mt-3 mt-themed-card p-3 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                      YAML Title
                    </label>
                    <input
                      type="text"
                      value={activeDraft.quarto_frontmatter?.title ?? activeDraft.title}
                      onChange={(e) =>
                        updateActiveExploreDraft({
                          quarto_frontmatter: {
                            title: e.target.value,
                            author: activeDraft.quarto_frontmatter?.author ?? activeDraft.author,
                            date: activeDraft.quarto_frontmatter?.date ?? activeDraft.date_initiated,
                            format: activeDraft.quarto_frontmatter?.format ?? 'html',
                            execute_echo: activeDraft.quarto_frontmatter?.execute_echo ?? true
                          }
                        })
                      }
                      className="w-full px-2.5 py-1 rounded-lg border border-bordercol bg-canvas"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                      Author
                    </label>
                    <input
                      type="text"
                      value={activeDraft.quarto_frontmatter?.author ?? activeDraft.author}
                      onChange={(e) =>
                        updateActiveExploreDraft({
                          quarto_frontmatter: {
                            title: activeDraft.quarto_frontmatter?.title ?? activeDraft.title,
                            author: e.target.value,
                            date: activeDraft.quarto_frontmatter?.date ?? activeDraft.date_initiated,
                            format: activeDraft.quarto_frontmatter?.format ?? 'html',
                            execute_echo: activeDraft.quarto_frontmatter?.execute_echo ?? true
                          }
                        })
                      }
                      className="w-full px-2.5 py-1 rounded-lg border border-bordercol bg-canvas"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                      Render Format
                    </label>
                    <select
                      value={activeDraft.quarto_frontmatter?.format ?? 'html'}
                      onChange={(e) =>
                        updateActiveExploreDraft({
                          quarto_frontmatter: {
                            title: activeDraft.quarto_frontmatter?.title ?? activeDraft.title,
                            author: activeDraft.quarto_frontmatter?.author ?? activeDraft.author,
                            date: activeDraft.quarto_frontmatter?.date ?? activeDraft.date_initiated,
                            format: e.target.value as 'html' | 'pdf' | 'docx',
                            execute_echo: activeDraft.quarto_frontmatter?.execute_echo ?? true
                          }
                        })
                      }
                      className="w-full px-2.5 py-1 rounded-lg border border-bordercol bg-canvas font-mono"
                    >
                      <option value="html">html</option>
                      <option value="pdf">pdf</option>
                      <option value="docx">docx</option>
                    </select>
                  </div>
                  <label className="inline-flex items-center gap-1.5 font-bold text-ink pb-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activeDraft.quarto_frontmatter?.execute_echo ?? true}
                      onChange={(e) =>
                        updateActiveExploreDraft({
                          quarto_frontmatter: {
                            title: activeDraft.quarto_frontmatter?.title ?? activeDraft.title,
                            author: activeDraft.quarto_frontmatter?.author ?? activeDraft.author,
                            date: activeDraft.quarto_frontmatter?.date ?? activeDraft.date_initiated,
                            format: activeDraft.quarto_frontmatter?.format ?? 'html',
                            execute_echo: e.target.checked
                          }
                        })
                      }
                      className="accent-primary"
                    />
                    <span>echo: true</span>
                  </label>
                </div>
              )}

              {/* HUMAN-IN-THE-LOOP CHECKPOINT PAUSE BANNER */}
              {activeDraft.checkpoint_state?.active && (
                <div className="mx-4 mt-3 p-4 rounded-2xl bg-amber-500/15 border-2 border-amber-500/60 space-y-2.5 animate-popover-in">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-extrabold text-sm text-ink flex items-center gap-2">
                      <PauseCircle className="w-5 h-5 text-amber-600 shrink-0" />
                      <span>
                        Paused at <code>human_review_checkpoint</code>:{' '}
                        {activeDraft.checkpoint_state.stepName} (
                        {activeDraft.checkpoint_state.flaggedCount} flagged)
                      </span>
                      <InfoDrawer title="Human-in-the-Loop Checkpoint" compact>
                        <p>
                          Automatically logs or updates a review task on your local <strong>Manage</strong> board (works 100% offline), plus an optional token-free GitHub Issue link.
                        </p>
                      </InfoDrawer>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAppMode('manager')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface border border-bordercol font-bold text-primary"
                      >
                        <Kanban className="w-3.5 h-3.5" />
                        Synced on Manage Board ↗
                      </button>
                      {isSandboxLocked ? (
                        <span className="px-2 py-1 rounded-lg bg-surface/80 border border-bordercol text-[10px] font-semibold text-muted">
                          GitHub Ping gated in Sandbox
                        </span>
                      ) : (
                        checkpointGithubPingUrl && (
                          <a
                            href={checkpointGithubPingUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface border border-bordercol font-bold text-ink"
                          >
                            <span>Optional GitHub Ping</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )
                      )}
                    </div>
                  </div>
                  <p className="text-muted">{activeDraft.checkpoint_state.reason}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={checkpointNote}
                      onChange={(e) => setCheckpointNote(e.target.value)}
                      className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface"
                    />
                    <button
                      type="button"
                      onClick={() => resolveExploreHumanCheckpoint(checkpointNote)}
                      className="mt-spring-btn px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />
                      Approve Checkpoint & Resume
                    </button>
                  </div>
                </div>
              )}

              {/* RESIZABLE SOURCE / SPLIT / PREVIEW WORKSPACE */}
              <div ref={splitContainerRef} className="flex-1 flex flex-col lg:flex-row p-4 gap-3 min-h-[400px]">
                {/* Source Pane */}
                {editorLayout !== 'preview' && (
                  <div
                    style={
                      editorLayout === 'split'
                        ? { flexBasis: `${sourceWidthPct}%`, flexGrow: 0, flexShrink: 0 }
                        : { flex: 1 }
                    }
                    className="flex flex-col space-y-1.5 min-w-0"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-ink">
                        Source (
                        <code>
                          {activeDraft.name}.{activeDraft.kind === 'quarto' ? 'qmd' : 'py'}
                        </code>
                        )
                      </span>
                      {activeDraft.kind === 'marimo' && (
                        <span className="text-[11px] font-mono text-muted">
                          {parsedCells.length} reactive cell(s)
                        </span>
                      )}
                    </div>
                    <textarea
                      value={activeDraft.code_content}
                      onChange={(e) => updateActiveExploreDraft({ code_content: e.target.value })}
                      spellCheck={false}
                      className="flex-1 min-h-[360px] w-full p-3.5 rounded-2xl border border-bordercol bg-slate-950 text-emerald-100 font-mono text-xs leading-relaxed focus:outline-none focus:border-primary"
                    />
                  </div>
                )}

                {/* Draggable Vertical Splitter Handle in Split Mode */}
                {editorLayout === 'split' && (
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    title="Drag left or right to resize Source vs. Preview width"
                    onMouseDown={() => {
                      isDraggingSplit.current = true;
                    }}
                    className="hidden lg:flex w-2 cursor-col-resize items-center justify-center rounded-full hover:bg-primary/25 transition-colors select-none shrink-0"
                  >
                    <div className="w-0.5 h-12 rounded-full bg-bordercol" />
                  </div>
                )}

                {/* Preview Pane */}
                {editorLayout !== 'source' && (
                  <div className="flex-1 min-w-0">
                    <ExplorePreviewPane draft={activeDraft} deferredCode={deferredCode} />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* ==================== FLOATING POP-OUT SANDBOX PREVIEW OVERLAY ==================== */}
      {floatingPopoutOpen && activeDraft && (
        <div className="fixed bottom-5 right-5 z-40 w-[min(460px,calc(100vw-32px))] h-[min(520px,calc(100vh-110px))] mt-themed-card border-2 border-primary/50 shadow-elevated flex flex-col overflow-hidden animate-popover-in">
          <div className="px-3.5 py-2 border-b border-bordercol bg-subtle/80 flex items-center justify-between gap-2">
            <span className="font-extrabold text-xs text-ink truncate">
              Pop-out Sandbox Preview · {activeDraft.name}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setFloatingPopoutOpen(false);
                  openExploreSandboxPreviewWindow(activeDraft.id);
                }}
                className="px-2 py-0.5 rounded bg-surface border border-bordercol text-[10px] font-bold text-primary"
                title="Promote to standalone browser window"
              >
                New Window ↗
              </button>
              <button
                type="button"
                onClick={() => setFloatingPopoutOpen(false)}
                className="p-1 rounded hover:bg-surface text-muted hover:text-ink"
                aria-label="Close pop-out preview"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="flex-1 p-3.5 overflow-y-auto bg-canvas">
            <ExplorePreviewPane draft={activeDraft} deferredCode={deferredCode} />
          </div>
        </div>
      )}

      {/* ==================== RIGHT PANEL: ASSISTANT, SNIPPETS, CHECK & EXPORTS ==================== */}
      {!hideSidebars && (
        <ExploreRightAssistant
          activeDraft={activeDraft}
          onInsertCode={handleAppendSnippet}
          onOpenPublishModal={() => setPublishModalOpen(true)}
        />
      )}

      {/* Modals */}
      <NewExploreNotebookModal
        open={newModalOpen}
        initialKind={newModalKind}
        onClose={() => setNewModalOpen(false)}
      />
      <ForkExploreModal source={forkSource} onClose={() => setForkSource(null)} />
      <PublishTrackPreflightModal
        open={publishModalOpen}
        draft={activeDraft}
        onClose={() => setPublishModalOpen(false)}
      />
    </div>
  );
};
