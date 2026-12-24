import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Database,
  Download,
  ExternalLink,
  GitBranch,
  Kanban,
  Lightbulb,
  Maximize2,
  Play,
  PlusCircle,
  Search,
  Sliders,
  Table2,
  X
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import { queryManagerProjects } from '../../engine/storage';
import { serializeToYaml, triggerFileDownload } from '../../engine/exporters';
import { safeHttpsUrl } from '../../review-engine';
import { SharingCodeBadge } from '../common/Badges';
import { InfoDrawer } from '../common/InfoDrawer';
import type { ManagerPermissionLevel } from '../../types/mixtape';

const MANAGE_TIPS = [
  'Link each project to any collaborative GitHub repository (`owner/repo`) where you are a member.',
  'Use "New Run" to clone a workflow template onto a new dataset batch in 1 click.',
  'Type `delayed`, `warnings`, `wires`, or `poc:lead` into the Filter bar — zero API keys needed.',
  'Explore checkpoints and Play QAQC completions sync onto this Manage board automatically.'
];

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

export const StudioManagerView: React.FC<{ hideSidebars?: boolean }> = ({
  hideSidebars = false
}) => {
  const {
    manageTabs,
    activeManageTabId,
    openManageTab,
    closeManageTab,
    setActiveManageTab,
    managerProjects,
    selectedProjectId,
    setSelectedProjectId,
    storageAdapterMode,
    storageAdapterNotice,
    setStorageAdapterMode,
    config,
    workingEnvironment,
    defaultGithubRepo,
    userSpecs,
    setUserSpecsWizardOpen,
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
    launchTour,
    openCenterFullScreenInNewPage,
    setAppMode
  } = useMixStore();

  const [tplWorkflowId, setTplWorkflowId] = useState(workflows[0]?.id ?? '');
  const [tplProjectName, setTplProjectName] = useState('Summer Survey — Repeatable Run');
  const [tplDatasetUri, setTplDatasetUri] = useState('./datasets/survey_batch_02/*');
  const [tplPoc, setTplPoc] = useState('K. Field Lead');
  const [showCloneForm, setShowCloneForm] = useState(false);
  const [copiedChecklist, setCopiedChecklist] = useState(false);
  const [sanitizeIssuePaths, setSanitizeIssuePaths] = useState(true);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);
  const [tipPaused, setTipPaused] = useState(false);

  useEffect(() => {
    if (tipPaused) return undefined;
    const id = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % MANAGE_TIPS.length);
    }, 8500);
    return () => window.clearInterval(id);
  }, [tipPaused]);

  const queryResult = useMemo(
    () => queryManagerProjects(managerProjects, managerQuery),
    [managerProjects, managerQuery]
  );

  const activeProject =
    managerProjects.find((p) => p.id === selectedProjectId) ?? managerProjects[0];

  const activeTab = manageTabs.find((t) => t.id === activeManageTabId) ?? manageTabs[0];

  const allSubTasks = managerProjects.flatMap((p) => p.subTasks);
  const doneCount = allSubTasks.filter((t) => t.status === 'done').length;
  const delayOrWarnCount = allSubTasks.filter(
    (t) => Boolean(t.delay_notes.trim()) || t.warnings.length > 0 || t.status === 'blocked'
  ).length;
  const qaqcAttachedCount = allSubTasks.filter((t) => Boolean(t.qaqc_attached)).length;

  const effectiveRepoRaw = activeProject?.targetGithubRepo ?? defaultGithubRepo;
  const parsedRepo = parseGithubOwnerRepo(effectiveRepoRaw);
  const isPlaceholderRepo = !parsedRepo || parsedRepo.owner === 'YOUR_GITHUB_ORG_OR_USER';
  const isSandboxLocked = config.templateSandboxMode && workingEnvironment === 'sandbox';

  const buildProjectIssueMarkdown = (forceSanitize?: boolean) => {
    if (!activeProject) return '';
    const repoLabel = parsedRepo ? `${parsedRepo.owner}/${parsedRepo.repo}` : effectiveRepoRaw;
    const shouldRedact =
      (forceSanitize ?? sanitizeIssuePaths) && activeProject.sharingCode !== 'PUBLIC';
    const safeDatasetUri = shouldRedact
      ? `[REDACTED DATASET URI — ${activeProject.sharingCode}]`
      : activeProject.initialDatasetUri;

    const lines = [
      `# MixTape Project Tracker: ${activeProject.name}`,
      `- **Target GitHub Repository:** \`${repoLabel}\``,
      `- **Root Issue Tag:** ${activeProject.githubRootIssueNumber}`,
      `- **Workflow Mix:** \`${activeProject.workflowSnapshot.name}\` (\`${activeProject.templateWorkflowId}\` · ${activeProject.workflowSnapshot.schema_ref}@${activeProject.workflowSnapshot.schema_version})`,
      `- **Initial Dataset:** \`${safeDatasetUri}\``,
      `- **Project Lead:** ${activeProject.ownerPoc} · **Sharing Governance:** \`${activeProject.sharingCode}\``,
      '',
      '## 1:1 Workflow Steps & Port Linkages Checklist',
      ...activeProject.subTasks.map(
        (st) =>
          `- [${st.status === 'done' ? 'x' : ' '}] **${st.githubIssueNumber}** (${st.kind}) — ${st.title} | POC: @${st.poc} | Status: \`${st.status}\` | QAQC: ${
            st.qaqc_attached
              ? `${st.qaqc_attached.checks_passed}/${st.qaqc_attached.checks_total} passed`
              : 'pending'
          }${st.delay_notes ? ` | Note: ${st.delay_notes}` : ''}`
      )
    ];
    return lines.join('\n');
  };

  const newGithubIssueHref = useMemo(() => {
    if (!activeProject || !parsedRepo || isPlaceholderRepo || isSandboxLocked) return null;
    const title = `[MixTape Run] ${activeProject.name} (${activeProject.workflowSnapshot.name})`;
    const body = buildProjectIssueMarkdown();
    return `https://github.com/${encodeURIComponent(parsedRepo.owner)}/${encodeURIComponent(
      parsedRepo.repo
    )}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  }, [activeProject, parsedRepo, isPlaceholderRepo, isSandboxLocked, sanitizeIssuePaths]);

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
    <div className="flex flex-1 min-h-0 overflow-hidden bg-canvas text-xs">
      {/* ==================== LEFT PANEL: PROJECTS, STORAGE & GITHUB REPO ==================== */}
      {!hideSidebars &&
        (leftCollapsed ? (
          <aside
            data-tour="manage-left-panel"
            className="no-print w-12 shrink-0 border-r border-bordercol bg-surface flex flex-col items-center py-3 gap-3"
          >
            <button
              type="button"
              onClick={() => setLeftCollapsed(false)}
              title="Expand Projects Panel"
              className="p-2 rounded-xl hover:bg-subtle text-primary"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="[writing-mode:vertical-rl] rotate-180 text-[10px] font-extrabold uppercase tracking-widest text-primary">
              Projects & GitHub
            </span>
          </aside>
        ) : (
          <aside
            data-tour="manage-left-panel"
            className="no-print w-80 shrink-0 border-r border-bordercol border-t-[3px] border-t-primary bg-surface flex flex-col h-full overflow-hidden"
          >
            <div className="px-3.5 py-2.5 border-b border-bordercol bg-primary/5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-primary ring-4 ring-primary/20" />
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink">
                  Projects & GitHub
                </h2>
                <InfoDrawer title="Multi-Repo Project Tracking & Storage" compact>
                  <p>
                    Each project can link to its own GitHub repository (<code>owner/repo</code>) and issue — ideal when collaborating as a member across multiple lab or agency repos.
                  </p>
                </InfoDrawer>
              </div>
              <button
                type="button"
                onClick={() => setLeftCollapsed(true)}
                className="p-1 rounded-lg hover:bg-subtle text-muted hover:text-ink"
                title="Collapse Projects Panel"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3.5">
              {/* Storage Adapter */}
              <div className="p-2.5 rounded-xl bg-subtle/60 border border-bordercol space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase text-muted">
                  <span className="flex items-center gap-1">
                    <Database className="w-3 h-3 text-primary" /> Storage Adapter
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        triggerFileDownload(
                          'mixtape-project-log.json',
                          JSON.stringify(managerProjects, null, 2),
                          'application/json'
                        )
                      }
                      className="text-primary hover:underline"
                    >
                      .json
                    </button>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() =>
                        triggerFileDownload(
                          'mixtape-project-log.yaml',
                          serializeToYaml(managerProjects)
                        )
                      }
                      className="text-tertiary hover:underline"
                    >
                      .yaml
                    </button>
                  </div>
                </div>
                <select
                  value={storageAdapterMode}
                  onChange={(e) =>
                    void setStorageAdapterMode(e.target.value as 'static_local' | 'postgres_api')
                  }
                  className="w-full px-2 py-1 rounded-lg border border-bordercol bg-surface font-mono font-bold text-[11px]"
                >
                  <option value="static_local">IndexedDB + JSON (Static)</option>
                  <option value="postgres_api">Postgres RBAC API</option>
                </select>
              </div>

              {/* Active Project Selector & Repeatable Clone */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                    Active Projects ({managerProjects.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowCloneForm((v) => !v)}
                    className="text-[11px] font-bold text-primary hover:underline flex items-center gap-0.5"
                  >
                    <PlusCircle className="w-3 h-3" />
                    {showCloneForm ? 'Close' : 'New Run'}
                  </button>
                </div>

                {showCloneForm && (
                  <div className="p-2.5 rounded-xl bg-secondary/10 border border-secondary/40 space-y-2">
                    <select
                      value={tplWorkflowId}
                      onChange={(e) => setTplWorkflowId(e.target.value)}
                      className="w-full px-2 py-1 rounded border border-bordercol bg-surface"
                    >
                      {workflows.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={tplProjectName}
                      onChange={(e) => setTplProjectName(e.target.value)}
                      placeholder="New Project Title"
                      className="w-full px-2 py-1 rounded border border-bordercol bg-surface"
                    />
                    <input
                      type="text"
                      value={tplDatasetUri}
                      onChange={(e) => setTplDatasetUri(e.target.value)}
                      placeholder="New Dataset URI"
                      className="w-full px-2 py-1 rounded border border-bordercol bg-surface font-mono"
                    />
                    <input
                      type="text"
                      value={tplPoc}
                      onChange={(e) => setTplPoc(e.target.value)}
                      placeholder="Lead POC"
                      className="w-full px-2 py-1 rounded border border-bordercol bg-surface"
                    />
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
                      className="w-full py-1.5 rounded-lg bg-primary text-white font-bold"
                    >
                      Create Repeatable Project
                    </button>
                  </div>
                )}

                {managerProjects.map((p) => {
                  const selected = activeProject?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedProjectId(p.id)}
                      className={`w-full text-left mt-themed-card p-2.5 space-y-1 ${
                        selected ? 'ring-2 ring-primary border-primary bg-primary/5' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-bold text-primary">
                          {p.githubRootIssueNumber}
                        </span>
                        <SharingCodeBadge code={p.sharingCode} />
                      </div>
                      <div className="font-bold text-ink truncate">{p.name}</div>
                      <div className="text-[10px] font-mono text-muted truncate">
                        {p.initialDatasetUri}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Per-Project GitHub Repository & Issue Linker */}
              {activeProject && (
                <div className="p-3 rounded-xl bg-subtle/60 border border-bordercol space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-ink flex items-center gap-1">
                      <GitBranch className="w-3.5 h-3.5 text-primary" />
                      GitHub Repo & Issue
                    </span>
                    <InfoDrawer title="Collaborative GitHub Repo Link" compact>
                      <p>
                        Enter any <code>owner/repo</code> where you are a member to open a pre-filled tracking issue (zero stored tokens).
                      </p>
                    </InfoDrawer>
                  </div>

                  <input
                    type="text"
                    list="manage-user-repos"
                    value={activeProject.targetGithubRepo ?? defaultGithubRepo}
                    onChange={(e) =>
                      void updateProjectGithubTarget(activeProject.id, {
                        targetGithubRepo: e.target.value
                      })
                    }
                    placeholder="owner/repo"
                    className="w-full px-2 py-1 rounded-lg border border-bordercol bg-surface font-mono"
                  />
                  <datalist id="manage-user-repos">
                    {userSpecs.githubRepos.map((r) => (
                      <option key={r.id} value={r.slug}>
                        {r.label}
                      </option>
                    ))}
                  </datalist>
                  {userSpecs.githubRepos.length > 1 && (
                    <div className="flex flex-wrap gap-1">
                      {userSpecs.githubRepos.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() =>
                            void updateProjectGithubTarget(activeProject.id, {
                              targetGithubRepo: r.slug
                            })
                          }
                          className="px-1.5 py-0.5 rounded bg-surface border border-bordercol hover:border-primary font-mono text-[9px] text-ink truncate max-w-[130px]"
                          title={r.label}
                        >
                          {r.slug.split('/')[1] || r.slug}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setUserSpecsWizardOpen(true)}
                        className="px-1.5 py-0.5 rounded bg-primary/12 text-primary font-bold text-[9px]"
                      >
                        + Repos
                      </button>
                    </div>
                  )}

                  <input
                    type="text"
                    value={
                      activeProject.linkedGithubIssueUrl ?? activeProject.githubRootIssueNumber
                    }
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
                    className="w-full px-2 py-1 rounded-lg border border-bordercol bg-surface font-mono"
                  />

                  <div className="flex gap-1.5">
                    {isSandboxLocked ? (
                      <span
                        className="flex-1 py-1.5 px-2 rounded-lg bg-amber-500/15 border border-amber-400/50 text-amber-800 dark:text-amber-200 font-bold text-center text-[10px]"
                        title="Switch Work Environment to Local/Cloud or set templateSandboxMode: false to enable outbound GitHub Issue creation"
                      >
                        Locked in Sandbox
                      </span>
                    ) : newGithubIssueHref ? (
                      <a
                        href={newGithubIssueHref}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 mt-spring-btn py-1.5 px-2 rounded-lg bg-primary text-white font-bold text-center inline-flex items-center justify-center gap-1"
                      >
                        <span>Submit Issue</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="flex-1 py-1.5 px-2 rounded-lg bg-surface border border-bordercol text-muted font-bold cursor-not-allowed"
                      >
                        Set Repo Slug
                      </button>
                    )}
                    {existingLinkedIssueHref && (
                      <a
                        href={existingLinkedIssueHref}
                        target="_blank"
                        rel="noreferrer"
                        title="Open linked GitHub Issue"
                        className="p-1.5 rounded-lg border border-bordercol bg-surface hover:border-primary text-primary"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-bordercol/60">
                    <button
                      type="button"
                      onClick={() => {
                        loadWorkflowIntoMix(activeProject.workflowSnapshot);
                        setAppMode('build');
                      }}
                      className="py-1 px-2 rounded-lg border border-bordercol bg-surface font-bold flex items-center justify-center gap-1"
                    >
                      <Sliders className="w-3 h-3 text-primary" /> Mix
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
                      className="py-1 px-2 rounded-lg bg-tertiary text-white font-bold flex items-center justify-center gap-1"
                    >
                      <Play className="w-3 h-3" /> Play
                    </button>
                  </div>
                </div>
              )}
            </div>
          </aside>
        ))}

      {/* ==================== CENTER PANEL: MULTI-TAB BAR + MANAGE HOME OR DASHBOARDS ==================== */}
      <main
        data-tour="manage-center-panel"
        className="flex-1 flex flex-col h-full min-h-0 overflow-hidden bg-canvas"
      >
        {/* Multi-Tab Bar + Full Screen ↗ */}
        <div className="no-print px-3 pt-2 border-b border-bordercol bg-surface flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-1">
            {manageTabs.map((tab) => {
              const isActive = tab.id === activeTab.id;
              const badgeCls =
                tab.badge === 'Home'
                  ? 'bg-primary/15 text-primary'
                  : tab.badge === 'Table'
                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    : tab.badge === 'Board'
                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      : 'bg-tertiary/15 text-tertiary';
              return (
                <div
                  key={tab.id}
                  onClick={() => setActiveManageTab(tab.id)}
                  className={`group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-t-xl border-t border-x text-xs font-semibold cursor-pointer transition-all ${
                    isActive
                      ? 'bg-canvas border-bordercol text-ink shadow-sm'
                      : 'bg-subtle/50 border-transparent text-muted hover:text-ink'
                  }`}
                >
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${badgeCls}`}>
                    {tab.badge}
                  </span>
                  <span className="truncate max-w-[150px]">{tab.title}</span>
                  {tab.id !== 'mgr-home' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeManageTab(tab.id);
                      }}
                      className="p-0.5 rounded hover:bg-subtle text-muted"
                      aria-label={`Close ${tab.title}`}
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
              onClick={() =>
                openManageTab({
                  id: 'mgr-friction',
                  kind: 'friction',
                  title: 'Timestamps & Friction',
                  badge: 'Table'
                })
              }
              className="hidden md:inline-flex px-2 py-1 rounded-lg text-[11px] font-semibold text-muted hover:text-ink hover:bg-subtle"
            >
              Timestamps
            </button>
            <button
              type="button"
              onClick={() =>
                openManageTab({
                  id: 'mgr-board',
                  kind: 'board',
                  title: 'Kanban Board',
                  badge: 'Board'
                })
              }
              className="hidden md:inline-flex px-2 py-1 rounded-lg text-[11px] font-semibold text-muted hover:text-ink hover:bg-subtle"
            >
              Board
            </button>
            <button
              type="button"
              onClick={() =>
                openManageTab({
                  id: 'mgr-github',
                  kind: 'github',
                  title: 'GitHub 1:1 Issues',
                  badge: 'Git'
                })
              }
              className="hidden md:inline-flex px-2 py-1 rounded-lg text-[11px] font-semibold text-muted hover:text-ink hover:bg-subtle"
            >
              GitHub
            </button>
            <button
              type="button"
              onClick={() => openCenterFullScreenInNewPage('manager')}
              title="Open Manage Center Panel full-screen in a new browser page"
              className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-bordercol bg-subtle/80 hover:border-primary text-[11px] font-bold text-ink"
            >
              <Maximize2 className="w-3 h-3 text-primary" />
              <span>Full Screen ↗</span>
            </button>
          </div>
        </div>

        {storageAdapterNotice && (
          <div className="px-4 py-1.5 bg-amber-500/15 border-b border-amber-400/50 text-ink font-semibold text-xs">
            {storageAdapterNotice}
          </div>
        )}

        {/* Center Tab Content */}
        <div className="flex-1 overflow-y-auto">
          {activeTab.kind === 'home' && (
            /* MANAGE HOME TAB (Matching Mix Studio Home: Quick Tour + Shortcuts + Tips & Tricks) */
            <div className="max-w-2xl mx-auto py-10 px-6 space-y-7">
              <div className="text-center space-y-3">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-bordercol bg-surface text-xs text-muted shadow-sm">
                  <span className="h-2 w-2 rounded-full bg-secondary" />
                  <span className="font-semibold text-ink">
                    {activeProject ? activeProject.name : 'Studio Manager'}
                  </span>
                  {activeProject && <SharingCodeBadge code={activeProject.sharingCode} />}
                  <InfoDrawer title="Manage Studio Overview" compact>
                    <p>
                      Track workflow steps, wires, POCs, timestamps, bottlenecks, and multi-repository GitHub Issues across all your team’s runs.
                    </p>
                  </InfoDrawer>
                </div>

                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                  Manage · Studio Manager
                </h1>
                <p className="text-xs sm:text-sm text-muted max-w-lg mx-auto">
                  Coordinate runs, QAQC handoffs, bottlenecks, and multi-repo GitHub Issues.
                </p>

                {/* Compact KPI Strip */}
                <div className="grid grid-cols-4 gap-2 pt-1 text-center">
                  <div className="p-2.5 rounded-xl bg-surface border border-bordercol">
                    <div className="font-display text-base font-extrabold text-ink">
                      {allSubTasks.length}
                    </div>
                    <div className="text-[10px] font-bold text-muted">Tasks & Wires</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-surface border border-bordercol">
                    <div className="font-display text-base font-extrabold text-emerald-600">
                      {doneCount}
                    </div>
                    <div className="text-[10px] font-bold text-muted">Completed</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-surface border border-bordercol">
                    <div className="font-display text-base font-extrabold text-tertiary">
                      {qaqcAttachedCount}
                    </div>
                    <div className="text-[10px] font-bold text-muted">QAQC Linked</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-surface border border-bordercol">
                    <div className="font-display text-base font-extrabold text-amber-600">
                      {delayOrWarnCount}
                    </div>
                    <div className="text-[10px] font-bold text-muted">Delays / Flags</div>
                  </div>
                </div>

                {/* Primary Quick-Action Row */}
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1.5">
                  <button
                    type="button"
                    onClick={() => launchTour('manager')}
                    className="mt-spring-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-white text-xs font-extrabold shadow-sm"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Quick Tour</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openManageTab({
                        id: 'mgr-friction',
                        kind: 'friction',
                        title: 'Timestamps & Friction',
                        badge: 'Table'
                      })
                    }
                    className="mt-spring-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-secondary text-slate-950 text-xs font-extrabold shadow-sm"
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    <span>Timestamps</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openManageTab({
                        id: 'mgr-board',
                        kind: 'board',
                        title: 'Kanban Board',
                        badge: 'Board'
                      })
                    }
                    className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-bordercol bg-surface hover:border-primary text-xs font-bold text-ink"
                  >
                    <Kanban className="w-3.5 h-3.5 text-primary" />
                    <span>Kanban Board</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openManageTab({
                        id: 'mgr-github',
                        kind: 'github',
                        title: 'GitHub 1:1 Issues',
                        badge: 'Git'
                      })
                    }
                    className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-bordercol bg-surface hover:border-tertiary text-xs font-bold text-ink"
                  >
                    <GitBranch className="w-3.5 h-3.5 text-tertiary" />
                    <span>GitHub Issues</span>
                  </button>
                </div>
              </div>

              {/* Symmetrical Low-Noise "What do you want to do?" Action Cards */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
                    What do you want to do?
                  </h2>
                  <InfoDrawer title="Manage · Studio Manager Flow" compact>
                    <p>
                      Monitor step and wire sub-tasks, clone repeatable dataset runs, filter bottlenecks deterministically, and link projects to collaborative GitHub repositories.
                    </p>
                  </InfoDrawer>
                </div>
                {[
                  {
                    id: 'mgr-bottlenecks',
                    icon: <Table2 className="w-3.5 h-3.5 text-primary" />,
                    title: 'Inspect Timestamps & Bottlenecks',
                    detail:
                      'Edit POCs, role permissions (view, comment, manage), status, and delay notes across workflow steps and port wires.',
                    actionLabel: 'Table →',
                    onAction: () =>
                      openManageTab({
                        id: 'mgr-friction',
                        kind: 'friction',
                        title: 'Timestamps & Friction',
                        badge: 'Table'
                      })
                  },
                  {
                    id: 'mgr-repeat',
                    icon: <PlusCircle className="w-3.5 h-3.5 text-secondary" />,
                    title: 'Clone a Repeatable Dataset Run',
                    detail:
                      'Spin up a new project run from a vetted workflow template by swapping only the initial dataset URI and lead POC.',
                    actionLabel: 'New Run →',
                    onAction: () => {
                      setLeftCollapsed(false);
                      setShowCloneForm(true);
                    }
                  },
                  {
                    id: 'mgr-gh-sync',
                    icon: <GitBranch className="w-3.5 h-3.5 text-tertiary" />,
                    title: 'Submit 1:1 GitHub Tracking Issue',
                    detail:
                      'Generate a pre-filled Markdown checklist targeting any GitHub repository (owner/repo) where you are a member — with zero stored tokens.',
                    actionLabel: 'GitHub →',
                    onAction: () =>
                      openManageTab({
                        id: 'mgr-github',
                        kind: 'github',
                        title: 'GitHub 1:1 Issues',
                        badge: 'Git'
                      })
                  },
                  {
                    id: 'mgr-play',
                    icon: <Play className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />,
                    title: 'Launch Active Project in Play',
                    detail:
                      'Open the selected project snapshot directly inside Play · Run Workflows to execute steps and record QAQC.',
                    actionLabel: 'Play →',
                    onAction: () => {
                      if (activeProject) {
                        startDeployForWorkflow(
                          activeProject.workflowSnapshot,
                          activeProject.name,
                          activeProject.initialDatasetUri
                        );
                      }
                      setAppMode('deploy');
                    }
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

              {/* Tips & Tricks */}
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
                      Tips & Tricks ({tipIndex + 1}/{MANAGE_TIPS.length})
                    </div>
                    <p className="text-xs text-ink leading-relaxed">{MANAGE_TIPS[tipIndex]}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setTipIndex((i) => (i - 1 + MANAGE_TIPS.length) % MANAGE_TIPS.length)
                    }
                    className="p-1.5 rounded-lg hover:bg-surface text-muted hover:text-ink"
                    aria-label="Previous Manage tip"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipIndex((i) => (i + 1) % MANAGE_TIPS.length)}
                    className="p-1.5 rounded-lg hover:bg-surface text-muted hover:text-ink"
                    aria-label="Next Manage tip"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab.kind === 'friction' && (
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-sm font-extrabold text-ink">
                    Timestamps & Friction
                  </h2>
                  <InfoDrawer title="Timestamps, Roles & Bottleneck Analysis" compact>
                    <p>
                      Tracks <code>available_at</code>, <code>active_at</code>, and <code>completed_at</code> across every component step and wire linkage, highlighting wait hours and delay notes.
                    </p>
                  </InfoDrawer>
                </div>
                <span className="font-mono text-[11px] text-muted">
                  {queryResult.matchedSubTasks.length} items
                </span>
              </div>
              <div className="mt-themed-card overflow-x-auto">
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
                              void updateSubTaskDetails(project.id, subTask.id, {
                                poc: e.target.value
                              })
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
            </div>
          )}

          {activeTab.kind === 'board' && (
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-sm font-extrabold text-ink">Kanban Board</h2>
                  <InfoDrawer title="Kanban Stage Columns" compact>
                    <p>
                      Groups workflow steps and wire handoffs by live status (<code>queued</code>, <code>available</code>, <code>in_progress</code>, <code>done</code>), filtered by your right-panel Assistant query.
                    </p>
                  </InfoDrawer>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              {(['queued', 'available', 'in_progress', 'done'] as const).map((col) => {
                const items = queryResult.matchedSubTasks.filter((r) => r.subTask.status === col);
                return (
                  <div
                    key={col}
                    className="p-3 rounded-xl bg-subtle/45 border border-bordercol space-y-2"
                  >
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
            </div>
          )}

          {activeTab.kind === 'github' && activeProject && (
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-sm font-extrabold text-ink">
                    GitHub 1:1 Issue Checklist
                  </h2>
                  <InfoDrawer title="1:1 GitHub Sub-Issue Mapping" compact>
                    <p>
                      Maps every workflow step and wire linkage 1:1 to a Markdown task list ready to submit or paste into <code>{parsedRepo ? `${parsedRepo.owner}/${parsedRepo.repo}` : effectiveRepoRaw}</code>.
                    </p>
                  </InfoDrawer>
                </div>
              </div>
              <div className="mt-themed-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-muted">
                      Target:{' '}
                      <code className="text-ink">
                        {parsedRepo ? `${parsedRepo.owner}/${parsedRepo.repo}` : effectiveRepoRaw}
                      </code>
                    </span>
                    {activeProject.sharingCode !== 'PUBLIC' && (
                      <label className="inline-flex items-center gap-1.5 font-semibold text-ink cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sanitizeIssuePaths}
                          onChange={(e) => setSanitizeIssuePaths(e.target.checked)}
                          className="accent-primary"
                        />
                        <span>Redact {activeProject.sharingCode} dataset URI</span>
                      </label>
                    )}
                  </div>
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
            </div>
          )}
        </div>
      </main>

      {/* ==================== RIGHT PANEL: ASSISTANT FILTER & AUTOMATION ==================== */}
      {!hideSidebars &&
        (rightCollapsed ? (
          <aside
            data-tour="manage-right-panel"
            className="no-print w-12 shrink-0 border-l border-bordercol bg-surface flex flex-col items-center py-3 gap-3"
          >
            <button
              type="button"
              onClick={() => setRightCollapsed(false)}
              title="Expand Manager Assistant"
              className="p-2 rounded-xl hover:bg-subtle text-secondary"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="[writing-mode:vertical-rl] text-[10px] font-extrabold uppercase tracking-widest text-secondary">
              Filter & Automation
            </span>
          </aside>
        ) : (
          <aside
            data-tour="manage-right-panel"
            className="no-print w-88 shrink-0 border-l border-bordercol border-t-[3px] border-t-secondary bg-surface flex flex-col h-full overflow-hidden"
          >
            <div className="px-3.5 py-2.5 border-b border-bordercol bg-secondary/5 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <span className="h-2.5 w-2.5 rounded-full bg-secondary ring-4 ring-secondary/20 shrink-0" />
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink truncate">
                  Filter & Automation
                </h2>
                <InfoDrawer title="Zero-Key Deterministic Filter" compact>
                  <p>
                    Filter tasks locally without LLM API keys: try <code>delayed</code>, <code>warnings</code>, <code>steps</code>, <code>wires</code>, <code>offline</code>, <code>qaqc</code>, or <code>poc:name</code>.
                  </p>
                </InfoDrawer>
              </div>
              <button
                type="button"
                onClick={() => setRightCollapsed(true)}
                className="p-1 rounded-lg hover:bg-subtle text-muted hover:text-ink"
                title="Collapse Filter & Automation"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-4 flex flex-col">
              <div className="space-y-2">
              <input
                type="text"
                value={managerQuery}
                onChange={(e) => setManagerQuery(e.target.value)}
                placeholder='Filter e.g. "delayed", "warnings", "wires"...'
                className="w-full px-3 py-1.5 rounded-xl border border-bordercol bg-canvas font-mono text-xs"
              />
              <div className="flex flex-wrap gap-1">
                {['', 'delayed', 'warnings', 'steps', 'wires', 'offline', 'qaqc'].map((chip) => (
                  <button
                    key={chip || 'all'}
                    type="button"
                    onClick={() => setManagerQuery(chip)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      managerQuery === chip
                        ? 'bg-primary text-white border-primary'
                        : 'bg-subtle text-muted border-bordercol hover:text-ink'
                    }`}
                  >
                    {chip || 'All'}
                  </button>
                ))}
              </div>
              <div className="text-[10px] text-muted">{queryResult.explanation}</div>
            </div>

            {/* Automation Rules */}
            <div className="p-3 rounded-xl bg-subtle/50 border border-bordercol space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-ink flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-secondary" />
                  Automation Rules
                </span>
                <InfoDrawer title="Handoff & QAQC Automation" compact>
                  <p>
                    Controls automatic alerts, QAQC checks, and forwarding upstream QAQC reports to the next POC.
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
                <span>Auto-run QAQC on finish</span>
                <input
                  type="checkbox"
                  checked={automationRules.autoRunQaqcOnStepFinish}
                  onChange={(e) =>
                    updateAutomationRules({ autoRunQaqcOnStepFinish: e.target.checked })
                  }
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

            {/* Recent Events */}
            <div className="flex-1 overflow-y-auto space-y-2">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                Recent Handoff & QAQC Events
              </div>
              {automationEvents.length === 0 ? (
                <p className="text-[11px] text-muted italic">No automation events logged yet.</p>
              ) : (
                automationEvents.slice(0, 6).map((ev) => (
                  <div
                    key={ev.id}
                    className="p-2 rounded-xl bg-subtle/60 border border-bordercol text-[11px]"
                  >
                    <div className="font-mono text-[10px] text-primary">[{ev.rule}]</div>
                    <div className="text-ink">{ev.message}</div>
                  </div>
                ))
              )}
              </div>
            </div>
          </aside>
        ))}
    </div>
  );
};
