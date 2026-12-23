import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  ShieldCheck,
  X
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import type {
  CatalogComponent,
  ComponentStatus,
  LifecycleState,
  SharingCode
} from '../../types/mixtape';
import { reviewComponentSpec } from '../../review-engine';
import { serializeToYaml, triggerFileDownload } from '../../engine/exporters';

function bumpPatchOrMinor(ver: string): string {
  const parts = ver.split('.').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '1.1.0';
  return `${parts[0]}.${parts[1] + 1}.0`;
}

export const AddComponentWizardModal: React.FC = () => {
  const {
    addWizardOpen,
    editingComponent,
    closeAddComponentWizard,
    categories,
    catalog,
    activeSchemaRef,
    activeSchemaVersion,
    schemas,
    config,
    registerLocalComponent
  } = useMixStore();

  const activeSchema = schemas.find(
    (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
  );
  const qaqcTracks = catalog.filter((c) => c.is_qaqc);

  const [shortName, setShortName] = useState(editingComponent?.short_name ?? '');
  const [longName, setLongName] = useState(editingComponent?.long_name ?? '');
  const [compId, setCompId] = useState(
    editingComponent ? `${editingComponent.id}` : 'custom-scientific-track-v1'
  );
  const [version, setVersion] = useState(
    editingComponent ? bumpPatchOrMinor(editingComponent.version) : '1.0.0'
  );
  const [category, setCategory] = useState(
    editingComponent?.category ?? categories[0]?.name ?? 'Capture & Detection'
  );
  const [lifecycle, setLifecycle] = useState<LifecycleState>(
    editingComponent ? 'Local Draft' : 'Local Draft'
  );
  const [compStatus, setCompStatus] = useState<ComponentStatus>(
    editingComponent?.status ?? 'draft'
  );
  const [keywordsText, setKeywordsText] = useState<string>(
    editingComponent?.keywords?.join(', ') ?? 'FAIR, pointblank'
  );
  const [sharingCode, setSharingCode] = useState<SharingCode>(
    editingComponent?.default_sharing_code ?? 'ORG_INTERNAL'
  );
  const [description, setDescription] = useState(
    editingComponent?.description ??
      'Standardized processing component with versioned schema contracts and reproducible QAQC.'
  );
  const [inPortName, setInPortName] = useState(
    editingComponent?.inputs[0]?.name ?? 'primary_input'
  );
  const [inSchemaPath, setInSchemaPath] = useState(
    editingComponent?.inputs[0]?.schema_path ?? activeSchema?.fields[0]?.path ?? 'raw.survey.observations'
  );
  const [inMime, setInMime] = useState(
    editingComponent?.inputs[0]?.data_type ?? activeSchema?.fields[0]?.data_type ?? 'text/csv'
  );
  const [outPortName, setOutPortName] = useState(
    editingComponent?.outputs[0]?.name ?? 'processed_output'
  );
  const [outSchemaPath, setOutSchemaPath] = useState(
    editingComponent?.outputs[0]?.schema_path ??
      activeSchema?.fields[1]?.path ??
      activeSchema?.fields[0]?.path ??
      'validated.survey.clean_table'
  );
  const [outMime, setOutMime] = useState(
    editingComponent?.outputs[0]?.data_type ?? activeSchema?.fields[1]?.data_type ?? 'text/csv'
  );

  // DEFAULT: Include a pointblank QAQC step (with explicit uncheck option + picker/creator)
  const [includePointblankQaqc, setIncludePointblankQaqc] = useState<boolean>(true);
  const [qaqcMode, setQaqcMode] = useState<'existing' | 'create_new'>(
    qaqcTracks.length > 0 ? 'existing' : 'create_new'
  );
  const [selectedQaqcId, setSelectedQaqcId] = useState<string>(qaqcTracks[0]?.id ?? '');
  const [newQaqcId, setNewQaqcId] = useState<string>('qaqc-pointblank-custom-v1');
  const [newQaqcRuleNote, setNewQaqcRuleNote] = useState<string>(
    'col_vals_not_null() + col_vals_between() numeric range verification'
  );
  const [readmeMd, setReadmeMd] = useState<string>(
    editingComponent?.metadata?.readme_markdown ??
      '### Methodology & Reproducibility\nDescribe calibration, parameters, and validation checks.'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  // Sync wizard form state whenever opened or switched between Add New vs. Edit Existing
  useEffect(() => {
    if (!addWizardOpen) return;
    setErrorMsg(null);
    setSavedSuccess(false);
    if (editingComponent) {
      setShortName(editingComponent.short_name);
      setLongName(editingComponent.long_name);
      setCompId(editingComponent.id);
      setVersion(bumpPatchOrMinor(editingComponent.version));
      setCategory(editingComponent.category);
      setLifecycle('Local Draft');
      setCompStatus(editingComponent.status);
      setKeywordsText(editingComponent.keywords?.join(', ') ?? 'FAIR');
      setSharingCode(editingComponent.default_sharing_code ?? 'ORG_INTERNAL');
      setDescription(editingComponent.description);
      setInPortName(editingComponent.inputs[0]?.name ?? 'primary_input');
      setInSchemaPath(
        editingComponent.inputs[0]?.schema_path ??
          activeSchema?.fields[0]?.path ??
          'raw.survey.observations'
      );
      setInMime(editingComponent.inputs[0]?.data_type ?? 'text/csv');
      setOutPortName(editingComponent.outputs[0]?.name ?? 'processed_output');
      setOutSchemaPath(
        editingComponent.outputs[0]?.schema_path ??
          activeSchema?.fields[0]?.path ??
          'validated.survey.clean_table'
      );
      setOutMime(editingComponent.outputs[0]?.data_type ?? 'text/csv');
      setIncludePointblankQaqc(
        Boolean(editingComponent.is_qaqc || editingComponent.linked_qaqc.length > 0)
      );
      if (editingComponent.linked_qaqc[0]) {
        setQaqcMode('existing');
        setSelectedQaqcId(editingComponent.linked_qaqc[0]);
      }
      setReadmeMd(
        editingComponent.metadata?.readme_markdown ??
          '### Methodology & Reproducibility\nDescribe calibration, parameters, and validation checks.'
      );
    } else {
      setShortName('');
      setLongName('');
      setCompId('custom-scientific-track-v1');
      setVersion('1.0.0');
      setCategory(categories[0]?.name ?? '1. Sensor & Field Collection');
      setLifecycle('Local Draft');
      setCompStatus('draft');
      setKeywordsText('FAIR, pointblank');
      setSharingCode('ORG_INTERNAL');
      setDescription(
        'Standardized processing component with versioned schema contracts and reproducible QAQC.'
      );
      setInPortName('primary_input');
      setInSchemaPath(activeSchema?.fields[0]?.path ?? 'raw.survey.observations');
      setInMime(activeSchema?.fields[0]?.data_type ?? 'text/csv');
      setOutPortName('processed_output');
      setOutSchemaPath(
        activeSchema?.fields[1]?.path ??
          activeSchema?.fields[0]?.path ??
          'validated.survey.clean_table'
      );
      setOutMime(activeSchema?.fields[1]?.data_type ?? 'text/csv');
      setIncludePointblankQaqc(true);
      setQaqcMode(qaqcTracks.length > 0 ? 'existing' : 'create_new');
      setSelectedQaqcId(qaqcTracks[0]?.id ?? '');
      setReadmeMd(
        '### Methodology & Reproducibility\nDescribe calibration, parameters, and validation checks.'
      );
    }
  }, [addWizardOpen, editingComponent]);

  const builtComponent: CatalogComponent = useMemo(() => {
    const linkedQaqc = includePointblankQaqc
      ? [qaqcMode === 'existing' && selectedQaqcId ? selectedQaqcId : newQaqcId]
      : [];

    const preservedExtraInputs = editingComponent ? editingComponent.inputs.slice(1) : [];
    const preservedExtraOutputs = editingComponent ? editingComponent.outputs.slice(1) : [];

    const parsedKeywords = keywordsText
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    if (compStatus === 'retired' && !parsedKeywords.includes('retired')) {
      parsedKeywords.push('retired');
    }

    return {
      id: compId.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
      short_name: shortName.trim() || 'New Track',
      long_name: longName.trim() || shortName.trim() || 'New Scientific Component Track',
      version: version.trim(),
      category,
      status: compStatus,
      lifecycle,
      description,
      keywords:
        parsedKeywords.length > 0
          ? parsedKeywords
          : ['FAIR', includePointblankQaqc ? 'pointblank' : 'workflow'],
      citations: editingComponent?.citations ?? [],
      schema_ref: activeSchemaRef,
      schema_version: activeSchemaVersion,
      extension_id: editingComponent?.extension_id ?? null,
      default_sharing_code: sharingCode,
      is_qaqc: editingComponent?.is_qaqc ?? false,
      qaqc_framework: includePointblankQaqc
        ? editingComponent?.qaqc_framework || 'pointblank'
        : null,
      inputs: [
        {
          name: inPortName.trim(),
          schema_path: inSchemaPath,
          data_type: inMime,
          required: editingComponent?.inputs[0]?.required ?? true,
          description: editingComponent?.inputs[0]?.description ?? 'Typed input contract'
        },
        ...preservedExtraInputs
      ],
      outputs: [
        {
          name: outPortName.trim(),
          schema_path: outSchemaPath,
          data_type: outMime,
          required: editingComponent?.outputs[0]?.required ?? true,
          description: editingComponent?.outputs[0]?.description ?? 'Typed output contract'
        },
        ...preservedExtraOutputs
      ],
      linked_qaqc: linkedQaqc,
      metadata: {
        ...(editingComponent?.metadata ?? {}),
        submitted_by: editingComponent?.metadata?.submitted_by || 'Local Researcher',
        readme_markdown: readmeMd
      }
    };
  }, [
    editingComponent,
    compId,
    shortName,
    longName,
    version,
    category,
    compStatus,
    keywordsText,
    lifecycle,
    sharingCode,
    description,
    includePointblankQaqc,
    qaqcMode,
    selectedQaqcId,
    newQaqcId,
    activeSchemaRef,
    activeSchemaVersion,
    inPortName,
    inSchemaPath,
    inMime,
    outPortName,
    outSchemaPath,
    outMime,
    readmeMd
  ]);

  const audit = useMemo(() => reviewComponentSpec(builtComponent), [builtComponent]);

  if (!addWizardOpen) return null;

  const handleSave = () => {
    setErrorMsg(null);
    if (includePointblankQaqc && qaqcMode === 'create_new') {
      const companionQaqc: CatalogComponent = {
        id: newQaqcId.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
        short_name: `${builtComponent.short_name} QAQC`,
        long_name: `Pointblank QAQC Validator for ${builtComponent.short_name}`,
        version: '1.0.0',
        category: categories.find((c) => c.name.toLowerCase().includes('qaqc'))?.name || category,
        status: 'draft',
        lifecycle: 'Local Draft',
        description: `Auto-scaffolded pointblank QAQC step: ${newQaqcRuleNote}`,
        keywords: ['pointblank', 'QAQC'],
        citations: ['https://rstudio.github.io/pointblank/'],
        schema_ref: activeSchemaRef,
        schema_version: activeSchemaVersion,
        extension_id: 'ext-wasm-pointblank-validator',
        default_sharing_code: sharingCode,
        is_qaqc: true,
        qaqc_framework: 'pointblank',
        inputs: [
          {
            name: 'table_to_validate',
            schema_path: outSchemaPath,
            data_type: outMime,
            required: true,
            description: 'Output from upstream component'
          }
        ],
        outputs: [
          {
            name: 'validated_table',
            schema_path: outSchemaPath,
            data_type: outMime,
            required: true,
            description: 'Pointblank-verified output'
          }
        ],
        linked_qaqc: [],
        metadata: {
          submitted_by: 'Local Researcher',
          readme_markdown: `### Pointblank Assertions\n${newQaqcRuleNote}`
        }
      };
      registerLocalComponent(companionQaqc, null);
    }

    const res = registerLocalComponent(builtComponent, editingComponent);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Validation error');
      return;
    }
    setSavedSuccess(true);
  };

  const issueUrl = `${config.repository.issuesUrl}/new?title=${encodeURIComponent(
    `[Track] ${builtComponent.long_name} (${builtComponent.id}@${builtComponent.version})`
  )}&body=${encodeURIComponent(`${audit.markdownSummary}\n\n\`\`\`json\n${JSON.stringify(builtComponent, null, 2)}\n\`\`\``)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Component Track Wizard"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="mt-themed-card w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-bordercol bg-subtle/60 flex items-center justify-between">
          <div>
            <h2 className="font-extrabold text-base text-ink">
              {editingComponent
                ? `Edit Track as New Version (Base: ${editingComponent.id}@${editingComponent.version})`
                : 'Add New Scientific Track Wizard'}
            </h2>
            <p className="text-xs text-muted">
              Enforces immutable version/ID provenance, lifecycle badges, and default <code>pointblank</code> QAQC hooks.
            </p>
          </div>
          <button
            type="button"
            onClick={closeAddComponentWizard}
            className="p-1.5 rounded-lg hover:bg-surface text-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {editingComponent && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 font-medium">
              <strong>Immutable Provenance Enforced:</strong> Editing an existing track requires a new semantic version (auto-bumped to <code>{version}</code>) or a new Component ID/Name so historical workflows never break silently.
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {savedSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Saved to local Catalog ({builtComponent.id} v{builtComponent.version})!
              </span>
              <button
                type="button"
                onClick={closeAddComponentWizard}
                className="px-3 py-1 rounded-lg bg-emerald-700 text-white"
              >
                Return to Studio
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-muted mb-1">Short Name *</label>
              <input
                type="text"
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                placeholder="e.g., Whistle Detector"
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas"
              />
            </div>
            <div>
              <label className="block font-bold text-muted mb-1">Component ID *</label>
              <input
                type="text"
                value={compId}
                onChange={(e) => setCompId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-muted mb-1">Semantic Version *</label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-muted mb-1">Lifecycle Badge</label>
              <select
                value={lifecycle}
                onChange={(e) => setLifecycle(e.target.value as LifecycleState)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-semibold"
              >
                <option value="Local Draft">Local Draft</option>
                <option value="Under Review">Under Review</option>
                <option value="Community Verified">Community Verified</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-muted mb-1">Full Descriptive Title *</label>
              <input
                type="text"
                value={longName}
                onChange={(e) => setLongName(e.target.value)}
                placeholder="e.g., Standardized Survey Feature Extractor"
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas"
              />
            </div>
            <div>
              <label className="block font-bold text-muted mb-1">Category & Sharing Scope</label>
              <div className="flex gap-1.5">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="flex-1 px-2 py-1.5 rounded-lg border border-bordercol bg-canvas"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={sharingCode}
                  onChange={(e) => setSharingCode(e.target.value as SharingCode)}
                  className="px-2 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono text-[11px]"
                >
                  <option value="PUBLIC">PUBLIC</option>
                  <option value="PUBLIC_DATA_ONLY">PUBLIC_DATA_ONLY</option>
                  <option value="ORG_INTERNAL">ORG_INTERNAL</option>
                  <option value="NOAA_INTERNAL">NOAA_INTERNAL</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-bold text-muted mb-1">Status & Component Tags</label>
              <div className="flex gap-1.5">
                <select
                  value={compStatus}
                  onChange={(e) => setCompStatus(e.target.value as ComponentStatus)}
                  className="px-2 py-1.5 rounded-lg border border-bordercol bg-canvas font-semibold"
                >
                  <option value="draft">Draft</option>
                  <option value="pilot">Pilot</option>
                  <option value="tested">Tested</option>
                  <option value="retired">Retired</option>
                </select>
                <input
                  type="text"
                  value={keywordsText}
                  onChange={(e) => setKeywordsText(e.target.value)}
                  placeholder="Tags (comma-separated, e.g., retired)"
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block font-bold text-muted mb-1">Scientific Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas"
            />
          </div>

          {/* Primary Input & Output Contract */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-xl bg-subtle/50 border border-bordercol">
            <div className="space-y-2">
              <div className="font-bold text-primary">Input Port Contract</div>
              <input
                type="text"
                value={inPortName}
                onChange={(e) => setInPortName(e.target.value)}
                placeholder="Port handle name"
                className="w-full px-2 py-1 rounded border border-bordercol bg-surface font-mono"
              />
              <select
                value={inSchemaPath}
                onChange={(e) => {
                  setInSchemaPath(e.target.value);
                  const f = activeSchema?.fields.find((fl) => fl.path === e.target.value);
                  if (f) setInMime(f.data_type);
                }}
                className="w-full px-2 py-1 rounded border border-bordercol bg-surface font-mono"
              >
                {(activeSchema?.fields ?? []).map((f) => (
                  <option key={f.path} value={f.path}>
                    {f.path} ({f.data_type})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="font-bold text-tertiary">Output Port Contract</div>
              <input
                type="text"
                value={outPortName}
                onChange={(e) => setOutPortName(e.target.value)}
                placeholder="Output handle name"
                className="w-full px-2 py-1 rounded border border-bordercol bg-surface font-mono"
              />
              <select
                value={outSchemaPath}
                onChange={(e) => {
                  setOutSchemaPath(e.target.value);
                  const f = activeSchema?.fields.find((fl) => fl.path === e.target.value);
                  if (f) setOutMime(f.data_type);
                }}
                className="w-full px-2 py-1 rounded border border-bordercol bg-surface font-mono"
              >
                {(activeSchema?.fields ?? []).map((f) => (
                  <option key={f.path} value={f.path}>
                    {f.path} ({f.data_type})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* DEFAULT POINTBLANK QAQC SECTION */}
          <div className="p-3.5 rounded-xl bg-teal-50/80 border border-teal-300 space-y-2.5">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-bold text-teal-950 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-700" />
                Include Pointblank QAQC Validation Step (Recommended Default)
              </span>
              <input
                type="checkbox"
                checked={includePointblankQaqc}
                onChange={(e) => setIncludePointblankQaqc(e.target.checked)}
                className="w-4 h-4 accent-teal-700"
              />
            </label>

            {includePointblankQaqc ? (
              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="radio"
                      checked={qaqcMode === 'existing'}
                      onChange={() => setQaqcMode('existing')}
                    />
                    <span>Pick Existing Catalog QAQC</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="radio"
                      checked={qaqcMode === 'create_new'}
                      onChange={() => setQaqcMode('create_new')}
                    />
                    <span>Auto-Create Companion Pointblank QAQC Track</span>
                  </label>
                </div>

                {qaqcMode === 'existing' && qaqcTracks.length > 0 ? (
                  <select
                    value={selectedQaqcId}
                    onChange={(e) => setSelectedQaqcId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-teal-300 bg-white font-mono"
                  >
                    {qaqcTracks.map((qt) => (
                      <option key={qt.id} value={qt.id}>
                        {qt.short_name} ({qt.id})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newQaqcId}
                      onChange={(e) => setNewQaqcId(e.target.value)}
                      placeholder="Companion QAQC ID"
                      className="px-2.5 py-1.5 rounded-lg border border-teal-300 bg-white font-mono"
                    />
                    <input
                      type="text"
                      value={newQaqcRuleNote}
                      onChange={(e) => setNewQaqcRuleNote(e.target.value)}
                      placeholder="Pointblank assertions..."
                      className="px-2.5 py-1.5 rounded-lg border border-teal-300 bg-white"
                    />
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-amber-900">
                QAQC unchecked: Track can still be saved locally, with an advisory reminder in the Review Markdown summary.
              </p>
            )}
          </div>

          {/* Generated GitHub Issue Review Markdown Preview */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-ink">
                Generated GitHub Issue Review Summary (Score: {audit.score}/100)
              </span>
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(audit.markdownSummary)}
                className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Review Markdown
              </button>
            </div>
            <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto max-h-40">
              {audit.markdownSummary}
            </pre>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-bordercol bg-subtle/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  `${builtComponent.id}.json`,
                  JSON.stringify(builtComponent, null, 2),
                  'application/json'
                )
              }
              className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-bordercol bg-surface font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              JSON
            </button>
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(`${builtComponent.id}.yaml`, serializeToYaml(builtComponent))
              }
              className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-bordercol bg-surface font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              YAML
            </button>
            {config.templateSandboxMode ? (
              <span className="text-[11px] text-amber-900 font-medium">
                GitHub Issue submission gated in Template Sandbox Mode
              </span>
            ) : (
              <a
                href={issueUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open GitHub Issue
              </a>
            )}
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="mt-spring-btn px-4 py-2 rounded-xl bg-primary text-white font-bold shadow-sm"
          >
            Save to Local Catalog
          </button>
        </div>
      </div>
    </div>
  );
};
