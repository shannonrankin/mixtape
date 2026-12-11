import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  AudioWaveform,
  Blocks,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Database,
  FolderSync,
  GitBranch,
  Lightbulb,
  Sparkles,
} from 'lucide-react';
import { PROFILE_PACKS } from '../../domain/loader';
import { useMixStore } from '../../store/useMixStore';

interface TopicGuide {
  id: string;
  title: string;
  icon: React.ReactNode;
  steps: string[];
  actionLabel: string;
  onAction: () => void;
}

const TIPS_AND_TRICKS: string[] = [
  'Click any Catalog card to open a Cool Cerulean spec tab; click any step in My Mix to open a Warm Amber workflow tab side-by-side.',
  'Green wires mean upstream outputs match downstream inputs for your active schema version; hover any Red wire to inspect the exact mismatch.',
  'Export your Mix as a reactive Python Marimo notebook (.py)—verbose FAIR JSON metadata stays neatly tucked inside collapsed accordions.',
  'Customize, reorder, or hide categories locally in the left panel, then export an updated mixtape.config.json in one click.',
  'Switch between Starter Template, Marine eDNA Demo, and NOAA Fisheries PAM anytime from the Profiles & Config menu in the top bar.',
  'Save your entire workspace (schema, field mappings, and workflows) to browser storage or a single portable JSON file.',
];

export const WelcomeHomeView: React.FC = () => {
  const {
    activeProfileId,
    selectProfile,
    selectCategoryAndBrowse,
    openFullMixInStudio,
    openSchemaMapperTab,
    openReviewAuditTab,
    setConfigModalOpen,
    setQuickTourOpen,
    hasLocalWorkspaceSnapshot,
    restoreWorkspaceFromBrowser,
  } = useMixStore();

  const [expandedTopicId, setExpandedTopicId] = useState<string | null>(null);
  const [tipIndex, setTipIndex] = useState(0);
  const [pausedTips, setPausedTips] = useState(false);

  // Slowly rotate Tips & Tricks every 9 seconds
  useEffect(() => {
    if (pausedTips) return;
    const timer = window.setInterval(() => {
      setTipIndex((prev) => (prev + 1) % TIPS_AND_TRICKS.length);
    }, 9000);
    return () => window.clearInterval(timer);
  }, [pausedTips]);

  const topics: TopicGuide[] = [
    {
      id: 'review-tracks',
      title: 'Review Track Components',
      icon: <Blocks className="w-4 h-4 text-catalog-500" />,
      steps: [
        'Choose a pipeline stage in the left Catalog panel (or browse All Track Components).',
        'Filter by maturity status, schema version, or FAIR score.',
        'Click any card to read its methodology, citations, and typed Input/Output ports.',
      ],
      actionLabel: 'Browse Track Library',
      onAction: () => selectCategoryAndBrowse('ALL'),
    },
    {
      id: 'create-mix',
      title: 'Create a MixTape (Workflow)',
      icon: <GitBranch className="w-4 h-4 text-mix-500" />,
      steps: [
        'Click "+ Add to My Mix" on Catalog cards—matching ports auto-align and wire together.',
        'Open the Studio Graph to drag nodes, add parallel branches, or manually re-route wires.',
        'Respond to optional QAQC prompts now or defer them until final review.',
      ],
      actionLabel: 'Open Studio Graph',
      onAction: openFullMixInStudio,
    },
    {
      id: 'link-schema',
      title: 'Link or Map Database',
      icon: <Database className="w-4 h-4 text-teal-500" />,
      steps: [
        'Select an active Database Schema & version (or import/create a custom JSON schema).',
        'Bind your local file paths, cloud URIs, or table columns to workflow schema paths.',
        'Save reusable Schema Maps (.json) to share across deployments or cruises.',
      ],
      actionLabel: 'Open Schema Registry',
      onAction: openSchemaMapperTab,
    },
    {
      id: 'audit-export',
      title: 'Audit, Dry-Run & Export',
      icon: <CheckSquare className="w-4 h-4 text-emerald-500" />,
      steps: [
        'Run Review Mix to check missing QAQC modules, orphan steps, and FAIR hygiene.',
        'Test required inputs against a local manifest or ephemeral read-only cloud check.',
        'Export JSON, Markdown, reactive Marimo (.py), or PDF summary reports.',
      ],
      actionLabel: 'Open Review & Dry-Run',
      onAction: openReviewAuditTab,
    },
    {
      id: 'switch-profile',
      title: 'Switch Domain Profile or Load Config',
      icon: <Sparkles className="w-4 h-4 text-violet-500" />,
      steps: [
        'Try Starter Template (blank), Marine eDNA Demo, or NOAA Fisheries PAM.',
        'Export or import any config document (mixtape.config.json, schemas, rules, or full workspaces).',
      ],
      actionLabel: 'Open Profiles & Configs',
      onAction: () => setConfigModalOpen(true),
    },
  ];

  return (
    <div className="h-full overflow-y-auto flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-2xl space-y-7 my-auto">
        {/* Hero One-Sentence Summary + Tour / Workspace Actions */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 shadow-sm">
            <AudioWaveform className="w-3.5 h-3.5 text-catalog-500" />
            <span>
              Active Profile:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {activeProfileId === 'custom'
                  ? 'Custom Domain'
                  : PROFILE_PACKS[activeProfileId].label}
              </strong>
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-snug">
            Just like a mixtape, select existing components from the library to build your own reproducible workflow.
          </h1>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setQuickTourOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-catalog-500 hover:bg-catalog-600 text-white font-semibold px-4 py-2 text-xs shadow-sm transition"
            >
              <Compass className="w-4 h-4" />
              Quick Tour
            </button>

            {hasLocalWorkspaceSnapshot && (
              <button
                type="button"
                onClick={() => restoreWorkspaceFromBrowser()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-mix-500/40 bg-mix-500/10 hover:bg-mix-500/20 text-mix-700 dark:text-mix-300 font-semibold px-4 py-2 text-xs transition"
              >
                <FolderSync className="w-4 h-4" />
                Load Last Workspace
              </button>
            )}

            {/* Quick 1-Click Profile Pills */}
            <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 text-[11px]">
              {(
                [
                  ['template-starter', 'Starter'],
                  ['edna-demo', 'eDNA Demo'],
                  ['noaa-pam', 'NOAA PAM'],
                ] as const
              ).map(([pid, label]) => (
                <button
                  key={pid}
                  type="button"
                  onClick={() => selectProfile(pid)}
                  className={`rounded-lg px-2.5 py-1 font-medium transition ${
                    activeProfileId === pid
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* "What do you want to do?" Clean Collapsible Topic List */}
        <div className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 text-center pb-1">
            What do you want to do?
          </h2>

          <div className="space-y-2">
            {topics.map((topic) => {
              const isOpen = expandedTopicId === topic.id;
              return (
                <div
                  key={topic.id}
                  className={`rounded-2xl border bg-white dark:bg-slate-900/90 transition overflow-hidden ${
                    isOpen
                      ? 'border-catalog-500/50 shadow-sm'
                      : 'border-slate-200/90 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedTopicId(isOpen ? null : topic.id)}
                    aria-expanded={isOpen}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left"
                  >
                    <span className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                      <span className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                        {topic.icon}
                      </span>
                      <span>{topic.title}</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform ${
                        isOpen ? 'rotate-180 text-catalog-500' : ''
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 pt-1 border-t border-slate-100 dark:border-slate-800/80 space-y-3 text-xs">
                      <ol className="list-decimal pl-5 space-y-1 text-slate-600 dark:text-slate-300">
                        {topic.steps.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ol>
                      <div>
                        <button
                          type="button"
                          onClick={topic.onAction}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold px-3.5 py-1.5 text-xs hover:opacity-90 transition"
                        >
                          <span>{topic.actionLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Slowly Rotating "Tips & Tricks" Box */}
        <div
          onMouseEnter={() => setPausedTips(true)}
          onMouseLeave={() => setPausedTips(false)}
          className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-slate-100/70 dark:bg-slate-900/50 px-4 py-3.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Tips &amp; Tricks ({tipIndex + 1}/{TIPS_AND_TRICKS.length})
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {TIPS_AND_TRICKS[tipIndex]}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              aria-label="Previous tip"
              onClick={() =>
                setTipIndex((prev) => (prev - 1 + TIPS_AND_TRICKS.length) % TIPS_AND_TRICKS.length)
              }
              className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next tip"
              onClick={() => setTipIndex((prev) => (prev + 1) % TIPS_AND_TRICKS.length)}
              className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
