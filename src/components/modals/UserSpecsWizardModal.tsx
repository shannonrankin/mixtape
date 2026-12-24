import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  Download,
  ExternalLink,
  FolderLock,
  GitBranch,
  HardDrive,
  KeyRound,
  LogIn,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Wand2,
  X
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import type {
  SharingCode,
  UserGithubRepoLink,
  UserSpecifications,
  WorkingEnvironment
} from '../../types/mixtape';
import {
  listGcsPrefixViaBridge,
  runReadOnlyBridgeSqlPreview,
  triggerPersonalGcloudLoginViaBridge
} from '../../engine/cloudBridgeClient';
import { setEphemeralCloudToken } from '../../engine/cloudDryRun';
import { triggerFileDownload } from '../../engine/exporters';
import { safeHttpsUrl } from '../../review-engine';
import { InfoDrawer } from '../common/InfoDrawer';
import { SharingCodeBadge } from '../common/Badges';

const ORG_SUGGESTIONS = ['SWFSC', 'AFSC', 'NEFSC', 'PIFSC', 'SEFSC', 'NWFSC', 'OST', 'OPEN_SCI'];

function formatMakaraAnalystCode(fullName: string): string {
  const parts = fullName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z\s]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'RESEARCHER';
  if (parts.length === 1) return parts[0].slice(0, 12);
  return `${parts[0][0]}${parts[parts.length - 1]}`.slice(0, 14);
}

export const UserSpecsWizardModal: React.FC = () => {
  const {
    userSpecsWizardOpen,
    setUserSpecsWizardOpen,
    config,
    workingEnvironment,
    setWorkingEnvironment,
    userSpecs,
    updateUserSpecs,
    cloudBridgeHealth,
    refreshCloudBridgeHealth,
    bindExploreDatasetPreview,
    setAppMode
  } = useMixStore();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [draftSpecs, setDraftSpecs] = useState<UserSpecifications>(userSpecs);
  const [newRepoSlug, setNewRepoSlug] = useState('');
  const [newRepoLabel, setNewRepoLabel] = useState('');
  const [bridgeDbPassword, setBridgeDbPassword] = useState('');
  const [ephemeralBrowserOAuth, setEphemeralBrowserOAuth] = useState('');
  const [busyChecking, setBusyChecking] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [previewSummary, setPreviewSummary] = useState<string | null>(null);

  const showNoaaShortcut =
    config.features?.enableNoaaPamCloudShortcut !== false && Boolean(config.cloudShortcutPreset);

  useEffect(() => {
    if (!userSpecsWizardOpen) return;
    setDraftSpecs(JSON.parse(JSON.stringify(userSpecs)) as UserSpecifications);
    setBridgeDbPassword('');
    setStatusFeedback(null);
    setPreviewSummary(null);
    void refreshCloudBridgeHealth();
  }, [userSpecsWizardOpen]);

  // Sync incoming disk specs if bridge hydrated them on open
  useEffect(() => {
    if (userSpecsWizardOpen && !draftSpecs.cloudAndDb.dbHost && userSpecs.cloudAndDb.dbHost) {
      setDraftSpecs(JSON.parse(JSON.stringify(userSpecs)) as UserSpecifications);
    }
  }, [userSpecs, userSpecsWizardOpen]);

  if (!userSpecsWizardOpen) return null;

  const updateCloudDb = (patch: Partial<UserSpecifications['cloudAndDb']>) => {
    setDraftSpecs((prev) => ({
      ...prev,
      cloudAndDb: { ...prev.cloudAndDb, ...patch }
    }));
  };

  const handleApplyCloudShortcut = () => {
    const preset = config.cloudShortcutPreset;
    if (!preset) return;
    setWorkingEnvironment('cloud');
    setDraftSpecs((prev) => ({
      ...prev,
      organizationCode:
        prev.organizationCode === 'OPEN_SCI' ? preset.defaultOrgCode : prev.organizationCode,
      defaultSharingCode: preset.defaultSharingCode,
      cloudAndDb: {
        ...prev.cloudAndDb,
        cloudProvider: preset.cloudProvider,
        authMethod: preset.authMethod,
        dbEnabled: true,
        dbPort: preset.dbPort,
        dbName: preset.dbName,
        dbSchemas: preset.dbSchemas,
        recommendedEffort: preset.recommendedEffort,
        bridgeUrl: preset.bridgeUrl
      }
    }));
    setStatusFeedback(
      `Applied "${preset.label}" preset to your isolated user specifications (base files untouched).`
    );
  };

  const handleAddRepo = () => {
    const clean = newRepoSlug
      .trim()
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/\/+$/, '');
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(clean)) {
      setStatusFeedback('Enter repository in owner/repo format (e.g., shannonrankin/mixtape).');
      return;
    }
    if (draftSpecs.githubRepos.some((r) => r.slug.toLowerCase() === clean.toLowerCase())) {
      setStatusFeedback(`Repository "${clean}" is already in your list.`);
      return;
    }
    const nextItem: UserGithubRepoLink = {
      id: `repo-${Date.now().toString(36)}`,
      slug: clean,
      label: newRepoLabel.trim() || clean.split('/')[1] || 'Project Repository',
      isDefault: draftSpecs.githubRepos.length === 0
    };
    setDraftSpecs((prev) => ({
      ...prev,
      githubRepos: [...prev.githubRepos, nextItem]
    }));
    setNewRepoSlug('');
    setNewRepoLabel('');
    setStatusFeedback(null);
  };

  const handleSaveAll = async (closeAfter = false) => {
    setBusyChecking(true);
    const res = await updateUserSpecs(draftSpecs, bridgeDbPassword || undefined);
    setBusyChecking(false);
    if (res.error && !res.syncedToDisk && res.error.includes('Detected')) {
      setStatusFeedback(res.error);
      return;
    }
    setBridgeDbPassword('');
    setStatusFeedback(
      res.syncedToDisk
        ? 'Saved to isolated user settings & synced to gitignored .user-config/user-specifications.json.'
        : 'Saved to isolated browser user settings (start Start_MixTape_Bridge.bat anytime to sync to disk).'
    );
    if (closeAfter) {
      setUserSpecsWizardOpen(false);
    }
  };

  const handleLoadEffortIntoExplore = async () => {
    const effort = draftSpecs.cloudAndDb.recommendedEffort.trim() || 'DCLDE_2013';
    setBusyChecking(true);
    setPreviewSummary(null);
    await updateUserSpecs(draftSpecs, bridgeDbPassword || undefined);
    const sql = `
      SELECT
        a.id AS annotation_id,
        a.organization_code,
        e.name AS effort_name,
        a.call_type_code,
        a.label_code,
        a.granularity_code,
        a.sharing_code,
        lower(a.tstzrange) AS start_time_utc,
        upper(a.tstzrange) AS end_time_utc,
        a.recording_channel_id,
        a.analyst
      FROM core.annotations a
      JOIN core.bins b ON b.recording_channel_id = a.recording_channel_id AND b.tstzrange && a.tstzrange
      JOIN core.bins_effort be ON be.bin_id = b.id
      JOIN core.effort e ON e.id = be.effort_id
      WHERE e.name = '${effort.replace(/[^A-Za-z0-9_-]/g, '')}'
      LIMIT ${Math.min(200, draftSpecs.cloudAndDb.maxPreviewRows || 100)}
    `;
    const res = await runReadOnlyBridgeSqlPreview(
      draftSpecs.cloudAndDb.bridgeUrl,
      sql,
      draftSpecs.cloudAndDb.maxPreviewRows || 100
    );
    setBusyChecking(false);
    if (!res.ok || !res.columns || !res.rows) {
      setPreviewSummary(`Query notice: ${res.error || 'Unable to load rows (verify VPN & bridge).'}`);
      return;
    }
    bindExploreDatasetPreview({
      name: `${effort}_live_db_preview.csv`,
      uri: `postgres://${draftSpecs.cloudAndDb.dbName || 'db'}/core.annotations?effort=${effort}`,
      totalRows: res.rowCount ?? res.rows.length,
      loadedRowLimit: draftSpecs.cloudAndDb.maxPreviewRows || 100,
      truncated: Boolean(res.truncated),
      schemaOnly: false,
      sizeBytes: JSON.stringify(res.rows).length,
      columns: res.columns,
      sampleRows: res.rows.slice(0, 25)
    });
    setPreviewSummary(`Loaded ${res.rows.length} live "${effort}" rows into Explore Workbench!`);
    setAppMode('explore');
    setUserSpecsWizardOpen(false);
  };

  const handleCheckReconcileFindings = async () => {
    setBusyChecking(true);
    const res = await runReadOnlyBridgeSqlPreview(
      draftSpecs.cloudAndDb.bridgeUrl,
      `SELECT id, recording_id, finding_code, status FROM reconcile.findings LIMIT 15`,
      15
    );
    setBusyChecking(false);
    if (!res.ok) {
      setPreviewSummary(`Reconcile check: ${res.error}`);
      return;
    }
    setPreviewSummary(
      res.rows && res.rows.length > 0
        ? `reconcile.findings returned ${res.rows.length} item(s) — top code: ${res.rows[0].finding_code || 'none'} (${res.rows[0].status || 'open'}).`
        : 'reconcile.findings: 0 open integrity issues returned.'
    );
  };

  const handleProbeGcsBucket = async () => {
    if (!draftSpecs.cloudAndDb.defaultBucketUri.trim()) {
      setPreviewSummary('Enter a gs:// bucket URI in Step 3 first.');
      return;
    }
    setBusyChecking(true);
    const res = await listGcsPrefixViaBridge(
      draftSpecs.cloudAndDb.bridgeUrl,
      draftSpecs.cloudAndDb.defaultBucketUri.trim(),
      draftSpecs.cloudAndDb.autoclassMaxClips || 6
    );
    setBusyChecking(false);
    if (!res.ok) {
      setPreviewSummary(res.error || 'GCS check failed.');
      return;
    }
    setPreviewSummary(
      `GCS Ready: Listed ${res.objects?.length ?? 0} object(s) under ${draftSpecs.cloudAndDb.defaultBucketUri} (capped at ${draftSpecs.cloudAndDb.autoclassMaxClips} to protect Autoclass).`
    );
  };

  const safeErdHref = safeHttpsUrl(draftSpecs.cloudAndDb.erdUrl);

  const stepsMeta = [
    { num: 1 as const, label: 'Identity', icon: <UserCheck className="w-3.5 h-3.5" /> },
    { num: 2 as const, label: 'GitHub Repos', icon: <GitBranch className="w-3.5 h-3.5" /> },
    { num: 3 as const, label: 'Data & Cloud', icon: <Database className="w-3.5 h-3.5" /> },
    { num: 4 as const, label: 'Sign-On & Live Check', icon: <Cloud className="w-3.5 h-3.5" /> }
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="User Specifications Wizard"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="mt-themed-card w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl animate-popover-in text-xs">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-bordercol bg-subtle/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-primary" />
            <h2 className="font-display font-extrabold text-base text-ink">
              User Specifications Wizard
            </h2>
            <InfoDrawer title="Strict User vs. Base File Separation" compact>
              <p>
                Everything you configure here saves strictly to your isolated personal user settings and gitignored <code>.user-config/user-specifications.json</code> — <strong>never modifying</strong> base application files (<code>mixtape.config.json</code> or <code>/profiles/*</code>).
              </p>
              <p>
                Database passwords stay exclusively in gitignored <code>.secrets/cloud_db.env</code> on your local computer.
              </p>
            </InfoDrawer>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border border-emerald-400/50 text-[10px] font-bold">
              <FolderLock className="w-3 h-3" />
              Isolated User Config
            </span>
            <button
              type="button"
              onClick={() => setUserSpecsWizardOpen(false)}
              className="p-1.5 rounded-lg hover:bg-surface text-muted hover:text-ink"
              aria-label="Close User Specifications Wizard"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4-Step Bar */}
        <div className="px-5 py-2.5 border-b border-bordercol bg-surface grid grid-cols-4 gap-1.5">
          {stepsMeta.map((s) => {
            const active = step === s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num)}
                className={`mt-spring-btn py-1.5 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 border transition-all ${
                  active
                    ? 'bg-primary text-white border-primary shadow-sm'
                    : 'bg-subtle/60 text-muted hover:text-ink border-bordercol'
                }`}
              >
                {s.icon}
                <span className="truncate">
                  {s.num}. {s.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {statusFeedback && (
            <div className="p-2.5 rounded-xl bg-primary/12 border border-primary/35 text-ink font-semibold flex items-center justify-between gap-2">
              <span>{statusFeedback}</span>
              <button
                type="button"
                onClick={() => setStatusFeedback(null)}
                className="text-muted hover:text-ink"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* ==================== STEP 1: IDENTITY & GOVERNANCE ==================== */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center gap-1.5 font-bold text-ink mb-1">
                    <span>Researcher Name</span>
                    <InfoDrawer title="Author & Reviewer Attribution" compact>
                      <p>Pre-populates author and human-review sign-offs across Explore, Mix, Play, and Manage.</p>
                    </InfoDrawer>
                  </label>
                  <input
                    type="text"
                    value={draftSpecs.analystName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftSpecs((p) => ({
                        ...p,
                        analystName: val,
                        analystCode:
                          p.analystCode === 'RESEARCHER' || !p.analystCode
                            ? formatMakaraAnalystCode(val)
                            : p.analystCode
                      }));
                    }}
                    placeholder="e.g., Shannon Rankin"
                    className="w-full px-3 py-1.5 rounded-xl border border-bordercol bg-canvas"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="flex items-center gap-1.5 font-bold text-ink">
                      <span>Analyst Code</span>
                      <InfoDrawer title="Standardized Analyst Identifier" compact>
                        <p>
                          Follows Makara / <code>core.annotations.analyst</code> convention (<code>FIRSTINITIAL+LAST</code>, e.g., <code>SRANKIN</code>).
                        </p>
                      </InfoDrawer>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftSpecs((p) => ({
                          ...p,
                          analystCode: formatMakaraAnalystCode(p.analystName)
                        }))
                      }
                      className="text-[10px] font-bold text-primary hover:underline"
                    >
                      Auto-fill
                    </button>
                  </div>
                  <input
                    type="text"
                    value={draftSpecs.analystCode}
                    onChange={(e) =>
                      setDraftSpecs((p) => ({
                        ...p,
                        analystCode: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                      }))
                    }
                    placeholder="SRANKIN"
                    className="w-full px-3 py-1.5 rounded-xl border border-bordercol bg-canvas font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center gap-1.5 font-bold text-ink mb-1">
                    <span>Organization / Science Center</span>
                    <InfoDrawer title="Organization Partition Code" compact>
                      <p>
                        Retained on <code>core.annotations.organization_code</code> to support declarative list partitioning and Science Center governance.
                      </p>
                    </InfoDrawer>
                  </label>
                  <input
                    type="text"
                    value={draftSpecs.organizationCode}
                    onChange={(e) =>
                      setDraftSpecs((p) => ({ ...p, organizationCode: e.target.value.toUpperCase() }))
                    }
                    placeholder="e.g., SWFSC, AFSC, NEFSC"
                    className="w-full px-3 py-1.5 rounded-xl border border-bordercol bg-canvas font-mono font-bold"
                  />
                  <div className="flex flex-wrap gap-1 pt-1.5">
                    {ORG_SUGGESTIONS.map((org) => (
                      <button
                        key={org}
                        type="button"
                        onClick={() => setDraftSpecs((p) => ({ ...p, organizationCode: org }))}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                          draftSpecs.organizationCode === org
                            ? 'bg-primary text-white border-primary'
                            : 'bg-subtle text-muted border-bordercol hover:text-ink'
                        }`}
                      >
                        {org}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="flex items-center gap-1.5 font-bold text-ink mb-1">
                    <span>Default Data Sharing Scope</span>
                    <InfoDrawer title="Monotonic Sharing Governance" compact>
                      <p>
                        Sets your default <code>sharing_code</code> for new notebooks, tracks, and runs so restricted detections are never inadvertently marked <code>PUBLIC</code>.
                      </p>
                    </InfoDrawer>
                  </label>
                  <select
                    value={draftSpecs.defaultSharingCode}
                    onChange={(e) =>
                      setDraftSpecs((p) => ({
                        ...p,
                        defaultSharingCode: e.target.value as SharingCode
                      }))
                    }
                    className="w-full px-3 py-1.5 rounded-xl border border-bordercol bg-canvas font-mono font-bold"
                  >
                    <option value="ORG_INTERNAL">ORG_INTERNAL</option>
                    <option value="NOAA_INTERNAL">NOAA_INTERNAL</option>
                    <option value="PACM_SUMMARY_ONLY">PACM_SUMMARY_ONLY</option>
                    <option value="PUBLIC_DATA_ONLY">PUBLIC_DATA_ONLY</option>
                    <option value="PUBLIC">PUBLIC</option>
                  </select>
                  <div className="pt-1.5">
                    <SharingCodeBadge code={draftSpecs.defaultSharingCode} />
                  </div>
                </div>
              </div>

              {/* Working Environment Selector */}
              <div className="p-3.5 rounded-xl bg-subtle/50 border border-bordercol space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink">Where Are You Working?</span>
                  <InfoDrawer title="Sandbox vs. Local vs. Cloud" compact>
                    <p>
                      <strong>Sandbox:</strong> Safe demo mode (locks live outbound GitHub Issue creation).
                    </p>
                    <p>
                      <strong>Local:</strong> Air-gapped / workstation mode (<code>local_handoff_only</code> + unlocked GitHub links).
                    </p>
                    <p>
                      <strong>Cloud:</strong> Unlocks personal cloud sign-on, VPN DB bridge, and live GitHub Issue links.
                    </p>
                  </InfoDrawer>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'sandbox' as WorkingEnvironment, label: 'Sandbox', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
                      { id: 'local' as WorkingEnvironment, label: 'Local', icon: <HardDrive className="w-3.5 h-3.5" /> },
                      { id: 'cloud' as WorkingEnvironment, label: 'Cloud', icon: <Cloud className="w-3.5 h-3.5" /> }
                    ] as const
                  ).map((env) => (
                    <button
                      key={env.id}
                      type="button"
                      onClick={() => setWorkingEnvironment(env.id)}
                      className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 border ${
                        workingEnvironment === env.id
                          ? 'bg-primary text-white border-primary shadow-sm'
                          : 'bg-surface text-ink border-bordercol hover:border-primary'
                      }`}
                    >
                      {env.icon}
                      <span>{env.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ==================== STEP 2: MULTI-PROJECT GITHUB REPOSITORIES ==================== */}
          {step === 2 && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-sm text-ink">
                    Linked GitHub Repositories ({draftSpecs.githubRepos.length})
                  </span>
                  <InfoDrawer title="Multi-Repository Collaboration" compact>
                    <p>
                      Add every <code>owner/repo</code> where you collaborate or hold team membership. MixTape lets you pick any of these repos per project in <strong>Manage</strong> or per Track in <strong>Explore</strong> — using zero stored GitHub tokens.
                    </p>
                  </InfoDrawer>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-subtle/50 border border-bordercol grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={newRepoSlug}
                  onChange={(e) => setNewRepoSlug(e.target.value)}
                  placeholder="owner/repo (e.g., shannonrankin/mixtape)"
                  className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface font-mono"
                />
                <input
                  type="text"
                  value={newRepoLabel}
                  onChange={(e) => setNewRepoLabel(e.target.value)}
                  placeholder="Project / Label (optional)"
                  className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface"
                />
                <button
                  type="button"
                  onClick={handleAddRepo}
                  className="sm:col-span-2 mt-spring-btn py-1.5 px-2.5 rounded-lg bg-primary text-white font-bold flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              <div className="space-y-2">
                {draftSpecs.githubRepos.map((repo) => (
                  <div
                    key={repo.id}
                    className={`mt-themed-card px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                      repo.isDefault ? 'border-primary bg-primary/5' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-extrabold text-ink truncate">
                          {repo.slug}
                        </span>
                        {repo.isDefault && (
                          <span className="px-2 py-0.5 rounded-full bg-primary text-white text-[9px] font-bold">
                            Default
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted truncate">{repo.label}</div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!repo.isDefault && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSpecs((p) => ({
                              ...p,
                              githubRepos: p.githubRepos.map((r) => ({
                                ...r,
                                isDefault: r.id === repo.id
                              }))
                            }))
                          }
                          className="px-2 py-1 rounded-lg border border-bordercol bg-surface hover:border-primary text-[10px] font-bold"
                        >
                          Set Default
                        </button>
                      )}
                      {draftSpecs.githubRepos.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSpecs((p) => {
                              const rem = p.githubRepos.filter((r) => r.id !== repo.id);
                              if (repo.isDefault && rem[0]) rem[0] = { ...rem[0], isDefault: true };
                              return { ...p, githubRepos: rem };
                            })
                          }
                          className="p-1 rounded-lg hover:bg-rose-500/15 text-muted hover:text-rose-500"
                          title="Remove repository"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ==================== STEP 3: DATA, CLOUD PLATFORM & DATABASES ==================== */}
          {step === 3 && (
            <div className="space-y-4">
              {/* Toggleable NOAA PAM GCloud Shortcut (Controlled by mixtape.config.json features.enableNoaaPamCloudShortcut) */}
              {showNoaaShortcut && config.cloudShortcutPreset && (
                <div className="p-3.5 rounded-2xl bg-primary/10 border-2 border-primary/40 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="p-2 rounded-xl bg-primary text-white shrink-0">
                      <Sparkles className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="font-extrabold text-ink flex items-center gap-1.5">
                        <span>{config.cloudShortcutPreset.label}</span>
                        <InfoDrawer title="NOAA PAM GCloud & Annotation DB Shortcut" compact>
                          <p>{config.cloudShortcutPreset.description}</p>
                          <p>
                            <strong>Working Dataset:</strong> Effort <code>DCLDE_2013</code> (NEFSC Right Whale Upcalls) is pre-populated for testing.
                          </p>
                          <p>
                            <strong>GCS Autoclass Note:</strong> Only Standard-tier / whitelisted recordings are crawled by default — <strong>ask Dan</strong> if additional recordings need whitelisting.
                          </p>
                          <p>
                            <strong>Turning Off This Shortcut:</strong> Set <code>&quot;enableNoaaPamCloudShortcut&quot;: false</code> under <code>features</code> in <code>mixtape.config.json</code>.
                          </p>
                        </InfoDrawer>
                      </div>
                      <div className="text-[11px] text-muted truncate">
                        1-click setup for Google Cloud Storage + Makara/Core/Reconcile schemas
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyCloudShortcut}
                    className="mt-spring-btn px-3 py-1.5 rounded-xl bg-primary text-white font-extrabold shrink-0"
                  >
                    Link NOAA PAM GCloud
                  </button>
                </div>
              )}

              {/* Local Data & Scratch Folders */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-ink mb-1">Local Data Directory</label>
                  <input
                    type="text"
                    value={draftSpecs.cloudAndDb.localDataDir}
                    onChange={(e) => updateCloudDb({ localDataDir: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-ink mb-1">
                    Local Scratch Directory (Gitignored)
                  </label>
                  <input
                    type="text"
                    value={draftSpecs.cloudAndDb.localScratchDir}
                    onChange={(e) => updateCloudDb({ localScratchDir: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono"
                  />
                </div>
              </div>

              {/* Cloud Storage Configuration */}
              <div className="p-3.5 rounded-xl bg-subtle/45 border border-bordercol space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink flex items-center gap-1.5">
                    <Cloud className="w-3.5 h-3.5 text-primary" />
                    Cloud Storage Connection
                  </span>
                  <InfoDrawer title="Cloud Storage & Autoclass Guardrails" compact>
                    <p>
                      Connects to <code>gs://</code> buckets via your personal <code>gcloud auth login</code> identity while capping exploratory object reads (<code>&lt;= 6–12</code> clips) to prevent Archive/Coldline retrieval spikes.
                    </p>
                  </InfoDrawer>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                      Cloud Provider
                    </label>
                    <select
                      value={draftSpecs.cloudAndDb.cloudProvider}
                      onChange={(e) =>
                        updateCloudDb({
                          cloudProvider: e.target.value as UserSpecifications['cloudAndDb']['cloudProvider']
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface font-bold"
                    >
                      <option value="none">Local Only (None)</option>
                      <option value="gcp_gcs">Google Cloud (gs://)</option>
                      <option value="aws_s3">AWS S3 (s3://)</option>
                      <option value="custom">Custom Object Store</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                      Cloud Project ID (Optional)
                    </label>
                    <input
                      type="text"
                      value={draftSpecs.cloudAndDb.gcpProjectId}
                      onChange={(e) => updateCloudDb({ gcpProjectId: e.target.value })}
                      placeholder="Auto-detect from gcloud"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                      Autoclass Clip Cap (&le;12)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={draftSpecs.cloudAndDb.autoclassMaxClips}
                      onChange={(e) =>
                        updateCloudDb({
                          autoclassMaxClips: Math.min(12, Math.max(1, Number(e.target.value) || 6))
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                    Default Bucket / Prefix URI
                  </label>
                  <input
                    type="text"
                    value={draftSpecs.cloudAndDb.defaultBucketUri}
                    onChange={(e) => updateCloudDb({ defaultBucketUri: e.target.value })}
                    placeholder="gs://your-bucket-name/prefix/"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface font-mono"
                  />
                </div>
              </div>

              {/* PostgreSQL / Annotation Database Configuration */}
              <div className="p-3.5 rounded-xl bg-subtle/45 border border-bordercol space-y-3">
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 font-bold text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftSpecs.cloudAndDb.dbEnabled}
                      onChange={(e) => updateCloudDb({ dbEnabled: e.target.checked })}
                      className="accent-primary"
                    />
                    <Database className="w-3.5 h-3.5 text-tertiary" />
                    <span>Link PostgreSQL / Annotation Database (Over VPN)</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    {safeErdHref && (
                      <a
                        href={safeErdHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-surface border border-bordercol text-primary font-bold text-[10px]"
                      >
                        <span>Interactive ERD</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                    <InfoDrawer title="Relational Schema & Credential Safety" compact>
                      <p>
                        Host, database name, schemas (<code>makara, core, reconcile</code>), and ERD URL save strictly in your gitignored <code>.user-config/</code> file — never in base files.
                      </p>
                      <p>
                        <strong>Password Protection:</strong> Your database password is stored <strong>only</strong> in gitignored <code>.secrets/cloud_db.env</code> on disk and is never saved in browser <code>localStorage</code>.
                      </p>
                    </InfoDrawer>
                  </div>
                </div>

                {draftSpecs.cloudAndDb.dbEnabled && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                          VPN Host / IP
                        </label>
                        <input
                          type="text"
                          value={draftSpecs.cloudAndDb.dbHost}
                          onChange={(e) => updateCloudDb({ dbHost: e.target.value })}
                          placeholder="Stored in .user-config only"
                          className="w-full px-2.5 py-1 rounded-lg border border-bordercol bg-surface font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                          Port
                        </label>
                        <input
                          type="number"
                          value={draftSpecs.cloudAndDb.dbPort}
                          onChange={(e) => updateCloudDb({ dbPort: Number(e.target.value) || 5432 })}
                          className="w-full px-2.5 py-1 rounded-lg border border-bordercol bg-surface font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                          DB Name
                        </label>
                        <input
                          type="text"
                          value={draftSpecs.cloudAndDb.dbName}
                          onChange={(e) => updateCloudDb({ dbName: e.target.value })}
                          placeholder="nmfs_annotation_db"
                          className="w-full px-2.5 py-1 rounded-lg border border-bordercol bg-surface font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                          DB Account / User
                        </label>
                        <input
                          type="text"
                          value={draftSpecs.cloudAndDb.dbUser}
                          onChange={(e) => updateCloudDb({ dbUser: e.target.value })}
                          className="w-full px-2.5 py-1 rounded-lg border border-bordercol bg-surface font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                          DB Password (.secrets/ only)
                        </label>
                        <input
                          type="password"
                          value={bridgeDbPassword}
                          onChange={(e) => setBridgeDbPassword(e.target.value)}
                          placeholder={
                            cloudBridgeHealth?.hasSecretEnvPassword
                              ? '✓ Configured in .secrets/cloud_db.env'
                              : 'Sent to local .secrets/ only'
                          }
                          className="w-full px-2.5 py-1 rounded-lg border border-bordercol bg-surface"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                          Starter Effort Tag
                        </label>
                        <input
                          type="text"
                          value={draftSpecs.cloudAndDb.recommendedEffort}
                          onChange={(e) => updateCloudDb({ recommendedEffort: e.target.value })}
                          placeholder="DCLDE_2013"
                          className="w-full px-2.5 py-1 rounded-lg border border-bordercol bg-surface font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                          Schemas
                        </label>
                        <input
                          type="text"
                          value={draftSpecs.cloudAndDb.dbSchemas.join(', ')}
                          onChange={(e) =>
                            updateCloudDb({
                              dbSchemas: e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean)
                            })
                          }
                          className="w-full px-2.5 py-1 rounded-lg border border-bordercol bg-surface font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                          Interactive ERD URL (Optional)
                        </label>
                        <input
                          type="url"
                          value={draftSpecs.cloudAndDb.erdUrl}
                          onChange={(e) => updateCloudDb({ erdUrl: e.target.value })}
                          placeholder="https://... (saved in .user-config only)"
                          className="w-full px-2.5 py-1 rounded-lg border border-bordercol bg-surface font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== STEP 4: PERSONAL SIGN-ON & LIVE STATUS ==================== */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-sm text-ink">
                    Personal Sign-On & Live Connection Lights
                  </span>
                  <InfoDrawer title="Annomate-Style Local Bridge & Sign-On" compact>
                    <p>
                      Double-click <code>Start_MixTape_Bridge.bat</code> in your MixTape folder to connect your browser to your personal <code>gcloud auth login</code> identity and VPN database — keeping zero static keys or passwords in web files.
                    </p>
                    <p>
                      <strong>Troubleshooting:</strong> Ensure your organization VPN is connected. If specific recordings or permissions are missing in <code>nmfs_annotation_db</code>, <strong>ask Dan</strong>!
                    </p>
                  </InfoDrawer>
                </div>

                <button
                  type="button"
                  disabled={busyChecking}
                  onClick={async () => {
                    setBusyChecking(true);
                    await refreshCloudBridgeHealth();
                    setBusyChecking(false);
                  }}
                  className="mt-spring-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-bordercol bg-surface hover:border-primary font-bold text-ink"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-primary ${busyChecking ? 'animate-spin' : ''}`} />
                  <span>Refresh Status</span>
                </button>
              </div>

              {/* 3 Annomate-Style Connection Status Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* 1. Local Bridge */}
                <div className="mt-themed-card p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-ink">1. Local Bridge</span>
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        cloudBridgeHealth?.bridgeOnline ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                  </div>
                  <div className="font-mono text-[11px] font-bold text-ink">
                    {cloudBridgeHealth?.bridgeOnline ? '🟢 Online (127.0.0.1:8765)' : '🟠 Bridge Offline'}
                  </div>
                  <div className="text-[10px] text-muted">
                    {cloudBridgeHealth?.bridgeOnline
                      ? 'Syncing .user-config/ & .secrets/ safely.'
                      : 'Double-click Start_MixTape_Bridge.bat locally.'}
                  </div>
                </div>

                {/* 2. Personal Google Cloud Sign-On */}
                <div className="mt-themed-card p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-ink">2. Personal Cloud Sign-On</span>
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        cloudBridgeHealth?.gcloudSignedIn ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                  </div>
                  <div className="font-mono text-[11px] font-bold text-ink truncate">
                    {cloudBridgeHealth?.gcloudSignedIn
                      ? `🟢 ${cloudBridgeHealth.gcloudAccount}`
                      : '🟠 GCS Auth Needed'}
                  </div>
                  <div className="text-[10px] text-muted">
                    {cloudBridgeHealth?.gcloudSignedIn
                      ? `Project: ${cloudBridgeHealth.gcpProject || 'default ADC'}`
                      : 'Sign in with your @noaa.gov / Google account below.'}
                  </div>
                </div>

                {/* 3. VPN Database */}
                <div className="mt-themed-card p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-ink">3. VPN Database</span>
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        cloudBridgeHealth?.dbConnected ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                  </div>
                  <div className="font-mono text-[11px] font-bold text-ink truncate">
                    {cloudBridgeHealth?.dbConnected
                      ? `🟢 VPN Live · ${cloudBridgeHealth.dbCounts?.annotations?.toLocaleString() ?? 'OK'} rows`
                      : '🟠 DB Offline / Check VPN'}
                  </div>
                  <div className="text-[10px] text-muted line-clamp-2">
                    {cloudBridgeHealth?.dbConnected
                      ? `${cloudBridgeHealth.dbCounts?.deployments ?? 0} deployments · ${cloudBridgeHealth.dbCounts?.efforts ?? 0} efforts`
                      : cloudBridgeHealth?.dbError || 'Connect Cisco AnyConnect VPN & refresh.'}
                  </div>
                </div>
              </div>

              {/* Personal Sign-On Actions */}
              <div className="p-3.5 rounded-xl bg-subtle/50 border border-bordercol space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-ink flex items-center gap-1.5">
                    <LogIn className="w-3.5 h-3.5 text-primary" />
                    Sign In with Your Personal Google Identity (Zero Stored Keys)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await triggerPersonalGcloudLoginViaBridge(
                          draftSpecs.cloudAndDb.bridgeUrl,
                          false
                        );
                        setStatusFeedback(res.message);
                      }}
                      className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-primary text-white font-extrabold"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Personal Google Sign-In</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText('gcloud auth login');
                        setCopiedCmd(true);
                        window.setTimeout(() => setCopiedCmd(false), 1600);
                      }}
                      className="px-2.5 py-1.5 rounded-xl border border-bordercol bg-surface font-mono font-bold text-[11px] inline-flex items-center gap-1"
                    >
                      {copiedCmd ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      <span>gcloud auth login</span>
                    </button>
                  </div>
                </div>

                {/* Browser-only fallback OAuth token */}
                <details className="pt-1">
                  <summary className="text-[11px] font-semibold text-muted cursor-pointer flex items-center gap-1">
                    <KeyRound className="w-3 h-3 text-primary" />
                    Running without local bridge? Paste ephemeral read-only OAuth token (RAM only)
                  </summary>
                  <div className="pt-2 flex gap-2">
                    <input
                      type="password"
                      value={ephemeralBrowserOAuth}
                      onChange={(e) => {
                        setEphemeralBrowserOAuth(e.target.value);
                        setEphemeralCloudToken(e.target.value.trim() || null);
                      }}
                      placeholder="Ephemeral ya29... read-only token (auto-purged on tab close)"
                      className="flex-1 px-2.5 py-1 rounded-lg border border-bordercol bg-surface font-mono"
                    />
                  </div>
                </details>
              </div>

              {/* Live Data Actions (DCLDE_2013 Sample, Reconcile Findings & GCS Probe) */}
              <div className="p-3.5 rounded-xl bg-tertiary/10 border border-tertiary/35 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink">
                    Quick Cloud & Database Verification Actions
                  </span>
                  <InfoDrawer title="Read-Only Data Probes" compact>
                    <p>
                      Executes strictly read-only (<code>SET TRANSACTION READ ONLY</code>) row-capped checks via your local bridge, or loads the recommended <code>DCLDE_2013</code> effort directly into <strong>Explore</strong>.
                    </p>
                  </InfoDrawer>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyChecking}
                    onClick={handleLoadEffortIntoExplore}
                    className="mt-spring-btn px-3 py-1.5 rounded-xl bg-tertiary text-white font-extrabold inline-flex items-center gap-1.5"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>
                      Load {draftSpecs.cloudAndDb.recommendedEffort || 'DCLDE_2013'} into Explore →
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busyChecking}
                    onClick={handleCheckReconcileFindings}
                    className="mt-spring-btn px-3 py-1.5 rounded-xl border border-bordercol bg-surface font-bold text-ink"
                  >
                    Check reconcile.findings
                  </button>

                  <button
                    type="button"
                    disabled={busyChecking}
                    onClick={handleProbeGcsBucket}
                    className="mt-spring-btn px-3 py-1.5 rounded-xl border border-bordercol bg-surface font-bold text-ink"
                  >
                    Test GCS Bucket (&le;{draftSpecs.cloudAndDb.autoclassMaxClips} clips)
                  </button>

                  {safeErdHref && (
                    <a
                      href={safeErdHref}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-spring-btn px-3 py-1.5 rounded-xl border border-primary/40 bg-surface text-primary font-bold inline-flex items-center gap-1"
                    >
                      <span>Open Interactive ERD</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                {previewSummary && (
                  <div className="p-2.5 rounded-lg bg-surface border border-bordercol text-[11px] font-medium text-ink">
                    {previewSummary}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-bordercol bg-subtle/50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
              className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-bordercol bg-surface font-bold disabled:opacity-40"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  'user-specifications.json',
                  JSON.stringify(draftSpecs, null, 2),
                  'application/json'
                )
              }
              title="Download non-secret user-specifications.json for .user-config/"
              className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-bordercol bg-surface font-bold text-muted hover:text-ink"
            >
              <Download className="w-3.5 h-3.5 text-primary" />
              <span>.user-config JSON</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s))}
                className="mt-spring-btn inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-primary text-white font-extrabold shadow-sm"
              >
                <span>Next</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : null}

            <button
              type="button"
              disabled={busyChecking}
              onClick={() => void handleSaveAll(step === 4)}
              className="mt-spring-btn inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-secondary text-slate-950 font-extrabold shadow-sm"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{step === 4 ? 'Save & Done' : 'Save Specs'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
