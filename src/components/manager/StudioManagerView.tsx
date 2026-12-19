import React, { useMemo, useState } from 'react';
import {
  Bell,
  Copy,
  Database,
  Download,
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
import { SharingCodeBadge } from '../common/Badges';
import { InfoDrawer } from '../common/InfoDrawer';
import type { ManagerPermissionLevel } from '../../types/mixtape';

export const StudioManagerView: React.FC = () => {
  const {
    managerProjects,
    selectedProjectId,
    setSelectedProjectId,
    storageAdapterMode,
    storageAdapterNotice,
    setStorageAdapterMode,
    workflows,
    createRepeatableProjectFromTemplate,
    updateSubTaskDetails,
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
  const [tplProjectName, setTplProjectName] = useState('Summer Survey Cruise — Repeatable Run');
  const [tplDatasetUri, setTplDatasetUri] = useState('./datasets/survey_batch_02/*');
  const [tplPoc, setTplPoc] = useState('K. Field Lead');
  const [showCloneForm, setShowCloneForm] = useState(false);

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

  const exportGithubHierarchyMd = () => {
    if (!activeProject) return '';
    const lines = [
      `# GitHub Issue ${activeProject.githubRootIssueNumber}: ${activeProject.name}`,
      `- **Workflow Template:** \`${activeProject.templateWorkflowId}\``,
      `- **Initial Dataset:** \`${activeProject.initialDatasetUri}\``,
      `- **Owner POC:** ${activeProject.ownerPoc} · **Sharing Scope:** \`${activeProject.sharingCode}\``,
      '',
      '## 1:1 Mapped Component & Wire Sub-Issues',
      ...activeProject.subTasks.map(
        (st) =>
          `- [${st.status === 'done' ? 'x' : ' '}] **${st.githubIssueNumber}** (${st.kind}) — ${st.title} | POC: @${st.poc} | Perm: \`${st.permission}\` | Delay Note: ${st.delay_notes || 'None'}`
      )
    ];
    return lines.join('\n');
  };

  return (
    <div className="max-w-7xl mx-auto p-5 space-y-5 text-xs">
      {/* Top Bar: Pluggable Storage Adapter + Repeatable Template Cloner */}
      <div className="mt-themed-card mt-card-grain p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-extrabold text-ink">
              Studio Manager — FAIR Project & Friction Tracker
            </h1>
            <InfoDrawer title="Pluggable Storage Adapter & GitHub 1:1 Mapping" compact>
              <p>
                Defaults to zero-secret <strong>IndexedDB + Portable JSON/YAML logs</strong> for static GitHub Pages, while cleanly abstracting the enterprise <code>annomate_app</code> PostgreSQL + IAP RBAC backend. Every workflow, component step, and wire maps 1:1 to a GitHub Issue / Sub-Issue.
              </p>
            </InfoDrawer>
          </div>
          <p className="text-muted">
            Tracks timestamps (<code>available_at</code>, <code>active_at</code>, <code>completed_at</code>, <code>expected_next_start</code>), POC permissions, QAQC attachments, and bottlenecks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-subtle border border-bordercol">
            <Database className="w-3.5 h-3.5 text-primary" />
            <span className="font-semibold text-muted">Storage Adapter:</span>
            <select
              value={storageAdapterMode}
              onChange={(e) =>
                void setStorageAdapterMode(e.target.value as 'static_local' | 'postgres_api')
              }
              className="bg-transparent font-mono font-bold text-ink focus:outline-none"
            >
              <option value="static_local">IndexedDB + JSON Log (Static)</option>
              <option value="postgres_api">Postgres RBAC (annomate_app)</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowCloneForm((v) => !v)}
            className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-secondary text-slate-950 font-bold"
          >
            <PlusCircle className="w-4 h-4" />
            Repeatable Project (Swap Dataset)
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
            JSON Log
          </button>

          <button
            type="button"
            onClick={() =>
              triggerFileDownload('mixtape-project-log.yaml', serializeToYaml(managerProjects))
            }
            className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-bordercol bg-surface font-semibold"
          >
            <Download className="w-3.5 h-3.5 text-tertiary" />
            YAML Log
          </button>
        </div>
      </div>

      {/* Repeatable Project Template Drawer (Swap Only Initial Dataset) */}
      {showCloneForm && (
        <div className="mt-themed-card p-4 bg-secondary/10 border-secondary space-y-3">
          <div className="font-extrabold text-sm text-ink">
            Spin Up Repeatable Project Template — Swap Only the Initial Dataset
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-muted mb-1">Workflow Template</label>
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
              <label className="block font-bold text-muted mb-1">New Project Title</label>
              <input
                type="text"
                value={tplProjectName}
                onChange={(e) => setTplProjectName(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface"
              />
            </div>
            <div>
              <label className="block font-bold text-muted mb-1">New Initial Dataset URI *</label>
              <input
                type="text"
                value={tplDatasetUri}
                onChange={(e) => setTplDatasetUri(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface font-mono"
              />
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block font-bold text-muted mb-1">Owner POC</label>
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
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 font-semibold text-xs">
          {storageAdapterNotice}
        </div>
      )}

      {/* Executive KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="mt-themed-card p-3.5 border-l-4 border-l-primary space-y-0.5">
          <div className="text-[10px] font-mono font-extrabold uppercase text-muted">
            1:1 GitHub Issues & Wires
          </div>
          <div className="font-display text-xl font-extrabold text-ink">
            {allSubTasks.length}
          </div>
          <div className="text-[11px] text-muted">
            Across {managerProjects.length} active project(s)
          </div>
        </div>

        <div className="mt-themed-card p-3.5 border-l-4 border-l-emerald-600 space-y-0.5">
          <div className="text-[10px] font-mono font-extrabold uppercase text-muted">
            Completed & Accepted
          </div>
          <div className="font-display text-xl font-extrabold text-emerald-700">
            {doneCount} / {allSubTasks.length}
          </div>
          <div className="text-[11px] text-muted">Human-in-the-loop verified</div>
        </div>

        <div className="mt-themed-card p-3.5 border-l-4 border-l-tertiary space-y-0.5">
          <div className="text-[10px] font-mono font-extrabold uppercase text-muted">
            QAQC Reports Attached
          </div>
          <div className="font-display text-xl font-extrabold text-tertiary">
            {qaqcAttachedCount}
          </div>
          <div className="text-[11px] text-muted">Auto-forwarded to next POC</div>
        </div>

        <div className="mt-themed-card p-3.5 border-l-4 border-l-amber-500 space-y-0.5">
          <div className="text-[10px] font-mono font-extrabold uppercase text-muted">
            Friction & Delay Notes
          </div>
          <div className="font-display text-xl font-extrabold text-amber-700">
            {delayOrWarnCount}
          </div>
          <button
            type="button"
            onClick={() => setManagerQuery('delayed')}
            className="text-[11px] font-bold text-primary hover:underline"
          >
            Filter bottlenecks →
          </button>
        </div>
      </div>

      {/* Deterministic "Manager Assistant" Query Bar + Automation Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 mt-themed-card p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-ink flex items-center gap-1.5">
              <Search className="w-4 h-4 text-primary" />
              Manager Assistant (Zero-Key Deterministic Query Bar)
            </span>
            <span className="text-[11px] text-muted">{queryResult.explanation}</span>
          </div>

          <input
            type="text"
            value={managerQuery}
            onChange={(e) => setManagerQuery(e.target.value)}
            placeholder='Filter delays, bottlenecks, POCs, or scopes — e.g. "delayed", "warnings", "steps", "wires", "poc:analyst", "sharing:ORG_INTERNAL"...'
            className="w-full px-3 py-2 rounded-xl border border-bordercol bg-canvas font-mono text-xs focus:outline-none focus:border-primary"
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
          <div className="font-bold text-ink flex items-center gap-1.5">
            <Bell className="w-4 h-4 text-secondary" />
            Automation Rules
          </div>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span>Alert on step finish / error</span>
            <input
              type="checkbox"
              checked={automationRules.alertOnFinishOrError}
              onChange={(e) => updateAutomationRules({ alertOnFinishOrError: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span>Auto-run Pointblank QAQC on finish</span>
            <input
              type="checkbox"
              checked={automationRules.autoRunQaqcOnStepFinish}
              onChange={(e) => updateAutomationRules({ autoRunQaqcOnStepFinish: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span>Auto-assign next POC w/ prior QAQC</span>
            <input
              type="checkbox"
              checked={automationRules.autoAssignNextPocWithPriorQaqc}
              onChange={(e) =>
                updateAutomationRules({ autoAssignNextPocWithPriorQaqc: e.target.checked })
              }
            />
          </label>
        </div>
      </div>

      {/* Project Selector + View Switcher + Direct Mode Links */}
      {activeProject && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeProject.id}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-bordercol bg-surface font-bold text-xs"
            >
              {managerProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.githubRootIssueNumber} · {p.name} (Dataset: {p.initialDatasetUri})
                </option>
              ))}
            </select>
            <SharingCodeBadge code={activeProject.sharingCode} />

            <button
              type="button"
              onClick={() => {
                loadWorkflowIntoMix(activeProject.workflowSnapshot);
                setAppMode('build');
              }}
              className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface hover:border-primary font-semibold"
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
              className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary text-white font-bold"
            >
              <Play className="w-3.5 h-3.5" />
              Deploy in Play
            </button>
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
              Timestamps & Friction
            </button>
            <button
              type="button"
              onClick={() => setDashboardView('board')}
              className={`px-3 py-1 rounded-lg font-bold flex items-center gap-1 ${
                dashboardView === 'board' ? 'bg-primary text-white' : 'text-muted'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              Kanban Board
            </button>
            <button
              type="button"
              onClick={() => setDashboardView('github')}
              className={`px-3 py-1 rounded-lg font-bold flex items-center gap-1 ${
                dashboardView === 'github' ? 'bg-primary text-white' : 'text-muted'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              GitHub 1:1 Issues
            </button>
          </div>
        </div>
      )}

      {/* VIEW 1: Friction & Timestamps Table */}
      {dashboardView === 'friction' && (
        <div className="mt-themed-card overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-bordercol bg-subtle/60 text-[11px] font-bold text-muted">
                <th className="p-3">Issue</th>
                <th className="p-3">Task / Wire Linkage</th>
                <th className="p-3">POC & Perm</th>
                <th className="p-3">Status</th>
                <th className="p-3">Timestamps (Avail / Active / Done / Expected)</th>
                <th className="p-3">Delay & Friction Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-bordercol/60">
              {queryResult.matchedSubTasks.map(({ project, subTask, frictionHours }) => (
                <tr key={subTask.id} className="hover:bg-subtle/30">
                  <td className="p-3 font-mono font-bold text-primary">
                    {subTask.githubIssueNumber}
                  </td>
                  <td className="p-3 space-y-0.5">
                    <div className="font-bold text-ink">{subTask.title}</div>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted">
                      <span>{subTask.kind === 'wire_linkage' ? 'Wire Linkage' : 'Component Step'}</span>
                      <SharingCodeBadge code={subTask.sharingCode} />
                      {subTask.qaqc_attached && (
                        <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-900 font-bold">
                          QAQC Attached
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="p-3 space-y-1">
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
                  <td className="p-3">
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
                  <td className="p-3 font-mono text-[10px] text-muted space-y-0.5">
                    <div>avail: {subTask.available_at?.slice(0, 19).replace('T', ' ') || '—'}</div>
                    <div>activ: {subTask.active_at?.slice(0, 19).replace('T', ' ') || '—'}</div>
                    <div>compl: {subTask.completed_at?.slice(0, 19).replace('T', ' ') || '—'}</div>
                    <div>
                      expct: {subTask.expected_next_start?.slice(0, 16).replace('T', ' ') || '—'}{' '}
                      {frictionHours > 0 && (
                        <span className="text-amber-800 font-bold">({frictionHours}h wait)</span>
                      )}
                    </div>
                  </td>
                  <td className="p-3">
                    <input
                      type="text"
                      value={subTask.delay_notes}
                      onChange={(e) =>
                        void updateSubTaskDetails(project.id, subTask.id, {
                          delay_notes: e.target.value
                        })
                      }
                      placeholder="Log delay cause / calibration bottleneck..."
                      className="w-full min-w-[180px] px-2 py-1 rounded border border-bordercol bg-canvas text-[11px]"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* VIEW 2: Kanban Pipeline Board */}
      {dashboardView === 'board' && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {(['queued', 'available', 'in_progress', 'done'] as const).map((col) => {
            const items = queryResult.matchedSubTasks.filter((r) => r.subTask.status === col);
            return (
              <div key={col} className="mt-themed-card p-3 bg-subtle/40 space-y-2">
                <div className="font-extrabold uppercase text-[11px] tracking-wider text-muted flex justify-between">
                  <span>{col.replace('_', ' ')}</span>
                  <span className="font-mono text-ink">{items.length}</span>
                </div>
                {items.map(({ subTask }) => (
                  <div key={subTask.id} className="mt-themed-card p-2.5 space-y-1 bg-surface">
                    <div className="font-mono text-[10px] text-primary font-bold">
                      {subTask.githubIssueNumber} · {subTask.kind}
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

      {/* VIEW 3: 1:1 GitHub Issues & Sub-Issues Hierarchy */}
      {dashboardView === 'github' && activeProject && (
        <div className="mt-themed-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-extrabold text-sm text-ink">
                1:1 GitHub Issue & Sub-Issue Provenance Hierarchy
              </h3>
              <p className="text-muted">
                Parent Issue maps to the Workflow; Sub-Issues map 1:1 to every Component Step and Port Wire Linkage.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(exportGithubHierarchyMd())}
              className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-white font-bold"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Issue Checklist Markdown
            </button>
          </div>
          <pre className="p-4 rounded-xl bg-slate-950 text-emerald-200 font-mono text-[11px] overflow-x-auto">
            {exportGithubHierarchyMd()}
          </pre>
        </div>
      )}

      {/* Automation Activity Log */}
      {automationEvents.length > 0 && (
        <div className="mt-themed-card p-4 space-y-2">
          <div className="font-bold text-ink">Recent Automation & QAQC Handoff Events</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {automationEvents.slice(0, 4).map((ev) => (
              <div key={ev.id} className="p-2.5 rounded-lg bg-subtle/70 border border-bordercol">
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
