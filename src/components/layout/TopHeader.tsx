import React from 'react';
import {
  Compass,
  Disc3,
  Download,
  Kanban,
  Palette,
  Play,
  Puzzle,
  ShieldAlert,
  Sliders
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import type { AppMode } from '../../types/mixtape';

/**
 * Custom MixTape Twin-Reel Cassette Emblem.
 * Reels gently spin when in Play (`deploy`) mode!
 */
const MixTapeLogoEmblem: React.FC<{ spinning: boolean }> = ({ spinning }) => (
  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-primary via-primary to-tertiary text-white flex items-center justify-center shadow-md group-hover:rotate-[-4deg] transition-transform shrink-0 border border-white/25">
    <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
      <rect x="2.5" y="6" width="27" height="20" rx="4" stroke="currentColor" strokeWidth="2.2" />
      <path d="M8 26l2.2-3.5h11.6L24 26" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="6.5" y="10.5" width="19" height="8" rx="4" fill="currentColor" fillOpacity="0.18" />
      <g className={spinning ? 'animate-reel-slow' : ''} style={{ transformOrigin: '11px 14.5px' }}>
        <circle cx="11" cy="14.5" r="2.6" stroke="currentColor" strokeWidth="1.8" />
        <path d="M11 11.9v1.2M11 15.9v1.2" stroke="currentColor" strokeWidth="1.4" />
      </g>
      <g className={spinning ? 'animate-reel-slow' : ''} style={{ transformOrigin: '21px 14.5px' }}>
        <circle cx="21" cy="14.5" r="2.6" stroke="currentColor" strokeWidth="1.8" />
        <path d="M21 11.9v1.2M21 15.9v1.2" stroke="currentColor" strokeWidth="1.4" />
      </g>
    </svg>
  </div>
);

export const TopHeader: React.FC = () => {
  const {
    appMode,
    setAppMode,
    config,
    profiles,
    activeProfileId,
    switchProfile,
    activeThemeId,
    themesRegistry,
    setTourOpen,
    setThemeModalOpen,
    setExportModalOpen,
    setExtensionWizardOpen,
    openTab,
    myMix,
    managerProjects
  } = useMixStore();

  const activeTheme = themesRegistry.themes.find((t) => t.id === activeThemeId);

  const modes: { id: AppMode; label: string; sub: string; icon: React.ReactNode; count?: number }[] = [
    {
      id: 'build',
      label: 'Mix',
      sub: 'Build Studio',
      icon: <Sliders className="w-3.5 h-3.5" />,
      count: myMix.nodes.length
    },
    {
      id: 'deploy',
      label: 'Play',
      sub: 'Human-Gated Run',
      icon: <Play className="w-3.5 h-3.5" />
    },
    {
      id: 'manager',
      label: 'Studio Manager',
      sub: 'Tracker & QAQC',
      icon: <Kanban className="w-3.5 h-3.5" />,
      count: managerProjects.length
    }
  ];

  return (
    <header className="no-print sticky top-0 z-30 bg-surface/90 backdrop-blur-md border-b border-bordercol shadow-sm px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
      {/* Brand + Domain Album Selector */}
      <div className="flex items-center gap-3.5">
        <button
          type="button"
          onClick={() => {
            setAppMode('build');
            openTab({ id: 'tab-home', kind: 'home', title: 'Studio Home', badge: 'Home' });
          }}
          className="flex items-center gap-2.5 text-left group mt-spring-btn"
        >
          <MixTapeLogoEmblem spinning={appMode === 'deploy'} />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-display font-extrabold tracking-tight text-base text-ink">
                {config.branding.appName}
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-primary/15 text-primary font-extrabold border border-primary/25">
                v2.0
              </span>
            </div>
            <p className="text-[11px] text-muted hidden md:block truncate max-w-[235px] font-medium">
              {config.branding.domainTitle}
            </p>
          </div>
        </button>

        {/* Domain Profile ("Album") Pill */}
        <div className="hidden lg:flex items-center gap-1.5 pl-3.5 border-l border-bordercol">
          <Disc3 className="w-3.5 h-3.5 text-primary shrink-0" />
          <label htmlFor="profile-select" className="text-[11px] font-bold text-muted">
            Album:
          </label>
          <select
            id="profile-select"
            value={activeProfileId}
            onChange={(e) => switchProfile(e.target.value)}
            className="text-xs font-bold rounded-xl border border-bordercol bg-subtle/80 hover:border-primary px-2.5 py-1.5 text-ink focus:outline-none focus:border-primary transition-colors cursor-pointer"
          >
            {Object.values(profiles).map((p) => (
              <option key={p.profileId} value={p.profileId}>
                {p.config.branding.appName} — {p.config.branding.domainTitle}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Center: Segmented 3-Mode Switcher */}
      <nav
        aria-label="Primary Studio Modes"
        data-tour="mode-switcher"
        className="flex items-center bg-subtle/90 p-1 rounded-2xl border border-bordercol shadow-inner"
      >
        {modes.map((m) => {
          const active = appMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setAppMode(m.id)}
              className={`mt-spring-btn flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                active
                  ? 'bg-primary text-white shadow-md ring-1 ring-black/5'
                  : 'text-muted hover:text-ink hover:bg-surface/70'
              }`}
            >
              {m.icon}
              <span>{m.label}</span>
              <span
                className={`hidden sm:inline text-[10px] font-medium ${
                  active ? 'text-white/85' : 'text-muted'
                }`}
              >
                · {m.sub}
              </span>
              {typeof m.count === 'number' && m.count > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                    active ? 'bg-white/25 text-white' : 'bg-primary/15 text-primary'
                  }`}
                >
                  {m.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right Studio Action Bar */}
      <div className="flex items-center gap-2">
        {config.templateSandboxMode && (
          <span
            title="Template Sandbox Mode is active: 100% of local features work while outbound GitHub Issues stay locked until you fork this template."
            className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-900 border border-amber-300 shadow-sm"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
            Sandbox
          </span>
        )}

        <button
          type="button"
          data-tour="tour-trigger"
          onClick={() => setTourOpen(true)}
          className="mt-spring-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-bordercol bg-surface hover:border-primary text-xs font-bold text-ink shadow-sm"
        >
          <Compass className="w-3.5 h-3.5 text-primary" />
          <span className="hidden sm:inline">Tour</span>
        </button>

        <button
          type="button"
          onClick={() => setExtensionWizardOpen(true)}
          className="mt-spring-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-bordercol bg-surface hover:border-tertiary text-xs font-bold text-ink shadow-sm"
          title="Extension Builder & 3-AI PR Review Prompt Generator"
        >
          <Puzzle className="w-3.5 h-3.5 text-tertiary" />
          <span className="hidden md:inline">Extensions</span>
        </button>

        <button
          type="button"
          data-tour="theme-trigger"
          onClick={() => setThemeModalOpen(true)}
          className="mt-spring-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-bordercol bg-surface hover:border-secondary text-xs font-bold text-ink shadow-sm"
          title="Themes, Disciplines & YAML/JSON Settings"
        >
          <Palette className="w-3.5 h-3.5 text-secondary" />
          <span className="hidden md:inline">Themes</span>
          {activeTheme && (
            <span
              className="w-2.5 h-2.5 rounded-full border border-black/20"
              style={{ backgroundColor: activeTheme.colors.accentPrimary }}
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => setExportModalOpen(true)}
          className="mt-spring-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-secondary text-slate-950 font-extrabold text-xs shadow-sm hover:brightness-105"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
};
