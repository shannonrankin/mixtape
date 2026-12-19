import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Database,
  Edit3,
  ExternalLink,
  FileCode,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  X
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import { WorkflowCanvasView } from './WorkflowCanvasView';
import { InfoDrawer } from '../common/InfoDrawer';
import {
  DisciplineMascotBadge,
  LifecycleBadge,
  SharingCodeBadge,
  SineWaveProgressBar,
  TrustTierBadge
} from '../common/Badges';
import { serializeToYaml, triggerFileDownload } from '../../engine/exporters';
import { computeDeterministicSchemaDiff } from '../../engine/schemaDiff';
import { reviewWorkflowMix, safeHttpsUrl } from '../../review-engine';
import {
  runLocalManifestDryRun,
  safeReadOnlyGcpGet,
  setEphemeralCloudToken
} from '../../engine/cloudDryRun';
import { getExtensionAdapter } from '../../engine/extensions';
import type { SampleManifest } from '../../types/mixtape';

const ROTATING_TIPS = [
  'Tip: Build once, share everywhere — every MixTape workflow exports as portable JSON, editable .drawio.svg, Markdown + Mermaid, and a runnable Marimo (.py) notebook.',
  'Tip: Composable Mixes let you nest a verified QAQC + Classifier Sub-Mix directly inside any upstream detector pipeline.',
  'Tip: Schema mismatches show clear Red dashed diagnostics without ever blocking you from saving, wiring, or testing.',
  'Tip: Click any unwired input port right on the Canvas to bind a dataset URI inline (synced automatically with Schema Mapper).',
  'Tip: In Play Mode, mandatory human-in-the-loop ACCEPT gates ensure automated algorithms never overwrite official databases unchecked.'
];

export const CenterStudioPanel: React.FC = () => {
  const {
    config,
    profiles,
    activeProfileId,
    switchProfile,
    activeDiscipline,
    themesRegistry,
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
    setTourOpen,
    hasSavedSnapshot,
    loadLastWorkspaceSnapshot,
    sharedUrlNotice
  } = useMixStore();

  const [expandedTopic, setExpandedTopic] = useState<string | null>(null);
  const [tipIndex, setTipIndex] = useState(0);
  const [tipPaused, setTipPaused] = useState(false);
  const [specFormat, setSpecFormat] = useState<'json' | 'yaml'>('json');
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
    }, 9000);
    return () => window.clearInterval(id);
  }, [tipPaused]);

  const activeTab = studioTabs.find((t) => t.id === activeTabId) ?? studioTabs[0];
  const disciplineMeta =
    themesRegistry.disciplines.find((d) => d.id === activeDiscipline) ??
    themesRegistry.disciplines[0];
  const activeSchema = schemas.find(
    (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
  );
  const featuredDemo =
    workflows.find((w) => w.id === config.defaults.featuredWorkflowId) ?? workflows[0];

  const badgeColors: Record<string, string> = {
    Home: 'bg-primary/15 text-primary',
    Lib: 'bg-sky-100 text-sky-900',
    Mix: 'bg-amber-100 text-amber-900',
    Map: 'bg-teal-100 text-teal-900',
    Audit: 'bg-emerald-100 text-emerald-900',
    Ext: 'bg-purple-100 text-purple-900'
  };

  return (
    <main
      data-tour="center-studio"
      className="flex-1 flex flex-col h-[calc(100vh-57px)] overflow-hidden bg-canvas"
    >
      {/* Multi-Tab Bar */}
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
                <span className="truncate max-w-[140px]">{tab.title}</span>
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

        {/* Quick Tab Openers */}
        <div className="hidden md:flex items-center gap-1 pb-1.5">
          <button
            type="button"
            onClick={() =>
              openTab({ id: 'tab-canvas', kind: 'canvas', title: 'Workflow Canvas', badge: 'Mix' })
            }
            className="px-2 py-1 rounded-lg text-[11px] font-semibold text-muted hover:text-ink hover:bg-subtle"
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
            className="px-2 py-1 rounded-lg text-[11px] font-semibold text-muted hover:text-ink hover:bg-subtle"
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
            className="px-2 py-1 rounded-lg text-[11px] font-semibold text-muted hover:text-ink hover:bg-subtle"
          >
            Dry-Run
          </button>
        </div>
      </div>

      {sharedUrlNotice && (
        <div className="px-4 py-1.5 bg-sky-50 border-b border-sky-200 text-xs text-sky-900 font-medium">
          {sharedUrlNotice}
        </div>
      )}

      {/* Active Tab View */}
      <div className="flex-1 overflow-y-auto">
        {activeTab.kind === 'home' && (
          <div className="max-w-4xl mx-auto p-6 space-y-6">
            {/* Editorial Welcome Hero Card */}
            <div className="mt-themed-card mt-card-grain relative overflow-hidden p-6 sm:p-8 space-y-5">
              {/* Decorative Ambient Geometric Waveform Watermark */}
              <svg
                viewBox="0 0 260 120"
                className="pointer-events-none absolute -right-6 -top-4 w-64 h-32 text-primary/10"
                fill="none"
              >
                <circle cx="190" cy="60" r="52" stroke="currentColor" strokeWidth="2" />
                <circle cx="190" cy="60" r="34" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" />
                <path
                  d="M10 60 Q 40 20, 70 60 T 130 60 T 190 60 T 250 60"
                  stroke="currentColor"
                  strokeWidth="2.5"
                />
              </svg>

              <div className="relative flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-4 max-w-2xl">
                  <DisciplineMascotBadge discipline={activeDiscipline} size="lg" />
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-primary/15 text-primary text-[11px] font-extrabold uppercase tracking-wider border border-primary/25">
                        {disciplineMeta.label}
                      </span>
                      <span className="text-[11px] font-mono text-muted">
                        Schema: {activeSchemaRef}@{activeSchemaVersion}
                      </span>
                      <InfoDrawer title="Operational Context & Domain Resources" compact>
                        <ul className="list-disc pl-4 space-y-1">
                          {config.domainNotes.map((note, idx) => (
                            <li key={idx}>{note}</li>
                          ))}
                        </ul>
                        {config.domainResources.length > 0 && (
                          <div className="pt-2 space-y-1 border-t border-bordercol mt-2">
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
                    <h1 className="font-display text-xl sm:text-2xl font-extrabold text-ink leading-tight">
                      {config.branding.tagline}
                    </h1>
                    <p className="text-xs text-muted font-medium">{disciplineMeta.encouragement}</p>
                  </div>
                </div>
              </div>

              {/* Primary CTA Strip */}
              <div className="relative flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setTourOpen(true)}
                  className="mt-spring-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-xs font-extrabold shadow-md"
                >
                  <Compass className="w-4 h-4" />
                  Interactive Studio Tour
                </button>

                {featuredDemo && (
                  <button
                    type="button"
                    onClick={() => loadWorkflowIntoMix(featuredDemo)}
                    className="mt-spring-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-secondary text-slate-950 text-xs font-extrabold shadow-md"
                  >
                    <Sparkles className="w-4 h-4" />
                    Load Demo: {featuredDemo.name}
                  </button>
                )}

                {hasSavedSnapshot && (
                  <button
                    type="button"
                    onClick={() => loadLastWorkspaceSnapshot()}
                    className="mt-spring-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-bordercol bg-surface hover:border-primary text-xs font-bold shadow-sm"
                  >
                    Restore Saved Workspace
                  </button>
                )}
              </div>

              {/* 3-Pillar FAIR Architecture Strip */}
              <div className="relative grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-4 border-t border-bordercol/80 text-xs">
                <div className="p-3 rounded-xl bg-surface/80 border border-bordercol space-y-0.5">
                  <div className="font-mono text-[10px] font-extrabold text-primary">01 · COMPOSE</div>
                  <div className="font-bold text-ink">Wire Tracks & Sub-Mixes</div>
                  <p className="text-[11px] text-muted">
                    Combine modular steps and nested QAQC Sub-Mixes on an interactive graph.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-surface/80 border border-bordercol space-y-0.5">
                  <div className="font-mono text-[10px] font-extrabold text-tertiary">02 · VALIDATE</div>
                  <div className="font-bold text-ink">Pointblank & Dry-Run</div>
                  <p className="text-[11px] text-muted">
                    Verify port MIME contracts, database units, and archive guards before compute.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-surface/80 border border-bordercol space-y-0.5">
                  <div className="font-mono text-[10px] font-extrabold text-secondary">03 · HUMAN-GATED PLAY</div>
                  <div className="font-bold text-ink">Stamp Receipts & Share</div>
                  <p className="text-[11px] text-muted">
                    Enforce human ACCEPT gates, track POC friction, and export .drawio.svg or JSON.
                  </p>
                </div>
              </div>
            </div>

            {/* Interactive Domain "Albums" Switcher Grid */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                  Select a Domain Album ("Record Player vs. Albums")
                </h2>
                <span className="text-[11px] text-muted">100% declarative JSON packs</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {Object.values(profiles).map((pack) => {
                  const isActive = activeProfileId === pack.profileId;
                  return (
                    <button
                      key={pack.profileId}
                      type="button"
                      onClick={() => switchProfile(pack.profileId)}
                      className={`mt-themed-card mt-hover-lift p-4 text-left space-y-2 transition-all ${
                        isActive
                          ? 'ring-2 ring-primary border-primary bg-primary/5'
                          : 'hover:border-primary/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-subtle text-ink">
                          {pack.profileId}
                        </span>
                        {isActive && (
                          <span className="px-2 py-0.5 rounded-full bg-primary text-white text-[10px] font-bold">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="font-display font-extrabold text-sm text-ink leading-snug">
                        {pack.config.branding.domainTitle}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-muted pt-1 border-t border-bordercol/60 font-mono">
                        <span>{pack.catalog.length} tracks</span>
                        <span>{pack.workflows.length} mix(es)</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Collapsible Progressive-Disclosure Topics ("What do you want to do?") */}
            <div className="space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted px-1">
                What do you want to do today?
              </h2>
              {[
                {
                  id: 'topic-featured',
                  title: `1. Explore or Customize "${featuredDemo?.name || 'Featured Demo Workflow'}"`,
                  steps: [
                    `Load "${featuredDemo?.name || 'the featured Mix'}" into the interactive Studio Canvas.`,
                    'Inspect each step Handoff Kit, schema contract, isolated WASM Pointblank QAQC, and downstream model outputs.',
                    'Export as an editable .drawio.svg figure, Markdown + Mermaid report, or runnable Marimo (.py) notebook.'
                  ],
                  ctaLabel: `Open ${featuredDemo?.name || 'Featured Mix'} in Canvas`,
                  onCta: () => featuredDemo && loadWorkflowIntoMix(featuredDemo)
                },
                {
                  id: 'topic-add',
                  title: '2. Author a New Scientific Track (with Default Pointblank QAQC)',
                  steps: [
                    'Open the Add New Wizard — Pointblank data validation is enabled by default (with uncheck option).',
                    'Declare typed inputs/outputs against a versioned schema_ref + schema_version.',
                    'Download canonical JSON/YAML + Review Markdown summary for GitHub PR review.'
                  ],
                  ctaLabel: 'Launch Add New Track Wizard',
                  onCta: () => openAddComponentWizard(null)
                },
                {
                  id: 'topic-map',
                  title: '3. Bridge Dataset Variables & Run a Read-Only Dry-Run',
                  steps: [
                    'Map local filenames, column names, or cloud URIs to standardized schema paths.',
                    'Test external inputs against profile-scoped sample manifests (with Cloud Archive batch guards).'
                  ],
                  ctaLabel: 'Open Schema Mapper',
                  onCta: () =>
                    openTab({
                      id: 'tab-mapper',
                      kind: 'schema-mapper',
                      title: 'Schema Mapper',
                      badge: 'Map'
                    })
                }
              ].map((topic) => {
                const isOpen = expandedTopic === topic.id;
                return (
                  <div key={topic.id} className="mt-themed-card overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedTopic(isOpen ? null : topic.id)}
                      className="w-full px-4 py-3 flex items-center justify-between text-left text-xs font-bold text-ink hover:bg-subtle/50"
                    >
                      <span>{topic.title}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-muted transition-transform ${
                          isOpen ? 'rotate-180 text-primary' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 pt-1 border-t border-bordercol/60 space-y-3 text-xs text-muted">
                        <ol className="list-decimal pl-5 space-y-1">
                          {topic.steps.map((s, idx) => (
                            <li key={idx}>{s}</li>
                          ))}
                        </ol>
                        <button
                          type="button"
                          onClick={topic.onCta}
                          className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white font-bold"
                        >
                          <span>{topic.ctaLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Rotating Tips & Tricks Footer */}
            <div
              onMouseEnter={() => setTipPaused(true)}
              onMouseLeave={() => setTipPaused(false)}
              className="mt-themed-card p-3.5 bg-subtle/50 flex items-center justify-between gap-3 text-xs"
            >
              <p className="text-muted flex-1">{ROTATING_TIPS[tipIndex]}</p>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setTipIndex((i) => (i - 1 + ROTATING_TIPS.length) % ROTATING_TIPS.length)
                  }
                  className="p-1 rounded hover:bg-surface text-muted"
                  aria-label="Previous tip"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTipIndex((i) => (i + 1) % ROTATING_TIPS.length)}
                  className="p-1 rounded hover:bg-surface text-muted"
                  aria-label="Next tip"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab.kind === 'canvas' && <WorkflowCanvasView />}

        {activeTab.kind === 'component-detail' && (() => {
          const comp = catalog.find((c) => c.id === activeTab.componentId);
          if (!comp) {
            return <div className="p-6 text-sm text-muted">Component not found in active catalog.</div>;
          }
          const ext = extensions.find((e) => e.id === comp.extension_id);
          const rawFormatted =
            specFormat === 'json' ? JSON.stringify(comp, null, 2) : serializeToYaml(comp);

          return (
            <div className="max-w-4xl mx-auto p-6 space-y-5 text-xs">
              <div className="mt-themed-card mt-card-grain p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-bold uppercase text-[10px]">
                        {comp.category}
                      </span>
                      <LifecycleBadge lifecycle={comp.lifecycle} />
                      {ext && <TrustTierBadge tier={ext.trust_tier} />}
                      {comp.default_sharing_code && (
                        <SharingCodeBadge code={comp.default_sharing_code} />
                      )}
                    </div>
                    <h2 className="text-lg font-extrabold text-ink">{comp.long_name}</h2>
                    <p className="font-mono text-[11px] text-muted">
                      ID: {comp.id} · v{comp.version} · Schema: {comp.schema_ref}@{comp.schema_version}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openAddComponentWizard(comp)}
                      className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-bordercol bg-surface hover:border-primary font-bold"
                      title="Fork/edit as a new semantic version or ID"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-primary" />
                      Edit as New Version
                    </button>
                    <button
                      type="button"
                      onClick={() => addComponentToMix(comp.id)}
                      className="mt-spring-btn inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-secondary text-slate-950 font-bold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add to My Mix
                    </button>
                  </div>
                </div>

                <p className="text-sm text-ink leading-relaxed">{comp.description}</p>

                {/* Methodology README, Citations & External Links */}
                {(comp.metadata?.readme_markdown ||
                  (comp.citations && comp.citations.length > 0) ||
                  (comp.metadata?.links && comp.metadata.links.length > 0)) && (
                  <div className="p-3.5 rounded-xl bg-subtle/45 border border-bordercol space-y-2.5">
                    {comp.metadata?.readme_markdown && (
                      <div className="space-y-1">
                        <div className="font-bold text-ink flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-primary" />
                          <span>Methodology & Documentation</span>
                        </div>
                        <pre className="whitespace-pre-wrap font-sans text-xs text-muted leading-relaxed">
                          {comp.metadata.readme_markdown}
                        </pre>
                      </div>
                    )}

                    {((comp.citations && comp.citations.length > 0) ||
                      (comp.metadata?.links && comp.metadata.links.length > 0)) && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-bordercol/60">
                        <span className="font-bold text-muted text-[11px]">References:</span>
                        {(comp.citations ?? []).map((cit, i) => {
                          const safe = safeHttpsUrl(cit);
                          return safe ? (
                            <a
                              key={i}
                              href={safe}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface border border-bordercol text-primary font-semibold hover:underline"
                            >
                              <ExternalLink className="w-3 h-3" />
                              DOI / Citation {i + 1}
                            </a>
                          ) : (
                            <span key={i} className="px-2 py-0.5 rounded bg-surface border border-bordercol text-muted">
                              {cit}
                            </span>
                          );
                        })}
                        {(comp.metadata?.links ?? []).map((lnk, i) => {
                          const safe = safeHttpsUrl(lnk.url);
                          if (!safe) return null;
                          return (
                            <a
                              key={`lnk-${i}`}
                              href={safe}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface border border-bordercol text-primary font-semibold hover:underline"
                            >
                              <ExternalLink className="w-3 h-3" />
                              {lnk.label}
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* I/O Port Contracts */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  <div className="p-3 rounded-xl bg-subtle/60 border border-bordercol space-y-1.5">
                    <div className="font-bold text-ink">Inputs ({comp.inputs.length})</div>
                    {comp.inputs.map((inp) => (
                      <div key={inp.name} className="p-2 rounded bg-surface border border-bordercol">
                        <div className="font-mono font-bold text-primary">
                          in:{inp.name} {inp.required ? '*' : '(optional)'}
                        </div>
                        <div className="font-mono text-[10px] text-muted">
                          {inp.schema_path} · {inp.data_type}
                        </div>
                        <p className="text-[11px] text-muted mt-0.5">{inp.description}</p>
                      </div>
                    ))}
                  </div>
                  <div className="p-3 rounded-xl bg-subtle/60 border border-bordercol space-y-1.5">
                    <div className="font-bold text-ink">Outputs ({comp.outputs.length})</div>
                    {comp.outputs.map((out) => (
                      <div key={out.name} className="p-2 rounded bg-surface border border-bordercol">
                        <div className="font-mono font-bold text-tertiary">out:{out.name}</div>
                        <div className="font-mono text-[10px] text-muted">
                          {out.schema_path} · {out.data_type}
                        </div>
                        <p className="text-[11px] text-muted mt-0.5">{out.description}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Linked Extension Run Kit Preview */}
                {ext && (
                  <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/25 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-ink flex items-center gap-1.5">
                        <FileCode className="w-4 h-4 text-primary" />
                        <span>
                          Linked Extension: {ext.name} (<code>{ext.adapter_kind}</code> · v{ext.version})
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
                    <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto max-h-40">
                      {ext.config_template_content}
                    </pre>
                  </div>
                )}

                {/* Canonical JSON / YAML Toggle */}
                <div className="pt-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1 bg-subtle p-1 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setSpecFormat('json')}
                        className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                          specFormat === 'json' ? 'bg-primary text-white' : 'text-muted'
                        }`}
                      >
                        Canonical JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => setSpecFormat('yaml')}
                        className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                          specFormat === 'yaml' ? 'bg-primary text-white' : 'text-muted'
                        }`}
                      >
                        YAML View
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(rawFormatted)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy {specFormat.toUpperCase()}
                    </button>
                  </div>
                  <pre className="p-3 rounded-xl bg-slate-950 text-emerald-200 font-mono text-[11px] overflow-x-auto max-h-64">
                    {rawFormatted}
                  </pre>
                </div>
              </div>
            </div>
          );
        })()}

        {activeTab.kind === 'schema-mapper' && (
          <div className="max-w-4xl mx-auto p-6 space-y-4 text-xs">
            <div className="mt-themed-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Database className="w-5 h-5 text-tertiary" />
                  <div>
                    <h2 className="font-extrabold text-base text-ink">
                      Versioned Schema Registry & Dataset Field Mapper
                    </h2>
                    <p className="text-muted">
                      MIME equivalence (<code>compatible_types</code>) and dry-run file extensions live 100% in Schema JSON.
                    </p>
                  </div>
                  <InfoDrawer title="Bridging Ports via Schema Mapper" compact>
                    <p>
                      Mapping two different schema paths to the same <code>dataset_variable</code> bridges them on the Canvas automatically while recording provenance.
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
                    <option key={`${s.schema_ref}@${s.schema_version}`} value={`${s.schema_ref}@${s.schema_version}`}>
                      {s.name} ({s.schema_ref}@{s.schema_version})
                    </option>
                  ))}
                </select>
              </div>

              {/* Save / Load Named Schema Mapping Presets */}
              <div className="p-3 rounded-xl bg-subtle/70 border border-bordercol flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                  <input
                    type="text"
                    value={schemaMapPresetName}
                    onChange={(e) => setSchemaMapPresetName(e.target.value)}
                    placeholder="Preset name (e.g., Summer Survey Alignment)..."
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
                    Save Map Preset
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

              {/* Deterministic Steward-Guided Schema Version Diff & Fork Viewer */}
              {activeSchema && (() => {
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
                        Steward-Guided Schema Version Diff & Immutable Mix Fork Viewer (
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
                        {changedItems.length} contract delta(s)
                      </span>
                    </summary>

                    <div className="pt-2 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] text-muted max-w-xl">
                          <strong>Zero Fuzzy Guessing & DML/DDL Separation:</strong> Matches strictly by exact <code>schema_path</code> or steward-authored <code>renamed_from</code> rules, archives your historical Mix, and updates the declarative Mix JSON contract only (never live database DDL).
                        </p>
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
                              Compare Target: {ct.schema_ref}@{ct.schema_version}
                            </option>
                          ))}
                        </select>
                      </div>

                      {changedItems.length === 0 ? (
                        <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold">
                          All schema paths, MIME types, and units are 100% identical.
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-52 overflow-y-auto">
                          {changedItems.map((item) => {
                            const pillStyle =
                              item.kind === 'added'
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                : item.kind === 'renamed_steward'
                                  ? 'bg-sky-100 text-sky-900 border-sky-300'
                                  : item.kind === 'modified_contract'
                                    ? 'bg-amber-100 text-amber-950 border-amber-300'
                                    : 'bg-rose-100 text-rose-900 border-rose-300';
                            return (
                              <div
                                key={`${item.kind}-${item.path}`}
                                className="p-2.5 rounded-lg bg-surface border border-bordercol space-y-1"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-mono font-bold text-ink">{item.path}</span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${pillStyle}`}
                                  >
                                    {item.kind.replace('_', ' ')}
                                  </span>
                                </div>
                                {item.contractChanges.map((chg, ci) => (
                                  <div key={ci} className="text-[11px] text-muted">
                                    • {chg}
                                  </div>
                                ))}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {diffReport.requiresStewardConfirmation && (
                        <label className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={stewardInvariantsConfirmed}
                            onChange={(e) => setStewardInvariantsConfirmed(e.target.checked)}
                            className="mt-0.5 accent-primary"
                          />
                          <span className="text-[11px] font-semibold">
                            I have reviewed all indexing (<code>0-based</code> vs. <code>1-based</code>), UTC timestamp, unit, and path-rename invariants above before creating a forked Mix version.
                          </span>
                        </label>
                      )}

                      {forkSuccessBanner && (
                        <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold">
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
                            `Archived prior Mix in Library & created new forked Mix targeting ${resolvedTarget.schema_ref}@${resolvedTarget.schema_version}!`
                          );
                        }}
                        className="mt-spring-btn px-3.5 py-1.5 rounded-xl bg-primary text-white font-bold disabled:opacity-40"
                      >
                        Fork Mix to {resolvedTarget.schema_ref}@{resolvedTarget.schema_version} (Preserves Original)
                      </button>
                    </div>
                  </details>
                );
              })()}

              {activeSchema && (
                <div className="space-y-2.5 pt-2">
                  {activeSchema.fields.map((field) => {
                    const existing = myMix.schema_mappings.find((m) => m.schema_path === field.path);
                    return (
                      <div
                        key={field.path}
                        className="p-3 rounded-xl bg-subtle/50 border border-bordercol grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                      >
                        <div className="md:col-span-6 space-y-0.5">
                          <div className="font-mono font-bold text-ink">{field.path}</div>
                          <div className="text-[11px] text-muted">{field.description}</div>
                          <div className="text-[10px] font-mono text-primary">
                            MIME: {field.data_type} | Compatible: {(field.compatible_types ?? []).join(', ')} | Exts:{' '}
                            {(field.expected_file_extensions ?? []).join(', ')}
                          </div>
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
                            placeholder="Bind local path, gs:// URI, or SQL table.column..."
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

        {activeTab.kind === 'audit-dryrun' && (() => {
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
              {/* FAIR & QAQC Scorecard */}
              <div className="mt-themed-card p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-extrabold text-base text-ink flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-tertiary" />
                      FAIR Workflow Audit & Branch QAQC Check
                    </h2>
                    <p className="text-muted">
                      Evaluates port compatibility, branch QAQC coverage, official DB units/definitions, and zero-secret hygiene.
                    </p>
                  </div>
                </div>

                <SineWaveProgressBar percent={audit.score} label="Preliminary FAIR & QAQC Health Score" />

                {audit.issues.length === 0 ? (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    All branches, port types, and standardized outputs pass preliminary checks!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {audit.issues.map((iss) => (
                      <div
                        key={iss.id}
                        className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 flex items-center justify-between gap-3"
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
              </div>

              {/* Profile-Scoped Dry-Run */}
              <div className="mt-themed-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-sm text-ink flex items-center gap-1.5">
                      <Play className="w-4 h-4 text-primary" />
                      Read-Only Dataset Manifest Dry-Run
                    </h3>
                    <p className="text-muted">
                      Tests external workflow inputs against profile-scoped manifests using schema-declared file extensions.
                    </p>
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

                {/* Custom Local .json / .csv Manifest Uploader + Ephemeral Read-Only Cloud Check */}
                <div className="p-3 rounded-xl bg-subtle/60 border border-bordercol grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="font-bold text-ink text-[11px]">
                      Inspect Local Manifest File (<code>.json</code> or <code>.csv</code> headers — Zero Upload)
                    </div>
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
                            // ignore invalid JSON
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
                  </div>

                  {config.features?.enableCloudDryRun && (
                    <div className="space-y-1.5">
                      <div className="font-bold text-ink text-[11px]">
                        Ephemeral Read-Only GCS Prefix Check (Runtime Memory Only)
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="password"
                          value={ephemeralTokenInput}
                          onChange={(e) => {
                            setEphemeralTokenInput(e.target.value);
                            setEphemeralCloudToken(e.target.value.trim() || null);
                          }}
                          placeholder="Ephemeral OAuth read-only token..."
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
                              setCloudProbeStatus('Checking metadata (GET maxResults=6)...');
                              const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(
                                cloudBucketName.trim()
                              )}/o?maxResults=6`;
                              const res = (await safeReadOnlyGcpGet(url)) as {
                                items?: { name: string; contentType?: string; size?: string; storageClass?: string }[];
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
                              setCloudProbeStatus(`Listed ${items.length} object header(s) via GET.`);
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
                              setCloudProbeStatus('Purged ephemeral token from memory.');
                            }}
                            className="text-rose-700 underline font-semibold"
                          >
                            Purge Token
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {dryRun && (
                  <div className="space-y-3">
                    {dryRun.archiveBatchWarnings.map((warn, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-xl bg-amber-100 border border-amber-400 text-amber-950 font-semibold flex items-start gap-2"
                      >
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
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
                                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                                : chk.required
                                  ? 'bg-rose-50 border-rose-200 text-rose-950'
                                  : 'bg-subtle border-bordercol text-muted'
                            }`}
                          >
                            <div>
                              <div className="font-bold">
                                {chk.stepTitle} · <code>in:{chk.portName}</code>{' '}
                                {chk.required ? '(Required)' : '(Optional)'}
                              </div>
                              <div className="text-[11px]">{chk.diagnostic}</div>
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

        {activeTab.kind === 'catalog-grid' && (
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {catalog.map((comp) => (
              <div key={comp.id} className="mt-themed-card p-4 space-y-2 text-xs">
                <div className="font-bold text-sm">{comp.long_name}</div>
                <p className="text-muted">{comp.description}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
};
