import React, { useEffect, useState } from 'react';
import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { LeftCatalogPanel } from './components/catalog/LeftCatalogPanel';
import { TopHeader } from './components/layout/TopHeader';
import { RightMixPanel } from './components/mix/RightMixPanel';
import { ConfigWorkspaceModal } from './components/modals/ConfigWorkspaceModal';
import { ExportBundleModal } from './components/modals/ExportBundleModal';
import { QaqcPickerModal } from './components/modals/QaqcPickerModal';
import { QuickTourModal } from './components/modals/QuickTourModal';
import { CenterStudioPanel } from './components/studio/CenterStudioPanel';
import { setEphemeralGcpToken } from './engine/cloudDryRun';
import { useMixStore } from './store/useMixStore';

export const App: React.FC = () => {
  const { isDirty, config, catalog, myMix } = useMixStore();
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);

  // Handle ephemeral OAuth implicit hash callback (#access_token=...) if redirected back,
  // immediately scrubbing the URL bar so no token ever lingers in browser history!
  useEffect(() => {
    if (window.location.hash.includes('access_token=')) {
      const hashParams = new URLSearchParams(window.location.hash.slice(1));
      const token = hashParams.get('access_token');
      const expiresIn = Number(hashParams.get('expires_in') || '1800');
      if (token) {
        setEphemeralGcpToken(token, expiresIn);
      }
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  // Gentle browser exit prompt when closing tab/window with unsaved Mix changes
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty && config.features.promptExitReviewOnUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty, config.features.promptExitReviewOnUnsavedChanges]);

  return (
    <div className="h-screen w-screen flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden">
      <TopHeader />
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* Panel 1: Left Catalog or Slim Collapsed Studio Rail */}
        {leftOpen ? (
          <div className="relative flex h-full shrink-0">
            <LeftCatalogPanel />
            <button
              type="button"
              onClick={() => setLeftOpen(false)}
              title="Collapse Catalog panel to expand Studio"
              className="absolute -right-3 top-3 z-20 h-6 w-6 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-catalog-500 flex items-center justify-center shadow-sm"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setLeftOpen(true)}
            title="Expand Catalog (The Track Library)"
            className="w-9 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-900 flex flex-col items-center py-3 gap-3 text-catalog-600 dark:text-catalog-400 transition"
          >
            <PanelLeftOpen className="w-4 h-4" />
            <span className="font-mono text-[10px] rounded bg-catalog-500/15 px-1 py-0.5">
              {catalog.length}
            </span>
            <span className="[writing-mode:vertical-rl] rotate-180 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              {config.branding.panels.catalog.title}
            </span>
          </button>
        )}

        {/* Panel 2: Center Studio Canvas */}
        <CenterStudioPanel />

        {/* Panel 3: Right My Mix or Slim Collapsed Workflow Rail */}
        {rightOpen ? (
          <div className="relative flex h-full shrink-0">
            <button
              type="button"
              onClick={() => setRightOpen(false)}
              title="Collapse My Mix panel to expand Studio"
              className="absolute -left-3 top-3 z-20 h-6 w-6 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-mix-500 flex items-center justify-center shadow-sm"
            >
              <PanelRightClose className="w-3.5 h-3.5" />
            </button>
            <RightMixPanel />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setRightOpen(true)}
            title="Expand My Mix (Workflow)"
            className="w-9 shrink-0 border-l border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-900 flex flex-col items-center py-3 gap-3 text-mix-600 dark:text-mix-400 transition"
          >
            <PanelRightOpen className="w-4 h-4" />
            <span className="font-mono text-[10px] rounded bg-mix-500/20 px-1 py-0.5">
              {myMix.nodes.length}
            </span>
            <span className="[writing-mode:vertical-rl] text-[10px] font-bold uppercase tracking-widest text-slate-500">
              {config.branding.panels.mix.title}
            </span>
          </button>
        )}
      </div>
      <QaqcPickerModal />
      <ExportBundleModal />
      <ConfigWorkspaceModal />
      <QuickTourModal />
    </div>
  );
};

export default App;
