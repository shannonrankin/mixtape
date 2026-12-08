import React, { useMemo, useRef, useState } from 'react';
import {
  AudioWaveform,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Sun,
} from 'lucide-react';
import { DEFAULT_DOMAIN_CONFIG, EDNA_EXAMPLE_CONFIG } from '../../domain/loader';
import { auditWorkflow } from '../../review-engine';
import { useMixStore } from '../../store/useMixStore';
import { MixtapeConfig } from '../../types/mixtape';

export const TopHeader: React.FC = () => {
  const {
    config,
    darkMode,
    toggleDarkMode,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    setActiveSchema,
    openSchemaMapperTab,
    openReviewAuditTab,
    setExportModalOpen,
    myMix,
    catalog,
    swapDomainConfig,
    resetDomainConfig,
    exportCurrentDomainConfig,
    isDirty,
  } = useMixStore();

  const [domainMenuOpen, setDomainMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const handleConfigUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as MixtapeConfig;
        if (parsed?.branding && Array.isArray(parsed?.categories)) {
          swapDomainConfig(parsed);
          setDomainMenuOpen(false);
        } else {
          alert('Invalid mixtape.config.json structure: expected branding and categories array.');
        }
      } catch {
        alert('Could not parse JSON configuration file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const isNoaaDefault = config.branding.domainTitle === DEFAULT_DOMAIN_CONFIG.branding.domainTitle;

  return (
    <header className="h-14 shrink-0 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-slate-950/95 backdrop-blur px-4 flex items-center justify-between gap-3 z-30">
      {/* Left: Brand Identity */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-catalog-500/25 via-sky-500/15 to-mix-500/25 border border-catalog-500/35 flex items-center justify-center text-catalog-500 shadow-sm shrink-0">
          <AudioWaveform className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-bold tracking-tight text-base text-slate-900 dark:text-slate-50">
              {config.branding.appName}
            </span>
            <span className="hidden sm:inline-flex items-center rounded-md bg-catalog-500/10 border border-catalog-500/25 px-2 py-0.5 text-[11px] font-medium text-catalog-600 dark:text-catalog-400 truncate max-w-[260px]">
              {config.branding.domainTitle}
            </span>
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
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden md:block">
            {config.branding.tagline}
          </p>
        </div>
      </div>

      {/* Right: Schema Pill, Domain Config Switcher, Audit & Export Controls */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Active Schema Selector */}
        <div className="hidden lg:flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 px-2.5 py-1 gap-1.5">
          <Database className="w-3.5 h-3.5 text-teal-500 shrink-0" />
          <span className="text-[11px] text-slate-500 dark:text-slate-400">Schema:</span>
          <select
            aria-label="Active Database Schema and Version"
            value={`${activeSchemaRef}@${activeSchemaVersion}`}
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
                {s.schema_ref} @ v{s.schema_version}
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

        {/* Template Config Switcher (Demonstrates Engine vs Domain Separation) */}
        <div className="relative">
          <button
            onClick={() => setDomainMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 transition"
            title="Inspect or swap mixtape.config.json domain configuration"
          >
            <Sparkles className="w-3.5 h-3.5 text-catalog-500" />
            <span className="hidden xl:inline">Template Config</span>
          </button>

          {domainMenuOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-studio p-3 z-50 text-xs">
              <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                Domain Configuration (`mixtape.config.json`)
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2.5">
                MixTape separates engine code from domain branding, categories, schemas, and feature flags. Test swapping configs live:
              </p>
              <div className="space-y-1.5">
                <button
                  onClick={() => {
                    resetDomainConfig();
                    setDomainMenuOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg border transition flex items-center justify-between ${
                    isNoaaDefault
                      ? 'border-sky-500/50 bg-sky-500/10 text-sky-700 dark:text-sky-300 font-medium'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>NOAA Fisheries PAM (Reference)</span>
                  {isNoaaDefault && <span className="text-[10px] uppercase">Active</span>}
                </button>
                <button
                  onClick={() => {
                    swapDomainConfig(EDNA_EXAMPLE_CONFIG);
                    setDomainMenuOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg border transition flex items-center justify-between ${
                    !isNoaaDefault
                      ? 'border-violet-500/50 bg-violet-500/10 text-violet-700 dark:text-violet-300 font-medium'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>Marine eDNA Commons (Non-NOAA Demo)</span>
                  {!isNoaaDefault && <span className="text-[10px] uppercase">Active</span>}
                </button>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  Load Config JSON
                </button>
                <button
                  onClick={() => {
                    exportCurrentDomainConfig();
                    setDomainMenuOpen(false);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-2 py-1.5 font-medium hover:opacity-90"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Config
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleConfigUpload}
                  className="hidden"
                />
              </div>
            </div>
          )}
        </div>

        {/* Review Mix Health Button */}
        <button
          onClick={openReviewAuditTab}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            audit.invalidEdges.length > 0
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300 hover:bg-rose-500/20'
              : audit.missingQaqcByBranch.length > 0
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
          }`}
          title="Run comprehensive FAIR, QAQC, and Schema Dry-Run audit on My Mix"
        >
          {audit.invalidEdges.length > 0 ? (
            <ShieldAlert className="w-3.5 h-3.5" />
          ) : audit.missingQaqcByBranch.length > 0 ? (
            <RefreshCw className="w-3.5 h-3.5" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5" />
          )}
          <span>Review Mix</span>
          <span className="font-mono font-semibold text-[11px] opacity-90">
            {audit.overallHealthScore}%
          </span>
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
