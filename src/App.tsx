import React, { Suspense, lazy, useEffect } from 'react';
import { Kanban, Minimize2, Play, Search, Sliders } from 'lucide-react';
import { useMixStore } from './store/useMixStore';
import { TopHeader } from './components/layout/TopHeader';
import { InfoDrawer } from './components/common/InfoDrawer';
import { LeftCatalogPanel } from './components/build/LeftCatalogPanel';
import { CenterStudioPanel } from './components/build/CenterStudioPanel';
import { RightMixPanel } from './components/build/RightMixPanel';
import { GuidedTourModal } from './components/modals/GuidedTourModal';
import { ThemeAndSettingsModal } from './components/modals/ThemeAndSettingsModal';
import { AddComponentWizardModal } from './components/modals/AddComponentWizardModal';
import { ExtensionBuilderModal } from './components/modals/ExtensionBuilderModal';
import { ExportBundleModal } from './components/modals/ExportBundleModal';
import { UserSpecsWizardModal } from './components/modals/UserSpecsWizardModal';

const ExploreModeView = lazy(() =>
  import('./components/explore/ExploreModeView').then((m) => ({ default: m.ExploreModeView }))
);
const StandaloneExplorePreviewWindow = lazy(() =>
  import('./components/explore/ExplorePreviewRenderer').then((m) => ({
    default: m.StandaloneExplorePreviewWindow
  }))
);
const DeployModeView = lazy(() =>
  import('./components/deploy/DeployModeView').then((m) => ({ default: m.DeployModeView }))
);
const StudioManagerView = lazy(() =>
  import('./components/manager/StudioManagerView').then((m) => ({ default: m.StudioManagerView }))
);

export const App: React.FC = () => {
  const {
    appMode,
    fullScreenMode,
    setFullScreenMode,
    initializeFromEnvironment,
    isDirty,
    config,
    undoMix,
    redoMix
  } = useMixStore();

  useEffect(() => {
    void initializeFromEnvironment();
  }, [initializeFromEnvironment]);

  useEffect(() => {
    if (!config.features?.promptExitReviewOnUnsavedChanges || !isDirty) return undefined;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [config.features?.promptExitReviewOnUnsavedChanges, isDirty]);

  useEffect(() => {
    if (appMode !== 'build') return undefined;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoMix();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        e.preventDefault();
        redoMix();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [appMode, undoMix, redoMix]);

  // Dedicated Standalone Sandbox / Quarto Preview Window (?fullscreen=explore-preview)
  if (fullScreenMode === 'explore-preview') {
    return (
      <Suspense
        fallback={
          <div className="h-screen flex items-center justify-center bg-canvas text-xs font-bold text-muted">
            Loading Sandbox Preview Window…
          </div>
        }
      >
        <StandaloneExplorePreviewWindow />
      </Suspense>
    );
  }

  const isCenterFullScreen = fullScreenMode === 'center';
  const viewDisplayMeta = {
    explore: { label: 'Explore · R&D Workbench', icon: <Search className="w-3.5 h-3.5 text-tertiary" /> },
    build: { label: 'Mix · Build Studio', icon: <Sliders className="w-3.5 h-3.5 text-primary" /> },
    deploy: { label: 'Play · Run Workflows', icon: <Play className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> },
    manager: { label: 'Manage · Studio Manager', icon: <Kanban className="w-3.5 h-3.5 text-secondary" /> }
  }[appMode];

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-canvas text-ink">
      {isCenterFullScreen ? (
        <div className="no-print px-4 py-1.5 border-b border-bordercol bg-surface flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5">
            <img
              src="./mixtape_logo.png"
              alt="MixTape"
              className="w-11 h-6 rounded-md object-cover scale-125 bg-slate-950 border border-slate-700/70"
            />
            <span className="inline-flex items-center gap-1.5 font-display font-extrabold text-ink">
              {viewDisplayMeta.icon}
              <span>{viewDisplayMeta.label}</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary font-mono text-[10px] font-bold">
              Full Screen
            </span>
            <InfoDrawer title="Full-Screen Studio View" compact>
              <p>
                Hides side rails so you can focus exclusively on the Center Studio canvas, notebook, runner, or project board. Click <strong>Exit Full Screen</strong> anytime to restore the 3-pane workspace.
              </p>
            </InfoDrawer>
          </div>
          <button
            type="button"
            onClick={() => {
              setFullScreenMode('none');
              if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                url.searchParams.delete('fullscreen');
                window.history.replaceState({}, '', url.toString());
              }
            }}
            className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border border-bordercol bg-subtle hover:border-primary font-bold text-ink"
          >
            <Minimize2 className="w-3.5 h-3.5 text-primary" />
            <span>Exit Full Screen</span>
          </button>
        </div>
      ) : (
        <TopHeader />
      )}

      {appMode === 'build' && (
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {!isCenterFullScreen && <LeftCatalogPanel />}
          <CenterStudioPanel />
          {!isCenterFullScreen && <RightMixPanel />}
        </div>
      )}

      {appMode !== 'build' && (
        <Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center text-xs font-bold text-muted">
              Loading Studio View…
            </div>
          }
        >
          {appMode === 'explore' && <ExploreModeView hideSidebars={isCenterFullScreen} />}
          {appMode === 'deploy' && <DeployModeView hideSidebars={isCenterFullScreen} />}
          {appMode === 'manager' && <StudioManagerView hideSidebars={isCenterFullScreen} />}
        </Suspense>
      )}

      {/* Global Modals */}
      <GuidedTourModal />
      <ThemeAndSettingsModal />
      <AddComponentWizardModal />
      <ExtensionBuilderModal />
      <ExportBundleModal />
      <UserSpecsWizardModal />
    </div>
  );
};

export default App;
