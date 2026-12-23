import React, { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  GitBranch,
  Kanban,
  Play,
  PlusCircle,
  Search,
  Sliders,
  Table2
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import { queryManagerProjects } from '../../engine/storage';
import { serializeToYaml, triggerFileDownload } from '../../engine/exporters';
import { safeHttpsUrl } from '../../review-engine';
import { SharingCodeBadge } from '../common/Badges';
import { InfoDrawer } from '../common/InfoDrawer';
import type { ManagerPermissionLevel } from '../../types/mixtape';

/**
 * Normalizes either "owner/repo" or "https://github.com/owner/repo/..." into clean "owner/repo".
 */
function parseGithubOwnerRepo(rawInput: string): { owner: string; repo: string } | null {
  const trimmed = rawInput.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/i);
  if (urlMatch) {
    return { owner: urlMatch[1], repo: urlMatch[2].replace(/\.git$/i, '') };
  }
  const slugMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (slugMatch) {
    return { owner: slugMatch[1], repo: slugMatch[2].replace(/\.git$/i, '') };
  }
  return null;
}

export const StudioManagerView: React.FC = () => {
  const {
    managerProjects,
    selectedProjectId,
    setSelectedProjectId,
    storageAdapterMode,
    storageAdapterNotice,
    setStorageAdapterMode,
    defaultGithubRepo,
    workflows,
    createRepeatableProjectFromTemplate,
    updateSubTaskDetails,
    updateProjectGithubTarget,
    automationRules,
    updateAutomationRules,
    automationEvents,
    managerQuery,
    setManagerQuery,
    loadWorkflowIntoMix,
    startDeployForWorkflow,
    setAppMode
  } = useMixStore();

  const [dashboardView, setDashboardView] = useState<'board' | 'friction' | 'github'>('friction');
  const [tplWorkflowId, setTplWorkflowId] = useState(workflows[0]?.id ?? '');
  const [tplProjectName, setTplProjectName] = useState('Summer Survey — Repeatable Run');
  const [tplDatasetUri, setTplDatasetUri] = useState('./datasets/survey_batch_02/*');
  const [tplPoc, setTplPoc] = useState('K. Field Lead');
  const [showCloneForm, setShowCloneForm] = useState(false);
  const [copiedChecklist, setCopiedChecklist] = useState(false);

  const queryResult = useMemo(
    () => queryManagerProjects(managerProjects, managerQuery),
    [managerProjects, managerQuery]
  );

  const activeProject =
    managerProjects.find((p) => p.id === selectedProjectId) ?? managerProjects[0];

  const allSubTasks = managerProjects.flatMap((p) => p.subTasks);
  const doneCount = allSubTasks.filter((t) => t.status === 'done').length;
  const delayOrWarnCount = allSubTasks.filter(
    (t) => Boolean(t.delay_notes.trim()) || t.warnings.length > 0 || t.status === 'blocked'
  ).length;
  const qaqcAttachedCount = allSubTasks.filter((t) => Boolean(t.qaqc_attached)).length;

  const effectiveRepoRaw = activeProject?.targetGithubRepo ?? defaultGithubRepo;
  const parsedRepo = parseGithubOwnerRepo(effectiveRepoRaw);
  const isPlaceholderRepo =
    !parsedRepo || parsedRepo.owner === 'YOUR_GITHUB_ORG_OR_USER';

  const buildProjectIssueMarkdown = () => {
    if (!activeProject) return '';
    const repoLabel = parsedRepo ? `${parsedRepo.owner}/${parsedRepo.repo}` : effectiveRepoRaw;
    const lines = [
      `# MixTape Project Tracker: ${activeProject.name}`,
      `- **Target GitHub Repository:** \`${repoLabel}\``,
      `- **Root Issue Tag:** ${activeProject.githubRootIssueNumber}`,
      `- **Workflow Mix:** \`${activeProject.workflowSnapshot.name}\` (\`${activeProject.templateWorkflowId}\` · ${activeProject.workflowSnapshot.schema_ref}@${activeProject.workflowSnapshot.schema_version})`,
      `- **Initial Dataset:** \`${activeProject.initialDatasetUri}\``,
      `- **Project Lead:** ${activeProject.ownerPoc} · **Sharing Governance:** \`${activeProject.sharingCode}\``,
      '',
      '## 1:1 Workflow Steps & Port Linkages Checklist',
      ...activeProject.subTasks.map(
        (st) =>
          `- [${st.status === 'done' ? 'x' : ' '}] **${st.githubIssueNumber}** (${st.kind}) — ${st.title} | POC: @${st.poc} | Status: \`${st.status}\` | QAQC: ${
            st.qaqc_attached ? `${st.qaqc_attached.checks_passed}/${st.qaqc_attached.checks_total} passed` : 'pending'
          }${st.delay_notes ? ` | Note: ${st.delay_notes}` : ''}`
      )
    ];
    return lines.join('\n');
  };

  const newGithubIssueHref = useMemo(() => {
    if (!activeProject || !parsedRepo || isPlaceholderRepo) return null;
    const title = `[MixTape Run] ${activeProject.name} (${activeProject.workflowSnapshot.name})`;
    const body = buildProjectIssueMarkdown();
    return `https://github.com/${encodeURIComponent(parsedRepo.owner)}/${encodeURIComponent(
      parsedRepo.repo
    )}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  }, [activeProject, parsedRepo, isPlaceholderRepo]);

  const existingLinkedIssueHref = useMemo(() => {
    if (!activeProject) return null;
    if (activeProject.linkedGithubIssueUrl) {
      return safeHttpsUrl(activeProject.linkedGithubIssueUrl);
    }
    if (parsedRepo && !isPlaceholderRepo) {
      const num = activeProject.githubRootIssueNumber.replace(/[^0-9]/g, '');
      if (num) {
        return `https://github.com/${encodeURIComponent(parsedRepo.owner)}/${encodeURIComponent(
          parsedRepo.repo
        )}/issues/${num}`;
      }
    }
    return null;
  }, [activeProject, parsedRepo, isPlaceholderRepo]);

  return (
    <div className="max-w-7xl mx-auto p-5 space-y-4 text-xs">
      {/* BOX 1: Header & Storage Adapter */}
      <div className="mt-themed-card mt-card-grain p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="font-display text-lg font-extrabold text-ink">
            Studio Manager — Project & Run Tracker
          </h1>
          <InfoDrawer title="Studio Manager & Pluggable Storage" compact>
            <p>
              Manage repeatable scientific projects, track timestamps and bottlenecks across steps, and sync each project with any GitHub repository where you are a member.
            </p>
            <p>
              <strong>Storage Adapter:</strong> Defaults to zero-secret browser <code>IndexedDB</code> + portable JSON/YAML logs, with clean abstraction for enterprise <code>Postgres RBAC</code>.
            </p>
          </InfoDrawer>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-subtle border border-bordercol">
            <Database className="w-3.5 h-3.5 text-primary" />
            <select
              value={storageAdapterMode}
              onChange={(e) =>
                void setStorageAdapterMode(e.target.value as 'static_local' | 'postgres_api')
              }
              aria-label="Storage Adapter"
              className="bg-transparent font-mono font-bold text-ink focus:outline-none"
            >
              <option value="static_local">Local IndexedDB + JSON</option>
              <option value="postgres_api">Postgres RBAC API</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowCloneForm((v) => !v)}
            className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-secondary text-slate-950 font-extrabold"
          >
            <PlusCircle className="w-4 h-4" />
            New Repeatable Project
          </button>

          <button
            type="button"
            onClick={() =>
              triggerFileDownload(
                'mixtape-project-log.json',
                JSON.stringify(managerProjects, null, 2),
                'application/json'
              )
            }
            className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-bordercol bg-surface font-semibold"
          >
            <Download className="w-3.5 h-3.5 text-primary" />
            JSON
          </button>

          <button
            type="button"
            onClick={() =>
              triggerFileDownload('mixtape-project-log.yaml', serializeToYaml(managerProjects))
            }
            className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-bordercol bg-surface font-semibold"
          >
            <Download className="w-3.5 h-3.5 text-tertiary" />
            YAML
          </button>
        </div>
      </div>

      {/* Repeatable Project Drawer */}
      {showCloneForm && (
        <div className="mt-themed-card p-4 bg-secondary/10 border-secondary/50 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-sm text-ink">
              Create Repeatable Project (Swap Initial Dataset)
            </span>
            <InfoDrawer title="Repeatable Project Templates" compact>
              <p>
                Re-use a vetted Mix workflow on a new survey or batch by swapping only the initial dataset path — generating a fresh set of trackable steps and GitHub checklist items.
              </p>
            </InfoDrawer>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-muted mb-1">Workflow Mix</label>
              <select
                value={tplWorkflowId}
                onChange={(e) => setTplWorkflowId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface"
              >
                {workflows.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-muted mb-1">Project Name</label>
              <input
                type="text"
                value={tplProjectName}
                onChange={(e) => setTplProjectName(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface"
              />
            </div>
            <div>
              <label className="block font-bold text-muted mb-1">Initial Dataset URI *</label>
              <input
                type="text"
                value={tplDatasetUri}
                onChange={(e) => setTplDatasetUri(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface font-mono"
              />
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block font-bold text-muted mb-1">Lead POC</label>
                <input
                  type="text"
                  value={tplPoc}
                  onChange={(e) => setTplPoc(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  void createRepeatableProjectFromTemplate(
                    tplWorkflowId,
                    tplProjectName,
                    tplDatasetUri,
                    tplPoc
                  );
                  setShowCloneForm(false);
                }}
                className="mt-spring-btn px-3.5 py-1.5 rounded-lg bg-primary text-white font-bold"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {storageAdapterNotice && (
        <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/50 text-ink font-semibold text-xs">
          {storageAdapterNotice}
        </div>
      )}

      {/* BOX 2: Clean 4-Card KPI Strip (with ⓘ on every box) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="mt-themed-card p-3.5 border-l-4 border-l-primary space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-extrabold uppercase text-muted">
              Steps & Wires
            </span>
            <InfoDrawer title="1:1 Workflow Tasks & Wires" compact>
              <p>
                Total component steps and port connections tracked across your active projects ({managerProjects.length} project(s)).
              </p>
            </InfoDrawer>
          </div>
          <div className="font-display text-xl font-extrabold text-ink">{allSubTasks.length}</div>
        </div>

        <div className="mt-themed-card p-3.5 border-l-4 border-l-emerald-600 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-extrabold uppercase text-muted">
              Completed
            </span>
            <InfoDrawer title="Verified & Saved Steps" compact>
              <p>Tasks whose outputs and QAQC checks have been reviewed and saved.</p>
            </InfoDrawer>
          </div>
          <div className="font-display text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {doneCount} / {allSubTasks.length}
          </div>
        </div>

        <div className="mt-themed-card p-3.5 border-l-4 border-l-tertiary space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-extrabold uppercase text-muted">
              QAQC Attached
            </span>
            <InfoDrawer title="Attached QAQC Reports" compact>
              <p>
                Steps carrying automated or manual Pointblank QAQC reports forwarded to the next analyst.
              </p>
            </InfoDrawer>
          </div>
          <div className="font-display text-xl font-extrabold text-tertiary">
            {qaqcAttachedCount}
          </div>
        </div>

        <div className="mt-themed-card p-3.5 border-l-4 border-l-amber-500 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-extrabold uppercase text-muted">
              Delays / Warnings
            </span>
            <InfoDrawer title="Friction & Bottleneck Counter" compact>
              <p>
                Counts tasks with logged delay notes, blocked status, or run warnings so teams can spot recurring workflow bottlenecks.
              </p>
            </InfoDrawer>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-display text-xl font-extrabold text-amber-600 dark:text-amber-400">
              {delayOrWarnCount}
            </span>
            <button
              type="button"
              onClick={() => setManagerQuery('delayed')}
              className="text-[11px] font-bold text-primary hover:underline"
            >
              Filter →
            </button>
          </div>
        </div>
      </div>

      {/* BOX 3: Per-Project GitHub Repository & Issue Tracker (Multi-Repo Member Support!) */}
      {activeProject && (
        <div className="mt-themed-card p-4 space-y-3 border-primary/35">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-primary" />
              <h2 className="font-extrabold text-sm text-ink">
                Project Selector & External GitHub Repository Issue Link
              </h2>
              <InfoDrawer title="Track Different Projects in Different GitHub Repositories" compact>
                <p>
                  Each MixTape project can link to its own GitHub repository (<code>owner/repo</code> or URL) and tracking issue — ideal when collaborating across multiple lab, cruise, or agency repositories where you are a team member rather than repository owner.
                </p>
                <p>
                  Clicking <strong>Submit Tracking Issue</strong> opens GitHub’s issue composer pre-filled with this project’s Mix, dataset, sharing scope, and 1:1 step checklist using your normal GitHub browser login (zero tokens stored in MixTape).
                </p>
              </InfoDrawer>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  loadWorkflowIntoMix(activeProject.workflowSnapshot);
                  setAppMode('build');
                }}
                className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-bordercol bg-surface hover:border-primary font-bold"
              >
                <Sliders className="w-3.5 h-3.5 text-primary" />
                Open in Mix
              </button>
              <button
                type="button"
                onClick={() => {
                  startDeployForWorkflow(
                    activeProject.workflowSnapshot,
                    activeProject.name,
                    activeProject.initialDatasetUri
                  );
                  setAppMode('deploy');
                }}
                className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-tertiary text-white font-bold"
              >
                <Play className="w-3.5 h-3.5" />
                Run in Play
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
            <div className="md:col-span-4">
              <label className="block text-[11px] font-bold text-muted mb-1">Active Project</label>
              <select
                value={activeProject.id}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-xl border border-bordercol bg-canvas font-bold text-ink"
              >
                {managerProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.githubRootIssueNumber} · {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-bold text-muted mb-1">
                Target GitHub Repository (<code>owner/repo</code> or URL)
              </label>
              <input
                type="text"
                value={activeProject.targetGithubRepo ?? defaultGithubRepo}
                onChange={(e) =>
                  void updateProjectGithubTarget(activeProject.id, {
                    targetGithubRepo: e.target.value
                  })
                }
                placeholder="e.g., research-org/cetacean-survey-runs"
                className="w-full px-2.5 py-1.5 rounded-xl border border-bordercol bg-canvas font-mono text-ink"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold text-muted mb-1">
                Linked Issue # or URL
              </label>
              <input
                type="text"
                value={activeProject.linkedGithubIssueUrl ?? activeProject.githubRootIssueNumber}
                onChange={(e) => {
                  const val = e.target.value.trim();
                  if (val.startsWith('http')) {
                    void updateProjectGithubTarget(activeProject.id, {
                      linkedGithubIssueUrl: val
                    });
                  } else {
                    void updateProjectGithubTarget(activeProject.id, {
                      githubRootIssueNumber: val || '#1',
                      linkedGithubIssueUrl: ''
                    });
                  }
                }}
                placeholder="#410 or Issue URL"
                className="w-full px-2.5 py-1.5 rounded-xl border border-bordercol bg-canvas font-mono text-ink"
              />
            </div>

            <div className="md:col-span-2 flex items-center gap-1.5">
              {newGithubIssueHref ? (
                <a
                  href={newGithubIssueHref}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 mt-spring-btn inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-primary text-white font-extrabold text-center shadow-sm"
                  title={`Open pre-filled GitHub Issue in ${parsedRepo?.owner}/${parsedRepo?.repo}`}
                >
                  <span>Submit Issue</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Enter a valid GitHub owner/repo (replace YOUR_GITHUB_ORG_OR_USER) to submit a tracking issue"
                  className="flex-1 px-3 py-1.5 rounded-xl bg-subtle border border-bordercol text-muted font-bold cursor-not-allowed"
                >
                  Set Repo First
                </button>
              )}

              {existingLinkedIssueHref && (
                <a
                  href={existingLinkedIssueHref}
                  target="_blank"
                  rel="noreferrer"
                  title="Open existing linked GitHub Issue"
                  className="p-1.5 rounded-xl border border-bordercol bg-surface hover:border-primary text-primary"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BOX 4 & BOX 5: Manager Assistant Filter Bar + Automation Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 mt-themed-card p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Search className="w-4 h-4 text-primary" />
              <span className="font-bold text-ink">Manager Assistant Filter</span>
              <InfoDrawer title="Zero-Key Deterministic Filter" compact>
                <p>
                  Filter tasks locally without any external LLM API keys. Try keywords like <code>delayed</code>, <code>warnings</code>, <code>steps</code>, <code>wires</code>, <code>offline</code>, <code>qaqc</code>, or <code>poc:name</code>.
                </p>
              </InfoDrawer>
            </div>
            <span className="text-[11px] text-muted truncate">{queryResult.explanation}</span>
          </div>

          <input
            type="text"
            value={managerQuery}
            onChange={(e) => setManagerQuery(e.target.value)}
            placeholder='Filter tasks — e.g. "delayed", "warnings", "steps", "wires", "poc:lead"...'
            className="w-full px-3 py-1.5 rounded-xl border border-bordercol bg-canvas font-mono text-xs focus:outline-none focus:border-primary"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            {['', 'delayed', 'warnings', 'steps', 'wires', 'offline', 'qaqc'].map((chip) => (
              <button
                key={chip || 'all'}
                type="button"
                onClick={() => setManagerQuery(chip)}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                  managerQuery === chip
                    ? 'bg-primary text-white border-primary'
                    : 'bg-subtle text-muted border-bordercol hover:text-ink'
                }`}
              >
                {chip || 'All Tasks'}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 mt-themed-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-ink flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-secondary" />
              Automation Rules
            </span>
            <InfoDrawer title="Handoff & QAQC Automation Rules" compact>
              <p>
                Controls automatic alerts when steps finish in Play mode, automatic Pointblank QAQC checks, and auto-forwarding upstream QAQC reports to the next assigned POC.
              </p>
            </InfoDrawer>
          </div>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span>Alert on finish / warning</span>
            <input
              type="checkbox"
              checked={automationRules.alertOnFinishOrError}
              onChange={(e) => updateAutomationRules({ alertOnFinishOrError: e.target.checked })}
              className="accent-primary"
            />
          </label>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span>Auto-run QAQC on step finish</span>
            <input
              type="checkbox"
              checked={automationRules.autoRunQaqcOnStepFinish}
              onChange={(e) => updateAutomationRules({ autoRunQaqcOnStepFinish: e.target.checked })}
              className="accent-primary"
            />
          </label>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span>Forward QAQC to next POC</span>
            <input
              type="checkbox"
              checked={automationRules.autoAssignNextPocWithPriorQaqc}
              onChange={(e) =>
                updateAutomationRules({ autoAssignNextPocWithPriorQaqc: e.target.checked })
              }
              className="accent-primary"
            />
          </label>
        </div>
      </div>

      {/* BOX 6: Dashboard View Switcher & Active View */}
      <div className="mt-themed-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-bordercol">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-sm text-ink">Project Task & Issue Views</span>
            {activeProject && <SharingCodeBadge code={activeProject.sharingCode} />}
            <InfoDrawer title="Timestamps, Kanban & GitHub Markdown" compact>
              <p>
                Switch between the <strong>Timestamps & Friction Table</strong> (edit POCs, permissions, status, and delay notes), the <strong>Kanban Board</strong>, and the ready-to-paste <strong>GitHub Issue Markdown</strong> checklist.
              </p>
            </InfoDrawer>
          </div>

          <div className="flex items-center bg-subtle p-1 rounded-xl border border-bordercol">
            <button
              type="button"
              onClick={() => setDashboardView('friction')}
              className={`px-3 py-1 rounded-lg font-bold flex items-center gap-1 ${
                dashboardView === 'friction' ? 'bg-primary text-white' : 'text-muted'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Timestamps
            </button>
            <button
              type="button"
              onClick={() => setDashboardView('board')}
              className={`px-3 py-1 rounded-lg font-bold flex items-center gap-1 ${
                dashboardView === 'board' ? 'bg-primary text-white' : 'text-muted'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              Board
            </button>
            <button
              type="button"
              onClick={() => setDashboardView('github')}
              className={`px-3 py-1 rounded-lg font-bold flex items-center gap-1 ${
                dashboardView === 'github' ? 'bg-primary text-white' : 'text-muted'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              GitHub Markdown
            </button>
          </div>
        </div>

        {dashboardView === 'friction' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-bordercol bg-subtle/50 text-[11px] font-bold text-muted">
                  <th className="p-2.5">Issue</th>
                  <th className="p-2.5">Step / Wire</th>
                  <th className="p-2.5">POC & Role</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5">Timestamps</th>
                  <th className="p-2.5">Delay / Friction Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-bordercol/60">
                {queryResult.matchedSubTasks.map(({ project, subTask, frictionHours }) => (
                  <tr key={subTask.id} className="hover:bg-subtle/30">
                    <td className="p-2.5 font-mono font-bold text-primary">
                      {subTask.githubIssueNumber}
                    </td>
                    <td className="p-2.5 space-y-0.5">
                      <div className="font-bold text-ink">{subTask.title}</div>
                      <div className="flex items-center gap-1.5 text-[10px] text-muted">
                        <span>{subTask.kind === 'wire_linkage' ? 'Wire' : 'Step'}</span>
                        {subTask.qaqc_attached && (
                          <span className="px-1.5 py-0.5 rounded bg-tertiary/15 text-tertiary font-bold">
                            QAQC ✓
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-2.5 space-y-1">
                      <input
                        type="text"
                        value={subTask.poc}
                        onChange={(e) =>
                          void updateSubTaskDetails(project.id, subTask.id, { poc: e.target.value })
                        }
                        className="w-28 px-2 py-0.5 rounded border border-bordercol bg-canvas text-[11px]"
                      />
                      <select
                        value={subTask.permission}
                        onChange={(e) =>
                          void updateSubTaskDetails(project.id, subTask.id, {
                            permission: e.target.value as ManagerPermissionLevel
                          })
                        }
                        className="block w-28 px-1.5 py-0.5 rounded border border-bordercol bg-canvas font-mono text-[10px]"
                      >
                        <option value="view">view</option>
                        <option value="comment">comment</option>
                        <option value="manage">manage</option>
                      </select>
                    </td>
                    <td className="p-2.5">
                      <select
                        value={subTask.status}
                        onChange={(e) =>
                          void updateSubTaskDetails(project.id, subTask.id, {
                            status: e.target.value as
                              | 'queued'
                              | 'available'
                              | 'in_progress'
                              | 'review_gate'
                              | 'done'
                              | 'blocked'
                          })
                        }
                        className="px-2 py-1 rounded-lg border border-bordercol bg-surface font-bold text-[11px]"
                      >
                        <option value="queued">queued</option>
                        <option value="available">available</option>
                        <option value="in_progress">in_progress</option>
                        <option value="review_gate">review_gate</option>
                        <option value="done">done</option>
                        <option value="blocked">blocked</option>
                      </select>
                    </td>
                    <td className="p-2.5 font-mono text-[10px] text-muted space-y-0.5">
                      <div>avail: {subTask.available_at?.slice(11, 19) || '—'}</div>
                      <div>start: {subTask.active_at?.slice(11, 19) || '—'}</div>
                      <div>saved: {subTask.completed_at?.slice(11, 19) || '—'}</div>
                      {frictionHours > 0 && (
                        <div className="text-amber-600 font-bold">{frictionHours}h wait</div>
                      )}
                    </td>
                    <td className="p-2.5">
                      <input
                        type="text"
                        value={subTask.delay_notes}
                        onChange={(e) =>
                          void updateSubTaskDetails(project.id, subTask.id, {
                            delay_notes: e.target.value
                          })
                        }
                        placeholder="Add delay note..."
                        className="w-full min-w-[160px] px-2 py-1 rounded border border-bordercol bg-canvas text-[11px]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {dashboardView === 'board' && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {(['queued', 'available', 'in_progress', 'done'] as const).map((col) => {
              const items = queryResult.matchedSubTasks.filter((r) => r.subTask.status === col);
              return (
                <div key={col} className="p-3 rounded-xl bg-subtle/45 border border-bordercol space-y-2">
                  <div className="font-extrabold uppercase text-[11px] tracking-wider text-muted flex justify-between">
                    <span>{col.replace('_', ' ')}</span>
                    <span className="font-mono text-ink">{items.length}</span>
                  </div>
                  {items.map(({ subTask }) => (
                    <div key={subTask.id} className="mt-themed-card p-2.5 space-y-1 bg-surface">
                      <div className="font-mono text-[10px] text-primary font-bold">
                        {subTask.githubIssueNumber}
                      </div>
                      <div className="font-bold text-ink">{subTask.title}</div>
                      <div className="text-[10px] text-muted">POC: {subTask.poc}</div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}

        {dashboardView === 'github' && activeProject && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-muted">
                Ready-to-paste GitHub Issue body for{' '}
                <code className="text-ink">
                  {parsedRepo ? `${parsedRepo.owner}/${parsedRepo.repo}` : effectiveRepoRaw}
                </code>
              </span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(buildProjectIssueMarkdown());
                  setCopiedChecklist(true);
                  window.setTimeout(() => setCopiedChecklist(false), 1600);
                }}
                className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-white font-bold"
              >
                {copiedChecklist ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Copied Markdown
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy Issue Markdown
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 rounded-xl bg-slate-950 text-emerald-200 font-mono text-[11px] overflow-x-auto">
              {buildProjectIssueMarkdown()}
            </pre>
          </div>
        )}
      </div>

      {/* BOX 7: Automation Activity Log */}
      {automationEvents.length > 0 && (
        <div className="mt-themed-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-ink">Recent Handoff & QAQC Events</span>
            <InfoDrawer title="Automation Event Log" compact>
              <p>Chronological stream of step completions, QAQC results, and repeatable template clones.</p>
            </InfoDrawer>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {automationEvents.slice(0, 4).map((ev) => (
              <div key={ev.id} className="p-2.5 rounded-lg bg-subtle/60 border border-bordercol">
                <span className="font-mono text-[10px] text-primary mr-2">[{ev.rule}]</span>
                <span>{ev.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
