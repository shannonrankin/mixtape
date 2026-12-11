import React, { useMemo } from 'react';
import {
  AudioWaveform,
  CheckCircle2,
  Database,
  Download,
  Lock,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Sun,
} from 'lucide-react';
import { isTemplateSandboxLocked, PROFILE_PACKS } from '../../domain/loader';
import { auditWorkflow } from '../../review-engine';
import { useMixStore } from '../../store/useMixStore';

export const TopHeader: React.FC = () => {
  const {
    activeProfileId,
    config,
    darkMode,
    toggleDarkMode,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    setActiveSchema,
    openWelcomeHomeTab,
    openSchemaMapperTab,
    openReviewAuditTab,
    setExportModalOpen,
    setConfigModalOpen,
    myMix,
    catalog,
    isDirty,
  } = useMixStore();

  const activeSchema = useMemo(
    () =>
      schemas.find(
        (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
      ) ?? schemas[0],
    [schemas, activeSchemaRef, activeSchemaVersion]
  );

  const audit = useMemo(
    () => auditWorkflow(myMix, catalog, activeSchema),
    [myMix, catalog, activeSchema]
  );

  const sandboxLocked = isTemplateSandboxLocked(config);
  const profileLabel =
    activeProfileId === 'custom'
      ? config.branding.domainTitle
      : PROFILE_PACKS[activeProfileId].label;

  return (
    <header className="h-14 shrink-0 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-slate-950/95 backdrop-blur px-4 flex items-center justify-between gap-3 z-30">
      {/* Left: Brand Identity (Click to return to Studio Home) */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={openWelcomeHomeTab}
          title="Open Studio Home"
          className="flex items-center gap-2.5 text-left group min-w-0"
        >
          <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-catalog-500/25 via-sky-500/15 to-mix-500/25 border border-catalog-500/35 flex items-center justify-center text-catalog-500 shadow-sm shrink-0 group-hover:scale-105 transition">
            <AudioWaveform className="w-4 h-4" />
          </div>
          <span className="font-bold tracking-tight text-base text-slate-900 dark:text-slate-50">
            {config.branding.appName}
          </span>
        </button>

        <span className="hidden sm:inline-flex items-center rounded-md bg-catalog-500/10 border border-catalog-500/25 px-2 py-0.5 text-[11px] font-medium text-catalog-600 dark:text-catalog-400 truncate max-w-[240px]">
          {config.branding.domainTitle}
        </span>

        {sandboxLocked && (
          <button
            type="button"
            onClick={() => setConfigModalOpen(true)}
            title="Template Sandbox Mode: GitHub Issue submissions to the template repo are locked until configured in mixtape.config.json"
            className="hidden xl:inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition"
          >
            <Lock className="w-2.5 h-2.5" />
            Template Preview
          </button>
        )}

        {isDirty && (
          <span
            title="Unsaved changes in local Mix"
            className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-300 border border-amber-500/30"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
            Modified
          </span>
        )}
      </div>

      {/* Right: Schema Pill, Profiles & Workspace Manager, Review & Export */}
      <div className="flex items-center gap-2 shrink-0">
        {activeSchema && (
          <div className="hidden lg:flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 px-2.5 py-1 gap-1.5">
            <Database className="w-3.5 h-3.5 text-teal-500 shrink-0" />
            <select
              aria-label="Active Database Schema and Version"
              value={`${activeSchema.schema_ref}@${activeSchema.schema_version}`}
              onChange={(e) => {
                const [ref, ver] = e.target.value.split('@');
                setActiveSchema(ref, ver);
              }}
              className="bg-transparent text-xs font-mono font-medium text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              {schemas.map((s) => (
                <option
                  key={`${s.schema_ref}@${s.schema_version}`}
                  value={`${s.schema_ref}@${s.schema_version}`}
                  className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  {s.schema_ref}@v{s.schema_version}
                </option>
              ))}
            </select>
            <button
              onClick={openSchemaMapperTab}
              className="ml-1 text-[11px] font-medium text-teal-600 dark:text-teal-400 hover:underline"
            >
              Map
            </button>
          </div>
        )}

        {/* Profiles, Workspace & Config Manager */}
        <button
          onClick={() => setConfigModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 transition"
          title={`Switch domain profile (${profileLabel}) or import/export configs & workspaces`}
        >
          <Sparkles className="w-3.5 h-3.5 text-catalog-500" />
          <span className="hidden md:inline">Profiles &amp; Config</span>
        </button>

        {/* Review Mix Health Button */}
        <button
          onClick={openReviewAuditTab}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            myMix.nodes.length === 0
              ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              : audit.invalidEdges.length > 0
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300 hover:bg-rose-500/20'
                : audit.missingQaqcByBranch.length > 0
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
          }`}
          title="Audit My Mix & run read-only schema dry-run"
        >
          {myMix.nodes.length === 0 ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />
          ) : audit.invalidEdges.length > 0 ? (
            <ShieldAlert className="w-3.5 h-3.5" />
          ) : audit.missingQaqcByBranch.length > 0 ? (
            <RefreshCw className="w-3.5 h-3.5" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5" />
          )}
          <span>Review</span>
          {myMix.nodes.length > 0 && (
            <span className="font-mono font-semibold text-[11px] opacity-90">
              {audit.overallHealthScore}%
            </span>
          )}
        </button>

        {/* Export Bundle Button */}
        <button
          onClick={() => setExportModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-mix-500 hover:bg-mix-600 text-slate-950 font-semibold px-3 py-1.5 text-xs shadow-sm transition"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>

        {/* Dark / Light Mode Toggle */}
        <button
          onClick={toggleDarkMode}
          aria-label="Toggle dark or light theme"
          className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};
