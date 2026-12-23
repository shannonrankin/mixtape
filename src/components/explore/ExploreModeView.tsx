import React, { useDeferredValue, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileCode,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GitFork,
  History,
  Kanban,
  PauseCircle,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2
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
import {
  ForkExploreModal,
  NewExploreNotebookModal,
  PublishTrackPreflightModal
} from './ExploreModals';

function parseRepoSlug(raw?: string): { owner: string; repo: string } | null {
  if (!raw) return null;
  const clean = raw.trim().replace(/\/+$/, '');
  const m = clean.match(/^(?:https?:\/\/github\.com\/)?([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  return m ? { owner: m[1], repo: m[2].replace(/\.git$/i, '') } : null;
}

export const ExploreModeView: React.FC = () => {
  const {
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    defaultGithubRepo,
    exploreTemplates,
    exploreDrafts,
    activeExploreDraftId,
    setActiveExploreDraftId,
    updateActiveExploreDraft,
    deleteExploreDraft,
    saveExploreSnapshot,
    restoreExploreSnapshot,
    bindExploreDatasetPreview,
    triggerExploreHumanCheckpoint,
    resolveExploreHumanCheckpoint,
    recordExploreDownload,
    setTourOpen,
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

  const [sandboxSliderVal, setSandboxSliderVal] = useState<number>(0.65);
  const [checkpointNote, setCheckpointNote] = useState('Reviewed marginal outliers; approved.');
  const [leftRailCollapsed, setLeftRailCollapsed] = useState(false);
  const [snapshotSavedToast, setSnapshotSavedToast] = useState(false);
  const draftImportRef = useRef<HTMLInputElement | null>(null);

  const activeDraft = useMemo(
    () => exploreDrafts.find((d) => d.id === activeExploreDraftId) ?? null,
    [exploreDrafts, activeExploreDraftId]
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
    (t) =>
      !qLeft ||
      `${t.title} ${t.name} ${t.tags.join(' ')}`.toLowerCase().includes(qLeft)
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
    // Cap raw read slice to first 2 MB so giant local files never freeze the browser tab!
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

  // Pre-filled GitHub Issue Ping for Human-in-the-Loop Checkpoint (Zero stored tokens!)
  const checkpointGithubPingUrl = useMemo(() => {
    if (!activeDraft?.checkpoint_state) return null;
    const slug = parseRepoSlug(activeDraft.target_github_repo || defaultGithubRepo);
    if (!slug || slug.owner === 'YOUR_GITHUB_ORG_OR_USER') return null;
    const cp = activeDraft.checkpoint_state;
    const title = `[Explore Review Checkpoint] ${cp.stepName} (${cp.flaggedCount} flagged)`;
    const body = `## Human-in-the-Loop Outlier / QAQC Checkpoint\n- **Notebook:** \`${activeDraft.name}\`\n- **Author:** ${activeDraft.author}\n- **Flagged Count:** ${cp.flaggedCount}\n- **Reason:** ${cp.reason}\n- **Paused At:** ${cp.pausedAt}\n`;
    return `https://github.com/${encodeURIComponent(slug.owner)}/${encodeURIComponent(
      slug.repo
    )}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  }, [activeDraft, defaultGithubRepo]);

  return (
    <div
      data-tour="explore-workbench"
      className="flex flex-1 min-h-0 overflow-hidden bg-canvas text-xs"
    >
      {/* ==================== LEFT PANEL: EXPLORE LIBRARY & CONNECTOR ==================== */}
      {leftRailCollapsed ? (
        <aside className="no-print w-12 shrink-0 border-r border-bordercol bg-surface flex flex-col items-center py-3 gap-3">
          <button
            type="button"
            onClick={() => setLeftRailCollapsed(false)}
            title="Expand Explore Library"
            className="p-2 rounded-xl hover:bg-subtle text-tertiary"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="[writing-mode:vertical-rl] rotate-180 text-[10px] font-extrabold uppercase tracking-widest text-tertiary">
            Explore Library
          </span>
        </aside>
      ) : (
        <aside className="no-print w-80 shrink-0 border-r border-bordercol border-t-[3px] border-t-tertiary bg-surface flex flex-col h-full overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-bordercol bg-tertiary/5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-tertiary ring-4 ring-tertiary/20" />
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink">
                Explore Library
              </h2>
              <InfoDrawer title="Explore Tools, Starters & Row Guardrail" compact>
                <p>
                  Launch a reactive <strong>Marimo Notebook</strong> (pinned #1) or <strong>Quarto Document</strong>, fork a community example (with old run receipts stripped automatically), or connect a row-capped dataset preview.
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

        {/* Search */}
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
          {/* Pinned Authoring Tools (Marimo #1, Quarto #2) */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-muted px-1">
              Pinned Authoring Workbenches
            </div>
            <button
              type="button"
              onClick={() => handleOpenNew('marimo')}
              className="w-full text-left mt-themed-card mt-hover-lift p-3 border-primary/40 flex items-start gap-2.5"
            >
              <span className="p-1.5 rounded-lg bg-primary/15 text-primary shrink-0">
                <FileCode className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="font-extrabold text-ink flex items-center gap-1.5">
                  <span>Marimo Notebook</span>
                  <span className="px-1.5 py-0.2 rounded bg-primary/15 text-primary text-[9px] font-mono">
                    Pinned
                  </span>
                </div>
                <div className="text-[11px] text-muted">
                  Browser WASM sandbox + local <code>.py</code> Run Kit
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleOpenNew('quarto')}
              className="w-full text-left mt-themed-card mt-hover-lift p-3 flex items-start gap-2.5"
            >
              <span className="p-1.5 rounded-lg bg-tertiary/15 text-tertiary shrink-0">
                <FileText className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="font-extrabold text-ink">Quarto Document (.qmd)</div>
                <div className="text-[11px] text-muted">
                  YAML frontmatter + live Markdown/Math preview
                </div>
              </div>
            </button>
          </div>

          {/* Starter Examples (Fork / Clone) */}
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
                const isSelected = d.id === activeExploreDraftId;
                return (
                  <div
                    key={d.id}
                    onClick={() => setActiveExploreDraftId(d.id)}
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

          {/* Schema & Dataset Connector + Large-File / Cloud Guardrail */}
          <div className="space-y-2 pt-2 border-t border-bordercol">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted flex items-center gap-1">
                <Database className="w-3 h-3 text-tertiary" />
                Schema & Dataset Connector
              </span>
              <InfoDrawer title="Memory & Cloud Cost Guardrail" compact>
                <p>
                  Protects browser memory and avoids accidental cloud retrieval bills by loading only the first <code>N</code> rows (default 100) or generating a 0-byte schema-only draft table.
                </p>
              </InfoDrawer>
            </div>

            <div className="p-2.5 rounded-xl bg-amber-500/12 border border-amber-400/45 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-bold text-ink">Max Preview Rows:</label>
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
            </div>

            {/* Active Schema Field Quick-Picker */}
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
      )}

      {/* ==================== CENTER PANEL: CALM LANDING OR WORKSPACE ==================== */}
      <main className="flex-1 flex flex-col h-full min-h-0 overflow-y-auto bg-canvas">
        {!activeDraft ? (
          /* CALM EMPTY LANDING SCREEN ("What do you want to do?") */
          <div className="max-w-2xl mx-auto py-12 px-6 space-y-7">
            <div className="text-center space-y-2.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-bordercol bg-surface text-xs text-muted shadow-sm">
                <span className="h-2 w-2 rounded-full bg-tertiary" />
                <span className="font-bold text-ink">Explore R&D Workbench</span>
                <InfoDrawer title="Experiment → Review → Graduate to a Track" compact>
                  <p>
                    Prototype data checks, figures, and models safely on row-capped previews — then run the deterministic Red/Yellow/Green check and graduate your notebook into a reusable Catalog Track in 1 click.
                  </p>
                </InfoDrawer>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                What do you want to do?
              </h1>
              <p className="text-sm text-muted max-w-lg mx-auto">
                Start a clean sandboxed experiment, author a reproducible report, or fork a vetted community notebook.
              </p>
            </div>

            {/* 4 Required Calm Action Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                className="mt-themed-card mt-card-grain mt-hover-lift p-5 text-left space-y-2"
              >
                <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
                  <Compass className="w-5 h-5" />
                </div>
                <div className="font-display font-extrabold text-sm text-ink">
                  1. Take the Explore Tour
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  Walk through the Explore → Review → Graduate lifecycle with interactive Studio pointers.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleOpenNew('marimo')}
                className="mt-themed-card mt-card-grain mt-hover-lift p-5 text-left space-y-2 border-primary/45"
              >
                <div className="w-9 h-9 rounded-xl bg-secondary/20 text-secondary flex items-center justify-center">
                  <FileCode className="w-5 h-5" />
                </div>
                <div className="font-display font-extrabold text-sm text-ink">
                  2. Open Marimo Notebook
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  Reactive Python notebook with browser WASM preview, <code>anywidget</code> sliders, and Pointblank QAQC.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleOpenNew('quarto')}
                className="mt-themed-card mt-card-grain mt-hover-lift p-5 text-left space-y-2"
              >
                <div className="w-9 h-9 rounded-xl bg-tertiary/15 text-tertiary flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="font-display font-extrabold text-sm text-ink">
                  3. Open Quarto Document (.qmd)
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  Split-pane YAML frontmatter, R/Python code chunks, live Math/Mermaid preview, and <code>_quarto.yml</code> Run Kit.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setShowOtherDrawer((v) => !v)}
                className="mt-themed-card mt-card-grain mt-hover-lift p-5 text-left space-y-2"
              >
                <div className="w-9 h-9 rounded-xl bg-subtle text-ink flex items-center justify-center border border-bordercol">
                  <FolderOpen className="w-5 h-5 text-primary" />
                </div>
                <div className="font-display font-extrabold text-sm text-ink">
                  4. Other (Fork Example or Import)
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  Browse starter templates, fork a community example notebook, or import a local <code>.py</code> / <code>.qmd</code> draft.
                </p>
              </button>
            </div>

            {showOtherDrawer && (
              <div className="mt-themed-card p-4 space-y-3 animate-popover-in">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-ink">
                    Fork a Profile Starter or Import Local Draft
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
                    Import .py / .qmd File
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {exploreTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="p-3 rounded-xl bg-subtle/50 border border-bordercol space-y-2 flex flex-col justify-between"
                    >
                      <div>
                        <div className="font-bold text-ink">{tpl.title}</div>
                        <div className="text-[11px] text-muted line-clamp-2 mt-0.5">
                          {tpl.description}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setForkSource(tpl)}
                        className="mt-spring-btn py-1.5 px-2.5 rounded-lg bg-primary text-white font-bold text-[11px] flex items-center justify-center gap-1"
                      >
                        <GitFork className="w-3 h-3" />
                        Fork Clean Copy
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ==================== ACTIVE INTERACTIVE WORKBENCH ==================== */
          <div className="flex-1 flex flex-col min-h-0">
            {/* Sticky Workbench Header Bar */}
            <div className="px-4 py-2.5 border-b border-bordercol bg-surface flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveExploreDraftId(null)}
                  title="Return to Explore Home"
                  className="p-1.5 rounded-lg hover:bg-subtle text-muted hover:text-ink"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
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
                    Clean Fork (Receipts Stripped)
                  </span>
                )}
              </div>

              {/* Execution Mode + Snapshots ("Undo to Last Good State") + Fork */}
              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={activeDraft.execution_mode}
                  onChange={(e) =>
                    updateActiveExploreDraft({
                      execution_mode: e.target.value as 'wasm_sandbox' | 'handoff_kit'
                    })
                  }
                  className="px-2.5 py-1 rounded-lg border border-bordercol bg-subtle font-mono font-bold text-[11px]"
                >
                  <option value="wasm_sandbox">Mode: wasm_sandbox (Browser)</option>
                  <option value="handoff_kit">Mode: handoff_kit (Local Run)</option>
                </select>

                <button
                  type="button"
                  onClick={() => {
                    saveExploreSnapshot();
                    setSnapshotSavedToast(true);
                    window.setTimeout(() => setSnapshotSavedToast(false), 1800);
                  }}
                  className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-bordercol bg-surface hover:border-emerald-500 font-bold text-ink"
                  title="Save timestamped local checkpoint"
                >
                  <History className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{snapshotSavedToast ? '✓ Saved!' : 'Save Snapshot'}</span>
                </button>
                <InfoDrawer title="Snapshots & Forking" compact>
                  <p>
                    <strong>Save Snapshot:</strong> Saves a timestamped checkpoint to your local workspace so you can safely undo AI or manual edits in one click without needing Git commands.
                  </p>
                  <p>
                    <strong>Fork:</strong> Creates an independent copy with prior run receipts stripped.
                  </p>
                </InfoDrawer>

                {activeDraft.snapshots.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) restoreExploreSnapshot(e.target.value);
                    }}
                    className="px-2 py-1 rounded-lg border border-bordercol bg-surface text-[11px] font-semibold text-muted"
                    title="Undo to a saved snapshot"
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
                  className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-bordercol bg-surface hover:border-primary font-bold"
                >
                  <GitFork className="w-3.5 h-3.5 text-primary" />
                  <span>Fork</span>
                </button>
              </div>
            </div>

            {/* Quick Authoring Insert Bar */}
            <div className="px-4 py-2 border-b border-bordercol bg-subtle/35 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted mr-1">
                  Insert:
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleAppendSnippet(
                      `@app.cell\ndef widget_control():\n    slider = mo.ui.slider(start=0.0, stop=1.0, step=0.05, value=0.65, label="Parameter")\n    return (slider,)`
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-surface border border-bordercol hover:border-primary font-bold text-[11px]"
                >
                  <Sliders className="w-3 h-3 inline mr-1 text-primary" />+ anywidget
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
                  <ShieldCheck className="w-3 h-3 inline mr-1 text-tertiary" />+ Pointblank QAQC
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
                  <PauseCircle className="w-3 h-3 inline mr-1 text-secondary" />+ Human Checkpoint
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {activeDraft.kind === 'marimo' && (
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
                    Run Sandbox Cells
                  </button>
                )}

                {activeDraft.kind === 'quarto' && (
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
                    Quarto Run Kit (.qmd + _quarto.yml)
                  </button>
                )}
              </div>
            </div>

            {/* HUMAN-IN-THE-LOOP CHECKPOINT PAUSE BANNER */}
            {activeDraft.checkpoint_state?.active && (
              <div className="m-4 p-4 rounded-2xl bg-amber-500/15 border-2 border-amber-500/60 space-y-2.5 animate-popover-in">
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
                        Automatically logs or updates a review task on your local <strong>Manage</strong> board (works 100% offline and in Sandbox mode), and provides an optional token-free GitHub Issue link when a target repo is configured.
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
                    {checkpointGithubPingUrl && (
                      <a
                        href={checkpointGithubPingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface border border-bordercol font-bold text-ink"
                      >
                        <span>Optional GitHub Ping</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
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
                    placeholder="Record review decision..."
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

            {/* WORKSPACE BODY: MARIMO vs. QUARTO SPLIT-PANE */}
            {activeDraft.kind === 'marimo' ? (
              <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 overflow-y-auto">
                {/* Left: Reactive Marimo Source Editor */}
                <div className="lg:col-span-7 flex flex-col space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-ink">
                      Marimo Notebook Source (<code>{activeDraft.name}.py</code>)
                    </span>
                    <span className="text-[11px] font-mono text-muted">
                      {parsedCells.length} reactive cell(s)
                    </span>
                  </div>
                  <textarea
                    value={activeDraft.code_content}
                    onChange={(e) => updateActiveExploreDraft({ code_content: e.target.value })}
                    spellCheck={false}
                    className="flex-1 min-h-[380px] w-full p-3.5 rounded-2xl border border-bordercol bg-slate-950 text-emerald-100 font-mono text-xs leading-relaxed focus:outline-none focus:border-primary"
                  />
                </div>

                {/* Right: Live Browser Sandbox Cell Outputs & Row-Capped Dataset Preview */}
                <div className="lg:col-span-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-ink">
                      {activeDraft.execution_mode === 'wasm_sandbox'
                        ? 'In-Browser Sandbox Preview'
                        : 'Local Handoff Kit Preview'}
                    </span>
                    <InfoDrawer title="Dual Execution Mode" compact>
                      <p>
                        <strong>wasm_sandbox:</strong> Previews interactive sliders, row-capped tables, and QAQC checks right in your browser with zero server calls.
                      </p>
                      <p>
                        <strong>handoff_kit:</strong> Exports a clean <code>.py</code> + <code>pyproject.toml</code> bundle to run <code>marimo edit</code> locally on multi-gigabyte datasets.
                      </p>
                    </InfoDrawer>
                  </div>

                  {/* Interactive Widget Preview */}
                  {parsedCells.some((c) => c.hasSlider) && (
                    <div className="mt-themed-card p-3.5 space-y-2">
                      <div className="flex items-center justify-between font-bold text-ink">
                        <span>Interactive <code>anywidget</code> / Slider</span>
                        <span className="font-mono text-primary">{sandboxSliderVal.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={0.95}
                        step={0.05}
                        value={sandboxSliderVal}
                        onChange={(e) => setSandboxSliderVal(Number(e.target.value))}
                        className="w-full accent-primary"
                      />
                    </div>
                  )}

                  {/* Bound Row-Capped Dataset Table */}
                  <div className="mt-themed-card p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-ink">
                        Dataset Preview{' '}
                        {activeDraft.dataset_preview
                          ? `(${activeDraft.dataset_preview.name})`
                          : '(Unbound)'}
                      </span>
                      {activeDraft.dataset_preview?.truncated && (
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono text-[10px] font-bold">
                          First {activeDraft.dataset_preview.loadedRowLimit} of{' '}
                          {activeDraft.dataset_preview.totalRows}
                        </span>
                      )}
                    </div>

                    {!activeDraft.dataset_preview ? (
                      <button
                        type="button"
                        onClick={() =>
                          bindExploreDatasetPreview(buildSchemaOnlyDraftDataset(activeSchema))
                        }
                        className="mt-spring-btn w-full py-2 rounded-xl border border-dashed border-primary/50 text-primary font-bold"
                      >
                        <Plus className="w-3.5 h-3.5 inline mr-1" />
                        Generate 0-Cost Schema Draft Table
                      </button>
                    ) : (
                      <div className="overflow-x-auto max-h-48">
                        <table className="w-full text-left border-collapse font-mono text-[10px]">
                          <thead>
                            <tr className="border-b border-bordercol bg-subtle">
                              {activeDraft.dataset_preview.columns.slice(0, 5).map((c) => (
                                <th key={c} className="p-1.5 font-bold text-ink">
                                  {c}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-bordercol/50">
                            {activeDraft.dataset_preview.sampleRows.slice(0, 6).map((row, ri) => (
                              <tr key={ri}>
                                {activeDraft.dataset_preview!.columns.slice(0, 5).map((c) => (
                                  <td key={c} className="p-1.5 text-muted truncate max-w-[90px]">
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

                  {/* Parsed Reactive Cells Map */}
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
                                if (cp) {
                                  triggerExploreHumanCheckpoint(
                                    cp.stepName,
                                    cp.flaggedCount,
                                    cp.reason
                                  );
                                }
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
              </div>
            ) : (
              /* QUARTO (.QMD) SPLIT-PANE EDITOR (YAML Form + Source + Live Safe Preview) */
              <div className="flex-1 flex flex-col p-4 space-y-3 overflow-y-auto">
                {/* YAML Frontmatter Form */}
                <div className="mt-themed-card p-3.5 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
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

                {/* Split-Pane Source & Client-Side Live Preview */}
                <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-4 min-h-[340px]">
                  <div className="flex flex-col space-y-1.5">
                    <span className="font-bold text-ink">
                      Quarto Source (<code>{activeDraft.name}.qmd</code>)
                    </span>
                    <textarea
                      value={activeDraft.code_content}
                      onChange={(e) => updateActiveExploreDraft({ code_content: e.target.value })}
                      spellCheck={false}
                      className="flex-1 min-h-[320px] w-full p-3.5 rounded-2xl border border-bordercol bg-slate-950 text-sky-100 font-mono text-xs leading-relaxed focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div className="mt-themed-card p-5 space-y-3 overflow-y-auto">
                    <div className="pb-2 border-b border-bordercol flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-mono uppercase text-primary font-bold">
                          Live Client-Side Preview ({activeDraft.quarto_frontmatter?.format ?? 'html'})
                        </div>
                        <h2 className="font-display text-lg font-extrabold text-ink">
                          {activeDraft.quarto_frontmatter?.title || activeDraft.title}
                        </h2>
                        <div className="text-[11px] text-muted">
                          {activeDraft.quarto_frontmatter?.author || activeDraft.author} ·{' '}
                          {activeDraft.quarto_frontmatter?.date || activeDraft.date_initiated}
                        </div>
                      </div>
                      <InfoDrawer title="Safe Quarto Preview & Run Kit" compact>
                        <p>
                          Renders YAML frontmatter, headings, equations, Mermaid diagrams, and code chunks safely in the browser. Click <strong>Quarto Run Kit</strong> above to download <code>.qmd</code> + <code>_quarto.yml</code> + <code>environment.yml</code> for local <code>quarto render</code>.
                        </p>
                      </InfoDrawer>
                    </div>

                    {/* Safe Deterministic Block Renderer (Headings, Math, Mermaid, Code Chunks, Prose) */}
                    <div className="space-y-3">
                      {deferredCode.split(/\n(?=```|\$\$|##?\s)/).map((block, idx) => {
                        const trimmed = block.trim();
                        if (!trimmed) return null;
                        if (trimmed.startsWith('```{mermaid}')) {
                          const body = trimmed
                            .replace(/^```\{mermaid\}\s*/, '')
                            .replace(/```$/, '')
                            .trim();
                          return (
                            <div
                              key={idx}
                              className="p-3 rounded-xl bg-primary/5 border border-primary/30 space-y-1"
                            >
                              <div className="text-[10px] font-mono font-bold text-primary">
                                Mermaid Flowchart Block
                              </div>
                              <pre className="font-mono text-[11px] text-ink whitespace-pre-wrap">
                                {body}
                              </pre>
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
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* ==================== RIGHT PANEL: ASSISTANT, SNIPPETS, CHECK & EXPORTS ==================== */}
      <ExploreRightAssistant
        activeDraft={activeDraft}
        onInsertCode={handleAppendSnippet}
        onOpenPublishModal={() => setPublishModalOpen(true)}
      />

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
