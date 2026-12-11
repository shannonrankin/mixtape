import React from 'react';
import {
  Blocks,
  CheckSquare,
  Compass,
  Database,
  FilePlus2,
  GitBranch,
  X,
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import { StudioTab } from '../../types/mixtape';
import { CatalogGridView } from './CatalogGridView';
import { ComponentDetailView } from './ComponentDetailView';
import { ReviewAndDryRunView } from './ReviewAndDryRunView';
import { SchemaMapperView } from './SchemaMapperView';
import { SubmissionStudioView } from './SubmissionStudioView';
import { WelcomeHomeView } from './WelcomeHomeView';
import { WorkflowCanvasView } from './WorkflowCanvasView';

function tabIcon(tab: StudioTab) {
  switch (tab.kind) {
    case 'welcome-home':
      return <Compass className="w-3.5 h-3.5 shrink-0" />;
    case 'catalog-grid':
      return <Blocks className="w-3.5 h-3.5 shrink-0" />;
    case 'workflow-canvas':
      return <GitBranch className="w-3.5 h-3.5 shrink-0" />;
    case 'schema-mapper':
      return <Database className="w-3.5 h-3.5 shrink-0" />;
    case 'review-audit':
      return <CheckSquare className="w-3.5 h-3.5 shrink-0" />;
    case 'submission-form':
      return <FilePlus2 className="w-3.5 h-3.5 shrink-0" />;
    default:
      return (
        <span
          className={`h-2 w-2 rounded-full shrink-0 ${
            tab.accent === 'mix' ? 'bg-mix-500' : 'bg-catalog-500'
          }`}
        />
      );
  }
}

export const CenterStudioPanel: React.FC = () => {
  const { config, tabs, activeTabId, setActiveTab, closeTab } = useMixStore();
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  return (
    <main className="flex-1 min-w-0 flex flex-col h-full bg-slate-50/40 dark:bg-slate-950/60 overflow-hidden">
      {/* Studio Subtitle + Color-Coded Multi-Tab Strip */}
      <div className="shrink-0 border-b border-slate-200 dark:border-slate-800/90 bg-slate-100/80 dark:bg-slate-950 px-3 pt-2 flex items-center gap-2 overflow-x-auto">
        <div className="pr-2 border-r border-slate-200 dark:border-slate-800 shrink-0 pb-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {config.branding.panels.studio.title}
          </div>
          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            {config.branding.panels.studio.subtitle}
          </div>
        </div>

        {/* Multi-Tabs with Distinct Catalog (Cerulean) vs My Mix (Warm Amber/Teal) Accents */}
        <div className="flex items-end gap-1.5 flex-1 min-w-0">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab.id;
            const accentStyle =
              tab.accent === 'catalog'
                ? isActive
                  ? 'border-t-2 border-t-catalog-500 bg-white dark:bg-slate-900 text-catalog-700 dark:text-catalog-300 shadow-sm'
                  : 'border-t-2 border-t-catalog-500/35 bg-slate-200/50 dark:bg-slate-900/40 text-slate-600 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-900/80'
                : tab.accent === 'mix'
                  ? isActive
                    ? 'border-t-2 border-t-mix-500 bg-white dark:bg-slate-900 text-mix-700 dark:text-mix-300 shadow-sm'
                    : 'border-t-2 border-t-mix-500/35 bg-slate-200/50 dark:bg-slate-900/40 text-slate-600 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-900/80'
                  : isActive
                    ? 'border-t-2 border-t-teal-500 bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-sm'
                    : 'border-t-2 border-t-teal-500/35 bg-slate-200/50 dark:bg-slate-900/40 text-slate-600 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-900/80';

            return (
              <div
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                onAuxClick={(e) => {
                  if (e.button === 1 && tab.closable) closeTab(tab.id);
                }}
                role="tab"
                aria-selected={isActive}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setActiveTab(tab.id);
                }}
                className={`group inline-flex items-center gap-2 rounded-t-xl border-x border-slate-200/80 dark:border-slate-800 px-3 py-2 text-xs font-medium cursor-pointer select-none transition shrink-0 max-w-[220px] ${accentStyle}`}
              >
                {tabIcon(tab)}
                <span className="truncate">{tab.title}</span>
                <span
                  className={`rounded px-1 py-0.2 text-[9px] font-bold uppercase tracking-wider shrink-0 ${
                    tab.accent === 'catalog'
                      ? 'bg-catalog-500/15 text-catalog-600 dark:text-catalog-300'
                      : tab.accent === 'mix'
                        ? 'bg-mix-500/20 text-mix-700 dark:text-mix-300'
                        : 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                  }`}
                >
                  {tab.kind === 'welcome-home'
                    ? 'Home'
                    : tab.accent === 'catalog'
                      ? 'Lib'
                      : tab.accent === 'mix'
                        ? 'Mix'
                        : 'Map'}
                </span>
                {tab.closable && (
                  <button
                    type="button"
                    aria-label={`Close ${tab.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTab(tab.id);
                    }}
                    className="rounded p-0.5 opacity-60 hover:opacity-100 hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Subtle Active Accent Top Hairline */}
      <div
        className={`h-0.5 w-full shrink-0 ${
          activeTab.accent === 'catalog'
            ? 'bg-gradient-to-r from-catalog-500 via-sky-400/60 to-transparent'
            : activeTab.accent === 'mix'
              ? 'bg-gradient-to-r from-mix-500 via-teal-400/60 to-transparent'
              : 'bg-gradient-to-r from-teal-500 via-emerald-400/60 to-transparent'
        }`}
      />

      {/* Active Studio Tab Viewport */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {activeTab.kind === 'welcome-home' && <WelcomeHomeView />}
        {activeTab.kind === 'catalog-grid' && (
          <CatalogGridView categoryFilter={activeTab.categoryFilter} />
        )}
        {activeTab.kind === 'component-detail' && activeTab.componentId && (
          <ComponentDetailView
            componentId={activeTab.componentId}
            nodeId={activeTab.nodeId}
            accent={activeTab.accent}
          />
        )}
        {activeTab.kind === 'workflow-canvas' && <WorkflowCanvasView />}
        {activeTab.kind === 'schema-mapper' && <SchemaMapperView />}
        {activeTab.kind === 'review-audit' && <ReviewAndDryRunView />}
        {activeTab.kind === 'submission-form' && (
          <SubmissionStudioView initialMode={activeTab.submissionMode} />
        )}
      </div>
    </main>
  );
};
