import React, { useState } from 'react';
import {
  Check,
  Cloud,
  Compass,
  Copy,
  Database,
  Disc3,
  Download,
  FileCode,
  FolderLock,
  HardDrive,
  Kanban,
  Moon,
  Palette,
  Puzzle,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Wand2
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import type {
  DisciplineId,
  SettingsSectionId,
  ThemeDefinition,
  WorkingEnvironment
} from '../../types/mixtape';
import { InfoDrawer } from '../common/InfoDrawer';
import { DisciplineMascotBadge, SharingCodeBadge, TrustTierBadge } from '../common/Badges';
import {
  exportWorkflowDrawioSvg,
  exportWorkflowMarkdown,
  exportWorkflowMarimoPy,
  exportWorkflowRoCrateJson,
  serializeToYaml,
  triggerFileDownload
} from '../../engine/exporters';
import { reviewWorkflowMix } from '../../review-engine';
import {
  EMBEDDED_PROMPT_A_INDEPENDENT_REVIEWER,
  EMBEDDED_PROMPT_B_FINAL_SYNTHESIZER
} from '../../engine/extensions/prompts';

export const SettingsStudioView: React.FC = () => {
  const {
    activeSettingsSection,
    openSettingsInStudio,
    profiles,
    activeProfileId,
    switchProfile,
    config,
    themesRegistry,
    activeThemeId,
    activeDiscipline,
    setThemeAndDiscipline,
    upsertCustomTheme,
    colorScheme,
    setColorScheme,
    workingEnvironment,
    setWorkingEnvironment,
    extensionsPolicy,
    setExtensionsPolicy,
    extensions,
    setExtensionWizardOpen,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    setActiveSchema,
    openTab,
    storageAdapterMode,
    setStorageAdapterMode,
    defaultGithubRepo,
    setDefaultGithubRepo,
    setUserSpecsWizardOpen,
    myMix,
    catalog,
    deploySession,
    edgeValidations,
    setExportModalOpen,
    exportUserSettings,
    resetUserSettingsToDefaults,
    clearLocalDraftCache,
    importUniversalJsonOrYaml,
    setTourOpen
  } = useMixStore();

  const [customName, setCustomName] = useState('Custom Lab Palette');
  const [customPrimary, setCustomPrimary] = useState('#0284c7');
  const [customSecondary, setCustomSecondary] = useState('#f59e0b');
  const [customTertiary, setCustomTertiary] = useState('#0d9488');
  const [importText, setImportText] = useState('');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyWithFeedback = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const navItems: { id: SettingsSectionId; label: string; icon: React.ReactNode }[] = [
    { id: 'profiles', label: 'Profiles & Configs', icon: <Disc3 className="w-3.5 h-3.5" /> },
    { id: 'personalize', label: 'Personalize', icon: <Palette className="w-3.5 h-3.5" /> },
    { id: 'environment', label: 'Work Environment', icon: <Cloud className="w-3.5 h-3.5" /> },
    { id: 'export', label: 'Export & Share', icon: <Download className="w-3.5 h-3.5" /> },
    { id: 'extensions', label: 'Extensions & 3-AI Audit', icon: <Puzzle className="w-3.5 h-3.5" /> },
    { id: 'schemas', label: 'Schemas & Diff', icon: <Database className="w-3.5 h-3.5" /> },
    { id: 'storage-github', label: 'Storage & GitHub', icon: <Kanban className="w-3.5 h-3.5" /> },
    { id: 'hygiene', label: 'Hygiene & Import', icon: <Sparkles className="w-3.5 h-3.5" /> }
  ];

  const userSettingsObj = exportUserSettings();

  return (
    <div className="max-w-5xl mx-auto p-5 space-y-5 text-xs">
      {/* Clean Header Strip */}
      <div className="mt-themed-card mt-card-grain p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="font-display text-lg font-extrabold text-ink">
            Studio Settings & Configuration
          </h2>
          <InfoDrawer title="Isolated User Settings vs. Global Repository Files" compact>
            <p>
              Personal preferences (theme, Day/Night mode, working environment, custom categories, and default GitHub repo) are saved exclusively in your isolated <code>mixtape-user-settings</code> store — <strong>never overwriting</strong> global repository files (<code>mixtape.config.json</code> or <code>profiles/*</code>).
            </p>
            <p>
              Local exported configs and any credentials belong strictly in gitignored <code>.user-config/</code> and <code>.secrets/</code> folders.
            </p>
          </InfoDrawer>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setUserSpecsWizardOpen(true)}
            className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-white text-xs font-extrabold shadow-sm"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>User Specifications Wizard</span>
          </button>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border border-emerald-400/50 text-[11px] font-bold">
            <FolderLock className="w-3.5 h-3.5" />
            .user-config/ & .secrets/ gitignored
          </span>
        </div>
      </div>

      {/* Section Switcher Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {navItems.map((item) => {
          const active = activeSettingsSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => openSettingsInStudio(item.id)}
              className={`mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold border transition-all ${
                active
                  ? 'bg-primary text-white border-primary shadow-sm'
                  : 'bg-surface text-muted hover:text-ink border-bordercol'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. PROFILES & CONFIGURATIONS */}
      {activeSettingsSection === 'profiles' && (
        <div className="space-y-4">
          <div className="mt-themed-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-extrabold text-sm text-ink flex items-center gap-2">
                <span>Domain Albums (Declarative Profile Packs)</span>
                <InfoDrawer title="Record Player vs. Albums" compact>
                  <p>
                    MixTape’s core engine contains zero domain strings. Selecting a profile swaps schemas, categories, catalog tracks, and sample manifests dynamically from JSON.
                  </p>
                </InfoDrawer>
              </div>
              <span className="font-mono text-[11px] text-muted">Active: {activeProfileId}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {Object.values(profiles).map((pack) => {
                const isActive = pack.profileId === activeProfileId;
                return (
                  <button
                    key={pack.profileId}
                    type="button"
                    onClick={() => switchProfile(pack.profileId)}
                    className={`mt-themed-card mt-hover-lift p-4 text-left space-y-2 ${
                      isActive ? 'ring-2 ring-primary border-primary bg-primary/5' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-subtle text-ink">
                        {pack.profileId}
                      </span>
                      {isActive && (
                        <span className="px-2 py-0.5 rounded-full bg-primary text-white text-[10px] font-bold">
                          Active
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-sm text-ink">
                      {pack.config.branding.domainTitle}
                    </div>
                    <div className="text-[11px] text-muted flex justify-between pt-1 border-t border-bordercol/60 font-mono">
                      <span>{pack.catalog.length} tracks</span>
                      <span>{pack.workflows.length} mixes</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-themed-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm text-ink">
                  Personal User Config (Saved Separately from Global Files)
                </span>
                <InfoDrawer title="Isolated Personal Config File" compact>
                  <p>
                    Download your personal settings as JSON or YAML into your local gitignored <code>.user-config/</code> folder. Global repository files remain untouched for clean Git pulls and PRs.
                  </p>
                </InfoDrawer>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      'mixtape-user-settings.json',
                      JSON.stringify(userSettingsObj, null, 2),
                      'application/json'
                    )
                  }
                  className="mt-spring-btn px-3 py-1.5 rounded-xl bg-primary text-white font-bold"
                >
                  Save User JSON (.user-config/)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      'mixtape-user-settings.yaml',
                      serializeToYaml(userSettingsObj)
                    )
                  }
                  className="mt-spring-btn px-3 py-1.5 rounded-xl border border-bordercol bg-surface font-bold"
                >
                  Save User YAML
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. PERSONALIZE (THEMES, DISCIPLINES & DAY/NIGHT) */}
      {activeSettingsSection === 'personalize' && (
        <div className="space-y-4">
          <div className="mt-themed-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm text-ink">Studio Appearance & Day/Night</span>
                <InfoDrawer title="Themes, Disciplines & Day/Night" compact>
                  <p>
                    Choose any of the 4 tactile studio palettes, pair with a discipline emblem, and switch between Day and Night modes at any time.
                  </p>
                </InfoDrawer>
              </div>

              <div className="inline-flex rounded-xl border border-bordercol bg-subtle p-1">
                <button
                  type="button"
                  onClick={() => setColorScheme('day')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold ${
                    colorScheme === 'day' ? 'bg-surface text-ink shadow-sm' : 'text-muted'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5 text-amber-500" /> Day
                </button>
                <button
                  type="button"
                  onClick={() => setColorScheme('night')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold ${
                    colorScheme === 'night' ? 'bg-surface text-ink shadow-sm' : 'text-muted'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5 text-sky-400" /> Night
                </button>
              </div>
            </div>

            {/* Discipline Pills */}
            <div className="flex flex-wrap gap-2">
              {themesRegistry.disciplines.map((d) => {
                const active = d.id === activeDiscipline;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() =>
                      setThemeAndDiscipline(d.recommendedThemeId || activeThemeId, d.id as DisciplineId)
                    }
                    className={`mt-spring-btn inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border font-bold ${
                      active
                        ? 'border-primary bg-primary/10 text-ink ring-1 ring-primary'
                        : 'border-bordercol bg-surface text-muted hover:text-ink'
                    }`}
                  >
                    <DisciplineMascotBadge discipline={d.id} size="sm" />
                    <span>{d.label}</span>
                  </button>
                );
              })}
            </div>

            {/* 4 Theme Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {themesRegistry.themes.map((t) => {
                const isSelected = t.id === activeThemeId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setThemeAndDiscipline(t.id)}
                    className={`mt-themed-card mt-hover-lift p-4 text-left space-y-2 ${
                      isSelected ? 'ring-2 ring-primary border-primary' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-sm text-ink">{t.name}</span>
                      <div className="flex items-center gap-1">
                        {[
                          t.colors.accentPrimary,
                          t.colors.accentSecondary,
                          t.colors.accentTertiary
                        ].map((hex, idx) => (
                          <span
                            key={idx}
                            className="w-4 h-4 rounded-full border border-black/20"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="text-[11px] text-muted">{t.subtitle}</div>
                  </button>
                );
              })}
            </div>

            {/* Compact Custom Palette Creator */}
            <details className="p-3.5 rounded-xl bg-subtle/60 border border-bordercol">
              <summary className="font-bold text-ink cursor-pointer">
                + Create Custom Lab Palette (Saved to Personal Settings)
              </summary>
              <div className="pt-3 flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[160px]">
                  <label className="block font-bold text-muted mb-1">Palette Name</label>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface"
                  />
                </div>
                <div>
                  <label className="block font-bold text-muted mb-1">Primary</label>
                  <input
                    type="color"
                    value={customPrimary}
                    onChange={(e) => setCustomPrimary(e.target.value)}
                    className="h-8 w-12 rounded cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block font-bold text-muted mb-1">Secondary</label>
                  <input
                    type="color"
                    value={customSecondary}
                    onChange={(e) => setCustomSecondary(e.target.value)}
                    className="h-8 w-12 rounded cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block font-bold text-muted mb-1">Tertiary</label>
                  <input
                    type="color"
                    value={customTertiary}
                    onChange={(e) => setCustomTertiary(e.target.value)}
                    className="h-8 w-12 rounded cursor-pointer"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const newTheme: ThemeDefinition = {
                      id: `custom-${customName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
                      name: customName,
                      subtitle: 'Personal User Palette',
                      recommendedDisciplines: [activeDiscipline],
                      description: 'Saved in isolated user settings.',
                      colors: {
                        bgCanvas: '#fdfbf7',
                        bgSurface: '#ffffff',
                        bgSubtle: '#f1f5f9',
                        textInk: '#0f172a',
                        textMuted: '#475569',
                        accentPrimary: customPrimary,
                        accentSecondary: customSecondary,
                        accentTertiary: customTertiary,
                        borderColor: '#cbd5e1'
                      },
                      borderWidthPx: 1,
                      borderRadiusPx: 14,
                      grainStyle: 'halftone',
                      progressStyle: 'sine-wave',
                      badgeStyle: 'stamp'
                    };
                    upsertCustomTheme(newTheme);
                  }}
                  className="mt-spring-btn px-3.5 py-1.5 rounded-xl bg-primary text-white font-bold"
                >
                  Apply & Save
                </button>
              </div>
            </details>
          </div>
        </div>
      )}

      {/* 3. WHERE YOU ARE WORKING: SANDBOX, LOCAL, CLOUD */}
      {activeSettingsSection === 'environment' && (
        <div className="mt-themed-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm text-ink">
                Where You Are Working: Sandbox · Local · Cloud
              </span>
              <InfoDrawer title="Environment Modes & Credential Hygiene" compact>
                <p>
                  Select your active working environment so MixTape tailors extension execution policies, dry-run guards, and GitHub issue links appropriately.
                </p>
                <p>
                  <strong>Security Rule:</strong> Passwords, tokens, and `.env` credentials are never saved in browser settings — store local secrets strictly inside gitignored <code>.secrets/</code>.
                </p>
              </InfoDrawer>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(
              [
                {
                  id: 'sandbox' as WorkingEnvironment,
                  title: 'Sandbox Mode',
                  badge: 'Default Exploration',
                  icon: <ShieldAlert className="w-5 h-5 text-amber-500" />,
                  summary:
                    '100% of Mix, Play, and Studio Manager features work locally while keeping upstream GitHub repos safe from test issues.'
                },
                {
                  id: 'local' as WorkingEnvironment,
                  title: 'Local Workstation',
                  badge: 'Offline & Air-Gapped Ready',
                  icon: <HardDrive className="w-5 h-5 text-emerald-500" />,
                  summary:
                    'Enforces local_handoff_only execution Kits (.py / CLI / config templates) + isolated browser WASM QAQC with zero network calls.'
                },
                {
                  id: 'cloud' as WorkingEnvironment,
                  title: 'Cloud & Collaborative',
                  badge: 'Allowlist Guarded',
                  icon: <Cloud className="w-5 h-5 text-sky-500" />,
                  summary:
                    'Enables vetted allowlistDomains, read-only GET dry-run probes with Coldline/Archive batch warnings, and live GitHub Issue links.'
                }
              ] as const
            ).map((opt) => {
              const active = workingEnvironment === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setWorkingEnvironment(opt.id)}
                  className={`mt-themed-card mt-hover-lift p-4 text-left space-y-2.5 ${
                    active ? 'ring-2 ring-primary border-primary bg-primary/5' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    {opt.icon}
                    <span className="px-2 py-0.5 rounded-full bg-subtle text-[10px] font-mono font-bold text-muted">
                      {opt.badge}
                    </span>
                  </div>
                  <div className="font-extrabold text-sm text-ink flex items-center gap-1.5">
                    <span>{opt.title}</span>
                    {active && <Check className="w-4 h-4 text-primary" />}
                  </div>
                  <p className="text-[11px] text-muted leading-relaxed">{opt.summary}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. EXPORT & SHARE */}
      {activeSettingsSection === 'export' && (
        <div className="mt-themed-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm text-ink">
                Export Active Workflow & Provenance Bundles
              </span>
              <InfoDrawer title="Portable Scientific Exports" compact>
                <p>
                  Export your active Mix (`{myMix.name}`) as canonical JSON/YAML, an editable Diagrams.net `.drawio.svg`, Markdown + Mermaid documentation, a runnable Marimo `.py` notebook, or a governance-gated `ro-crate-metadata.json`.
                </p>
              </InfoDrawer>
            </div>
            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              className="mt-spring-btn px-3 py-1.5 rounded-xl bg-secondary text-slate-950 font-extrabold"
            >
              Open Full Export Preview Modal
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  `${myMix.id}.json`,
                  JSON.stringify(myMix, null, 2),
                  'application/json'
                )
              }
              className="mt-themed-card mt-hover-lift p-3.5 text-left space-y-1"
            >
              <div className="font-bold text-ink">Canonical Workflow (.json)</div>
              <div className="text-[11px] text-muted">Portable MixTape workflow contract</div>
            </button>

            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  `${myMix.id}.drawio.svg`,
                  exportWorkflowDrawioSvg(myMix, catalog, edgeValidations),
                  'image/svg+xml'
                )
              }
              className="mt-themed-card mt-hover-lift p-3.5 text-left space-y-1"
            >
              <div className="font-bold text-ink">Editable Diagram (.drawio.svg)</div>
              <div className="text-[11px] text-muted">Vector SVG + embedded mxfile XML</div>
            </button>

            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  `${myMix.id}_marimo.py`,
                  exportWorkflowMarimoPy(myMix, catalog),
                  'text/x-python;charset=utf-8'
                )
              }
              className="mt-themed-card mt-hover-lift p-3.5 text-left space-y-1"
            >
              <div className="font-bold text-ink">Marimo Notebook (.py)</div>
              <div className="text-[11px] text-muted">Reactive Python + QAQC scaffold</div>
            </button>

            <button
              type="button"
              onClick={() => {
                const activeSchema = schemas.find(
                  (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
                );
                const audit = reviewWorkflowMix(myMix, catalog, activeSchema, edgeValidations);
                triggerFileDownload(
                  `${myMix.id}_SUMMARY.md`,
                  exportWorkflowMarkdown(myMix, catalog, edgeValidations, audit.score),
                  'text/markdown;charset=utf-8'
                );
              }}
              className="mt-themed-card mt-hover-lift p-3.5 text-left space-y-1"
            >
              <div className="font-bold text-ink">Markdown + Mermaid (.md)</div>
              <div className="text-[11px] text-muted">GitHub PR & README summary</div>
            </button>

            <button
              type="button"
              onClick={() => {
                const crateJson = exportWorkflowRoCrateJson(myMix, catalog, deploySession);
                triggerFileDownload('ro-crate-metadata.json', crateJson, 'application/ld+json;charset=utf-8');
              }}
              className="mt-themed-card mt-hover-lift p-3.5 text-left space-y-1"
            >
              <div className="font-bold text-ink">RO-Crate 1.1 (JSON-LD)</div>
              <div className="text-[11px] text-muted">Governance-redacted FAIR crate</div>
            </button>

            <button
              type="button"
              onClick={() =>
                triggerFileDownload(`${myMix.id}.yaml`, serializeToYaml(myMix))
              }
              className="mt-themed-card mt-hover-lift p-3.5 text-left space-y-1"
            >
              <div className="font-bold text-ink">Human-Readable (.yaml)</div>
              <div className="text-[11px] text-muted">Round-trip YAML conversion</div>
            </button>
          </div>
        </div>
      )}

      {/* 5. EXTENSIONS & 3-AI PR REVIEWER */}
      {activeSettingsSection === 'extensions' && (
        <div className="space-y-4">
          <div className="mt-themed-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm text-ink">
                  Extension Policy & 3-AI PR Review Prompts
                </span>
                <InfoDrawer title="Control Plane vs. Data Plane" compact>
                  <p>
                    Extensions execute via <code>handoff_kit</code>, isolated <code>wasm_sandbox</code>, or allowlisted <code>linked_service</code> adapters — never running unvetted server code or holding secrets.
                  </p>
                </InfoDrawer>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={extensionsPolicy}
                  onChange={(e) =>
                    setExtensionsPolicy(e.target.value as 'vetted_registry' | 'local_handoff_only')
                  }
                  className="px-2.5 py-1.5 rounded-xl border border-bordercol bg-subtle font-mono font-bold"
                >
                  <option value="vetted_registry">Policy: vetted_registry</option>
                  <option value="local_handoff_only">Policy: local_handoff_only</option>
                </select>
                <button
                  type="button"
                  onClick={() => setExtensionWizardOpen(true)}
                  className="mt-spring-btn px-3 py-1.5 rounded-xl bg-primary text-white font-bold"
                >
                  + Extension Builder Wizard
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="p-3.5 rounded-xl bg-subtle/60 border border-bordercol space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink">Prompt A — Independent Reviewer (×2 Models)</span>
                  <button
                    type="button"
                    onClick={() => copyWithFeedback('promptA', EMBEDDED_PROMPT_A_INDEPENDENT_REVIEWER)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-surface border border-bordercol font-bold text-primary"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedKey === 'promptA' ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <p className="text-[11px] text-muted">
                  Audits Control vs. Data Plane separation, schema provenance, workstation safety, and Pointblank QAQC hooks.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-subtle/60 border border-bordercol space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink">Prompt B — Final Synthesizer (3rd Model)</span>
                  <button
                    type="button"
                    onClick={() => copyWithFeedback('promptB', EMBEDDED_PROMPT_B_FINAL_SYNTHESIZER)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-surface border border-bordercol font-bold text-tertiary"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedKey === 'promptB' ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <p className="text-[11px] text-muted">
                  Synthesizes both independent AI reviews into a single Green / Yellow / Red PR Audit Report.
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              {extensions.map((ext) => (
                <div
                  key={ext.id}
                  className="p-3 rounded-xl bg-surface border border-bordercol flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-ink flex items-center gap-2">
                      <FileCode className="w-3.5 h-3.5 text-primary" />
                      <span>{ext.name}</span>
                      <span className="font-mono text-[10px] text-muted">
                        ({ext.adapter_kind} · v{ext.version})
                      </span>
                    </div>
                    <div className="text-[11px] text-muted">{ext.description}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <TrustTierBadge tier={ext.trust_tier} />
                    <SharingCodeBadge code={ext.max_sharing_code} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. SCHEMA REGISTRY & VERSION DIFF */}
      {activeSettingsSection === 'schemas' && (
        <div className="mt-themed-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm text-ink">
                Active Schema Contract & Steward Version Diff
              </span>
              <InfoDrawer title="Declarative Schema Governance" compact>
                <p>
                  All MIME equivalence groups (<code>compatible_types</code>), expected file extensions, and steward <code>renamed_from</code> rules live strictly in `/schemas/*.json`.
                </p>
              </InfoDrawer>
            </div>
            <button
              type="button"
              onClick={() =>
                openTab({
                  id: 'tab-mapper',
                  kind: 'schema-mapper',
                  title: 'Schema Mapper',
                  badge: 'Map'
                })
              }
              className="mt-spring-btn px-3 py-1.5 rounded-xl bg-primary text-white font-bold"
            >
              Open Full Schema Mapper & Version Diff
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {schemas.map((sc) => {
              const isSelected =
                sc.schema_ref === activeSchemaRef && sc.schema_version === activeSchemaVersion;
              return (
                <button
                  key={`${sc.schema_ref}@${sc.schema_version}`}
                  type="button"
                  onClick={() => setActiveSchema(sc.schema_ref, sc.schema_version)}
                  className={`mt-themed-card mt-hover-lift p-3.5 text-left space-y-1 ${
                    isSelected ? 'ring-2 ring-primary border-primary bg-primary/5' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-primary">
                      {sc.schema_ref}@{sc.schema_version}
                    </span>
                    <span className="text-[10px] font-mono text-muted">{sc.fields.length} fields</span>
                  </div>
                  <div className="font-bold text-ink">{sc.name}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 7. STORAGE & GITHUB DEFAULTS */}
      {activeSettingsSection === 'storage-github' && (
        <div className="mt-themed-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-sm text-ink">
              Project Storage Adapter & Default GitHub Repository
            </span>
            <InfoDrawer title="Multi-Repo GitHub Issue Tracking & Credential Safety" compact>
              <p>
                Set your personal default <code>owner/repo</code> here, or override it per-project inside <strong>Studio Manager</strong> when collaborating as a member across multiple lab or agency repositories.
              </p>
              <p>
                <strong>Never paste passwords or PATs here:</strong> GitHub issue submission uses standard authenticated browser links, and enterprise backend secrets belong strictly in gitignored <code>.secrets/</code>.
              </p>
            </InfoDrawer>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl bg-subtle/60 border border-bordercol space-y-2">
              <label className="block font-bold text-ink">Pluggable Storage Adapter</label>
              <select
                value={storageAdapterMode}
                onChange={(e) =>
                  void setStorageAdapterMode(e.target.value as 'static_local' | 'postgres_api')
                }
                className="w-full px-3 py-2 rounded-xl border border-bordercol bg-surface font-mono font-bold"
              >
                <option value="static_local">IndexedDB + Portable JSON Log (Static Mode)</option>
                <option value="postgres_api">Postgres RBAC API (Enterprise Pattern)</option>
              </select>
            </div>

            <div className="p-3.5 rounded-xl bg-subtle/60 border border-bordercol space-y-2">
              <label className="block font-bold text-ink">
                Personal Default GitHub Repo (<code>owner/repo</code>)
              </label>
              <input
                type="text"
                value={defaultGithubRepo}
                onChange={(e) => setDefaultGithubRepo(e.target.value)}
                placeholder="e.g., my-science-org/survey-tracking"
                className="w-full px-3 py-2 rounded-xl border border-bordercol bg-surface font-mono"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2.5 text-[11px] text-ink">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Saved strictly in your isolated user settings. Any database passwords or API keys must stay in gitignored <code>.secrets/</code> or <code>.env.local</code>.
            </span>
          </div>
        </div>
      )}

      {/* 8. WORKSPACE HYGIENE, UNIVERSAL IMPORT & RESET */}
      {activeSettingsSection === 'hygiene' && (
        <div className="mt-themed-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm text-ink">
                Universal JSON/YAML Importer & Workspace Hygiene
              </span>
              <InfoDrawer title="Round-Trip YAML/JSON & Clean Resets" compact>
                <p>
                  Paste any MixTape User Settings, Workspace Bundle, Workflow, Component, Schema, or Theme in JSON or YAML. All imports pass automatic secret scanning before loading.
                </p>
              </InfoDrawer>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-white font-bold"
              >
                <Compass className="w-3.5 h-3.5" /> Re-open Guided Tour
              </button>
              <button
                type="button"
                onClick={resetUserSettingsToDefaults}
                className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-bordercol bg-surface font-bold text-ink"
              >
                <RotateCcw className="w-3.5 h-3.5 text-secondary" /> Reset Personal Settings
              </button>
              <button
                type="button"
                onClick={clearLocalDraftCache}
                className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-400/50 bg-rose-500/10 font-bold text-rose-700 dark:text-rose-300"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear Draft Cache
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <textarea
              rows={5}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Paste MixTape JSON or YAML here (User Settings, Workflow, Component, Schema, Theme, or Workspace Bundle)..."
              className="w-full p-3 rounded-xl border border-bordercol bg-canvas font-mono text-[11px]"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted">
                {importFeedback || `Global config: read-only (${config.branding.appName} v${config.templateVersion})`}
              </span>
              <button
                type="button"
                onClick={() => {
                  const res = importUniversalJsonOrYaml(importText);
                  if (res.error) {
                    setImportFeedback(`Error: ${res.error}`);
                  } else {
                    setImportFeedback(`Imported: ${res.importedKind}`);
                    setImportText('');
                  }
                }}
                className="mt-spring-btn inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-tertiary text-white font-extrabold"
              >
                <Upload className="w-3.5 h-3.5" /> Import JSON / YAML
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
