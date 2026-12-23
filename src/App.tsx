import React, { Suspense, lazy, useEffect } from 'react';
import { useMixStore } from './store/useMixStore';
import { TopHeader } from './components/layout/TopHeader';
import { LeftCatalogPanel } from './components/build/LeftCatalogPanel';
import { CenterStudioPanel } from './components/build/CenterStudioPanel';
import { RightMixPanel } from './components/build/RightMixPanel';
import { GuidedTourModal } from './components/modals/GuidedTourModal';
import { ThemeAndSettingsModal } from './components/modals/ThemeAndSettingsModal';
import { AddComponentWizardModal } from './components/modals/AddComponentWizardModal';
import { ExtensionBuilderModal } from './components/modals/ExtensionBuilderModal';
import { ExportBundleModal } from './components/modals/ExportBundleModal';

const ExploreModeView = lazy(() =>
  import('./components/explore/ExploreModeView').then((m) => ({ default: m.ExploreModeView }))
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
    initializeFromEnvironment,
    isDirty,
    config,
    undoMix,
    redoMix
  } = useMixStore();

  useEffect(() => {
    void initializeFromEnvironment();
  }, [initializeFromEnvironment]);

  // Prompt before tab exit when unsaved workflow edits exist
  useEffect(() => {
    if (!config.features?.promptExitReviewOnUnsavedChanges || !isDirty) return undefined;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [config.features?.promptExitReviewOnUnsavedChanges, isDirty]);

  // Global Undo / Redo keyboard shortcuts in Build Mode (ignoring active form inputs)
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

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-canvas text-ink">
      <TopHeader />

      {appMode === 'build' && (
        <div className="flex flex-1 min-h-0 overflow-hidden">
          <LeftCatalogPanel />
          <CenterStudioPanel />
          <RightMixPanel />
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
          {appMode === 'explore' && <ExploreModeView />}
          {appMode === 'deploy' && <DeployModeView />}
          {appMode === 'manager' && (
            <div className="flex-1 min-h-0 overflow-y-auto bg-canvas">
              <StudioManagerView />
            </div>
          )}
        </Suspense>
      )}

      {/* Global Modals */}
      <GuidedTourModal />
      <ThemeAndSettingsModal />
      <AddComponentWizardModal />
      <ExtensionBuilderModal />
      <ExportBundleModal />
    </div>
  );
};

export default App;
