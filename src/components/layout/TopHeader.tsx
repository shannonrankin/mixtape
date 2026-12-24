import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Cloud,
  Compass,
  Database,
  Disc3,
  Download,
  HardDrive,
  Kanban,
  Moon,
  Palette,
  Play,
  Puzzle,
  Search,
  Settings,
  ShieldAlert,
  Sliders,
  Sparkles,
  Sun,
  Wand2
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
    setUserSpecsWizardOpen,
    cloudBridgeHealth,
    launchTour,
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
      label: 'Explore · R&D Workbench',
      subtitle: 'Prototype, check & graduate Tracks',
      icon: <Search className="w-4 h-4 text-tertiary" />,
      badgeCount: exploreDrafts.length
    },
    {
      id: 'build',
      label: 'Mix · Build Studio',
      subtitle: 'Assemble & validate workflows',
      icon: <Sliders className="w-4 h-4 text-primary" />,
      badgeCount: myMix.nodes.length
    },
    {
      id: 'deploy',
      label: 'Play · Run Workflows',
      subtitle: 'Step-by-step runs & QAQC',
      icon: <Play className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
    },
    {
      id: 'manager',
      label: 'Manage · Studio Manager',
      subtitle: 'Timelines, teams & GitHub issues',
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
      label: 'Profiles & Configs',
      hint: 'Domain albums & user config',
      icon: <Disc3 className="w-4 h-4 text-primary" />
    },
    {
      id: 'personalize',
      label: 'Personalize',
      hint: 'Themes, disciplines & colors',
      icon: <Palette className="w-4 h-4 text-secondary" />
    },
    {
      id: 'environment',
      label: 'Work Environment',
      hint: 'Sandbox · Local · Cloud',
      icon: envMeta[workingEnvironment].icon
    },
    {
      id: 'export',
      label: 'Export & Share',
      hint: 'JSON, .drawio.svg & RO-Crate',
      icon: <Download className="w-4 h-4 text-tertiary" />
    },
    {
      id: 'extensions',
      label: 'Extensions & 3-AI Audit',
      hint: 'Run kits, WASM & PR prompts',
      icon: <Puzzle className="w-4 h-4 text-primary" />
    },
    {
      id: 'schemas',
      label: 'Schemas & Version Diff',
      hint: 'Contracts & steward forks',
      icon: <Database className="w-4 h-4 text-tertiary" />
    },
    {
      id: 'storage-github',
      label: 'Storage & GitHub',
      hint: 'IndexedDB, Postgres & repos',
      icon: <Kanban className="w-4 h-4 text-secondary" />
    },
    {
      id: 'hygiene',
      label: 'Workspace & Tour',
      hint: 'Import, reset & guided tour',
      icon: <Sparkles className="w-4 h-4 text-primary" />
    }
  ];

  return (
    <header className="no-print sticky top-0 z-30 bg-surface/95 backdrop-blur-md border-b border-bordercol shadow-sm px-3 sm:px-5 py-2 flex items-center justify-between gap-3">
      {/* UPPER LEFT: Double-Height MixTape Logo + Two Symmetrical Stacked Buttons */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setAppMode('build');
            openTab({ id: 'tab-home', kind: 'home', title: 'Mix Home', badge: 'Home' });
          }}
          title="Return to Mix Home"
          className="mt-spring-btn w-28 h-16 rounded-xl overflow-hidden bg-slate-950 border border-slate-700/80 shadow-md flex items-center justify-center shrink-0 group focus:outline-none"
        >
          <img
            src="./mixtape_logo.png"
            alt="MixTape Cassette Logo"
            className="w-full h-full object-cover scale-[1.52] group-hover:scale-[1.6] transition-transform duration-300"
          />
        </button>

        {/* Stacked Buttons Directly to the Right of the MixTape Logo */}
        <div className="flex flex-col items-stretch justify-between h-16 py-0.5 min-w-[228px]">
          <button
            type="button"
            onClick={() => {
              setAppMode('build');
              openTab({ id: 'tab-home', kind: 'home', title: 'Mix Home', badge: 'Home' });
            }}
            title="Open Science Workflows Home"
            className="mt-spring-btn w-full inline-flex items-center justify-between gap-2 px-3 py-1 rounded-xl bg-subtle/90 hover:bg-primary/10 border border-bordercol hover:border-primary/50 transition-colors focus:outline-none"
          >
            <span className="font-display font-extrabold tracking-tight text-xs sm:text-sm text-ink">
              Open Science Workflows
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-primary/15 text-primary font-extrabold border border-primary/25">
              v2.0
            </span>
          </button>

          {/* View Selector Dropdown Directly Underneath the Title Button */}
          <div ref={modeRef} className="relative w-full" data-tour="mode-switcher">
            <button
              type="button"
              onClick={() => setModeMenuOpen((v) => !v)}
              aria-expanded={modeMenuOpen}
              className="mt-spring-btn w-full inline-flex items-center justify-between gap-2 px-3 py-1 rounded-xl bg-primary/10 hover:bg-primary/15 border border-primary/35 text-xs font-extrabold text-ink shadow-sm"
            >
              <span className="inline-flex items-center gap-2 min-w-0 truncate">
                {currentView.icon}
                <span className="truncate">{currentView.label}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 shrink-0">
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
              </span>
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
      </div>

      {/* UPPER RIGHT: Cloud/VPN Status + Environment + Tour + Day/Night + Settings Cog */}
      <div className="flex items-center gap-2 self-center">
        {(cloudBridgeHealth?.dbConnected || cloudBridgeHealth?.gcloudSignedIn) && (
          <button
            type="button"
            onClick={() => setUserSpecsWizardOpen(true)}
            title="Live Cloud / VPN Database Status (click to open User Specifications Wizard)"
            className="mt-spring-btn hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 border border-emerald-400/50 text-[11px] font-bold shadow-sm"
          >
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>
              {cloudBridgeHealth.dbConnected && cloudBridgeHealth.gcloudSignedIn
                ? 'VPN + GCS Live'
                : cloudBridgeHealth.dbConnected
                  ? 'VPN DB Live'
                  : 'GCS Signed In'}
            </span>
          </button>
        )}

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
          onClick={() => launchTour()}
          title="Launch Quick Tour for Current Studio View"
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

              {/* Prominent Quick Link to User Specifications Wizard */}
              <button
                type="button"
                onClick={() => {
                  setSettingsMenuOpen(false);
                  setUserSpecsWizardOpen(true);
                }}
                className="w-full mt-spring-btn text-left px-3 py-2 rounded-xl bg-primary/12 hover:bg-primary/20 border border-primary/40 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Wand2 className="w-4 h-4 text-primary shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-ink">
                      User Specifications Wizard
                    </div>
                    <div className="text-[10px] text-muted truncate">
                      GitHub repos, cloud/DB &amp; personal sign-on
                    </div>
                  </div>
                </div>
                <span className="px-1.5 py-0.5 rounded bg-primary text-white text-[9px] font-mono font-bold shrink-0">
                  Start
                </span>
              </button>

              <div className="max-h-[65vh] overflow-y-auto space-y-0.5 py-0.5">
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
