import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Cloud,
  Compass,
  Database,
  Disc3,
  Download,
  FlaskConical,
  HardDrive,
  Kanban,
  Moon,
  Palette,
  Play,
  Puzzle,
  Settings,
  ShieldAlert,
  Sliders,
  Sparkles,
  Sun
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import type { AppMode, SettingsSectionId, WorkingEnvironment } from '../../types/mixtape';

export const TopHeader: React.FC = () => {
  const {
    appMode,
    setAppMode,
    colorScheme,
    toggleColorScheme,
    workingEnvironment,
    openSettingsInStudio,
    setTourOpen,
    setExportModalOpen,
    openTab,
    myMix,
    managerProjects,
    exploreDrafts
  } = useMixStore();

  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const modeRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (modeRef.current && !modeRef.current.contains(target)) {
        setModeMenuOpen(false);
      }
      if (settingsRef.current && !settingsRef.current.contains(target)) {
        setSettingsMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModeMenuOpen(false);
        setSettingsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const views: {
    id: AppMode;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    badgeCount?: number;
  }[] = [
    {
      id: 'explore',
      label: 'Explore (R&D Workbench)',
      subtitle: 'Experiment in Marimo or Quarto, review & graduate to a Track',
      icon: <FlaskConical className="w-4 h-4 text-tertiary" />,
      badgeCount: exploreDrafts.length
    },
    {
      id: 'build',
      label: 'Mix (Build Studio)',
      subtitle: 'Browse tracks, wire workflows & validate schemas',
      icon: <Sliders className="w-4 h-4 text-primary" />,
      badgeCount: myMix.nodes.length
    },
    {
      id: 'deploy',
      label: 'Play: Run Workflows',
      subtitle: 'Step-by-step execution, QAQC checks & run receipts',
      icon: <Play className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
    },
    {
      id: 'manager',
      label: 'Manage (Studio Manager)',
      subtitle: 'Track runs, GitHub issues, POCs & bottlenecks',
      icon: <Kanban className="w-4 h-4 text-secondary" />,
      badgeCount: managerProjects.length
    }
  ];

  const currentView = views.find((v) => v.id === appMode) ?? views[0];

  const envMeta: Record<
    WorkingEnvironment,
    { label: string; icon: React.ReactNode; pillCls: string }
  > = {
    sandbox: {
      label: 'Sandbox',
      icon: <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />,
      pillCls: 'bg-amber-500/15 text-amber-900 dark:text-amber-200 border-amber-400/50'
    },
    local: {
      label: 'Local',
      icon: <HardDrive className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />,
      pillCls: 'bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 border-emerald-400/50'
    },
    cloud: {
      label: 'Cloud',
      icon: <Cloud className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />,
      pillCls: 'bg-sky-500/15 text-sky-900 dark:text-sky-200 border-sky-400/50'
    }
  };

  const settingsItems: {
    id: SettingsSectionId;
    label: string;
    hint: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'profiles',
      label: 'Profiles & Configurations',
      hint: 'Domain albums & isolated user config',
      icon: <Disc3 className="w-4 h-4 text-primary" />
    },
    {
      id: 'personalize',
      label: 'Personalize (Themes & Disciplines)',
      hint: '4 springy palettes & custom colors',
      icon: <Palette className="w-4 h-4 text-secondary" />
    },
    {
      id: 'environment',
      label: 'Where You Are Working',
      hint: 'Sandbox · Local · Cloud modes',
      icon: envMeta[workingEnvironment].icon
    },
    {
      id: 'export',
      label: 'Export & Share',
      hint: 'JSON, .drawio.svg, Marimo & RO-Crate',
      icon: <Download className="w-4 h-4 text-tertiary" />
    },
    {
      id: 'extensions',
      label: 'Extensions & 3-AI Reviewer',
      hint: 'Run kits, WASM & PR audit prompts',
      icon: <Puzzle className="w-4 h-4 text-primary" />
    },
    {
      id: 'schemas',
      label: 'Schema Registry & Version Diff',
      hint: 'Dataset contracts & steward forks',
      icon: <Database className="w-4 h-4 text-tertiary" />
    },
    {
      id: 'storage-github',
      label: 'Storage & GitHub Defaults',
      hint: 'IndexedDB / Postgres & repo links',
      icon: <Kanban className="w-4 h-4 text-secondary" />
    },
    {
      id: 'hygiene',
      label: 'Workspace Hygiene & Tour',
      hint: 'YAML/JSON import, reset & cache',
      icon: <Sparkles className="w-4 h-4 text-primary" />
    }
  ];

  return (
    <header className="no-print sticky top-0 z-30 bg-surface/95 backdrop-blur-md border-b border-bordercol shadow-sm px-3 sm:px-5 py-2 flex items-center justify-between gap-3">
      {/* UPPER LEFT: MixTape Logo + 'Open Science Workflows' v2.0 Button + View Dropdown Underneath */}
      <div className="flex flex-col items-start gap-1.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setAppMode('build');
              openTab({ id: 'tab-home', kind: 'home', title: 'Studio Home', badge: 'Home' });
            }}
            title="Return to Studio Home"
            className="mt-spring-btn flex items-center gap-2.5 group focus:outline-none"
          >
            <span className="w-14 h-8 rounded-lg overflow-hidden bg-slate-950 border border-slate-700/80 shadow-sm flex items-center justify-center shrink-0">
              <img
                src="./mixtape_logo.png"
                alt="MixTape Cassette Logo"
                className="w-full h-full object-cover scale-[1.55] group-hover:scale-[1.62] transition-transform duration-300"
              />
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-subtle/90 hover:bg-primary/10 border border-bordercol hover:border-primary/50 transition-colors">
              <span className="font-display font-extrabold tracking-tight text-xs sm:text-sm text-ink">
                Open Science Workflows
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-primary/15 text-primary font-extrabold border border-primary/25">
                v2.0
              </span>
            </span>
          </button>
        </div>

        {/* View Selector Dropdown Directly Underneath Logo & Title Button */}
        <div ref={modeRef} className="relative" data-tour="mode-switcher">
          <button
            type="button"
            onClick={() => setModeMenuOpen((v) => !v)}
            aria-expanded={modeMenuOpen}
            className="mt-spring-btn inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-primary/10 hover:bg-primary/15 border border-primary/35 text-xs font-extrabold text-ink shadow-sm"
          >
            {currentView.icon}
            <span>{currentView.label}</span>
            {typeof currentView.badgeCount === 'number' && currentView.badgeCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-primary text-white">
                {currentView.badgeCount}
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 text-primary transition-transform ${
                modeMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {modeMenuOpen && (
            <div className="absolute left-0 mt-1.5 w-80 rounded-2xl bg-surface border-2 border-primary/40 shadow-elevated p-1.5 z-50 animate-popover-in">
              <div className="px-2.5 py-1 text-[10px] font-mono font-extrabold uppercase tracking-wider text-muted">
                Select Studio View
              </div>
              {views.map((v) => {
                const active = v.id === appMode;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setAppMode(v.id);
                      setModeMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl flex items-start justify-between gap-2 transition-colors ${
                      active ? 'bg-primary/12 text-ink' : 'hover:bg-subtle text-ink'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="mt-0.5 shrink-0">{v.icon}</span>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold flex items-center gap-1.5">
                          <span>{v.label}</span>
                          {typeof v.badgeCount === 'number' && v.badgeCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-primary/15 text-primary">
                              {v.badgeCount}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted leading-snug">{v.subtitle}</p>
                      </div>
                    </div>
                    {active && <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />}
                  </button>
                );
              })}
              <div className="mt-1 pt-1.5 px-2.5 pb-1 border-t border-bordercol/70 text-[10px] text-muted flex items-center justify-between">
                <span>Modular view architecture</span>
                <span className="font-mono">Ready for future studio apps</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* UPPER RIGHT: Clean Environment Indicator + Day/Night Quick Button + Settings Cog Dropdown */}
      <div className="flex items-center gap-2 self-center">
        <button
          type="button"
          onClick={() => openSettingsInStudio('environment')}
          title="Where you are working (click to configure Sandbox, Local, or Cloud)"
          className={`mt-spring-btn hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-bold border shadow-sm ${envMeta[workingEnvironment].pillCls}`}
        >
          {envMeta[workingEnvironment].icon}
          <span>{envMeta[workingEnvironment].label}</span>
        </button>

        <button
          type="button"
          onClick={() => setTourOpen(true)}
          title="Launch Interactive Studio Tour"
          className="mt-spring-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-bordercol bg-surface hover:border-primary text-xs font-bold text-ink shadow-sm"
        >
          <Compass className="w-3.5 h-3.5 text-primary" />
          <span className="hidden md:inline">Tour</span>
        </button>

        {/* Day / Night Quick Toggle Button */}
        <button
          type="button"
          onClick={toggleColorScheme}
          title={colorScheme === 'day' ? 'Switch to Night Studio' : 'Switch to Day Studio'}
          aria-label="Toggle Day or Night Mode"
          className="mt-spring-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-bordercol bg-surface hover:border-secondary text-xs font-bold text-ink shadow-sm"
        >
          {colorScheme === 'day' ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              <span className="hidden lg:inline">Day</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden lg:inline">Night</span>
            </>
          )}
        </button>

        {/* Settings Cog w/ Clean Dropdown */}
        <div ref={settingsRef} className="relative" data-tour="settings-trigger">
          <button
            type="button"
            onClick={() => setSettingsMenuOpen((v) => !v)}
            aria-expanded={settingsMenuOpen}
            title="Studio Settings & Personalization"
            className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-subtle/90 hover:bg-primary/15 border border-bordercol hover:border-primary text-xs font-extrabold text-ink shadow-sm"
          >
            <Settings
              className={`w-4 h-4 text-primary transition-transform duration-300 ${
                settingsMenuOpen ? 'rotate-90' : ''
              }`}
            />
            <span className="hidden sm:inline">Settings</span>
            <ChevronDown className="w-3.5 h-3.5 text-muted" />
          </button>

          {settingsMenuOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-surface border-2 border-primary/40 shadow-elevated p-2 z-50 animate-popover-in space-y-1">
              <div className="px-2.5 py-1 flex items-center justify-between border-b border-bordercol/70">
                <span className="text-[10px] font-mono font-extrabold uppercase tracking-wider text-muted">
                  Load into Studio
                </span>
                <button
                  type="button"
                  onClick={toggleColorScheme}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-bordercol text-[10px] font-bold text-ink hover:border-primary"
                >
                  {colorScheme === 'day' ? (
                    <>
                      <Moon className="w-3 h-3 text-sky-500" /> Switch to Night
                    </>
                  ) : (
                    <>
                      <Sun className="w-3 h-3 text-amber-500" /> Switch to Day
                    </>
                  )}
                </button>
              </div>

              <div className="max-h-[70vh] overflow-y-auto space-y-0.5 py-0.5">
                {settingsItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      openSettingsInStudio(item.id);
                      setSettingsMenuOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-subtle flex items-start gap-2.5 transition-colors"
                  >
                    <span className="mt-0.5 shrink-0">{item.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-ink">{item.label}</div>
                      <div className="text-[11px] text-muted truncate">{item.hint}</div>
                    </div>
                  </button>
                ))}
              </div>

              <div className="pt-1.5 border-t border-bordercol/70 flex items-center justify-between gap-1.5 px-1">
                <button
                  type="button"
                  onClick={() => {
                    setSettingsMenuOpen(false);
                    setExportModalOpen(true);
                  }}
                  className="flex-1 mt-spring-btn inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-secondary text-slate-950 font-extrabold text-[11px]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Quick Export Modal
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
