import React, { useMemo, useState } from 'react';
import { CheckCircle2, Copy, Download, Puzzle, ShieldCheck, X } from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import type { AdapterKind, ExtensionManifest, SharingCode, TrustTier } from '../../types/mixtape';
import {
  buildContextualPromptABundle,
  EMBEDDED_PROMPT_A_INDEPENDENT_REVIEWER,
  EMBEDDED_PROMPT_B_FINAL_SYNTHESIZER
} from '../../engine/extensions/prompts';
import { triggerFileDownload } from '../../engine/exporters';
import { TrustTierBadge } from '../common/Badges';

export const ExtensionBuilderModal: React.FC = () => {
  const {
    extensionWizardOpen,
    setExtensionWizardOpen,
    extensions,
    activeSchemaRef,
    activeSchemaVersion,
    config,
    registerLocalExtension
  } = useMixStore();

  const [tab, setTab] = useState<'registry' | 'builder' | 'ai-review'>('ai-review');
  const [extId, setExtId] = useState('ext-custom-marimo-qaqc');
  const [extName, setExtName] = useState('Custom Feature & QAQC Marimo Handoff Kit');
  const [extVersion, setExtVersion] = useState('1.0.0');
  const [adapterKind, setAdapterKind] = useState<AdapterKind>('handoff_kit');
  const [trustTier, setTrustTier] = useState<TrustTier>('local-user-code');
  const [maxSharing, setMaxSharing] = useState<SharingCode>('ORG_INTERNAL');
  const [serviceDomain, setServiceDomain] = useState('');
  const [warnArchive, setWarnArchive] = useState(true);
  const [cliSnippet, setCliSnippet] = useState('marimo run notebook_scaffold.py');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const builtManifest: ExtensionManifest = useMemo(
    () => ({
      id: extId.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
      name: extName.trim(),
      version: extVersion.trim(),
      adapter_kind: adapterKind,
      trust_tier: trustTier,
      max_sharing_code: maxSharing,
      schema_ref: activeSchemaRef,
      schema_version: activeSchemaVersion,
      service_domain: adapterKind === 'linked_service' ? serviceDomain.trim() || null : null,
      warns_on_cloud_archive_batch: warnArchive,
      qaqc_hook: 'pointblank',
      description: 'Scaffolded via MixTape v2 Extension Builder Wizard.',
      config_template_filename: 'extension_config.yaml',
      config_template_content: `schema_ref: ${activeSchemaRef}\nschema_version: "${activeSchemaVersion}"\nqaqc: pointblank\n`,
      cli_snippet: cliSnippet,
      sop_checklist: [
        'Verify zero hardcoded secrets or private URLs.',
        'Run pointblank QAQC assertions and emit run-receipt.json.'
      ]
    }),
    [
      extId,
      extName,
      extVersion,
      adapterKind,
      trustTier,
      maxSharing,
      activeSchemaRef,
      activeSchemaVersion,
      serviceDomain,
      warnArchive,
      cliSnippet
    ]
  );

  if (!extensionWizardOpen) return null;

  const copyWithFeedback = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Extension Builder and 3-AI Review Prompt Generator"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="mt-themed-card w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 border-b border-bordercol bg-subtle/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Puzzle className="w-5 h-5 text-tertiary" />
            <div>
              <h2 className="font-extrabold text-base text-ink">
                Extension Architecture, Marimo Scaffold & 3-AI PR Review Generator
              </h2>
              <p className="text-xs text-muted">
                Control Plane vs. Data Plane governance (<code>handoff_kit</code>, <code>wasm_sandbox</code>, <code>linked_service</code>).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setExtensionWizardOpen(false)}
            className="p-1.5 rounded-lg hover:bg-surface text-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="px-5 pt-2.5 border-b border-bordercol bg-surface flex gap-2 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('ai-review')}
            className={`px-3 py-1.5 rounded-t-lg border-t border-x ${
              tab === 'ai-review' ? 'bg-canvas border-bordercol text-primary' : 'border-transparent text-muted'
            }`}
          >
            3-AI Review Prompt Generator
          </button>
          <button
            type="button"
            onClick={() => setTab('builder')}
            className={`px-3 py-1.5 rounded-t-lg border-t border-x ${
              tab === 'builder' ? 'bg-canvas border-bordercol text-primary' : 'border-transparent text-muted'
            }`}
          >
            Extension Builder Wizard
          </button>
          <button
            type="button"
            onClick={() => setTab('registry')}
            className={`px-3 py-1.5 rounded-t-lg border-t border-x ${
              tab === 'registry' ? 'bg-canvas border-bordercol text-primary' : 'border-transparent text-muted'
            }`}
          >
            Vetted Registry ({extensions.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {tab === 'ai-review' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/25 space-y-1">
                <div className="font-extrabold text-ink flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-primary" />
                  3-Model Independent Extension PR Audit Protocol
                </div>
                <p className="text-muted">
                  Before submitting a new Extension PR, run <strong>Prompt A</strong> through <strong>2 separate AI models</strong> independently, then feed both outputs into a <strong>3rd AI model</strong> using <strong>Prompt B</strong> and attach the synthesized Markdown report to your PR.
                </p>
              </div>

              {/* Embedded Prompt A */}
              <div className="mt-themed-card p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-sm text-ink">
                    Prompt A — Independent Extension Reviewer (Submit to 2 Separate AI Models)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        copyWithFeedback('promptA', EMBEDDED_PROMPT_A_INDEPENDENT_REVIEWER)
                      }
                      className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-primary text-white font-bold"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedKey === 'promptA' ? 'Copied!' : 'Copy Exact Prompt A'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        copyWithFeedback(
                          'promptABundle',
                          buildContextualPromptABundle(JSON.stringify(builtManifest, null, 2))
                        )
                      }
                      className="px-2.5 py-1 rounded-lg border border-bordercol bg-surface font-semibold"
                    >
                      {copiedKey === 'promptABundle'
                        ? 'Copied Bundle!'
                        : 'Copy Prompt A + Draft Manifest'}
                    </button>
                  </div>
                </div>
                <pre className="p-3 rounded-xl bg-slate-950 text-sky-200 font-mono text-[11px] whitespace-pre-wrap">
                  {EMBEDDED_PROMPT_A_INDEPENDENT_REVIEWER}
                </pre>
              </div>

              {/* Embedded Prompt B */}
              <div className="mt-themed-card p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-sm text-ink">
                    Prompt B — Final Synthesizer (Submit Both Reports to a 3rd AI Model)
                  </span>
                  <button
                    type="button"
                    onClick={() => copyWithFeedback('promptB', EMBEDDED_PROMPT_B_FINAL_SYNTHESIZER)}
                    className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-tertiary text-white font-bold"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedKey === 'promptB' ? 'Copied!' : 'Copy Exact Prompt B'}
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-slate-950 text-emerald-200 font-mono text-[11px] whitespace-pre-wrap">
                  {EMBEDDED_PROMPT_B_FINAL_SYNTHESIZER}
                </pre>
              </div>
            </div>
          )}

          {tab === 'builder' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-muted mb-1">Extension ID</label>
                  <input
                    type="text"
                    value={extId}
                    onChange={(e) => setExtId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-muted mb-1">Extension Name</label>
                  <input
                    type="text"
                    value={extName}
                    onChange={(e) => setExtName(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas"
                  />
                </div>
                <div>
                  <label className="block font-bold text-muted mb-1">Semantic Version</label>
                  <input
                    type="text"
                    value={extVersion}
                    onChange={(e) => setExtVersion(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-muted mb-1">Adapter Kind</label>
                  <select
                    value={adapterKind}
                    onChange={(e) => setAdapterKind(e.target.value as AdapterKind)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-bold"
                  >
                    <option value="handoff_kit">handoff_kit (Local Run Kit)</option>
                    <option value="wasm_sandbox">wasm_sandbox (Browser Isolated)</option>
                    <option value="linked_service">linked_service (Allowlisted Domain)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-muted mb-1">Trust Tier</label>
                  <select
                    value={trustTier}
                    onChange={(e) => setTrustTier(e.target.value as TrustTier)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas"
                  >
                    <option value="local-user-code">local-user-code (Amber)</option>
                    <option value="community-static">community-static (Cerulean)</option>
                    <option value="vetted-org">vetted-org (Green)</option>
                    <option value="external-manual">external-manual (Slate)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-muted mb-1">Max Sharing Scope</label>
                  <select
                    value={maxSharing}
                    onChange={(e) => setMaxSharing(e.target.value as SharingCode)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono"
                  >
                    <option value="PUBLIC">PUBLIC</option>
                    <option value="PUBLIC_DATA_ONLY">PUBLIC_DATA_ONLY</option>
                    <option value="ORG_INTERNAL">ORG_INTERNAL</option>
                    <option value="NOAA_INTERNAL">NOAA_INTERNAL</option>
                  </select>
                </div>
              </div>

              {adapterKind === 'linked_service' && (
                <div>
                  <label className="block font-bold text-muted mb-1">
                    Allowlisted Service Domain (Allowed: {(config.allowlistDomains ?? []).join(', ')})
                  </label>
                  <input
                    type="text"
                    value={serviceDomain}
                    onChange={(e) => setServiceDomain(e.target.value)}
                    placeholder="api.obis.org"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-muted mb-1">
                  CLI / Marimo Runner Snippet
                </label>
                <input
                  type="text"
                  value={cliSnippet}
                  onChange={(e) => setCliSnippet(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono"
                />
              </div>

              <label className="inline-flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={warnArchive}
                  onChange={(e) => setWarnArchive(e.target.checked)}
                />
                Warn before large Cloud Archive / Autoclass batch reads
              </label>

              <pre className="p-3 rounded-xl bg-slate-950 text-emerald-200 font-mono text-[11px] max-h-48 overflow-x-auto">
                {JSON.stringify(builtManifest, null, 2)}
              </pre>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    registerLocalExtension(builtManifest);
                    setTab('registry');
                  }}
                  className="mt-spring-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white font-bold"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Register in Local Workspace
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      `${builtManifest.id}.extension.json`,
                      JSON.stringify(builtManifest, null, 2),
                      'application/json'
                    )
                  }
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-bordercol bg-surface font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Manifest JSON
                </button>
              </div>
            </div>
          )}

          {tab === 'registry' && (
            <div className="space-y-2.5">
              {extensions.map((ext) => (
                <div key={ext.id} className="mt-themed-card p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-sm text-ink">
                      {ext.name}{' '}
                      <span className="font-mono text-xs text-muted">
                        ({ext.id} · v{ext.version})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-subtle font-mono font-bold text-[10px]">
                        {ext.adapter_kind}
                      </span>
                      <TrustTierBadge tier={ext.trust_tier} />
                    </div>
                  </div>
                  <p className="text-muted">{ext.description}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
