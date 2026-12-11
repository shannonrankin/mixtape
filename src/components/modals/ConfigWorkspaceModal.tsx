import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileUp,
  FolderSync,
  Lock,
  RotateCcw,
  Save,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { isTemplateSandboxLocked, PROFILE_PACKS } from '../../domain/loader';
import { triggerBrowserDownload } from '../../engine/exporters';
import { ReviewRuleset } from '../../review-engine';
import { useMixStore, WorkspaceSnapshot } from '../../store/useMixStore';
import {
  CatalogComponent,
  MixtapeConfig,
  SavedSchemaMap,
  SchemaDefinition,
  WorkflowDefinition,
} from '../../types/mixtape';
import { InfoDrawerTrigger } from '../common/InfoToggle';

export const ConfigWorkspaceModal: React.FC = () => {
  const {
    configModalOpen,
    setConfigModalOpen,
    activeProfileId,
    selectProfile,
    config,
    swapDomainConfig,
    exportCurrentDomainConfig,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    upsertSchemaDefinition,
    myMix,
    updateSchemaMapping,
    catalog,
    importCatalogPack,
    communityWorkflows,
    importWorkflowsPack,
    ruleset,
    updateRuleset,
    hasLocalWorkspaceSnapshot,
    saveWorkspaceToBrowser,
    restoreWorkspaceFromBrowser,
    buildWorkspaceBundleObject,
    importWorkspaceBundleObject,
  } = useMixStore();

  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [customTitle, setCustomTitle] = useState(config.branding.domainTitle);
  const [customOwner, setCustomOwner] = useState(config.repository.owner);
  const [customRepo, setCustomRepo] = useState(config.repository.repo);

  const universalFileRef = useRef<HTMLInputElement>(null);

  const activeSchema = useMemo(
    () =>
      schemas.find(
        (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
      ) ?? schemas[0],
    [schemas, activeSchemaRef, activeSchemaVersion]
  );

  if (!configModalOpen) return null;

  const sandboxLocked = isTemplateSandboxLocked(config);

  const notify = (msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 4000);
  };

  /**
   * Smart universal importer that detects Workspace Bundle, mixtape.config.json,
   * Schema JSON, Schema Map JSON, Review Ruleset JSON, Catalog Pack, or Workflows Pack!
   */
  const handleUniversalImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));

        if (parsed.bundleType === 'mixtape-workspace-bundle') {
          importWorkspaceBundleObject(parsed as WorkspaceSnapshot);
          notify('Restored complete Workspace & Domain Configuration bundle.');
          return;
        }
        if (parsed.branding && Array.isArray(parsed.categories)) {
          swapDomainConfig(parsed as MixtapeConfig);
          notify(`Loaded domain config: ${(parsed as MixtapeConfig).branding.domainTitle}`);
          return;
        }
        if (parsed.ruleset_id && Array.isArray(parsed.component_rules)) {
          updateRuleset(parsed as ReviewRuleset);
          notify(`Loaded review ruleset: ${(parsed as ReviewRuleset).name}`);
          return;
        }
        if (parsed.schema_ref && parsed.schema_version && Array.isArray(parsed.fields)) {
          upsertSchemaDefinition(parsed as SchemaDefinition);
          notify(`Imported schema ${parsed.schema_ref}@v${parsed.schema_version}`);
          return;
        }
        if (Array.isArray(parsed.mappings)) {
          const smap = parsed as SavedSchemaMap;
          for (const m of smap.mappings) {
            updateSchemaMapping(m.schema_path, m.dataset_variable, m.notes);
          }
          notify(`Applied ${smap.mappings.length} schema field mappings.`);
          return;
        }
        if (Array.isArray(parsed.catalog_items)) {
          importCatalogPack(parsed.catalog_items as CatalogComponent[]);
          notify(`Imported ${parsed.catalog_items.length} catalog components.`);
          return;
        }
        if (Array.isArray(parsed.workflows)) {
          importWorkflowsPack(parsed.workflows as WorkflowDefinition[]);
          notify(`Imported ${parsed.workflows.length} workflows.`);
          return;
        }
        if (parsed.id && parsed.short_name && Array.isArray(parsed.inputs)) {
          importCatalogPack([parsed as CatalogComponent]);
          notify(`Imported component "${parsed.short_name}".`);
          return;
        }
        if (parsed.id && Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
          importWorkflowsPack([parsed as WorkflowDefinition]);
          notify(`Imported workflow "${parsed.name}".`);
          return;
        }

        notify('Unrecognized JSON document format.');
      } catch {
        notify('Could not parse JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[88vh] text-xs">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-catalog-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Domain Profiles, Workspace &amp; Config Documents
            </h2>
            <InfoDrawerTrigger label="How profiles & workspaces work">
              <p>
                <strong>Profiles</strong> switch the domain branding, categories, schemas, track library, and GitHub Issue routing.{' '}
                <strong>Workspaces</strong> save your active schema, field mappings, and custom workflows locally or as a single portable JSON file.
              </p>
            </InfoDrawerTrigger>
          </div>
          <button
            onClick={() => setConfigModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {statusBanner && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-emerald-700 dark:text-emerald-300 font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusBanner}</span>
            </div>
          )}

          {/* 1. Three Clean Built-In Profiles */}
          <section className="space-y-2.5">
            <div className="font-bold uppercase tracking-wider text-[11px] text-slate-500">
              1. Select Domain Profile
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(Object.keys(PROFILE_PACKS) as Array<keyof typeof PROFILE_PACKS>).map((pid) => {
                const pack = PROFILE_PACKS[pid];
                const isSelected = activeProfileId === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => {
                      selectProfile(pid);
                      setCustomTitle(pack.config.branding.domainTitle);
                      setCustomOwner(pack.config.repository.owner);
                      setCustomRepo(pack.config.repository.repo);
                      notify(`Switched to profile: ${pack.label}`);
                    }}
                    className={`text-left rounded-2xl border p-4 space-y-2 transition ${
                      isSelected
                        ? 'border-catalog-500 bg-catalog-500/10 ring-1 ring-catalog-500/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-slate-200/80 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300">
                        {pack.badge}
                      </span>
                      {isSelected && (
                        <span className="text-[10px] font-bold uppercase text-catalog-600 dark:text-catalog-400">
                          Active
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      {pack.label}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {pack.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Saved Workspace (Browser Snapshot + Portable File) */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
                <FolderSync className="w-4 h-4 text-mix-500" />
                <span>2. Saved Workspace (Schema + Mappings + Workflows)</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    saveWorkspaceToBrowser();
                    notify('Saved current workspace snapshot to browser storage.');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-mix-500 hover:bg-mix-600 text-slate-950 font-semibold px-3 py-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Workspace in Browser
                </button>
                <button
                  type="button"
                  disabled={!hasLocalWorkspaceSnapshot}
                  onClick={() => {
                    if (restoreWorkspaceFromBrowser()) {
                      notify('Loaded your last saved workspace!');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-medium disabled:opacity-40"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Load Last Workspace
                </button>
              </div>
            </div>
          </section>

          {/* 3. Export & Import ALL Related Config Documents */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold uppercase tracking-wider text-[11px] text-slate-500">
                3. Export or Import All Configuration Documents
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => universalFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-500 hover:bg-teal-600 text-slate-950 font-semibold px-3.5 py-1.5"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  Import Any Config / Workspace `.json`
                </button>
                <input
                  ref={universalFileRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleUniversalImport}
                  className="hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  triggerBrowserDownload(
                    `mixtape-workspace-${activeProfileId}.json`,
                    JSON.stringify(buildWorkspaceBundleObject(), null, 2),
                    'application/json'
                  )
                }
                className="flex items-center justify-between rounded-xl border border-catalog-500/40 bg-catalog-500/10 hover:bg-catalog-500/20 p-3 text-left font-semibold text-catalog-700 dark:text-catalog-300"
              >
                <span>All-in-One Workspace Bundle</span>
                <Download className="w-3.5 h-3.5 shrink-0" />
              </button>

              <button
                type="button"
                onClick={exportCurrentDomainConfig}
                className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 p-3 text-left font-medium"
              >
                <span>`mixtape.config.json`</span>
                <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() =>
                  triggerBrowserDownload(
                    `${activeSchema.schema_ref}-v${activeSchema.schema_version}.json`,
                    JSON.stringify(activeSchema, null, 2),
                    'application/json'
                  )
                }
                className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 p-3 text-left font-medium"
              >
                <span>Active Schema (`.json`)</span>
                <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() =>
                  triggerBrowserDownload(
                    `${activeSchema.schema_ref}-schema-map.json`,
                    JSON.stringify(
                      {
                        id: `${myMix.id}-map`,
                        name: `${myMix.name} Schema Map`,
                        schema_ref: activeSchemaRef,
                        schema_version: activeSchemaVersion,
                        created_at: new Date().toISOString(),
                        mappings: myMix.schema_mappings,
                      },
                      null,
                      2
                    ),
                    'application/json'
                  )
                }
                className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 p-3 text-left font-medium"
              >
                <span>Schema Field Map (`.json`)</span>
                <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() =>
                  triggerBrowserDownload(
                    'default-rules.json',
                    JSON.stringify(ruleset, null, 2),
                    'application/json'
                  )
                }
                className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 p-3 text-left font-medium"
              >
                <span>Review Ruleset (`.json`)</span>
                <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() =>
                  triggerBrowserDownload(
                    `catalog-pack-${activeProfileId}.json`,
                    JSON.stringify({ catalog_items: catalog, workflows: communityWorkflows }, null, 2),
                    'application/json'
                  )
                }
                className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 p-3 text-left font-medium"
              >
                <span>Catalog &amp; Workflows Pack</span>
                <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            </div>
          </section>

          {/* 4. Build / Unlock Your Own Forked Instance */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
                {sandboxLocked ? (
                  <Lock className="w-4 h-4 text-amber-500" />
                ) : (
                  <Unlock className="w-4 h-4 text-emerald-500" />
                )}
                <span>
                  4. Configure Your Own GitHub Repository ({sandboxLocked ? 'Template Preview Mode' : 'Live Repo Unlocked'})
                </span>
              </div>
              <InfoDrawerTrigger label="Why is GitHub submission locked by default?">
                <p>
                  The upstream MixTape template ships with <code>"templateSandboxMode": true</code> so anyone can play with the hosted demo without creating test GitHub Issues on the template repo. When you click <strong>Use this template</strong> on GitHub, set your own repository below (or edit <code>mixtape.config.json</code>) to unlock live submissions!
                </p>
              </InfoDrawerTrigger>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <input
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Domain Title (e.g. NOAA PAM)"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
              />
              <input
                value={customOwner}
                onChange={(e) => setCustomOwner(e.target.value)}
                placeholder="GitHub Owner / Org"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono"
              />
              <input
                value={customRepo}
                onChange={(e) => setCustomRepo(e.target.value)}
                placeholder="GitHub Repo Name"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  const owner = customOwner.trim() || 'YOUR_GITHUB_ORG_OR_USER';
                  const repo = customRepo.trim() || 'YOUR_REPO_NAME';
                  const unlocked = owner !== 'YOUR_GITHUB_ORG_OR_USER' && repo !== 'YOUR_REPO_NAME';
                  swapDomainConfig({
                    ...config,
                    templateSandboxMode: !unlocked,
                    branding: {
                      ...config.branding,
                      domainTitle: customTitle.trim() || config.branding.domainTitle,
                    },
                    repository: {
                      ...config.repository,
                      owner,
                      repo,
                      issuesUrl: `https://github.com/${owner}/${repo}/issues`,
                      discussionsUrl: `https://github.com/${owner}/${repo}/discussions`,
                    },
                  });
                  notify(
                    unlocked
                      ? `Applied repo ${owner}/${repo} — download mixtape.config.json above to commit to your fork!`
                      : 'Updated preview title.'
                  );
                }}
                className="rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold px-3 py-1.5"
              >
                Apply to Preview
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
