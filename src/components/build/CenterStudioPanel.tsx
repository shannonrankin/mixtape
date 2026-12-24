import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Compass,
  Copy,
  Database,
  Download,
  Edit3,
  ExternalLink,
  FileCode,
  FolderOpen,
  Layers,
  Lightbulb,
  Maximize2,
  Play,
  Plus,
  PlusCircle,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  X
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import { WorkflowCanvasView } from './WorkflowCanvasView';
import { SettingsStudioView } from './SettingsStudioView';
import { InfoDrawer } from '../common/InfoDrawer';
import {
  CategoryIllustrationBadge,
  FairScoreBadge,
  LifecycleBadge,
  SharingCodeBadge,
  SineWaveProgressBar,
  StatusPill,
  TrustTierBadge
} from '../common/Badges';
import { serializeToYaml, triggerFileDownload } from '../../engine/exporters';
import { computeDeterministicSchemaDiff } from '../../engine/schemaDiff';
import { reviewComponentSpec, reviewWorkflowMix, safeHttpsUrl } from '../../review-engine';
import {
  runLocalManifestDryRun,
  safeReadOnlyGcpGet,
  setEphemeralCloudToken
} from '../../engine/cloudDryRun';
import { getExtensionAdapter } from '../../engine/extensions';
import type { ComponentStatus, SampleManifest } from '../../types/mixtape';

const ROTATING_TIPS = [
  'Click any ⓘ button for methodology, schema rules, or governance details.',
  'Nest a verified QAQC + Classifier Sub-Mix inside any larger pipeline.',
  'Schema mismatches show Red dashed wires without blocking design or export.',
  'Toggle "Mini-Map" on the Canvas toolbar for a bird’s-eye view of branches.',
  'Mark legacy tracks "Retired" to preserve past runs while guiding new work.'
];

export const CenterStudioPanel: React.FC = () => {
  const {
    config,
    profiles,
    activeProfileId,
    switchProfile,
    studioTabs,
    activeTabId,
    setActiveTab,
    closeTab,
    openTab,
    catalog,
    workflows,
    extensions,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    setActiveSchema,
    forkMixToSchemaVersion,
    savedSchemaMaps,
    saveNamedSchemaMap,
    applySavedSchemaMap,
    myMix,
    edgeValidations,
    sampleManifests,
    upsertSchemaMapping,
    addComponentToMix,
    loadWorkflowIntoMix,
    openAddComponentWizard,
    launchTour,
    openCenterFullScreenInNewPage,
    hasSavedSnapshot,
    loadLastWorkspaceSnapshot,
    sharedUrlNotice,
    selectedCategory,
    selectCatalogCategory,
    catalogSearch,
    setCatalogSearch,
    catalogStatusFilter,
    setCatalogStatusFilter,
    setAppMode
  } = useMixStore();

  const [tipIndex, setTipIndex] = useState(0);
  const [tipPaused, setTipPaused] = useState(false);
  const [showRawSpec, setShowRawSpec] = useState(false);
  const [specFormat, setSpecFormat] = useState<'json' | 'yaml'>('json');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [schemaCompatOnly, setSchemaCompatOnly] = useState(false);

  const [selectedManifestId, setSelectedManifestId] = useState<string>('');
  const [customUploadedManifest, setCustomUploadedManifest] = useState<SampleManifest | null>(null);
  const [schemaMapPresetName, setSchemaMapPresetName] = useState('');
  const [diffTargetKey, setDiffTargetKey] = useState('');
  const [stewardInvariantsConfirmed, setStewardInvariantsConfirmed] = useState(false);
  const [forkSuccessBanner, setForkSuccessBanner] = useState<string | null>(null);
  const [cloudBucketName, setCloudBucketName] = useState('');
  const [ephemeralTokenInput, setEphemeralTokenInput] = useState('');
  const [cloudProbeStatus, setCloudProbeStatus] = useState<string | null>(null);

  useEffect(() => {
    if (tipPaused) return undefined;
    const id = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % ROTATING_TIPS.length);
    }, 8500);
    return () => window.clearInterval(id);
  }, [tipPaused]);

  const activeTab = studioTabs.find((t) => t.id === activeTabId) ?? studioTabs[0];
  const activeSchema = schemas.find(
    (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
  );
  const featuredDemo =
    workflows.find((w) => w.id === config.defaults.featuredWorkflowId) ?? workflows[0];

  const filteredCatalog = useMemo(() => {
    const activeCat = activeTab.categoryFilter ?? selectedCategory;
    const q = catalogSearch.trim().toLowerCase();
    return catalog.filter((comp) => {
      if (activeCat !== 'ALL' && comp.category !== activeCat) return false;
      if (catalogStatusFilter !== 'ALL' && comp.status !== catalogStatusFilter) return false;
      if (schemaCompatOnly && comp.schema_ref !== activeSchemaRef) return false;
      if (!q) return true;
      const hay = [
        comp.short_name,
        comp.long_name,
        comp.description,
        comp.category,
        comp.status,
        ...comp.keywords
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [
    catalog,
    activeTab.categoryFilter,
    selectedCategory,
    catalogSearch,
    catalogStatusFilter,
    schemaCompatOnly,
    activeSchemaRef
  ]);

  const badgeColors: Record<string, string> = {
    Home: 'bg-primary/15 text-primary',
    Lib: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    Mix: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
    Map: 'bg-teal-500/15 text-teal-800 dark:text-teal-300',
    Audit: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
    Ext: 'bg-purple-500/15 text-purple-800 dark:text-purple-300',
    Cfg: 'bg-primary/15 text-primary'
  };

  return (
    <main
      data-tour="center-studio"
      className="flex-1 flex flex-col h-full min-h-0 overflow-hidden bg-canvas"
    >
      {/* Clean Multi-Tab Studio Bar */}
      <div className="no-print px-3 pt-2 border-b border-bordercol bg-surface flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1">
          {studioTabs.map((tab) => {
            const isActive = tab.id === activeTab.id;
            return (
              <div
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-t-xl border-t border-x text-xs font-semibold cursor-pointer transition-all ${
                  isActive
                    ? 'bg-canvas border-bordercol text-ink shadow-sm'
                    : 'bg-subtle/50 border-transparent text-muted hover:text-ink'
                }`}
              >
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${badgeColors[tab.badge]}`}>
                  {tab.badge}
                </span>
                <span className="truncate max-w-[150px]">{tab.title}</span>
                {tab.id !== 'tab-home' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTab(tab.id);
                    }}
                    className="p-0.5 rounded hover:bg-subtle text-muted"
                    aria-label={`Close ${tab.title}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1 pb-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              openTab({ id: 'tab-canvas', kind: 'canvas', title: 'Workflow Canvas', badge: 'Mix' })
            }
            className="hidden md:inline-flex px-2.5 py-1 rounded-lg text-[11px] font-semibold text-muted hover:text-ink hover:bg-subtle"
          >
            Canvas
          </button>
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
            className="hidden md:inline-flex px-2.5 py-1 rounded-lg text-[11px] font-semibold text-muted hover:text-ink hover:bg-subtle"
          >
            Schema Mapper
          </button>
          <button
            type="button"
            onClick={() =>
              openTab({
                id: 'tab-audit',
                kind: 'audit-dryrun',
                title: 'Audit & Dry-Run',
                badge: 'Audit'
              })
            }
            className="hidden md:inline-flex px-2.5 py-1 rounded-lg text-[11px] font-semibold text-muted hover:text-ink hover:bg-subtle"
          >
            Dry-Run
          </button>
          <button
            type="button"
            onClick={() => openCenterFullScreenInNewPage('build')}
            title="Open Mix Center Panel full-screen in a new browser page"
            className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-bordercol bg-subtle/80 hover:border-primary text-[11px] font-bold text-ink"
          >
            <Maximize2 className="w-3 h-3 text-primary" />
            <span>Full Screen ↗</span>
          </button>
        </div>
      </div>

      {sharedUrlNotice && (
        <div className="px-4 py-1.5 bg-sky-500/15 border-b border-sky-400/40 text-xs text-ink font-medium">
          {sharedUrlNotice}
        </div>
      )}

      {/* Active Studio View */}
      <div className="flex-1 overflow-y-auto">
        {/* 1. SIMPLIFIED STUDIO HOME (beta-mixtape WelcomeHomeView + Tips & Tricks) */}
        {activeTab.kind === 'home' && (
          <div className="max-w-2xl mx-auto py-10 px-6 space-y-7">
            <div className="text-center space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-bordercol bg-surface text-xs text-muted shadow-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span className="font-semibold text-ink">{config.branding.domainTitle}</span>
                <InfoDrawer title="Active Profile & Domain Resources" compact>
                  <ul className="list-disc pl-4 space-y-1">
                    {config.domainNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                  {config.domainResources.length > 0 && (
                    <div className="pt-2 mt-2 border-t border-bordercol space-y-1">
                      {config.domainResources.map((r) => {
                        const safeHref = safeHttpsUrl(r.url);
                        if (!safeHref) return null;
                        return (
                          <a
                            key={safeHref}
                            href={safeHref}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1 text-primary font-semibold hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            {r.label}
                          </a>
                        );
                      })}
                    </div>
                  )}
                </InfoDrawer>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                {config.branding.appName}
              </h1>
              <p className="text-xs sm:text-sm text-muted max-w-lg mx-auto">
                Assemble modular tracks, validate schemas, and share reproducible workflows.
              </p>

              {/* Clean Quick-Action Row */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1.5">
                <button
                  type="button"
                  onClick={() => launchTour('build')}
                  className="mt-spring-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-white text-xs font-extrabold shadow-sm"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Quick Tour</span>
                </button>

                {featuredDemo && (
                  <button
                    type="button"
                    onClick={() => loadWorkflowIntoMix(featuredDemo)}
                    className="mt-spring-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-secondary text-slate-950 text-xs font-extrabold shadow-sm"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Sample Mix</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    openTab({ id: 'tab-canvas', kind: 'canvas', title: 'Workflow Canvas', badge: 'Mix' })
                  }
                  className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-bordercol bg-surface hover:border-primary text-xs font-bold text-ink"
                >
                  <Sliders className="w-3.5 h-3.5 text-primary" />
                  <span>Open Canvas</span>
                </button>

                {hasSavedSnapshot && (
                  <button
                    type="button"
                    onClick={() => loadLastWorkspaceSnapshot()}
                    className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-bordercol bg-surface hover:border-primary text-xs font-bold text-ink"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-primary" />
                    <span>Load Recent</span>
                  </button>
                )}
              </div>

              {/* Minimal 1-Click Domain Album Pills */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                {Object.values(profiles).map((p) => {
                  const active = p.profileId === activeProfileId;
                  return (
                    <button
                      key={p.profileId}
                      type="button"
                      onClick={() => switchProfile(p.profileId)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${
                        active
                          ? 'bg-primary/15 border-primary/45 text-primary'
                          : 'bg-surface border-bordercol text-muted hover:text-ink'
                      }`}
                    >
                      {p.profileId}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Symmetrical Low-Noise "What do you want to do?" Action Cards */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
                  What do you want to do?
                </h2>
                <InfoDrawer title="Mix · Build Studio Workflow" compact>
                  <p>
                    {config.branding.tagline} Browse modular tracks on the left, wire and inspect contracts in the center, and sequence your pipeline on the right.
                  </p>
                </InfoDrawer>
              </div>
              {[
                {
                  id: 'explore-proto',
                  icon: <Search className="w-3.5 h-3.5 text-tertiary" />,
                  title: 'Prototype in Explore Workbench',
                  detail:
                    'Experiment in a sandboxed Marimo notebook or Quarto document on row-capped datasets, run Red/Yellow/Green Code Check, and graduate into a reusable Catalog Track.',
                  actionLabel: 'Explore →',
                  onAction: () => setAppMode('explore')
                },
                {
                  id: 'browse',
                  icon: <Layers className="w-3.5 h-3.5 text-primary" />,
                  title: 'Browse Track Components',
                  detail:
                    'Filter vetted, pilot, draft, or retired tracks across all 7 pipeline stages and inspect their FAIR scores and input/output contracts.',
                  actionLabel: 'Catalog →',
                  onAction: () => selectCatalogCategory('ALL')
                },
                {
                  id: 'build',
                  icon: <Sliders className="w-3.5 h-3.5 text-secondary" />,
                  title: 'Wire a Workflow on Canvas',
                  detail:
                    'Connect linear, branching, or nested Sub-Mix steps visually with live green/red schema diagnostics and .drawio.svg export.',
                  actionLabel: featuredDemo ? 'Sample →' : 'Canvas →',
                  onAction: () =>
                    featuredDemo
                      ? loadWorkflowIntoMix(featuredDemo)
                      : openTab({
                          id: 'tab-canvas',
                          kind: 'canvas',
                          title: 'Workflow Canvas',
                          badge: 'Mix'
                        })
                },
                {
                  id: 'contribute',
                  icon: <PlusCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />,
                  title: 'Add a Track or QAQC Step',
                  detail:
                    'Author a new component with a default Pointblank QAQC step, lifecycle badge, and ready-to-submit GitHub Issue summary.',
                  actionLabel: 'Wizard →',
                  onAction: () => openAddComponentWizard(null)
                },
                {
                  id: 'map',
                  icon: <Database className="w-3.5 h-3.5 text-primary" />,
                  title: 'Map Schemas & Dry-Run',
                  detail:
                    'Align dataset columns to canonical schema paths, compare schema versions, and verify local or cloud manifests before compute.',
                  actionLabel: 'Mapper →',
                  onAction: () =>
                    openTab({
                      id: 'tab-mapper',
                      kind: 'schema-mapper',
                      title: 'Schema Mapper',
                      badge: 'Map'
                    })
                }
              ].map((topic) => (
                <div
                  key={topic.id}
                  className="mt-themed-card px-3.5 py-2.5 flex items-center justify-between gap-3 hover:border-primary/45 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="p-1.5 rounded-lg bg-subtle border border-bordercol/70 shrink-0">
                      {topic.icon}
                    </span>
                    <span className="text-xs font-bold text-ink truncate">{topic.title}</span>
                    <InfoDrawer title={topic.title} compact>
                      <p>{topic.detail}</p>
                    </InfoDrawer>
                  </div>
                  <button
                    type="button"
                    onClick={topic.onAction}
                    className="mt-spring-btn px-2.5 py-1 rounded-lg bg-subtle hover:bg-primary hover:text-white border border-bordercol hover:border-primary text-[11px] font-bold text-ink shrink-0"
                  >
                    {topic.actionLabel}
                  </button>
                </div>
              ))}
            </div>

            {/* Tips & Tricks Box (beta-mixtape pattern) */}
            <div
              onMouseEnter={() => setTipPaused(true)}
              onMouseLeave={() => setTipPaused(false)}
              className="mt-themed-card p-4 bg-subtle/45 flex items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="p-1.5 rounded-xl bg-secondary/20 text-secondary shrink-0 mt-0.5">
                  <Lightbulb className="w-4 h-4" />
                </span>
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                    Tips & Tricks ({tipIndex + 1}/{ROTATING_TIPS.length})
                  </div>
                  <p className="text-xs text-ink leading-relaxed">{ROTATING_TIPS[tipIndex]}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setTipIndex((i) => (i - 1 + ROTATING_TIPS.length) % ROTATING_TIPS.length)
                  }
                  className="p-1.5 rounded-lg hover:bg-surface text-muted hover:text-ink"
                  aria-label="Previous tip"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTipIndex((i) => (i + 1) % ROTATING_TIPS.length)}
                  className="p-1.5 rounded-lg hover:bg-surface text-muted hover:text-ink"
                  aria-label="Next tip"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2. CATALOG GRID VIEW (beta-mixtape CatalogGridView pattern) */}
        {activeTab.kind === 'catalog-grid' && (
          <div className="max-w-5xl mx-auto p-6 space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-bordercol">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-extrabold text-ink">
                  {(activeTab.categoryFilter ?? selectedCategory) === 'ALL'
                    ? 'All Track Components'
                    : activeTab.categoryFilter ?? selectedCategory}
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-subtle font-mono text-[11px] font-bold text-muted">
                  {filteredCatalog.length}
                </span>
                <InfoDrawer title="Track Library Filters & Retired Tags" compact>
                  <p>
                    Filter tracks by status tag (including <code>Retired</code> components preserved for historical reproducibility) or restrict to components matching your active schema.
                  </p>
                </InfoDrawer>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Filter tracks..."
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-bordercol bg-surface text-xs"
                  />
                </div>

                <select
                  value={catalogStatusFilter}
                  onChange={(e) => setCatalogStatusFilter(e.target.value as 'ALL' | ComponentStatus)}
                  className="px-2.5 py-1.5 rounded-xl border border-bordercol bg-surface font-semibold"
                >
                  <option value="ALL">All Tags & Statuses</option>
                  <option value="tested">Tested</option>
                  <option value="pilot">Pilot</option>
                  <option value="draft">Draft</option>
                  <option value="retired">Retired</option>
                </select>

                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-bordercol bg-surface font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={schemaCompatOnly}
                    onChange={(e) => setSchemaCompatOnly(e.target.checked)}
                    className="accent-primary"
                  />
                  <span>Active Schema Only</span>
                </label>
              </div>
            </div>

            {filteredCatalog.length === 0 ? (
              <div className="mt-themed-card border-dashed p-10 text-center space-y-2">
                <div className="font-bold text-sm text-ink">No matching tracks found</div>
                <p className="text-muted">
                  Clear search or status filters, or author a new component in the Wizard.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredCatalog.map((comp) => {
                  const fair = reviewComponentSpec(comp);
                  return (
                    <div
                      key={comp.id}
                      onClick={() =>
                        openTab({
                          id: `comp-${comp.id}`,
                          kind: 'component-detail',
                          title: comp.short_name,
                          badge: 'Lib',
                          componentId: comp.id
                        })
                      }
                      className="mt-themed-card mt-hover-lift p-4 flex flex-col justify-between gap-3 cursor-pointer"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CategoryIllustrationBadge category={comp.category} size="md" />
                            <div className="min-w-0">
                              <div className="text-[10px] font-extrabold uppercase tracking-wider text-primary truncate">
                                {comp.category}
                              </div>
                              <h3 className="font-display font-extrabold text-sm text-ink truncate">
                                {comp.long_name}
                              </h3>
                            </div>
                          </div>
                          <StatusPill status={comp.status} />
                        </div>

                        <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                          {comp.description}
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-bordercol/60 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-mono text-[10px] text-muted">
                          <span>{comp.inputs.length} in</span>
                          <span>•</span>
                          <span>{comp.outputs.length} out</span>
                          <FairScoreBadge score={fair.score} />
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            addComponentToMix(comp.id);
                          }}
                          className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-secondary text-slate-950 font-extrabold text-[11px]"
                        >
                          <Plus className="w-3 h-3" />
                          Add to Mix
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 3. COMPONENT DETAIL VIEW (beta-mixtape ComponentDetailView layout) */}
        {activeTab.kind === 'component-detail' &&
          (() => {
            const comp = catalog.find((c) => c.id === activeTab.componentId);
            if (!comp) {
              return <div className="p-6 text-sm text-muted">Component not found in active catalog.</div>;
            }
            const ext = extensions.find((e) => e.id === comp.extension_id);
            const fair = reviewComponentSpec(comp);
            const rawFormatted =
              specFormat === 'json' ? JSON.stringify(comp, null, 2) : serializeToYaml(comp);
            const linkedQaqcComps = comp.linked_qaqc
              .map((qid) => catalog.find((c) => c.id === qid))
              .filter(Boolean);

            return (
              <div className="max-w-4xl mx-auto p-6 space-y-6 text-xs">
                {/* Gradient Accent Header Banner (beta-mixtape style) */}
                <div className="mt-themed-card overflow-hidden">
                  <div className="h-1.5 bg-gradient-to-r from-primary via-tertiary to-secondary" />
                  <div className="p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <CategoryIllustrationBadge category={comp.category} size="lg" />
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                              {comp.category}
                            </span>
                            <StatusPill status={comp.status} />
                            <LifecycleBadge lifecycle={comp.lifecycle} />
                            <FairScoreBadge score={fair.score} />
                            {ext && <TrustTierBadge tier={ext.trust_tier} />}
                            {comp.default_sharing_code && (
                              <SharingCodeBadge code={comp.default_sharing_code} />
                            )}
                          </div>
                          <h1 className="font-display text-lg sm:text-xl font-extrabold text-ink">
                            {comp.long_name}
                          </h1>
                          <div className="text-[11px] font-mono text-muted">
                            {comp.id} • v{comp.version} • Schema: {comp.schema_ref}@{comp.schema_version}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => addComponentToMix(comp.id)}
                          className="mt-spring-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-secondary text-slate-950 font-extrabold shadow-sm"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add to My Mix</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openAddComponentWizard(comp)}
                          className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-bordercol bg-surface hover:border-primary font-bold text-ink"
                          title="Fork or edit as a new semantic version"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-primary" />
                          <span>New Version</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(JSON.stringify(comp, null, 2));
                            setCopiedId(comp.id);
                            window.setTimeout(() => setCopiedId(null), 1600);
                          }}
                          className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-bordercol bg-surface font-semibold text-ink"
                        >
                          {copiedId === comp.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-500" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" /> Copy JSON
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            triggerFileDownload(
                              `${comp.id}.json`,
                              JSON.stringify(comp, null, 2),
                              'application/json'
                            )
                          }
                          className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-bordercol bg-surface font-semibold text-ink"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>.json</span>
                        </button>
                      </div>
                    </div>

                    {comp.status === 'retired' && (
                      <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/50 text-ink font-semibold flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>
                          Retired Component: Preserved so historical Mixes remain 100% inspectable and reproducible.
                        </span>
                      </div>
                    )}

                    <p className="text-sm text-ink leading-relaxed">{comp.description}</p>

                    {comp.keywords.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {comp.keywords.map((kw) => (
                          <span
                            key={kw}
                            className="px-2 py-0.5 rounded-md bg-subtle text-muted text-[11px] font-medium"
                          >
                            #{kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* 2-Column Inputs & Outputs Contract Cards (beta-mixtape style) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="mt-themed-card p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink flex items-center gap-1.5">
                        <ArrowDownToLine className="w-4 h-4 text-primary" />
                        <span>Inputs ({comp.inputs.length})</span>
                      </h2>
                      <InfoDrawer title="Input Port Contracts" compact>
                        <p>
                          Declared <code>schema_path</code> and MIME <code>data_type</code> determine automatic wire compatibility on the Canvas.
                        </p>
                      </InfoDrawer>
                    </div>
                    {comp.inputs.map((inp) => (
                      <div
                        key={inp.name}
                        className="p-3 rounded-xl bg-subtle/50 border border-bordercol space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-ink">
                            {inp.name}
                            {inp.required && <span className="text-rose-500 ml-1">*</span>}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-primary/15 text-primary font-mono text-[10px] font-bold">
                            {inp.data_type}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-primary">{inp.schema_path}</div>
                        <p className="text-[11px] text-muted">{inp.description}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-themed-card p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink flex items-center gap-1.5">
                        <ArrowUpFromLine className="w-4 h-4 text-tertiary" />
                        <span>Outputs ({comp.outputs.length})</span>
                      </h2>
                      <InfoDrawer title="Output Port Contracts" compact>
                        <p>
                          Outputs wire into downstream components or save to Temporary Scratch / Official Database destinations.
                        </p>
                      </InfoDrawer>
                    </div>
                    {comp.outputs.map((out) => (
                      <div
                        key={out.name}
                        className="p-3 rounded-xl bg-subtle/50 border border-bordercol space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-ink">{out.name}</span>
                          <span className="px-1.5 py-0.5 rounded bg-tertiary/15 text-tertiary font-mono text-[10px] font-bold">
                            {out.data_type}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-tertiary">{out.schema_path}</div>
                        <p className="text-[11px] text-muted">{out.description}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2/3 Methodology & JSON Toggle + 1/3 Linked QAQC & Citations (beta-mixtape style) */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2 mt-themed-card p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink flex items-center gap-1.5">
                        <BookOpen className="w-4 h-4 text-primary" />
                        <span>Methodology & Reproducibility Notes</span>
                      </h2>
                      <button
                        type="button"
                        onClick={() => setShowRawSpec((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        <span>{showRawSpec ? 'Hide Raw Spec' : 'Inspect JSON / YAML'}</span>
                      </button>
                    </div>

                    <pre className="whitespace-pre-wrap font-sans text-xs text-ink leading-relaxed">
                      {comp.metadata?.readme_markdown || 'No methodology README provided.'}
                    </pre>

                    {ext && (
                      <div className="p-3 rounded-xl bg-primary/5 border border-primary/25 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <FileCode className="w-4 h-4 text-primary" />
                          <span className="font-bold text-ink">
                            Extension: {ext.name} (<code>{ext.adapter_kind}</code>)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const adapter = getExtensionAdapter(ext.adapter_kind);
                            const files = adapter.prepareHandoffArtifacts({
                              workflowId: myMix.id,
                              node: { node_id: 'preview', component_id: comp.id, position: { x: 0, y: 0 } },
                              component: comp,
                              extension: ext,
                              policy: config.extensionsPolicy,
                              allowlistDomains: config.allowlistDomains ?? [],
                              activeSharingCode: comp.default_sharing_code ?? 'PUBLIC',
                              analystName: 'Researcher',
                              outputUri: './scratch/out'
                            });
                            triggerFileDownload(files[0].filename, files[0].content);
                          }}
                          className="mt-spring-btn px-2.5 py-1 rounded-lg bg-primary text-white font-bold text-[11px]"
                        >
                          Download {ext.config_template_filename}
                        </button>
                      </div>
                    )}

                    {showRawSpec && (
                      <div className="pt-2 border-t border-bordercol space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="inline-flex rounded-lg bg-subtle p-0.5">
                            <button
                              type="button"
                              onClick={() => setSpecFormat('json')}
                              className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                                specFormat === 'json' ? 'bg-primary text-white' : 'text-muted'
                              }`}
                            >
                              JSON
                            </button>
                            <button
                              type="button"
                              onClick={() => setSpecFormat('yaml')}
                              className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                                specFormat === 'yaml' ? 'bg-primary text-white' : 'text-muted'
                              }`}
                            >
                              YAML
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => void navigator.clipboard?.writeText(rawFormatted)}
                            className="text-[11px] font-bold text-primary hover:underline"
                          >
                            Copy {specFormat.toUpperCase()}
                          </button>
                        </div>
                        <pre className="p-3 rounded-xl bg-slate-950 text-emerald-200 font-mono text-[11px] overflow-x-auto max-h-72">
                          {rawFormatted}
                        </pre>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div className="mt-themed-card p-4 space-y-2.5">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-tertiary" />
                        <span>Linked QAQC</span>
                      </h3>
                      {linkedQaqcComps.length === 0 ? (
                        <p className="text-[11px] text-muted">No linked QAQC track declared.</p>
                      ) : (
                        linkedQaqcComps.map((qc) => (
                          <button
                            key={qc!.id}
                            type="button"
                            onClick={() =>
                              openTab({
                                id: `comp-${qc!.id}`,
                                kind: 'component-detail',
                                title: qc!.short_name,
                                badge: 'Lib',
                                componentId: qc!.id
                              })
                            }
                            className="w-full text-left p-2.5 rounded-xl bg-tertiary/10 border border-tertiary/30 hover:border-tertiary transition-colors"
                          >
                            <div className="font-bold text-ink">{qc!.short_name}</div>
                            <div className="text-[10px] text-muted truncate">{qc!.long_name}</div>
                          </button>
                        ))
                      )}
                    </div>

                    <div className="mt-themed-card p-4 space-y-2.5">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink">
                        Citations & Links
                      </h3>
                      {comp.citations.length === 0 && (comp.metadata?.links ?? []).length === 0 ? (
                        <p className="text-[11px] text-muted">No external references listed.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {comp.citations.map((cit, i) => {
                            const safe = safeHttpsUrl(cit);
                            return safe ? (
                              <a
                                key={i}
                                href={safe}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-1.5 text-primary font-semibold hover:underline break-all"
                              >
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                <span>{cit}</span>
                              </a>
                            ) : (
                              <div key={i} className="text-[11px] text-muted">
                                {cit}
                              </div>
                            );
                          })}
                          {(comp.metadata?.links ?? []).map((lnk, i) => {
                            const safe = safeHttpsUrl(lnk.url);
                            if (!safe) return null;
                            return (
                              <a
                                key={`l-${i}`}
                                href={safe}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-1.5 text-primary font-semibold hover:underline"
                              >
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                <span>{lnk.label}</span>
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

        {/* 4. WORKFLOW CANVAS */}
        {activeTab.kind === 'canvas' && <WorkflowCanvasView />}

        {/* 5. STUDIO SETTINGS */}
        {activeTab.kind === 'settings' && <SettingsStudioView />}

        {/* 6. SCHEMA MAPPER & STEWARD VERSION DIFF */}
        {activeTab.kind === 'schema-mapper' && (
          <div className="max-w-4xl mx-auto p-6 space-y-4 text-xs">
            <div className="mt-themed-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Database className="w-5 h-5 text-tertiary" />
                  <h2 className="font-extrabold text-base text-ink">
                    Schema Registry & Dataset Field Mapper
                  </h2>
                  <InfoDrawer title="Declarative Schema Mapping & Bridging" compact>
                    <p>
                      MIME equivalence (<code>compatible_types</code>) and dry-run file extensions live strictly in Schema JSON. Mapping two different schema paths to the same <code>dataset_variable</code> bridges them automatically.
                    </p>
                  </InfoDrawer>
                </div>

                <select
                  value={`${activeSchemaRef}@${activeSchemaVersion}`}
                  onChange={(e) => {
                    const [ref, ver] = e.target.value.split('@');
                    setActiveSchema(ref, ver);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-bordercol bg-subtle font-mono font-bold text-xs"
                >
                  {schemas.map((s) => (
                    <option
                      key={`${s.schema_ref}@${s.schema_version}`}
                      value={`${s.schema_ref}@${s.schema_version}`}
                    >
                      {s.name} ({s.schema_ref}@{s.schema_version})
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-xl bg-subtle/70 border border-bordercol flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                  <input
                    type="text"
                    value={schemaMapPresetName}
                    onChange={(e) => setSchemaMapPresetName(e.target.value)}
                    placeholder="Save mapping preset name..."
                    className="flex-1 px-2.5 py-1 rounded-lg border border-bordercol bg-surface text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!schemaMapPresetName.trim()) return;
                      saveNamedSchemaMap(schemaMapPresetName);
                      setSchemaMapPresetName('');
                    }}
                    className="mt-spring-btn px-3 py-1 rounded-lg bg-primary text-white font-bold"
                  >
                    Save Preset
                  </button>
                </div>

                {savedSchemaMaps.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) applySavedSchemaMap(e.target.value);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-bordercol bg-surface font-semibold"
                  >
                    <option value="" disabled>
                      Load Saved Map ({savedSchemaMaps.length})...
                    </option>
                    {savedSchemaMaps.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.schema_ref}@{m.schema_version})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {activeSchema &&
                (() => {
                  const candidateTargets = schemas.filter(
                    (s) =>
                      !(
                        s.schema_ref === activeSchema.schema_ref &&
                        s.schema_version === activeSchema.schema_version
                      )
                  );
                  if (candidateTargets.length === 0) return null;
                  const sameFamilyTarget = candidateTargets.find(
                    (s) => s.schema_ref === activeSchema.schema_ref
                  );
                  const resolvedTarget =
                    candidateTargets.find(
                      (s) => `${s.schema_ref}@${s.schema_version}` === diffTargetKey
                    ) ??
                    sameFamilyTarget ??
                    candidateTargets[0];
                  const diffReport = computeDeterministicSchemaDiff(activeSchema, resolvedTarget);
                  const changedItems = diffReport.items.filter((it) => it.kind !== 'unchanged');

                  return (
                    <details className="p-3.5 rounded-xl bg-primary/5 border border-primary/25 space-y-3">
                      <summary className="font-extrabold text-ink cursor-pointer flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Steward Schema Version Diff & Fork (
                          <code>
                            {activeSchema.schema_ref}@{activeSchema.schema_version}
                          </code>{' '}
                          →{' '}
                          <code>
                            {resolvedTarget.schema_ref}@{resolvedTarget.schema_version}
                          </code>
                          )
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface border border-bordercol text-primary">
                          {changedItems.length} delta(s)
                        </span>
                      </summary>

                      <div className="pt-2 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <InfoDrawer title="Zero Fuzzy Guessing & DML/DDL Separation">
                            <p>
                              Matches strictly by exact <code>schema_path</code> or steward-authored <code>renamed_from</code> rules, archives your original Mix, and updates declarative JSON only.
                            </p>
                          </InfoDrawer>
                          <select
                            value={`${resolvedTarget.schema_ref}@${resolvedTarget.schema_version}`}
                            onChange={(e) => {
                              setDiffTargetKey(e.target.value);
                              setStewardInvariantsConfirmed(false);
                              setForkSuccessBanner(null);
                            }}
                            className="px-2.5 py-1 rounded-lg border border-bordercol bg-surface font-mono font-bold text-xs"
                          >
                            {candidateTargets.map((ct) => (
                              <option
                                key={`${ct.schema_ref}@${ct.schema_version}`}
                                value={`${ct.schema_ref}@${ct.schema_version}`}
                              >
                                Compare: {ct.schema_ref}@{ct.schema_version}
                              </option>
                            ))}
                          </select>
                        </div>

                        {changedItems.length > 0 && (
                          <div className="space-y-1.5 max-h-52 overflow-y-auto">
                            {changedItems.map((item) => (
                              <div
                                key={`${item.kind}-${item.path}`}
                                className="p-2.5 rounded-lg bg-surface border border-bordercol space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono font-bold text-ink">{item.path}</span>
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-subtle text-primary">
                                    {item.kind.replace('_', ' ')}
                                  </span>
                                </div>
                                {item.contractChanges.map((chg, ci) => (
                                  <div key={ci} className="text-[11px] text-muted">
                                    • {chg}
                                  </div>
                                ))}
                              </div>
                            ))}
                          </div>
                        )}

                        {diffReport.requiresStewardConfirmation && (
                          <label className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/15 border border-amber-400/50 text-ink cursor-pointer">
                            <input
                              type="checkbox"
                              checked={stewardInvariantsConfirmed}
                              onChange={(e) => setStewardInvariantsConfirmed(e.target.checked)}
                              className="mt-0.5 accent-primary"
                            />
                            <span className="text-[11px] font-semibold">
                              Confirm indexing, UTC timestamp, unit, and path-rename invariants before creating a forked Mix.
                            </span>
                          </label>
                        )}

                        {forkSuccessBanner && (
                          <div className="p-2 rounded-lg bg-emerald-500/15 border border-emerald-400/50 text-ink font-bold">
                            {forkSuccessBanner}
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={
                            diffReport.requiresStewardConfirmation && !stewardInvariantsConfirmed
                          }
                          onClick={() => {
                            forkMixToSchemaVersion(
                              resolvedTarget.schema_ref,
                              resolvedTarget.schema_version
                            );
                            setForkSuccessBanner(
                              `Archived original Mix & created forked Mix targeting ${resolvedTarget.schema_ref}@${resolvedTarget.schema_version}!`
                            );
                          }}
                          className="mt-spring-btn px-3.5 py-1.5 rounded-xl bg-primary text-white font-bold disabled:opacity-40"
                        >
                          Fork Mix to {resolvedTarget.schema_ref}@{resolvedTarget.schema_version}
                        </button>
                      </div>
                    </details>
                  );
                })()}

              {activeSchema && (
                <div className="space-y-2 pt-1">
                  {activeSchema.fields.map((field) => {
                    const existing = myMix.schema_mappings.find((m) => m.schema_path === field.path);
                    return (
                      <div
                        key={field.path}
                        className="p-3 rounded-xl bg-subtle/45 border border-bordercol grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
                      >
                        <div className="md:col-span-6 space-y-0.5">
                          <div className="font-mono font-bold text-ink flex items-center gap-1.5">
                            <span>{field.path}</span>
                            <InfoDrawer title={field.path} compact>
                              <p>{field.description}</p>
                              <p className="font-mono text-[11px]">
                                MIME: {field.data_type} | Compatible: {(field.compatible_types ?? []).join(', ')}
                              </p>
                            </InfoDrawer>
                          </div>
                          <div className="text-[10px] font-mono text-primary">{field.data_type}</div>
                        </div>
                        <div className="md:col-span-6">
                          <input
                            type="text"
                            value={existing?.dataset_variable ?? ''}
                            onChange={(e) =>
                              upsertSchemaMapping({
                                schema_path: field.path,
                                dataset_variable: e.target.value,
                                notes: 'Mapped in Studio Schema Mapper'
                              })
                            }
                            placeholder="Bind local path, URI, or table.column..."
                            className="w-full px-3 py-1.5 rounded-lg border border-bordercol bg-surface font-mono text-xs"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 7. AUDIT & DRY-RUN */}
        {activeTab.kind === 'audit-dryrun' &&
          (() => {
            const audit = reviewWorkflowMix(myMix, catalog, activeSchema, edgeValidations);
            const allAvailableManifests = customUploadedManifest
              ? [customUploadedManifest, ...sampleManifests]
              : sampleManifests;
            const activeManifest =
              allAvailableManifests.find((m) => m.id === selectedManifestId) ??
              allAvailableManifests[0];
            const dryRun = activeManifest
              ? runLocalManifestDryRun(myMix, catalog, activeSchema, activeManifest)
              : null;

            return (
              <div className="max-w-4xl mx-auto p-6 space-y-5 text-xs">
                <div className="mt-themed-card p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-tertiary" />
                      <h2 className="font-extrabold text-base text-ink">
                        FAIR Workflow Audit & QAQC Check
                      </h2>
                      <InfoDrawer title="Workflow Audit Criteria" compact>
                        <p>
                          Evaluates port schema compatibility, branch Pointblank QAQC coverage, official database units/definitions, and zero-secret hygiene.
                        </p>
                      </InfoDrawer>
                    </div>
                  </div>

                  <SineWaveProgressBar percent={audit.score} label="FAIR & QAQC Health Score" />

                  {audit.issues.length === 0 ? (
                    <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/50 text-ink font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      All branches, port types, and standardized outputs pass preliminary checks!
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {audit.issues.map((iss) => (
                        <div
                          key={iss.id}
                          className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/50 text-ink flex items-center justify-between gap-3"
                        >
                          <span>{iss.message}</span>
                          {iss.suggestedQaqcId && (
                            <button
                              type="button"
                              onClick={() => addComponentToMix(iss.suggestedQaqcId!)}
                              className="mt-spring-btn px-2.5 py-1 rounded-lg bg-tertiary text-white font-bold shrink-0"
                            >
                              + Insert QAQC
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {audit.complementarySuggestions.length > 0 && (
                    <div className="pt-2 border-t border-bordercol space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                          Complementary Catalog Tracks
                        </span>
                        <InfoDrawer title="Upstream & Downstream Suggestions" compact>
                          <p>
                            Suggests active Catalog tracks whose inputs or outputs match open schema ports on your current workflow.
                          </p>
                        </InfoDrawer>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {audit.complementarySuggestions.map((sug) => (
                          <div
                            key={`${sug.direction}-${sug.componentId}`}
                            className="p-2.5 rounded-xl bg-subtle/60 border border-bordercol flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-ink truncate">
                                <span className="text-[10px] font-mono uppercase text-primary mr-1">
                                  [{sug.direction}]
                                </span>
                                {sug.shortName}
                              </div>
                              <div className="text-[10px] text-muted truncate">{sug.reason}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => addComponentToMix(sug.componentId)}
                              className="mt-spring-btn px-2.5 py-1 rounded-lg bg-primary text-white font-bold text-[11px] shrink-0"
                            >
                              + Add
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-themed-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Play className="w-4 h-4 text-primary" />
                      <h3 className="font-extrabold text-sm text-ink">Dataset Manifest Dry-Run</h3>
                      <InfoDrawer title="Read-Only Manifest Dry-Run" compact>
                        <p>
                          Verifies external workflow inputs against sample or local manifest headers using schema-declared file extensions, with Coldline/Archive batch warnings.
                        </p>
                      </InfoDrawer>
                    </div>
                    <select
                      value={activeManifest?.id ?? ''}
                      onChange={(e) => setSelectedManifestId(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-bordercol bg-subtle font-semibold text-xs"
                    >
                      {allAvailableManifests.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <details className="p-3 rounded-xl bg-subtle/60 border border-bordercol">
                    <summary className="font-bold text-ink cursor-pointer">
                      + Test Local Manifest File (.json / .csv) or Read-Only Cloud Prefix
                    </summary>
                    <div className="pt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                      <input
                        type="file"
                        accept=".json,.csv,.tsv"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const text = await file.text();
                          if (file.name.toLowerCase().endsWith('.json')) {
                            try {
                              const parsed = JSON.parse(text) as Partial<SampleManifest>;
                              const built: SampleManifest = {
                                id: `uploaded-${Date.now().toString(36)}`,
                                name: `Uploaded: ${file.name}`,
                                description: 'Local user manifest evaluated in browser memory.',
                                schema_ref: parsed.schema_ref || activeSchemaRef,
                                schema_version: parsed.schema_version || activeSchemaVersion,
                                storageTier: parsed.storageTier || 'STANDARD',
                                batchObjectCount: parsed.batchObjectCount,
                                availablePaths: parsed.availablePaths ?? [],
                                availableFiles: parsed.availableFiles ?? [],
                                availableColumns: parsed.availableColumns ?? []
                              };
                              setCustomUploadedManifest(built);
                              setSelectedManifestId(built.id);
                            } catch {
                              // ignore
                            }
                          } else {
                            const firstLine = text.split(/\r?\n/)[0] || '';
                            const cols = firstLine
                              .split(/[,\t]/)
                              .map((c) => c.trim().replace(/^"|"$/g, ''))
                              .filter(Boolean);
                            const built: SampleManifest = {
                              id: `uploaded-csv-${Date.now().toString(36)}`,
                              name: `Uploaded CSV/TSV: ${file.name}`,
                              description: `Parsed ${cols.length} header column(s) locally.`,
                              schema_ref: activeSchemaRef,
                              schema_version: activeSchemaVersion,
                              storageTier: 'STANDARD',
                              availablePaths: cols,
                              availableFiles: [
                                { uri: file.name, mimeType: 'text/csv', sizeBytes: file.size }
                              ],
                              availableColumns: cols
                            };
                            setCustomUploadedManifest(built);
                            setSelectedManifestId(built.id);
                          }
                        }}
                        className="text-[11px] text-muted file:mr-2 file:px-2.5 file:py-1 file:rounded-lg file:border-0 file:bg-primary/15 file:text-primary file:font-bold"
                      />

                      {config.features?.enableCloudDryRun && (
                        <div className="space-y-1.5">
                          <div className="flex gap-1.5">
                            <input
                              type="password"
                              value={ephemeralTokenInput}
                              onChange={(e) => {
                                setEphemeralTokenInput(e.target.value);
                                setEphemeralCloudToken(e.target.value.trim() || null);
                              }}
                              placeholder="Ephemeral read-only token..."
                              className="flex-1 px-2 py-1 rounded border border-bordercol bg-surface text-[11px]"
                            />
                            <input
                              type="text"
                              value={cloudBucketName}
                              onChange={(e) => setCloudBucketName(e.target.value)}
                              placeholder="bucket-name"
                              className="w-28 px-2 py-1 rounded border border-bordercol bg-surface font-mono text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                if (!cloudBucketName.trim()) return;
                                try {
                                  setCloudProbeStatus('Checking metadata...');
                                  const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(
                                    cloudBucketName.trim()
                                  )}/o?maxResults=6`;
                                  const res = (await safeReadOnlyGcpGet(url)) as {
                                    items?: {
                                      name: string;
                                      contentType?: string;
                                      size?: string;
                                      storageClass?: string;
                                    }[];
                                  };
                                  const items = res.items ?? [];
                                  const hasArchive = items.some(
                                    (it) =>
                                      it.storageClass === 'ARCHIVE' || it.storageClass === 'COLDLINE'
                                  );
                                  const cloudManifest: SampleManifest = {
                                    id: `gcs-probe-${Date.now().toString(36)}`,
                                    name: `GCS Read-Only Probe: ${cloudBucketName.trim()}`,
                                    description: 'Read-only metadata listing (capped at 6 objects).',
                                    schema_ref: activeSchemaRef,
                                    schema_version: activeSchemaVersion,
                                    storageTier: hasArchive ? 'ARCHIVE' : 'STANDARD',
                                    availablePaths: [],
                                    availableFiles: items.map((it) => ({
                                      uri: it.name,
                                      mimeType: it.contentType || 'application/octet-stream',
                                      sizeBytes: Number(it.size || '0')
                                    })),
                                    availableColumns: []
                                  };
                                  setCustomUploadedManifest(cloudManifest);
                                  setSelectedManifestId(cloudManifest.id);
                                  setCloudProbeStatus(`Listed ${items.length} object(s).`);
                                } catch (err) {
                                  setCloudProbeStatus(
                                    err instanceof Error ? err.message : 'Cloud probe failed.'
                                  );
                                }
                              }}
                              className="px-2.5 py-1 rounded bg-primary text-white font-bold text-[11px]"
                            >
                              Probe
                            </button>
                          </div>
                          {cloudProbeStatus && (
                            <div className="flex items-center justify-between text-[10px] text-muted">
                              <span>{cloudProbeStatus}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEphemeralTokenInput('');
                                  setEphemeralCloudToken(null);
                                  setCloudProbeStatus('Purged ephemeral token.');
                                }}
                                className="text-rose-600 underline font-semibold"
                              >
                                Purge
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </details>

                  {dryRun && (
                    <div className="space-y-2.5">
                      {dryRun.archiveBatchWarnings.map((warn, i) => (
                        <div
                          key={i}
                          className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/50 text-ink font-semibold flex items-start gap-2"
                        >
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <span>{warn}</span>
                        </div>
                      ))}

                      {dryRun.checks.length === 0 ? (
                        <p className="text-muted italic">
                          Add at least one component to My Mix to evaluate external input contracts.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {dryRun.checks.map((chk) => (
                            <div
                              key={`${chk.nodeId}-${chk.portName}`}
                              className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                                chk.satisfied
                                  ? 'bg-emerald-500/10 border-emerald-400/40 text-ink'
                                  : chk.required
                                    ? 'bg-rose-500/10 border-rose-400/40 text-ink'
                                    : 'bg-subtle border-bordercol text-muted'
                              }`}
                            >
                              <div>
                                <div className="font-bold">
                                  {chk.stepTitle} · <code>in:{chk.portName}</code>
                                </div>
                                <div className="text-[11px] text-muted">{chk.diagnostic}</div>
                              </div>
                              <span className="font-mono font-bold">
                                {chk.satisfied ? 'READY' : chk.required ? 'MISSING' : 'OPTIONAL'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
      </div>
    </main>
  );
};
