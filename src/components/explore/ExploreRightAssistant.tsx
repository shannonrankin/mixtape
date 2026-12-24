import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Download,
  FileCheck2,
  FolderLock,
  KeyRound,
  Lock,
  PackageCheck,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import type { ExploreNotebookDraft } from '../../types/mixtape';
import {
  buildExploreRunKitFiles,
  evaluateExploreNotebookReview,
  exportUserFunctionsBundleJson,
  exportUserFunctionsBundlePy,
  generateDeterministicExploreSnippet,
  hasEphemeralExploreApiKey,
  setEphemeralExploreApiKey
} from '../../engine/explore';
import { InfoDrawer } from '../common/InfoDrawer';

interface ExploreRightAssistantProps {
  activeDraft: ExploreNotebookDraft | null;
  onInsertCode: (snippet: string) => void;
  onOpenPublishModal: () => void;
}

export const ExploreRightAssistant: React.FC<ExploreRightAssistantProps> = ({
  activeDraft,
  onInsertCode,
  onOpenPublishModal
}) => {
  const {
    schemas,
    config,
    extensionsPolicy,
    exploreRules,
    exploreRuleOverrides,
    updateExploreRuleOverride,
    userFunctions,
    saveUserFunction,
    deleteUserFunction,
    exploreTemplates,
    exploreSessionDownloads,
    recordExploreDownload,
    saveExploreSnapshot
  } = useMixStore();

  const [tab, setTab] = useState<'assistant' | 'snippets' | 'review' | 'downloads'>('assistant');
  const [promptInput, setPromptInput] = useState('');
  const [assistantReply, setAssistantReply] = useState<{
    replySummary: string;
    codeBlock: string;
  } | null>(null);
  const [ephemeralKey, setEphemeralKey] = useState('');
  const [keyStatus, setKeyStatus] = useState<string | null>(null);

  const [snippetQuery, setSnippetQuery] = useState('');
  const [showNewFnForm, setShowNewFnForm] = useState(false);
  const [fnName, setFnName] = useState('');
  const [fnDesc, setFnDesc] = useState('');
  const [fnCode, setFnCode] = useState(
    'def compute_summary_metric(df, col: str):\n    return df[col].dropna().mean()'
  );
  const [showSaveMenu, setShowSaveMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const activeSchema = schemas.find(
    (s) =>
      s.schema_ref === (activeDraft?.schema_ref ?? config.defaults.schemaRef) &&
      s.schema_version === (activeDraft?.schema_version ?? config.defaults.schemaVersion)
  );

  const deferredDraft = useDeferredValue(activeDraft);

  const reviewReport = useMemo(
    () =>
      deferredDraft
        ? evaluateExploreNotebookReview(
            deferredDraft,
            exploreRules,
            exploreRuleOverrides,
            extensionsPolicy,
            config.allowlistDomains ?? []
          )
        : null,
    [deferredDraft, exploreRules, exploreRuleOverrides, extensionsPolicy, config.allowlistDomains]
  );

  const builtInWidgets = [
    {
      id: 'w-anywidget-slider',
      title: 'anywidget / Marimo Confidence Slider',
      tags: 'anywidget slider interactive threshold',
      code: `@app.cell\ndef threshold_widget():\n    cutoff = mo.ui.slider(start=0.10, stop=0.95, step=0.05, value=0.65, label="Confidence Cutoff")\n    return (cutoff,)`
    },
    {
      id: 'w-pointblank-gate',
      title: 'Pointblank Table QAQC Assertion Block',
      tags: 'pointblank qaqc validation nan null',
      code: `@app.cell\ndef qaqc_pointblank_block(df):\n    validation = (\n        pb.Validate(data=df)\n        .col_vals_not_null(columns=list(df.columns[:2]))\n        .interrogate()\n    )\n    return (validation,)`
    },
    {
      id: 'w-human-checkpoint',
      title: 'Human-in-the-Loop Outlier Checkpoint',
      tags: 'checkpoint human review manage issue outlier',
      code: `@app.cell\ndef outlier_human_gate(df):\n    human_review_checkpoint(\n        step_name="Review Flagged Outliers",\n        flagged_count=5,\n        reason="Verify extreme values before Track graduation"\n    )\n    return ()`
    }
  ];

  const q = snippetQuery.trim().toLowerCase();
  const filteredWidgets = builtInWidgets.filter(
    (w) => !q || `${w.title} ${w.tags}`.toLowerCase().includes(q)
  );
  const filteredUserFns = userFunctions.filter(
    (f) => !q || `${f.name} ${f.description} ${f.tags.join(' ')}`.toLowerCase().includes(q)
  );

  if (collapsed) {
    return (
      <aside
        data-tour="explore-right-panel"
        className="no-print w-12 shrink-0 border-l border-bordercol bg-surface flex flex-col items-center py-3 gap-3"
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Expand Workbench Assistant"
          className="p-2 rounded-xl hover:bg-subtle text-secondary"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="[writing-mode:vertical-rl] text-[10px] font-extrabold uppercase tracking-widest text-secondary">
          Assistant & Check
        </span>
      </aside>
    );
  }

  return (
    <aside
      data-tour="explore-right-panel"
      className="no-print w-88 shrink-0 border-l border-bordercol border-t-[3px] border-t-secondary bg-surface flex flex-col h-full overflow-hidden text-xs"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-bordercol bg-secondary/5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-secondary ring-4 ring-secondary/20" />
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink">
            Assistant & Check
          </h2>
          <InfoDrawer title="Zero-Secret Assistant, Functions & Code Check" compact>
            <p>
              Draft snippets offline, insert reusable functions from your gitignored <code>/user-workspace/functions/</code> library, run the deterministic Red/Yellow/Green Code Check, and graduate your work into a Catalog Track.
            </p>
          </InfoDrawer>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title="Collapse Assistant Panel"
          className="p-1 rounded-lg hover:bg-subtle text-muted hover:text-ink"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* 4 Tabs */}
      <div className="p-2 border-b border-bordercol grid grid-cols-4 gap-1 bg-subtle/50 text-[11px]">
        {(
          [
            { id: 'assistant', label: 'AI Helper', icon: <Bot className="w-3.5 h-3.5" /> },
            { id: 'snippets', label: 'Snippets', icon: <Code2 className="w-3.5 h-3.5" /> },
            {
              id: 'review',
              label: reviewReport ? `Check (${reviewReport.redCount}R)` : 'Check',
              icon: <ShieldCheck className="w-3.5 h-3.5" />
            },
            {
              id: 'downloads',
              label: `Files (${exploreSessionDownloads.length})`,
              icon: <Download className="w-3.5 h-3.5" />
            }
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl font-bold transition-all ${
              tab === t.id
                ? 'bg-surface text-primary shadow-sm ring-1 ring-bordercol'
                : 'text-muted hover:text-ink'
            }`}
          >
            {t.icon}
            <span className="truncate max-w-full">{t.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* TAB 1: AI ASSISTANT */}
        {tab === 'assistant' && (
          <div className="space-y-3">
            <div className="p-2.5 rounded-xl bg-subtle/60 border border-bordercol flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-ink flex items-center gap-1.5">
                <FolderLock className="w-3.5 h-3.5 text-emerald-600" />
                Zero-Secret Schema Helper
              </span>
              <InfoDrawer title="BYO Session Key & Enterprise Vertex ADC" compact>
                <p>
                  <strong>Zero hardcoded keys:</strong> Works offline using deterministic schema-aware templates by default.
                </p>
                <p>
                  <strong>Public Mode:</strong> Optional BYO key is held strictly in browser runtime memory (never written to <code>localStorage</code> or Git).
                </p>
                <p>
                  <strong>Enterprise Mode:</strong> Configure <code>VITE_ENTERPRISE_VERTEX_PROXY_URL</code> in gitignored <code>.env.local</code> for keyless Google Cloud ADC.
                </p>
              </InfoDrawer>
            </div>

            <div className="space-y-2">
              <textarea
                rows={3}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder='Ask to draft a Pointblank QAQC cell, distribution figure, outlier checkpoint, or anywidget slider...'
                className="w-full p-2.5 rounded-xl border border-bordercol bg-canvas text-xs"
              />
              <div className="flex flex-wrap gap-1">
                {['Pointblank QAQC', 'Distribution Plot', 'Outlier Checkpoint', 'Slider Widget'].map(
                  (chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setPromptInput(chip)}
                      className="px-2 py-0.5 rounded-full bg-subtle border border-bordercol text-[10px] font-semibold text-muted hover:text-ink"
                    >
                      {chip}
                    </button>
                  )
                )}
              </div>
              <button
                type="button"
                disabled={!activeDraft}
                onClick={() => {
                  if (!activeDraft) return;
                  const drafted = generateDeterministicExploreSnippet(
                    promptInput || 'qaqc',
                    activeDraft,
                    activeSchema
                  );
                  setAssistantReply(drafted);
                }}
                className="mt-spring-btn w-full py-1.5 px-3 rounded-xl bg-primary text-white font-extrabold disabled:opacity-40"
              >
                <Sparkles className="w-3.5 h-3.5 inline mr-1" />
                Draft Cell Snippet
              </button>
            </div>

            {assistantReply && (
              <div className="mt-themed-card p-3 space-y-2">
                <p className="text-[11px] font-semibold text-ink">{assistantReply.replySummary}</p>
                <pre className="p-2.5 rounded-lg bg-slate-950 text-emerald-200 font-mono text-[10px] overflow-x-auto">
                  {assistantReply.codeBlock}
                </pre>
                <button
                  type="button"
                  disabled={!activeDraft}
                  onClick={() => onInsertCode(assistantReply.codeBlock)}
                  className="mt-spring-btn w-full py-1.5 rounded-lg bg-secondary text-slate-950 font-extrabold text-[11px] disabled:opacity-40"
                >
                  + Insert into Active Document
                </button>
              </div>
            )}

            <details className="p-2.5 rounded-xl bg-subtle/50 border border-bordercol">
              <summary className="font-bold text-[11px] text-muted cursor-pointer flex items-center gap-1.5">
                <KeyRound className="w-3 h-3 text-primary" />
                Ephemeral Session BYO Key / Vertex ADC
              </summary>
              <div className="pt-2 space-y-2">
                <input
                  type="password"
                  value={ephemeralKey}
                  onChange={(e) => {
                    setEphemeralKey(e.target.value);
                    setEphemeralExploreApiKey(e.target.value || null);
                    setKeyStatus(
                      e.target.value
                        ? 'Held in runtime RAM only (0 bytes in localStorage).'
                        : null
                    );
                  }}
                  placeholder="Session-only API key (never persisted)..."
                  className="w-full px-2 py-1 rounded border border-bordercol bg-surface text-[11px]"
                />
                {hasEphemeralExploreApiKey() && (
                  <button
                    type="button"
                    onClick={() => {
                      setEphemeralKey('');
                      setEphemeralExploreApiKey(null);
                      setKeyStatus('Purged session key from memory.');
                    }}
                    className="text-[10px] text-rose-600 underline font-bold"
                  >
                    Purge Key from RAM
                  </button>
                )}
                {keyStatus && <div className="text-[10px] text-muted">{keyStatus}</div>}
              </div>
            </details>
          </div>
        )}

        {/* TAB 2: SNIPPETS, WIDGETS & SAVED USER FUNCTIONS */}
        {tab === 'snippets' && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={snippetQuery}
                onChange={(e) => setSnippetQuery(e.target.value)}
                placeholder="Search widgets & /user-workspace/functions..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-bordercol bg-canvas text-xs"
              />
            </div>

            {/* Interactive Widgets */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-muted px-1">
                Widgets & QAQC Snippets
              </div>
              {filteredWidgets.map((w) => (
                <div key={w.id} className="mt-themed-card p-2.5 space-y-1.5">
                  <div className="font-bold text-ink">{w.title}</div>
                  <button
                    type="button"
                    disabled={!activeDraft}
                    onClick={() => onInsertCode(w.code)}
                    className="mt-spring-btn px-2.5 py-1 rounded-lg bg-primary/15 text-primary font-bold text-[11px] disabled:opacity-40"
                  >
                    + Insert Block
                  </button>
                </div>
              ))}
            </div>

            {/* Saved Functions Library (/user-workspace/functions/) */}
            <div className="space-y-1.5 pt-2 border-t border-bordercol">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted flex items-center gap-1">
                  <span>Saved Functions (/user-workspace/)</span>
                  <InfoDrawer title="Gitignored User Functions Library" compact>
                    <p>
                      Stored in your isolated user workspace and gitignored under <code>/user-workspace/functions/</code> so personal helpers never mix into base app code until you graduate them.
                    </p>
                  </InfoDrawer>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowNewFnForm((v) => !v)}
                    className="text-[11px] font-bold text-primary hover:underline"
                  >
                    {showNewFnForm ? 'Close' : '+ New'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      recordExploreDownload(
                        'user_workspace_functions.json',
                        'application/json',
                        exportUserFunctionsBundleJson(userFunctions),
                        'Saved Functions Library (.json)'
                      )
                    }
                    className="text-[11px] font-bold text-tertiary hover:underline"
                    title="Export portable /user-workspace/functions/ JSON bundle"
                  >
                    .json
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      recordExploreDownload(
                        'user_workspace_functions.py',
                        'text/x-python;charset=utf-8',
                        exportUserFunctionsBundlePy(userFunctions),
                        'Saved Functions Library (.py)'
                      )
                    }
                    className="text-[11px] font-bold text-tertiary hover:underline"
                    title="Export portable /user-workspace/functions/ Python bundle"
                  >
                    .py
                  </button>
                </div>
              </div>

              {showNewFnForm && (
                <div className="p-2.5 rounded-xl bg-subtle/80 border border-bordercol space-y-2">
                  <input
                    type="text"
                    value={fnName}
                    onChange={(e) => setFnName(e.target.value)}
                    placeholder="function_name"
                    className="w-full px-2 py-1 rounded border border-bordercol bg-surface font-mono"
                  />
                  <input
                    type="text"
                    value={fnDesc}
                    onChange={(e) => setFnDesc(e.target.value)}
                    placeholder="Short description..."
                    className="w-full px-2 py-1 rounded border border-bordercol bg-surface"
                  />
                  <textarea
                    rows={3}
                    value={fnCode}
                    onChange={(e) => setFnCode(e.target.value)}
                    className="w-full p-2 rounded border border-bordercol bg-slate-950 text-emerald-200 font-mono text-[10px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!fnName.trim()) return;
                      saveUserFunction({
                        name: fnName.trim(),
                        language: 'python',
                        signature: `${fnName.trim()}(...)`,
                        description: fnDesc.trim() || 'User helper function',
                        code: fnCode,
                        tags: ['custom']
                      });
                      setFnName('');
                      setFnDesc('');
                      setShowNewFnForm(false);
                    }}
                    className="w-full py-1 rounded-lg bg-primary text-white font-bold"
                  >
                    Save to Personal Library
                  </button>
                </div>
              )}

              {filteredUserFns.map((fn) => (
                <div key={fn.id} className="mt-themed-card p-2.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-1">
                    <div>
                      <div className="font-mono font-bold text-ink">{fn.name}()</div>
                      <div className="text-[10px] text-muted">{fn.description}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteUserFunction(fn.id)}
                      className="p-1 rounded hover:bg-rose-500/15 text-muted hover:text-rose-500"
                      title="Delete saved function"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={!activeDraft}
                      onClick={() =>
                        onInsertCode(
                          `# From /user-workspace/functions/${fn.name}.py\n${fn.code}\n`
                        )
                      }
                      className="mt-spring-btn px-2 py-0.5 rounded bg-tertiary/15 text-tertiary font-bold text-[10px] disabled:opacity-40"
                    >
                      <Plus className="w-2.5 h-2.5 inline" /> Insert Function
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Workbook Snippets */}
            {exploreTemplates.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-bordercol">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-muted px-1">
                  Starter Workbook Cells
                </div>
                {exploreTemplates.map((tpl) => (
                  <div key={tpl.id} className="p-2.5 rounded-xl bg-subtle/40 border border-bordercol flex items-center justify-between gap-2">
                    <span className="truncate font-semibold text-ink">{tpl.title}</span>
                    <button
                      type="button"
                      disabled={!activeDraft}
                      onClick={() => onInsertCode(`\n# Snippet from ${tpl.name}\n${tpl.code_content}`)}
                      className="px-2 py-0.5 rounded bg-surface border border-bordercol font-bold text-[10px] shrink-0 disabled:opacity-40"
                    >
                      + Append
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CODE CHECK (DETERMINISTIC RED / YELLOW / GREEN ENGINE) */}
        {tab === 'review' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                Deterministic Code & Safety Audit
              </span>
              <InfoDrawer title="Red / Yellow / Green Review Rules" compact>
                <p>
                  <strong>🔴 Red (MUST fix):</strong> Immutable security, metadata, and allowlist rules required before Track graduation.
                </p>
                <p>
                  <strong>🟡 Yellow (Recommended):</strong> Naming, QAQC, and portability checks (customizable in your personal settings below).
                </p>
                <p>
                  <strong>🟢 Green:</strong> Verified provenance & contracts.
                </p>
              </InfoDrawer>
            </div>
            {!activeDraft || !reviewReport ? (
              <p className="text-muted italic">
                Open a Marimo notebook or Quarto document to run the Red/Yellow/Green safety & reproducibility check.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-400/50">
                    <div className="font-mono font-extrabold text-sm text-rose-600 dark:text-rose-400">
                      {reviewReport.redCount}
                    </div>
                    <div className="text-[10px] font-bold text-ink">🔴 MUST Fix</div>
                  </div>
                  <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-400/50">
                    <div className="font-mono font-extrabold text-sm text-amber-600 dark:text-amber-400">
                      {reviewReport.yellowCount}
                    </div>
                    <div className="text-[10px] font-bold text-ink">🟡 Recommend</div>
                  </div>
                  <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-400/50">
                    <div className="font-mono font-extrabold text-sm text-emerald-600 dark:text-emerald-400">
                      {reviewReport.greenCount}
                    </div>
                    <div className="text-[10px] font-bold text-ink">🟢 Verified</div>
                  </div>
                </div>

                <div className="space-y-2">
                  {reviewReport.findings.map((f) => {
                    const cls =
                      f.level === 'red'
                        ? 'bg-rose-500/12 border-rose-400/50'
                        : f.level === 'yellow'
                          ? 'bg-amber-500/12 border-amber-400/50'
                          : 'bg-emerald-500/10 border-emerald-400/40';
                    const badge = f.level === 'red' ? '🔴' : f.level === 'yellow' ? '🟡' : '🟢';
                    return (
                      <div key={f.ruleId} className={`p-2.5 rounded-xl border space-y-1 ${cls}`}>
                        <div className="font-bold text-ink">
                          {badge} {f.title}
                        </div>
                        <div className="text-[11px] text-muted">{f.detail}</div>
                        {f.remediation && (
                          <div className="text-[10px] font-semibold text-primary">
                            Fix: {f.remediation}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    recordExploreDownload(
                      `${activeDraft.name}-audit.md`,
                      'text/markdown;charset=utf-8',
                      reviewReport.markdownReport,
                      'Code Check Audit (.md)'
                    )
                  }
                  className="w-full py-1.5 px-3 rounded-xl border border-bordercol bg-surface font-bold text-ink hover:border-primary"
                >
                  Download Audit Report (.md)
                </button>

                {/* User-Modifiable Rule Overrides (Saved in Personal User Settings) */}
                <details className="p-2.5 rounded-xl bg-subtle/60 border border-bordercol">
                  <summary className="font-bold text-[11px] text-ink cursor-pointer">
                    Customize Rule Overrides (Personal Settings)
                  </summary>
                  <div className="pt-2 space-y-1.5">
                    {exploreRules.map((rule) => {
                      const ov = exploreRuleOverrides[rule.id];
                      const enabled = ov ? ov.enabled : true;
                      return (
                        <div
                          key={rule.id}
                          className="flex items-center justify-between gap-2 p-1.5 rounded bg-surface border border-bordercol"
                        >
                          <span className="truncate text-[11px] font-medium text-ink">
                            {rule.title}
                          </span>
                          {rule.userOverridable ? (
                            <input
                              type="checkbox"
                              checked={enabled}
                              onChange={(e) =>
                                updateExploreRuleOverride(rule.id, { enabled: e.target.checked })
                              }
                              className="accent-primary shrink-0"
                              title="Toggle personal rule override"
                            />
                          ) : (
                            <span title="Mandatory security rule (cannot be disabled)">
                              <Lock className="w-3 h-3 text-rose-500 shrink-0" />
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </details>
              </>
            )}
          </div>
        )}

        {/* TAB 4: SESSION DOWNLOADS / EXPORTS */}
        {tab === 'downloads' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                Session Exports
              </span>
              <InfoDrawer title="Reproducibility Envelopes & Exports" compact>
                <p>
                  Every exported Run Kit automatically includes detected Python/R dependencies (<code>pyproject.toml</code> / <code>environment.yml</code>) alongside MixTape schema metadata.
                </p>
              </InfoDrawer>
            </div>
            {exploreSessionDownloads.length === 0 ? (
              <p className="text-muted italic">No files exported yet in this session.</p>
            ) : (
              exploreSessionDownloads.map((dl) => (
                <div
                  key={dl.id}
                  className="mt-themed-card p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-ink truncate">{dl.filename}</div>
                    <div className="text-[10px] text-muted">
                      {dl.kindLabel} · {dl.exportedAt.slice(11, 19)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      recordExploreDownload(dl.filename, dl.mimeType, dl.content, dl.kindLabel)
                    }
                    className="p-1.5 rounded-lg bg-subtle hover:bg-primary/15 text-primary shrink-0"
                    title="Download again"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Bottom Sticky Action Bar */}
      <div className="p-3 border-t border-bordercol bg-subtle/45 space-y-2 relative">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!activeDraft}
            onClick={() => setTab('review')}
            className="flex-1 mt-spring-btn py-2 px-2.5 rounded-xl border border-bordercol bg-surface hover:border-primary font-extrabold text-[11px] flex items-center justify-center gap-1 disabled:opacity-40"
          >
            <FileCheck2 className="w-3.5 h-3.5 text-primary" />
            <span>Code Check</span>
          </button>

          <button
            type="button"
            disabled={!activeDraft}
            onClick={() => setShowSaveMenu((v) => !v)}
            className="flex-1 mt-spring-btn py-2 px-2.5 rounded-xl bg-secondary text-slate-950 font-extrabold text-[11px] flex items-center justify-center gap-1 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save / Graduate ▾</span>
          </button>

          <InfoDrawer title="Code Check & Track Graduation" compact>
            <p>
              Run <strong>Code Check</strong> to verify zero secrets and valid metadata, then click <strong>Save / Graduate</strong> to export a reproducible Run Kit or publish your notebook as a reusable Mix Catalog Track.
            </p>
          </InfoDrawer>
        </div>

        {showSaveMenu && activeDraft && (
          <div className="p-2 rounded-2xl bg-surface border-2 border-primary/40 shadow-elevated space-y-1 animate-popover-in">
            <button
              type="button"
              onClick={() => {
                saveExploreSnapshot('Manual Save');
                setShowSaveMenu(false);
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-subtle font-bold text-ink flex items-center gap-2"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Save Snapshot Locally</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const kit = buildExploreRunKitFiles(activeDraft, activeSchema);
                kit.forEach((f) =>
                  recordExploreDownload(f.filename, f.mimeType, f.content, 'Reproducibility Run Kit')
                );
                setShowSaveMenu(false);
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-subtle font-bold text-ink flex items-center gap-2"
            >
              <Download className="w-3.5 h-3.5 text-primary" />
              <span>
                Export {activeDraft.kind === 'marimo' ? '.py + pyproject.toml' : 'Quarto Run Kit (.qmd)'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowSaveMenu(false);
                onOpenPublishModal();
              }}
              className="w-full text-left px-2.5 py-2 rounded-lg bg-tertiary/15 hover:bg-tertiary/25 font-extrabold text-ink flex items-center gap-2 border border-tertiary/40"
            >
              <PackageCheck className="w-4 h-4 text-tertiary shrink-0" />
              <span>Publish as Workflow Component ("Track")</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
