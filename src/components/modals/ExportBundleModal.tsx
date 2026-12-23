import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Download,
  FileCode,
  FileText,
  Image,
  Link2,
  PackageCheck,
  Printer,
  ShieldCheck,
  Upload,
  X
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import {
  computeWorkflowSharingScope,
  exportWorkflowDrawioSvg,
  exportWorkflowMarimoPy,
  exportWorkflowMarkdown,
  exportWorkflowRoCrateJson,
  sanitizeWorkflowDatasetBindings,
  serializeToYaml,
  triggerFileDownload
} from '../../engine/exporters';
import { reviewWorkflowMix } from '../../review-engine';
import { SharingCodeBadge } from '../common/Badges';
import { InfoDrawer } from '../common/InfoDrawer';

export const ExportBundleModal: React.FC = () => {
  const {
    exportModalOpen,
    setExportModalOpen,
    myMix,
    catalog,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    activeProfileId,
    config,
    deploySession,
    edgeValidations,
    saveWorkspaceSnapshot,
    importUniversalJsonOrYaml
  } = useMixStore();

  const [importText, setImportText] = useState('');
  const [rawJsonUrl, setRawJsonUrl] = useState(
    'https://raw.githubusercontent.com/YOUR_ORG/YOUR_REPO/main/workflows/example.json'
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const effectiveSharing = computeWorkflowSharingScope(myMix, catalog);
  const isRestrictedScope = effectiveSharing !== 'PUBLIC';
  const [sanitizeBindings, setSanitizeBindings] = useState<boolean>(isRestrictedScope);

  useEffect(() => {
    setSanitizeBindings(effectiveSharing !== 'PUBLIC');
  }, [effectiveSharing]);

  if (!exportModalOpen) return null;

  const exportTargetMix = sanitizeBindings ? sanitizeWorkflowDatasetBindings(myMix) : myMix;

  const activeSchema = schemas.find(
    (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
  );
  const audit = reviewWorkflowMix(exportTargetMix, catalog, activeSchema, edgeValidations);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Multi-Format Export and Universal Importer"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="mt-themed-card w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 border-b border-bordercol bg-subtle/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="font-extrabold text-base text-ink">
              Export & Share Studio Bundle
            </h2>
            <InfoDrawer title="Multi-Format FAIR Export & URI Sanitization" compact>
              <p>
                Export your workflow as JSON, YAML, RO-Crate 1.1, editable <code>.drawio.svg</code>, Markdown + Mermaid, or a runnable Marimo <code>.py</code> notebook.
              </p>
              <p>
                Enabling <strong>Sanitize Bound Dataset URIs</strong> strips local or restricted storage paths so you can safely share clean method templates publicly.
              </p>
            </InfoDrawer>
          </div>
          <button
            type="button"
            onClick={() => setExportModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-surface text-muted"
            aria-label="Close Export Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Sharing Scope & Dataset URI Sanitization Guard */}
          <div className="p-3 rounded-xl bg-subtle/80 border border-bordercol space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-ink flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-primary" />
                Propagated Sharing Governance Scope:
              </span>
              <SharingCodeBadge code={effectiveSharing} />
            </div>
            <label className="flex items-start gap-2 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={sanitizeBindings}
                onChange={(e) => setSanitizeBindings(e.target.checked)}
                className="mt-0.5 accent-primary"
              />
              <span className="text-[11px] text-muted">
                <strong className="text-ink">Sanitize Bound Dataset URIs (Share Clean Method Template Only):</strong>{' '}
                Strips <code>port_bindings</code>, <code>schema_mappings</code>, and custom scratch paths from exported files so internal <code>gs://</code> buckets or deployment paths are never leaked externally.
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  `${exportTargetMix.id}.json`,
                  JSON.stringify(exportTargetMix, null, 2),
                  'application/json'
                )
              }
              className="mt-spring-btn p-3 rounded-xl border border-bordercol bg-surface hover:border-primary text-left flex items-start gap-2.5"
            >
              <Download className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-ink">Workflow Specification (.json)</div>
                <div className="text-[11px] text-muted">
                  Canonical nodes, coordinates, edges & schema version {sanitizeBindings ? '(URIs sanitized)' : ''}.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                const svg = exportWorkflowDrawioSvg(exportTargetMix, catalog, edgeValidations);
                triggerFileDownload(`${exportTargetMix.id}.drawio.svg`, svg, 'image/svg+xml;charset=utf-8');
              }}
              className="mt-spring-btn p-3 rounded-xl border border-bordercol bg-surface hover:border-tertiary text-left flex items-start gap-2.5"
            >
              <Image className="w-4 h-4 text-tertiary shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-ink">Editable Diagram (.drawio.svg)</div>
                <div className="text-[11px] text-muted">
                  Includes stamped <code>{effectiveSharing}</code> governance banner!
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                const md = exportWorkflowMarkdown(exportTargetMix, catalog, edgeValidations, audit.score);
                triggerFileDownload(`${exportTargetMix.id}-FAIR-report.md`, md, 'text/markdown;charset=utf-8');
              }}
              className="mt-spring-btn p-3 rounded-xl border border-bordercol bg-surface hover:border-primary text-left flex items-start gap-2.5"
            >
              <FileText className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-ink">FAIR Provenance Report (.md)</div>
                <div className="text-[11px] text-muted">
                  Includes <code>{effectiveSharing}</code> banner, Mermaid flowchart & QAQC contracts.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                const py = exportWorkflowMarimoPy(exportTargetMix, catalog);
                triggerFileDownload(`${exportTargetMix.id}_marimo.py`, py, 'text/x-python;charset=utf-8');
              }}
              className="mt-spring-btn p-3 rounded-xl border border-bordercol bg-surface hover:border-secondary text-left flex items-start gap-2.5"
            >
              <FileCode className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-ink">Runnable Marimo Notebook (.py)</div>
                <div className="text-[11px] text-muted">
                  Topologically ordered Python cells with <code>{effectiveSharing}</code> header.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                triggerFileDownload(`${exportTargetMix.id}.yaml`, serializeToYaml(exportTargetMix))
              }
              className="mt-spring-btn p-3 rounded-xl border border-bordercol bg-surface hover:border-primary text-left flex items-start gap-2.5"
            >
              <Download className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-ink">YAML Workflow Config (.yaml)</div>
                <div className="text-[11px] text-muted">
                  Human-friendly YAML export {sanitizeBindings ? '(URIs sanitized)' : ''}.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="mt-spring-btn p-3 rounded-xl border border-bordercol bg-surface hover:border-primary text-left flex items-start gap-2.5"
            >
              <Printer className="w-4 h-4 text-muted shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-ink">Print / Save PDF Summary</div>
                <div className="text-[11px] text-muted">Clean print-formatted studio report.</div>
              </div>
            </button>

            {/* Governance-Gated RO-Crate 1.1 Exporter */}
            <button
              type="button"
              onClick={() => {
                const crateJson = exportWorkflowRoCrateJson(
                  exportTargetMix,
                  catalog,
                  deploySession
                );
                triggerFileDownload(
                  'ro-crate-metadata.json',
                  crateJson,
                  'application/ld+json;charset=utf-8'
                );
              }}
              className="mt-spring-btn p-3 rounded-xl border border-bordercol bg-surface hover:border-tertiary text-left flex items-start gap-2.5 sm:col-span-2"
            >
              <PackageCheck className="w-4 h-4 text-tertiary shrink-0 mt-0.5" />
              <div className="flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-ink">
                    FAIR Research Object Crate (<code>ro-crate-metadata.json</code>)
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                      effectiveSharing === 'PUBLIC'
                        ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                        : 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    {effectiveSharing === 'PUBLIC'
                      ? 'Public Archive Cleared'
                      : `${effectiveSharing} · Method-Only Guard`}
                  </span>
                </div>
                <div className="text-[11px] text-muted mt-0.5">
                  W3C / WorkflowHub JSON-LD provenance crate bundling DOIs, human-accepted receipts, calibration advisories, and <code>{effectiveSharing}</code> access rules {sanitizeBindings ? '(URIs sanitized)' : ''}.
                </div>
              </div>
            </button>
          </div>

          {/* All-in-One Workspace Snapshot */}
          <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/25 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-bold text-ink">All-in-One Portable Workspace Bundle</div>
              <div className="text-[11px] text-muted">
                Snapshots your profile, theme, custom tracks, mappings, My Mix, and Studio Manager logs.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const bundle = saveWorkspaceSnapshot();
                triggerFileDownload(
                  `mixtape-workspace-bundle-${new Date().toISOString().slice(0, 10)}.json`,
                  JSON.stringify(bundle, null, 2),
                  'application/json'
                );
                setStatusMsg('Saved snapshot to browser storage & downloaded bundle JSON!');
              }}
              className="mt-spring-btn px-3.5 py-2 rounded-xl bg-primary text-white font-bold"
            >
              Save & Download Bundle
            </button>
          </div>

          {/* Shareable Read-Only ?loadUrl= Peer-Review Link Builder */}
          <div className="p-3.5 rounded-xl bg-subtle/70 border border-bordercol space-y-2">
            <div className="font-bold text-ink flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-tertiary" />
              Zero-Download Peer Review Link Builder (<code>?loadUrl=</code>)
            </div>
            {isRestrictedScope && (
              <div className="p-2 rounded-lg bg-amber-500/15 border border-amber-400/50 text-ink text-[11px] flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Governance Caution ({effectiveSharing}):</strong> Export with <em>Sanitize Bound Dataset URIs</em> enabled before hosting public method templates.
                </span>
              </div>
            )}
            <p className="text-[11px] text-muted">
              Paste a raw HTTPS workflow JSON URL (≤ 2 MB) from an allowlisted host ({(config.allowlistDomains ?? []).slice(0, 4).join(', ')}) to generate a direct read-only preview link.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={rawJsonUrl}
                onChange={(e) => setRawJsonUrl(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface font-mono text-[11px]"
              />
              <button
                type="button"
                onClick={() => {
                  const base =
                    typeof window !== 'undefined'
                      ? `${window.location.origin}${window.location.pathname}`
                      : 'https://your-org.github.io/mixtape/';
                  const shareLink = `${base}?profile=${encodeURIComponent(activeProfileId)}&loadUrl=${encodeURIComponent(rawJsonUrl.trim())}`;
                  void navigator.clipboard?.writeText(shareLink);
                  setStatusMsg('Copied ?loadUrl= peer-review link to clipboard!');
                }}
                className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-tertiary text-white font-bold shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Link
              </button>
            </div>
          </div>

          {/* Universal JSON / YAML Importer */}
          <div className="space-y-2 pt-2 border-t border-bordercol">
            <div className="font-bold text-ink flex items-center gap-1.5">
              <Upload className="w-4 h-4 text-primary" />
              Universal JSON & YAML Importer (Bundle, Mix, Component, Schema, Map, Extension, Theme)
            </div>
            <textarea
              rows={4}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Paste any MixTape .json or .yaml document here..."
              className="w-full p-2.5 rounded-xl border border-bordercol bg-canvas font-mono text-[11px]"
            />
            {statusMsg && <div className="font-bold text-primary">{statusMsg}</div>}
            <button
              type="button"
              onClick={() => {
                const res = importUniversalJsonOrYaml(importText);
                if (res.error) setStatusMsg(`Import Error: ${res.error}`);
                else setStatusMsg(`Successfully imported ${res.importedKind}!`);
              }}
              className="mt-spring-btn px-3.5 py-1.5 rounded-xl bg-secondary text-slate-950 font-bold"
            >
              Import JSON / YAML Document
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
