import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  GitFork,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  X
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import type {
  ExploreArtifactKind,
  ExploreExecutionMode,
  ExploreNotebookDraft,
  ExploreStarterTemplate,
  SharingCode
} from '../../types/mixtape';
import {
  evaluateExploreNotebookReview,
  extractReproducibilityEnvelope,
  formatDefaultExploreName
} from '../../engine/explore';
import { InfoDrawer } from '../common/InfoDrawer';
import { SharingCodeBadge } from '../common/Badges';

function parseGithubSlug(rawInput: string): { owner: string; repo: string } | null {
  const trimmed = rawInput.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/i);
  if (urlMatch) return { owner: urlMatch[1], repo: urlMatch[2].replace(/\.git$/i, '') };
  const slugMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (slugMatch) return { owner: slugMatch[1], repo: slugMatch[2].replace(/\.git$/i, '') };
  return null;
}

interface NewExploreModalProps {
  open: boolean;
  initialKind: ExploreArtifactKind;
  onClose: () => void;
}

export const NewExploreNotebookModal: React.FC<NewExploreModalProps> = ({
  open,
  initialKind,
  onClose
}) => {
  const { categories, defaultGithubRepo, userSpecs, createExploreDraft } = useMixStore();
  const today = new Date().toISOString().slice(0, 10);

  const [kind, setKind] = useState<ExploreArtifactKind>(initialKind);
  const [author, setAuthor] = useState(userSpecs.analystName || 'Research Biologist');
  const [dateInitiated, setDateInitiated] = useState(today);
  const [description, setDescription] = useState(
    'Exploratory data validation, feature inspection, and threshold prototyping.'
  );
  const [name, setName] = useState(() => formatDefaultExploreName('feature-qc', 'survey01', today));
  const [executionMode, setExecutionMode] = useState<ExploreExecutionMode>(
    initialKind === 'marimo' ? 'wasm_sandbox' : 'handoff_kit'
  );
  const [sharingCode, setSharingCode] = useState<SharingCode>(
    userSpecs.defaultSharingCode || 'ORG_INTERNAL'
  );
  const [suggestedCategory, setSuggestedCategory] = useState(
    categories[4]?.name || categories[0]?.name || '5. Analysis & Modeling'
  );
  const [linkGithub, setLinkGithub] = useState(false);
  const [targetRepo, setTargetRepo] = useState(defaultGithubRepo);
  const [linkedIssue, setLinkedIssue] = useState('');
  const [pairManageBoard, setPairManageBoard] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKind(initialKind);
    setExecutionMode(initialKind === 'marimo' ? 'wasm_sandbox' : 'handoff_kit');
    setAuthor(userSpecs.analystName || 'Research Biologist');
    setSharingCode(userSpecs.defaultSharingCode || 'ORG_INTERNAL');
    setTargetRepo(defaultGithubRepo);
    setFormError(null);
  }, [open, initialKind, userSpecs.analystName, userSpecs.defaultSharingCode, defaultGithubRepo]);

  if (!open) return null;

  const handleSubmit = () => {
    if (!author.trim() || !dateInitiated.trim() || !description.trim() || !name.trim()) {
      setFormError('All 4 mandatory metadata fields (Author, Date, Description, and Name) are required.');
      return;
    }
    createExploreDraft({
      name: name.trim(),
      author: author.trim(),
      dateInitiated: dateInitiated.trim(),
      description: description.trim(),
      kind,
      executionMode,
      sharingCode,
      suggestedCategory,
      targetGithubRepo: linkGithub ? targetRepo.trim() : defaultGithubRepo,
      linkedGithubIssue: linkGithub ? linkedIssue.trim() : undefined,
      pairWithManageBoard: pairManageBoard
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Start New Explore Notebook or Quarto Document"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="mt-themed-card w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-popover-in">
        <div className="px-5 py-3.5 border-b border-bordercol bg-subtle/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            <h2 className="font-extrabold text-base text-ink">
              Start New {kind === 'marimo' ? 'Marimo Notebook' : 'Quarto Document (.qmd)'}
            </h2>
            <InfoDrawer title="Pre-Populating Future Track Metadata" compact>
              <p>
                These 4 core provenance fields automatically pre-populate your Workflow Component JSON when you graduate this notebook into a reusable Catalog Track.
              </p>
            </InfoDrawer>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-surface text-muted"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/50 text-ink font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Format Toggle */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setKind('marimo');
                setExecutionMode('wasm_sandbox');
              }}
              className={`p-3 rounded-xl border text-left transition-all ${
                kind === 'marimo'
                  ? 'border-primary bg-primary/10 ring-1 ring-primary'
                  : 'border-bordercol bg-surface'
              }`}
            >
              <div className="font-extrabold text-ink">Marimo Notebook (.py)</div>
              <div className="text-[11px] text-muted">Reactive Python cells + browser sandbox</div>
            </button>
            <button
              type="button"
              onClick={() => {
                setKind('quarto');
                setExecutionMode('handoff_kit');
              }}
              className={`p-3 rounded-xl border text-left transition-all ${
                kind === 'quarto'
                  ? 'border-primary bg-primary/10 ring-1 ring-primary'
                  : 'border-bordercol bg-surface'
              }`}
            >
              <div className="font-extrabold text-ink">Quarto Document (.qmd)</div>
              <div className="text-[11px] text-muted">YAML frontmatter + live R/Python report</div>
            </button>
          </div>

          {/* 4 Mandatory Metadata Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-ink mb-1">
                1. Author / Who built this? *
              </label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="e.g., S. Rankin / Survey Lab"
                className="w-full px-3 py-1.5 rounded-xl border border-bordercol bg-canvas"
              />
            </div>

            <div>
              <label className="block font-bold text-ink mb-1">2. Date Initiated *</label>
              <input
                type="date"
                value={dateInitiated}
                onChange={(e) => setDateInitiated(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-bordercol bg-canvas font-mono"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-ink">
                3. Name (Format: <code>&lt;topic&gt;-&lt;data&gt;-&lt;date&gt;</code>) *
              </label>
              <button
                type="button"
                onClick={() => setName(formatDefaultExploreName('outlier-qc', 'survey01', dateInitiated))}
                className="text-[11px] font-bold text-primary hover:underline"
              >
                Auto-format example
              </button>
            </div>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., click-qc-survey01-2026-12-22"
              className="w-full px-3 py-1.5 rounded-xl border border-bordercol bg-canvas font-mono"
            />
          </div>

          <div>
            <label className="block font-bold text-ink mb-1">4. Basic Description *</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What question, feature, or QAQC check are you developing?"
              className="w-full px-3 py-1.5 rounded-xl border border-bordercol bg-canvas"
            />
          </div>

          {/* Execution, Category & Sharing */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <div>
              <label className="block font-bold text-muted mb-1">Execution Mode</label>
              <select
                value={executionMode}
                onChange={(e) => setExecutionMode(e.target.value as ExploreExecutionMode)}
                className="w-full px-2.5 py-1.5 rounded-xl border border-bordercol bg-canvas font-semibold"
              >
                <option value="wasm_sandbox">wasm_sandbox (Browser)</option>
                <option value="handoff_kit">handoff_kit (Local Run)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-muted mb-1">Target Stage</label>
              <select
                value={suggestedCategory}
                onChange={(e) => setSuggestedCategory(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-xl border border-bordercol bg-canvas"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-muted mb-1">Sharing Governance</label>
              <select
                value={sharingCode}
                onChange={(e) => setSharingCode(e.target.value as SharingCode)}
                className="w-full px-2.5 py-1.5 rounded-xl border border-bordercol bg-canvas font-mono"
              >
                <option value="PUBLIC">PUBLIC</option>
                <option value="PUBLIC_DATA_ONLY">PUBLIC_DATA_ONLY</option>
                <option value="PACM_SUMMARY_ONLY">PACM_SUMMARY_ONLY</option>
                <option value="ORG_INTERNAL">ORG_INTERNAL</option>
                <option value="NOAA_INTERNAL">NOAA_INTERNAL</option>
              </select>
            </div>
          </div>

          {/* Optional Pairing Toggles (Manage Board + GitHub Issue) */}
          <div className="p-3.5 rounded-xl bg-subtle/60 border border-bordercol space-y-2.5">
            <div className="font-bold text-ink flex items-center justify-between">
              <span>Optional Project & GitHub Pairing</span>
              <InfoDrawer title="Pairing with Manage & GitHub" compact>
                <p>
                  Creates a live tracking card on your local <strong>Manage</strong> board and/or records a target GitHub repository for one-click issue pings without storing tokens.
                </p>
              </InfoDrawer>
            </div>

            <label className="flex items-center gap-2 cursor-pointer font-medium text-ink">
              <input
                type="checkbox"
                checked={pairManageBoard}
                onChange={(e) => setPairManageBoard(e.target.checked)}
                className="accent-primary"
              />
              <span>Create linked R&D tracking item on the <strong>Manage</strong> board</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer font-medium text-ink">
              <input
                type="checkbox"
                checked={linkGithub}
                onChange={(e) => setLinkGithub(e.target.checked)}
                className="accent-primary"
              />
              <span>Link to a GitHub Repository / Issue</span>
            </label>

            {linkGithub && (
              <div className="space-y-1.5 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    list="user-github-repos-new"
                    value={targetRepo}
                    onChange={(e) => setTargetRepo(e.target.value)}
                    placeholder="owner/repo"
                    className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface font-mono"
                  />
                  <datalist id="user-github-repos-new">
                    {userSpecs.githubRepos.map((r) => (
                      <option key={r.id} value={r.slug}>
                        {r.label}
                      </option>
                    ))}
                  </datalist>
                  <input
                    type="text"
                    value={linkedIssue}
                    onChange={(e) => setLinkedIssue(e.target.value)}
                    placeholder="Issue # (e.g. #42)"
                    className="px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface font-mono"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-bordercol bg-subtle/40 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl border border-bordercol bg-surface text-xs font-bold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="mt-spring-btn px-4 py-1.5 rounded-xl bg-primary text-white text-xs font-extrabold shadow-sm"
          >
            Create & Open in Explore
          </button>
        </div>
      </div>
    </div>
  );
};

interface ForkExploreModalProps {
  source: ExploreStarterTemplate | ExploreNotebookDraft | null;
  onClose: () => void;
}

export const ForkExploreModal: React.FC<ForkExploreModalProps> = ({ source, onClose }) => {
  const { forkExploreItem, userSpecs } = useMixStore();
  const today = new Date().toISOString().slice(0, 10);
  const [newName, setNewName] = useState('');
  const [author, setAuthor] = useState(userSpecs.analystName || 'Research Biologist');

  useEffect(() => {
    if (!source) return;
    const baseTopic = source.name.split('-').slice(0, 2).join('-') || 'forked-explore';
    setNewName(formatDefaultExploreName(baseTopic, 'fork', today));
  }, [source, today]);

  if (!source) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Fork or Clone Explore Notebook"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="mt-themed-card w-full max-w-lg p-5 space-y-4 text-xs shadow-2xl animate-popover-in">
        <div className="flex items-center justify-between border-b border-bordercol pb-2.5">
          <div className="flex items-center gap-2">
            <GitFork className="w-4 h-4 text-primary" />
            <h2 className="font-extrabold text-sm text-ink">Fork / Clone Notebook</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-subtle text-muted">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-400/40 text-ink flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>
            Cloning <strong>{source.title || source.name}</strong> automatically strips any prior <code>run_receipt</code> so your new experiment starts with clean provenance.
          </span>
        </div>

        <div className="space-y-2.5">
          <div>
            <label className="block font-bold text-ink mb-1">
              New Name (<code>&lt;topic&gt;-&lt;data&gt;-&lt;date&gt;</code>) *
            </label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl border border-bordercol bg-canvas font-mono"
            />
          </div>
          <div>
            <label className="block font-bold text-ink mb-1">Your Author Name *</label>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl border border-bordercol bg-canvas"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-bordercol">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl border border-bordercol bg-surface font-bold"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!newName.trim() || !author.trim()}
            onClick={() => {
              forkExploreItem(source, newName, author);
              onClose();
            }}
            className="mt-spring-btn px-4 py-1.5 rounded-xl bg-primary text-white font-extrabold disabled:opacity-40"
          >
            Fork Clean Copy
          </button>
        </div>
      </div>
    </div>
  );
};

interface PublishTrackModalProps {
  open: boolean;
  draft: ExploreNotebookDraft | null;
  onClose: () => void;
}

export const PublishTrackPreflightModal: React.FC<PublishTrackModalProps> = ({
  open,
  draft,
  onClose
}) => {
  const {
    schemas,
    categories,
    exploreRules,
    exploreRuleOverrides,
    extensionsPolicy,
    config,
    workingEnvironment,
    defaultGithubRepo,
    userSpecs,
    registerLocalComponent,
    recordExploreDownload
  } = useMixStore();

  const activeSchema = schemas.find(
    (s) => s.schema_ref === draft?.schema_ref && s.schema_version === draft?.schema_version
  );

  const extracted = useMemo(
    () => (draft ? extractReproducibilityEnvelope(draft, activeSchema) : null),
    [draft, activeSchema]
  );

  const review = useMemo(
    () =>
      draft
        ? evaluateExploreNotebookReview(
            draft,
            exploreRules,
            exploreRuleOverrides,
            extensionsPolicy,
            config.allowlistDomains ?? []
          )
        : null,
    [draft, exploreRules, exploreRuleOverrides, extensionsPolicy, config.allowlistDomains]
  );

  const [compId, setCompId] = useState('');
  const [shortName, setShortName] = useState('');
  const [category, setCategory] = useState('');
  const [inPath, setInPath] = useState('');
  const [outPath, setOutPath] = useState('');
  const [targetRepo, setTargetRepo] = useState(defaultGithubRepo);
  const [publishStatus, setPublishStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !draft || !extracted) return;
    setCompId(extracted.componentDraft.id);
    setShortName(extracted.componentDraft.short_name);
    setCategory(extracted.componentDraft.category);
    setInPath(extracted.inputs[0]?.schema_path ?? '');
    setOutPath(extracted.outputs[0]?.schema_path ?? '');
    setTargetRepo(draft.target_github_repo || defaultGithubRepo);
    setPublishStatus(null);
  }, [open, draft, extracted, defaultGithubRepo]);

  if (!open || !draft || !extracted || !review) return null;

  const finalComponent = {
    ...extracted.componentDraft,
    id: compId.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
    short_name: shortName.trim() || extracted.componentDraft.short_name,
    category: category || extracted.componentDraft.category,
    inputs: extracted.inputs.map((p, idx) =>
      idx === 0 && inPath.trim()
        ? { ...p, schema_path: inPath.trim(), name: inPath.trim().split('.').pop() || p.name }
        : p
    ),
    outputs: extracted.outputs.map((p, idx) =>
      idx === 0 && outPath.trim()
        ? { ...p, schema_path: outPath.trim(), name: outPath.trim().split('.').pop() || p.name }
        : p
    )
  };

  const parsedRepo = parseGithubSlug(targetRepo);
  const isSandboxLocked = config.templateSandboxMode && workingEnvironment === 'sandbox';
  const canOpenGithub = Boolean(
    !isSandboxLocked && parsedRepo && parsedRepo.owner !== 'YOUR_GITHUB_ORG_OR_USER'
  );

  const githubIssueHref = canOpenGithub
    ? `https://github.com/${encodeURIComponent(parsedRepo!.owner)}/${encodeURIComponent(
        parsedRepo!.repo
      )}/issues/new?title=${encodeURIComponent(
        `[Track Graduation] ${finalComponent.short_name} (${finalComponent.id}@${finalComponent.version})`
      )}&body=${encodeURIComponent(
        `${review.markdownReport}\n## Extracted Component JSON\n\`\`\`json\n${JSON.stringify(
          finalComponent,
          null,
          2
        )}\n\`\`\`\n\n## Reproducibility Envelope (\`pyproject.toml\`)\n\`\`\`toml\n${
          extracted.pyprojectToml
        }\n\`\`\``
      )}`
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Publish as Workflow Component Pre-flight Checklist"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="mt-themed-card w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-popover-in">
        <div className="px-5 py-3.5 border-b border-bordercol bg-subtle/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PackageCheck className="w-5 h-5 text-tertiary" />
            <h2 className="font-extrabold text-base text-ink">
              Publish as Workflow Component ("Track") — Pre-Flight Checklist
            </h2>
            <InfoDrawer title="Graduating Explore Work into a Catalog Track" compact>
              <p>
                Automatically extracts your imports/dependencies, <code>@mixtape_input</code> / <code>@mixtape_output</code> schema contracts, and <code>pointblank</code> QAQC hooks, bundling them with your Red/Yellow/Green audit report.
              </p>
            </InfoDrawer>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface text-muted">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Audit Gate Banner */}
          <div
            className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
              review.redCount > 0
                ? 'bg-rose-500/15 border-rose-400/50 text-ink'
                : 'bg-emerald-500/15 border-emerald-400/50 text-ink'
            }`}
          >
            <div className="font-bold flex items-center gap-2">
              {review.redCount > 0 ? (
                <AlertTriangle className="w-4 h-4 text-rose-500" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              )}
              <span>
                Code Check: 🔴 {review.redCount} MUST Fix · 🟡 {review.yellowCount} Recommended · 🟢{' '}
                {review.greenCount} Verified
              </span>
            </div>
            <SharingCodeBadge code={draft.sharing_code} />
          </div>

          {/* 1. Extracted Dependencies & QAQC Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-subtle/50 border border-bordercol space-y-1.5">
              <div className="font-bold text-ink">1. Detected Dependencies (Envelope)</div>
              <div className="font-mono text-[11px] text-primary">
                Python: {extracted.pythonPackages.join(', ') || 'None'}
              </div>
              {extracted.rPackages.length > 0 && (
                <div className="font-mono text-[11px] text-tertiary">
                  R: {extracted.rPackages.join(', ')}
                </div>
              )}
              <div className="text-[11px] text-muted">
                Auto-bundled in <code>pyproject.toml</code> & <code>environment.yml</code>.
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-subtle/50 border border-bordercol space-y-1.5">
              <div className="font-bold text-ink">2. Detected Pointblank QAQC Hooks</div>
              <div className="text-[11px] font-semibold text-ink">
                {extracted.hasPointblankQaqc
                  ? '✓ Pointblank validation assertions detected'
                  : '⚠ No Pointblank block detected (recommended)'}
              </div>
              <div className="text-[11px] text-muted">
                Schema: <code>{draft.schema_ref}@{draft.schema_version}</code>
              </div>
            </div>
          </div>

          {/* 2. Editable Component Identity & Extracted I/O Ports */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-muted mb-1">Track ID *</label>
              <input
                type="text"
                value={compId}
                onChange={(e) => setCompId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-muted mb-1">Short Track Title *</label>
              <input
                type="text"
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas"
              />
            </div>
            <div>
              <label className="block font-bold text-muted mb-1">Catalog Stage</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-muted mb-1">
                Extracted Input <code>schema_path</code>
              </label>
              <input
                type="text"
                value={inPath}
                onChange={(e) => setInPath(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-muted mb-1">
                Extracted Output <code>schema_path</code>
              </label>
              <input
                type="text"
                value={outPath}
                onChange={(e) => setOutPath(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono"
              />
            </div>
          </div>

          {/* Target GitHub Repo for Submission */}
          <div>
            <label className="block font-bold text-muted mb-1">
              Target GitHub Repository for Track Submission (<code>owner/repo</code>)
            </label>
            <input
              type="text"
              list="user-github-repos-publish"
              value={targetRepo}
              onChange={(e) => setTargetRepo(e.target.value)}
              placeholder="e.g., shannonrankin/mixtape"
              className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono"
            />
            <datalist id="user-github-repos-publish">
              {userSpecs.githubRepos.map((r) => (
                <option key={r.id} value={r.slug}>
                  {r.label}
                </option>
              ))}
            </datalist>
          </div>

          {/* Component JSON Preview */}
          <details className="p-3 rounded-xl bg-subtle/50 border border-bordercol">
            <summary className="font-bold text-ink cursor-pointer">
              Inspect Generated Component JSON & Reproducibility Envelope
            </summary>
            <pre className="mt-2 p-3 rounded-xl bg-slate-950 text-emerald-200 font-mono text-[11px] overflow-x-auto max-h-52">
              {JSON.stringify(finalComponent, null, 2)}
            </pre>
          </details>

          {publishStatus && (
            <div className="p-2.5 rounded-xl bg-primary/15 border border-primary/35 text-ink font-bold">
              {publishStatus}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-bordercol bg-subtle/40 flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => {
              const bundlePayload = JSON.stringify(
                {
                  bundleType: 'mixtape-graduated-track-bundle',
                  component: finalComponent,
                  sourceNotebook: {
                    name: draft.name,
                    kind: draft.kind,
                    code: draft.code_content
                  },
                  reproducibilityEnvelope: {
                    pyprojectToml: extracted.pyprojectToml,
                    environmentYml: extracted.environmentYml
                  },
                  reviewAuditMarkdown: review.markdownReport
                },
                null,
                2
              );
              recordExploreDownload(
                `${finalComponent.id}-graduation-bundle.json`,
                'application/json',
                bundlePayload,
                'Track Graduation Bundle'
              );
              setPublishStatus('Downloaded full Track Graduation Bundle (Component + Code + Audit + Deps)!');
            }}
            className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-bordercol bg-surface font-bold text-ink"
          >
            <Download className="w-3.5 h-3.5 text-primary" />
            Save Local Bundle
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {isSandboxLocked ? (
              <span
                className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/50 text-[10px] font-bold text-amber-800 dark:text-amber-200"
                title="Switch Work Environment to Local/Cloud or set templateSandboxMode: false to enable outbound GitHub Issue creation"
              >
                GitHub Issue gated in Sandbox
              </span>
            ) : (
              githubIssueHref &&
              review.passedForPublish && (
                <a
                  href={githubIssueHref}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-primary text-primary font-bold"
                >
                  <span>Submit GitHub Issue</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )
            )}

            <button
              type="button"
              disabled={!review.passedForPublish}
              onClick={() => {
                const res = registerLocalComponent(finalComponent, null);
                if (!res.ok) {
                  setPublishStatus(`Note: ${res.error}`);
                } else {
                  setPublishStatus(
                    `Graduated "${finalComponent.short_name}" into your Mix Catalog! Switch to Mix Mode to wire it.`
                  );
                }
              }}
              title={
                review.passedForPublish
                  ? 'Add directly to Mix Catalog'
                  : 'Resolve 🔴 RED MUST-fix items before publishing to Catalog'
              }
              className="mt-spring-btn px-4 py-1.5 rounded-xl bg-tertiary text-white font-extrabold shadow-sm disabled:opacity-40"
            >
              ✓ Graduate to Mix Catalog
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
