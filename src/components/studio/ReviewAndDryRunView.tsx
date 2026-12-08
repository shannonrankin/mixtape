import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  FileCheck2,
  Lock,
  Play,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlink,
} from 'lucide-react';
import {
  ALLOWED_READONLY_GCP_SCOPES,
  buildEphemeralGcpOAuthUrl,
  BUILTIN_SAMPLE_MANIFESTS,
  clearEphemeralGcpToken,
  DryRunReport,
  hasActiveEphemeralGcpToken,
  LocalSampleManifest,
  runBigQuerySchemaReadOnlyDryRun,
  runGcsBucketReadOnlyDryRun,
  runLocalManifestDryRun,
  setEphemeralGcpToken,
} from '../../engine/cloudDryRun';
import { auditWorkflow } from '../../review-engine';
import { useMixStore } from '../../store/useMixStore';

export const ReviewAndDryRunView: React.FC = () => {
  const {
    config,
    myMix,
    catalog,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    addComponentToMix,
    openSchemaMapperTab,
    setExportModalOpen,
  } = useMixStore();

  const [dryRunMode, setDryRunMode] = useState<'local' | 'gcp'>('local');
  const [selectedSampleId, setSelectedSampleId] = useState(BUILTIN_SAMPLE_MANIFESTS[0].id);
  const [customManifest, setCustomManifest] = useState<LocalSampleManifest | null>(null);
  const [dryRunResult, setDryRunResult] = useState<DryRunReport | null>(null);
  const [dryRunError, setDryRunError] = useState<string | null>(null);

  // Ephemeral Read-Only GCP OAuth inputs (strictly runtime memory, zero defaults/secrets!)
  const [oauthClientId, setOauthClientId] = useState('');
  const [manualEphemeralToken, setManualEphemeralToken] = useState('');
  const [gcpAuthenticated, setGcpAuthenticated] = useState(hasActiveEphemeralGcpToken());
  const [gcpTargetKind, setGcpTargetKind] = useState<'gcs' | 'bq'>('gcs');
  const [gcsBucket, setGcsBucket] = useState('');
  const [gcsPrefix, setGcsPrefix] = useState('');
  const [bqProject, setBqProject] = useState('');
  const [bqDataset, setBqDataset] = useState('');
  const [bqTable, setBqTable] = useState('');
  const [runningCloud, setRunningCloud] = useState(false);

  const manifestInputRef = useRef<HTMLInputElement>(null);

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

  const handleUploadLocalManifest = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result);
        if (file.name.endsWith('.csv')) {
          const headerCols = text
            .split(/\r?\n/)[0]
            .split(',')
            .map((s) => s.trim().replace(/^"|"$/g, ''));
          const uploaded: LocalSampleManifest = {
            id: 'uploaded-csv',
            name: `Uploaded CSV Header (${file.name})`,
            description: 'Local CSV column header dry-run manifest',
            availablePaths: headerCols,
            availableColumns: headerCols,
            availableFiles: [{ uri: file.name, mimeType: 'text/csv', sizeBytes: file.size }],
          };
          setCustomManifest(uploaded);
          setSelectedSampleId('uploaded-csv');
        } else {
          const parsed = JSON.parse(text) as Partial<LocalSampleManifest>;
          const uploaded: LocalSampleManifest = {
            id: 'uploaded-json',
            name: parsed.name || `Uploaded Manifest (${file.name})`,
            description: parsed.description || 'User-provided local dry-run manifest',
            availablePaths: parsed.availablePaths ?? [],
            availableColumns: parsed.availableColumns ?? [],
            availableFiles: parsed.availableFiles ?? [],
          };
          setCustomManifest(uploaded);
          setSelectedSampleId('uploaded-json');
        }
      } catch {
        setDryRunError('Could not parse uploaded manifest. Provide JSON or CSV.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const executeLocalDryRun = () => {
    setDryRunError(null);
    const manifest =
      selectedSampleId.startsWith('uploaded-') && customManifest
        ? customManifest
        : BUILTIN_SAMPLE_MANIFESTS.find((m) => m.id === selectedSampleId) ??
          BUILTIN_SAMPLE_MANIFESTS[0];
    setDryRunResult(runLocalManifestDryRun(myMix, catalog, manifest));
  };

  const executeGcpReadOnlyDryRun = async () => {
    setDryRunError(null);
    setRunningCloud(true);
    try {
      const report =
        gcpTargetKind === 'gcs'
          ? await runGcsBucketReadOnlyDryRun(myMix, catalog, gcsBucket, gcsPrefix)
          : await runBigQuerySchemaReadOnlyDryRun(myMix, catalog, bqProject, bqDataset, bqTable);
      setDryRunResult(report);
    } catch (err) {
      setDryRunError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunningCloud(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      {/* Top Scorecard Banner */}
      <div className="rounded-2xl border border-mix-500/40 bg-gradient-to-r from-mix-500/15 via-teal-500/10 to-transparent p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-mix-500/20 text-mix-700 dark:text-mix-300 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
              Comprehensive Mix Audit
            </span>
            <span className="font-mono text-xs text-slate-500">
              {activeSchema.schema_ref} @ v{activeSchema.schema_version}
            </span>
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-50">
            {myMix.name} — Review, Read-Only Dry-Run &amp; Export
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Evaluates QAQC branch coverage, red/unresolved connections, orphan nodes, unmapped schema variables, and FAIR hygiene.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-slate-50">
              {audit.overallHealthScore}
              <span className="text-xs font-normal text-slate-400">/100</span>
            </div>
            <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              {audit.readyForArchive ? 'FAIR Archive-Ready' : 'Actionable Recommendations Below'}
            </div>
          </div>
          <button
            onClick={() => setExportModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-mix-500 hover:bg-mix-600 text-slate-950 font-semibold px-4 py-2.5 text-xs shadow-sm"
          >
            <Download className="w-4 h-4" />
            Export Multi-Format Bundle
          </button>
        </div>
      </div>

      {/* 4-Column Structural & QAQC Diagnostic Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        {/* 1. Missing Recommended QAQC across Branches */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-teal-500" />
              QAQC Branch Coverage
            </h2>
            <span className="font-mono text-[11px] text-slate-400">
              {audit.missingQaqcByBranch.length === 0
                ? '100% Covered'
                : `${audit.missingQaqcByBranch.length} branch gap(s)`}
            </span>
          </div>

          {audit.missingQaqcByBranch.length === 0 ? (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>All recommended `linked_qaqc` checks are included in My Mix.</span>
            </div>
          ) : (
            <div className="space-y-2">
              {audit.missingQaqcByBranch.map((q) => (
                <div
                  key={q.nodeId}
                  className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 space-y-2"
                >
                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                    Step `{q.componentName}` recommends QAQC:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {q.missingQaqcIds.map((qId) => {
                      const qComp = catalog.find((c) => c.id === qId);
                      return (
                        <button
                          key={qId}
                          onClick={() => addComponentToMix(qId, { skipQaqcPrompt: true })}
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-500/15 hover:bg-teal-500 text-teal-700 dark:text-teal-300 hover:text-slate-950 border border-teal-500/30 px-2.5 py-1 font-medium transition"
                        >
                          <Plus className="w-3 h-3" />
                          Insert {qComp?.short_name ?? qId}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. Red Connections, Orphan Nodes & Unmapped Paths */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Unlink className="w-4 h-4 text-rose-500" />
              Wiring, Orphans &amp; Schema Alignment
            </h2>
            <button
              onClick={openSchemaMapperTab}
              className="text-teal-600 dark:text-teal-400 hover:underline font-medium"
            >
              Open Schema Mapper →
            </button>
          </div>

          {audit.invalidEdges.length === 0 &&
          audit.orphanNodes.length === 0 &&
          audit.schemaVersionDriftNodes.length === 0 ? (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Zero red I/O mismatches, zero orphan nodes, and 100% schema version alignment.</span>
            </div>
          ) : (
            <div className="space-y-2">
              {audit.invalidEdges.map((inv) => (
                <div
                  key={inv.edgeId}
                  className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-2.5 text-rose-700 dark:text-rose-200"
                >
                  <strong>Red Wire ({inv.edgeId}):</strong> {inv.summary}
                </div>
              ))}
              {audit.orphanNodes.map((o) => (
                <div
                  key={o.nodeId}
                  className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-amber-700 dark:text-amber-200"
                >
                  <strong>Disconnected Orphan Node:</strong> `{o.componentName}` has zero wires.
                </div>
              ))}
              {audit.schemaVersionDriftNodes.map((d) => (
                <div
                  key={d.nodeId}
                  className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-amber-700 dark:text-amber-200"
                >
                  <strong>Schema Version Drift:</strong> `{d.componentName}` targets{' '}
                  <code>
                    {d.componentSchemaRef}@{d.componentSchemaVersion}
                  </code>
                  .
                </div>
              ))}
            </div>
          )}

          {audit.unmappedSchemaPaths.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2.5 text-slate-600 dark:text-slate-400">
              <strong>{audit.unmappedSchemaPaths.length} unmapped dataset path(s):</strong>{' '}
              <span className="font-mono text-[11px]">
                {audit.unmappedSchemaPaths.slice(0, 4).join(', ')}
                {audit.unmappedSchemaPaths.length > 4 ? '...' : ''}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Security & FAIR Hygiene + Complementary Component Suggestions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-4 space-y-2.5">
          <h2 className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-sky-500" />
            Security &amp; FAIR Hygiene Checks
          </h2>
          {audit.hygieneFindings.map((f) => (
            <div
              key={f.ruleId}
              className={`rounded-xl border p-2.5 flex items-start gap-2 ${
                f.passed
                  ? 'border-emerald-500/25 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-200'
              }`}
            >
              {f.passed ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-semibold">{f.title}</div>
                <div className="opacity-90">{f.message}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-4 space-y-2.5">
          <h2 className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-catalog-500" />
            Complementary Catalog Recommendations
          </h2>
          {audit.complementaryComponents.length === 0 ? (
            <p className="text-slate-400 italic">
              Your workflow covers upstream sources through terminal archive/management products!
            </p>
          ) : (
            <div className="space-y-2">
              {audit.complementaryComponents.map((rec) => (
                <div
                  key={rec.component.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {rec.component.short_name}{' '}
                      <span className="text-[10px] font-mono text-catalog-500 uppercase">
                        ({rec.direction})
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {rec.reason}
                    </div>
                  </div>
                  <button
                    onClick={() => addComponentToMix(rec.component.id)}
                    className="rounded-lg bg-catalog-500/15 hover:bg-catalog-500 text-catalog-700 dark:text-catalog-300 hover:text-white px-2.5 py-1 font-semibold shrink-0 transition"
                  >
                    + Add
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* READ-ONLY DATA SCHEMA DRY-RUN (LOCAL + EPHEMERAL GCP SANDBOX) */}
      {config.features.enableCloudDryRun && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-sky-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Read-Only Data Schema Dry-Run (Zero Compute / Zero Mutation)
                </h2>
              </div>
              <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                Verify that required input variables, calibration files, or table columns exist before exporting your workflow—without running compute jobs or modifying any dataset.
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-950 p-1 border border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setDryRunMode('local')}
                className={`rounded-lg px-3 py-1 font-semibold transition ${
                  dryRunMode === 'local'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                Local Sample Manifest
              </button>
              <button
                onClick={() => setDryRunMode('gcp')}
                className={`rounded-lg px-3 py-1 font-semibold transition ${
                  dryRunMode === 'gcp'
                    ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-300 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                GCP Ephemeral Read-Only
              </button>
            </div>
          </div>

          {dryRunMode === 'local' ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Select Local Sample Manifest"
                value={selectedSampleId}
                onChange={(e) => setSelectedSampleId(e.target.value)}
                className="flex-1 min-w-[260px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
              >
                {BUILTIN_SAMPLE_MANIFESTS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
                {customManifest && (
                  <option value={customManifest.id}>{customManifest.name}</option>
                )}
              </select>

              <button
                onClick={() => manifestInputRef.current?.click()}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Upload Manifest (`.json` / `.csv`)
              </button>
              <input
                ref={manifestInputRef}
                type="file"
                accept=".json,.csv"
                onChange={handleUploadLocalManifest}
                className="hidden"
              />

              <button
                onClick={executeLocalDryRun}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-semibold px-4 py-2"
              >
                <Play className="w-3.5 h-3.5" />
                Run Local Dry-Run
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sky-700 dark:text-sky-300 font-semibold">
                  <Lock className="w-4 h-4" />
                  <span>
                    Strict Read-Only OAuth Sandbox (`devstorage.read_only`, `bigquery.readonly`)
                  </span>
                </div>
                <span className="font-mono text-[10px] rounded bg-slate-900 text-emerald-300 px-2 py-0.5">
                  HTTP GET ONLY • Memory-Only Session Token
                </span>
              </div>

              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                Scopes enforced:{' '}
                {ALLOWED_READONLY_GCP_SCOPES.map((s) => (
                  <code key={s} className="mx-1 rounded bg-slate-200/70 dark:bg-slate-800 px-1.5 py-0.5">
                    {s}
                  </code>
                ))}
              </div>

              {!gcpAuthenticated ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <label className="font-medium text-slate-700 dark:text-slate-200">
                      Option A: Fresh Google OAuth Login (Your Web Client ID)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={oauthClientId}
                        onChange={(e) => setOauthClientId(e.target.value)}
                        placeholder="xxxx.apps.googleusercontent.com (never saved)"
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            const url = buildEphemeralGcpOAuthUrl(
                              oauthClientId,
                              window.location.origin + window.location.pathname
                            );
                            window.open(url, '_blank', 'noopener,noreferrer');
                          } catch (err) {
                            setDryRunError(err instanceof Error ? err.message : String(err));
                          }
                        }}
                        className="rounded-lg bg-sky-500 text-white font-semibold px-3 py-1.5"
                      >
                        OAuth Sign-In
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-medium text-slate-700 dark:text-slate-200">
                      Option B: Paste Ephemeral Read-Only Access Token (Cleared on Close)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="password"
                        value={manualEphemeralToken}
                        onChange={(e) => setManualEphemeralToken(e.target.value)}
                        placeholder="Ephemeral OAuth bearer token (memory-only)"
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (manualEphemeralToken.trim()) {
                            setEphemeralGcpToken(manualEphemeralToken.trim(), 1800);
                            setManualEphemeralToken('');
                            setGcpAuthenticated(true);
                          }
                        }}
                        className="rounded-lg border border-sky-500 text-sky-600 dark:text-sky-300 font-semibold px-3 py-1.5"
                      >
                        Activate Session
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-emerald-700 dark:text-emerald-300">
                    <span>
                      Ephemeral read-only session active in memory (purged automatically when tab closes).
                    </span>
                    <button
                      onClick={() => {
                        clearEphemeralGcpToken();
                        setGcpAuthenticated(false);
                      }}
                      className="rounded bg-rose-500/20 text-rose-600 dark:text-rose-300 px-2 py-0.5 font-semibold"
                    >
                      Disconnect &amp; Purge Token
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={gcpTargetKind}
                      onChange={(e) => setGcpTargetKind(e.target.value as 'gcs' | 'bq')}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    >
                      <option value="gcs">GCS Bucket Prefix Metadata</option>
                      <option value="bq">BigQuery Table Schema (`tables.get`)</option>
                    </select>

                    {gcpTargetKind === 'gcs' ? (
                      <>
                        <input
                          value={gcsBucket}
                          onChange={(e) => setGcsBucket(e.target.value)}
                          placeholder="Bucket name"
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                        />
                        <input
                          value={gcsPrefix}
                          onChange={(e) => setGcsPrefix(e.target.value)}
                          placeholder="Optional object prefix/"
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                        />
                      </>
                    ) : (
                      <>
                        <input
                          value={bqProject}
                          onChange={(e) => setBqProject(e.target.value)}
                          placeholder="Cloud Project"
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                        />
                        <input
                          value={bqDataset}
                          onChange={(e) => setBqDataset(e.target.value)}
                          placeholder="Dataset ID"
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                        />
                        <input
                          value={bqTable}
                          onChange={(e) => setBqTable(e.target.value)}
                          placeholder="Table ID"
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                        />
                      </>
                    )}

                    <button
                      disabled={runningCloud}
                      onClick={executeGcpReadOnlyDryRun}
                      className="rounded-lg bg-sky-500 hover:bg-sky-600 text-white font-semibold px-3.5 py-1.5 disabled:opacity-50"
                    >
                      {runningCloud ? 'Checking Metadata...' : 'Verify Cloud Schema'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {dryRunError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-rose-600 dark:text-rose-300">
              {dryRunError}
            </div>
          )}

          {dryRunResult && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                  <FileCheck2 className="w-4 h-4 text-teal-500" />
                  <span>Dry-Run Target: {dryRunResult.targetSummary}</span>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    dryRunResult.allRequiredPresent
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {dryRunResult.allRequiredPresent
                    ? 'ALL REQUIRED INPUTS VERIFIED'
                    : 'MISSING REQUIRED INPUT(S)'}
                </span>
              </div>

              <div className="space-y-1.5">
                {dryRunResult.checks.map((chk, idx) => (
                  <div
                    key={`${chk.nodeName}-${chk.portName}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2"
                  >
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {chk.nodeName}
                      </span>{' '}
                      → <code className="text-catalog-600 dark:text-catalog-400">{chk.portName}</code>{' '}
                      <span className="text-slate-400 font-mono">({chk.schemaPath})</span>
                    </div>
                    <div
                      className={`font-medium ${
                        chk.found
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {chk.found ? '✓ ' : '✗ '}
                      {chk.evidence}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
