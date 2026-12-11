import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileUp,
  Lock,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { isTemplateSandboxLocked } from '../../domain/loader';
import { triggerBrowserDownload } from '../../engine/exporters';
import {
  buildComponentIssueUrl,
  buildWishlistIssueUrl,
  buildWorkflowIssueUrl,
} from '../../engine/githubSubmits';
import { auditWorkflow, reviewComponent } from '../../review-engine';
import { useMixStore } from '../../store/useMixStore';
import {
  CatalogComponent,
  ComponentStatus,
  IOPort,
  StudioTab,
  WishlistItem,
  WorkflowDefinition,
} from '../../types/mixtape';
import { InfoDrawerTrigger } from '../common/InfoToggle';
import { FairScoreBadge } from '../common/StatusAndCategoryBadges';

export const SubmissionStudioView: React.FC<{
  initialMode?: StudioTab['submissionMode'];
}> = ({ initialMode = 'component' }) => {
  const {
    config,
    categories,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    ruleset,
    catalog,
    myMix,
    upsertCatalogComponent,
    loadWorkflowIntoMix,
    openCatalogComponentTab,
    openFullMixInStudio,
    addWishlistItem,
    setConfigModalOpen,
  } = useMixStore();

  const sandboxLocked = isTemplateSandboxLocked(config);

  const [mode, setMode] = useState<NonNullable<StudioTab['submissionMode']>>(initialMode);

  // Submitter Attribution (packaged into pre-filled GitHub Issue)
  const [submitterName, setSubmitterName] = useState('');
  const [submitterEmail, setSubmitterEmail] = useState('');
  const [submitterComments, setSubmitterComments] = useState('');

  // Component Builder State
  const [compId, setCompId] = useState('pam-custom-detector-v1');
  const [shortName, setShortName] = useState('Custom Acoustic Step');
  const [longName, setLongName] = useState('Custom Passive Acoustic Processing Module');
  const [version, setVersion] = useState('1.0.0');
  const [category, setCategory] = useState(categories[0]?.name ?? 'Process Raw Audio Data');
  const [status, setStatus] = useState<ComponentStatus>('pilot');
  const [description, setDescription] = useState(
    'Processes calibrated passive acoustic recordings to extract standardized bioacoustic metrics.'
  );
  const [keywordsRaw, setKeywordsRaw] = useState('passive acoustics, detector, NOAA PAM');
  const [citationsRaw, setCitationsRaw] = useState('https://doi.org/10.xxxx/example');
  const [repoUrl, setRepoUrl] = useState('https://github.com/example/pam-module');
  const [readmeMarkdown, setReadmeMarkdown] = useState(
    '### Methodology Overview\nDescribe FFT windowing, sampling rate assumptions, calibration requirements, and output format.'
  );
  const [linkedQaqc, setLinkedQaqc] = useState<string[]>(['qaqc-clipping-check-v1']);
  const [inputs, setInputs] = useState<IOPort[]>([
    {
      name: 'raw_acoustic_files',
      schema_path: 'deployment.audio.raw_wav',
      data_type: 'audio/wav',
      required: true,
      description: 'Input calibrated WAV or XFLAC recordings',
    },
  ]);
  const [outputs, setOutputs] = useState<IOPort[]>([
    {
      name: 'verified_annotations',
      schema_path: 'core.annotations.verified',
      data_type: 'application/vnd.nmfs.annotations+json',
      required: true,
      description: 'Standardized detection output',
    },
  ]);

  // Wishlist State (flexible relaxed fields + emphasized open-ended comment box)
  const [wishTitle, setWishTitle] = useState('');
  const [wishType, setWishType] = useState<'component' | 'workflow'>('component');
  const [wishCategory, setWishCategory] = useState(categories[0]?.name ?? '');
  const [wishComments, setWishComments] = useState('');
  const [wishInputs, setWishInputs] = useState('');
  const [wishOutputs, setWishOutputs] = useState('');

  // Raw JSON Paste / Upload State
  const [rawJsonInput, setRawJsonInput] = useState('');
  const [jsonStatusMsg, setJsonStatusMsg] = useState<string | null>(null);
  const jsonFileRef = useRef<HTMLInputElement>(null);

  const activeSchema = useMemo(
    () =>
      schemas.find(
        (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
      ) ?? schemas[0],
    [schemas, activeSchemaRef, activeSchemaVersion]
  );

  const qaqcCatalogOptions = useMemo(
    () => catalog.filter((c) => c.category.toLowerCase().includes('qaqc')),
    [catalog]
  );

  const draftComponent: CatalogComponent = useMemo(
    () => ({
      id: compId.trim(),
      short_name: shortName.trim(),
      long_name: longName.trim(),
      version: version.trim(),
      category,
      status,
      description: description.trim(),
      keywords: keywordsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      citations: citationsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      schema_ref: activeSchemaRef,
      schema_version: activeSchemaVersion,
      inputs,
      outputs,
      linked_qaqc: linkedQaqc,
      metadata: {
        submitted_by: submitterName.trim() || 'Community Contributor',
        reviewed_by: '',
        related_issues: [],
        readme_markdown: readmeMarkdown,
        settings_files: [],
        links: repoUrl.trim() ? [{ label: 'Source Repository', url: repoUrl.trim() }] : [],
        image_url: null,
      },
    }),
    [
      compId,
      shortName,
      longName,
      version,
      category,
      status,
      description,
      keywordsRaw,
      citationsRaw,
      activeSchemaRef,
      activeSchemaVersion,
      inputs,
      outputs,
      linkedQaqc,
      submitterName,
      readmeMarkdown,
      repoUrl,
    ]
  );

  const compReview = useMemo(
    () => reviewComponent(draftComponent, ruleset, activeSchema),
    [draftComponent, ruleset, activeSchema]
  );

  const mixAudit = useMemo(
    () => auditWorkflow(myMix, catalog, activeSchema),
    [myMix, catalog, activeSchema]
  );

  const compSubmissionLinks = useMemo(
    () =>
      buildComponentIssueUrl(config, draftComponent, compReview, {
        name: submitterName,
        email: submitterEmail,
        comments: submitterComments,
      }),
    [config, draftComponent, compReview, submitterName, submitterEmail, submitterComments]
  );

  const mixSubmissionLinks = useMemo(
    () =>
      buildWorkflowIssueUrl(config, myMix, mixAudit, {
        name: submitterName,
        email: submitterEmail,
        comments: submitterComments,
      }),
    [config, myMix, mixAudit, submitterName, submitterEmail, submitterComments]
  );

  const handleRawJsonImport = () => {
    try {
      const parsed = JSON.parse(rawJsonInput);
      // Unwrap exported bundle if needed
      const target = parsed.workflow ?? parsed.component ?? parsed;
      if (target.id && target.short_name && Array.isArray(target.inputs)) {
        const comp = target as CatalogComponent;
        upsertCatalogComponent(comp);
        setJsonStatusMsg(`Loaded component "${comp.short_name}" (${comp.id}) into Catalog!`);
        openCatalogComponentTab(comp.id);
      } else if (target.id && Array.isArray(target.nodes) && Array.isArray(target.edges)) {
        const wf = target as WorkflowDefinition;
        loadWorkflowIntoMix(wf);
        setJsonStatusMsg(`Loaded workflow "${wf.name}" into My Mix!`);
        openFullMixInStudio();
      } else {
        setJsonStatusMsg(
          'Unrecognized JSON shape: expected a Catalog Component (id, short_name, inputs[]) or Workflow (id, nodes[], edges[]).'
        );
      }
    } catch (err) {
      setJsonStatusMsg(
        `JSON Parse Error: ${err instanceof Error ? err.message : 'Invalid syntax'}`
      );
    }
  };

  return (
    <div className="h-full overflow-y-auto p-6 space-y-5 text-xs">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2">
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Create, Import &amp; Submit
          </h1>
          <InfoDrawerTrigger>
            Runs a 100% browser-local FAIR review (<code>/review-rules/default-rules.json</code>) with zero external AI keys. Save items locally, download JSON files, or submit to your configured GitHub repository.
          </InfoDrawerTrigger>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 gap-1">
          {(
            [
              ['component', 'New Component'],
              ['workflow', 'Share My Mix'],
              ['json-import', 'Upload / Paste JSON'],
              ['wishlist', 'Wishlist Request'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                mode === m
                  ? 'bg-white dark:bg-slate-800 text-catalog-600 dark:text-catalog-400 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* MODE A: GUIDED COMPONENT BUILDER + LIVE REVIEW SIDEBAR */}
      {mode === 'component' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <div className="xl:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold mb-1">Component ID (`kebab-v1`)</label>
                <input
                  value={compId}
                  onChange={(e) => setCompId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Short Name</label>
                <input
                  value={shortName}
                  onChange={(e) => setShortName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">SemVer Version</label>
                <input
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-1">
                <label className="block font-semibold mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Lifecycle Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ComponentStatus)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
                >
                  <option value="tested">tested</option>
                  <option value="pilot">pilot</option>
                  <option value="draft">draft</option>
                  <option value="retired">retired</option>
                  <option value="unknown">unknown</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Long Descriptive Title</label>
                <input
                  value={longName}
                  onChange={(e) => setLongName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Scientific Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold mb-1">Keywords (comma-separated)</label>
                <input
                  value={keywordsRaw}
                  onChange={(e) => setKeywordsRaw(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Citations / DOIs (comma-separated)</label>
                <input
                  value={citationsRaw}
                  onChange={(e) => setCitationsRaw(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Code Repository / Docs URL</label>
                <input
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                />
              </div>
            </div>

            {/* Inputs & Outputs Editors */}
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase tracking-wider text-slate-500">
                  Input Ports (`{activeSchemaRef}@{activeSchemaVersion}`)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setInputs([
                      ...inputs,
                      {
                        name: `input_${inputs.length + 1}`,
                        schema_path: activeSchema.fields[0]?.path ?? 'deployment.audio.raw_wav',
                        data_type: 'application/json',
                        required: true,
                        description: 'Input port',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-catalog-600 dark:text-catalog-400 font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Input
                </button>
              </div>
              {inputs.map((inp, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    value={inp.name}
                    onChange={(e) =>
                      setInputs(inputs.map((p, i) => (i === idx ? { ...p, name: e.target.value } : p)))
                    }
                    placeholder="port_name"
                    className="col-span-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-mono"
                  />
                  <input
                    list="active-schema-paths"
                    value={inp.schema_path}
                    onChange={(e) =>
                      setInputs(
                        inputs.map((p, i) => (i === idx ? { ...p, schema_path: e.target.value } : p))
                      )
                    }
                    placeholder="schema_path"
                    className="col-span-5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-mono"
                  />
                  <input
                    value={inp.data_type}
                    onChange={(e) =>
                      setInputs(
                        inputs.map((p, i) => (i === idx ? { ...p, data_type: e.target.value } : p))
                      )
                    }
                    placeholder="MIME type"
                    className="col-span-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setInputs(inputs.filter((_, i) => i !== idx))}
                    className="col-span-1 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase tracking-wider text-slate-500">
                  Output Ports
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setOutputs([
                      ...outputs,
                      {
                        name: `output_${outputs.length + 1}`,
                        schema_path: activeSchema.fields[0]?.path ?? 'products.acoustic.spl_netcdf',
                        data_type: 'application/json',
                        required: true,
                        description: 'Output port',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Output
                </button>
              </div>
              {outputs.map((out, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    value={out.name}
                    onChange={(e) =>
                      setOutputs(
                        outputs.map((p, i) => (i === idx ? { ...p, name: e.target.value } : p))
                      )
                    }
                    placeholder="port_name"
                    className="col-span-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-mono"
                  />
                  <input
                    list="active-schema-paths"
                    value={out.schema_path}
                    onChange={(e) =>
                      setOutputs(
                        outputs.map((p, i) => (i === idx ? { ...p, schema_path: e.target.value } : p))
                      )
                    }
                    placeholder="schema_path"
                    className="col-span-5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-mono"
                  />
                  <input
                    value={out.data_type}
                    onChange={(e) =>
                      setOutputs(
                        outputs.map((p, i) => (i === idx ? { ...p, data_type: e.target.value } : p))
                      )
                    }
                    placeholder="MIME type"
                    className="col-span-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setOutputs(outputs.filter((_, i) => i !== idx))}
                    className="col-span-1 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <datalist id="active-schema-paths">
                {activeSchema.fields.map((f) => (
                  <option key={f.path} value={f.path} />
                ))}
              </datalist>
            </div>

            {/* Linked QAQC Multi-Select & README */}
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="block font-semibold">Linked QAQC Modules</label>
              <div className="flex flex-wrap gap-1.5">
                {qaqcCatalogOptions.map((q) => {
                  const checked = linkedQaqc.includes(q.id);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() =>
                        setLinkedQaqc(
                          checked ? linkedQaqc.filter((x) => x !== q.id) : [...linkedQaqc, q.id]
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                        checked
                          ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      {checked ? '✓ ' : '+ '}
                      {q.short_name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Methodology README (Markdown)</label>
              <textarea
                rows={3}
                value={readmeMarkdown}
                onChange={(e) => setReadmeMarkdown(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono"
              />
            </div>

            {/* Submitter Packaging */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <input
                value={submitterName}
                onChange={(e) => setSubmitterName(e.target.value)}
                placeholder="Submitter Name / Lab"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
              />
              <input
                value={submitterEmail}
                onChange={(e) => setSubmitterEmail(e.target.value)}
                placeholder="Contact Email (for moderators)"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
              />
              <input
                value={submitterComments}
                onChange={(e) => setSubmitterComments(e.target.value)}
                placeholder="Reviewer notes / PR context"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  upsertCatalogComponent(draftComponent);
                  openCatalogComponentTab(draftComponent.id);
                }}
                className="rounded-xl bg-catalog-500 hover:bg-catalog-600 text-white font-semibold px-4 py-2"
              >
                Save to Local Catalog &amp; Preview
              </button>
              {sandboxLocked ? (
                <button
                  type="button"
                  onClick={() => setConfigModalOpen(true)}
                  title="GitHub Issue submission is locked in Template Sandbox Mode"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold px-4 py-2"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Unlock GitHub Submit (Set Repo in Config)
                </button>
              ) : (
                <a
                  href={compSubmissionLinks.issueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold px-4 py-2"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Submit via GitHub Issue
                </a>
              )}
              <button
                type="button"
                onClick={() =>
                  triggerBrowserDownload(
                    `${draftComponent.id}-submission.json`,
                    compSubmissionLinks.jsonBundle,
                    'application/json'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                Download Submission JSON
              </button>
            </div>
          </div>

          {/* LIVE PRELIMINARY FAIR REVIEW ENGINE PANEL */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <Sparkles className="w-4 h-4 text-catalog-500" />
                <span>Pre-Submission FAIR Audit</span>
              </div>
              <FairScoreBadge score={compReview.overallScore} />
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['findable', 'accessible', 'interoperable', 'reproducible'] as const).map((dim) => (
                <div
                  key={dim}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2.5"
                >
                  <div className="capitalize text-[10px] text-slate-500">{dim}</div>
                  <div className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                    {compReview.dimensionScores[dim]}%
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {compReview.findings.map((f) => (
                <div
                  key={f.ruleId}
                  className={`rounded-xl border p-2.5 space-y-1 ${
                    f.passed
                      ? 'border-emerald-500/20 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300'
                      : f.severity === 'error'
                        ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-200'
                        : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    {f.passed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{f.title}</span>
                  </div>
                  {!f.passed && (
                    <>
                      <p className="text-[11px] opacity-90">{f.message}</p>
                      <p className="text-[10px] opacity-75 italic">Tip: {f.recommendation}</p>
                    </>
                  )}
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              Warnings never block submission—they are packaged transparently into the GitHub Issue for moderator review.
            </p>
          </div>
        </div>
      )}

      {/* MODE B: SHARE WORKFLOW (MY MIX) TO COMMUNITY */}
      {mode === 'workflow' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4 max-w-3xl">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Submit `{myMix.name}` to Community Workflows (`/workflows`)
          </h2>
          <p className="text-slate-600 dark:text-slate-300">
            Packages `{myMix.nodes.length}` steps, `{myMix.edges.length}` connections, coordinates, schema version (`{myMix.schema_ref}@{myMix.schema_version}`), and preliminary audit score (**{mixAudit.overallHealthScore}/100**) into a GitHub Issue &amp; downloadable JSON file.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              value={submitterName}
              onChange={(e) => setSubmitterName(e.target.value)}
              placeholder="Your Name / Research Team"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <input
              value={submitterEmail}
              onChange={(e) => setSubmitterEmail(e.target.value)}
              placeholder="Email (optional)"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>
          <textarea
            rows={3}
            value={submitterComments}
            onChange={(e) => setSubmitterComments(e.target.value)}
            placeholder="Describe the deployment context, target species/soundscape, or benchmark dataset..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            {sandboxLocked ? (
              <button
                type="button"
                onClick={() => setConfigModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold px-4 py-2"
              >
                <Lock className="w-3.5 h-3.5" />
                Unlock GitHub Submit (Set Repo in Config)
              </button>
            ) : (
              <a
                href={mixSubmissionLinks.issueUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-mix-500 hover:bg-mix-600 text-slate-950 font-semibold px-4 py-2"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Pre-Filled GitHub Issue
              </a>
            )}
            <button
              onClick={() =>
                triggerBrowserDownload(
                  `${myMix.id}-submission.json`,
                  mixSubmissionLinks.jsonBundle,
                  'application/json'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              Download Workflow Submission `.json`
            </button>
          </div>
        </div>
      )}

      {/* MODE C: UPLOAD OR PASTE RAW JSON */}
      {mode === 'json-import' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4 max-w-3xl">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Upload `.json` File or Paste Standardized JSON
            </h2>
            <button
              onClick={() => jsonFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-300 px-3 py-1.5 font-semibold"
            >
              <FileUp className="w-3.5 h-3.5" />
              Choose `.json` File
            </button>
            <input
              ref={jsonFileRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => setRawJsonInput(String(reader.result));
                reader.readAsText(file);
                e.target.value = '';
              }}
              className="hidden"
            />
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => setRawJsonInput(String(reader.result));
              reader.readAsText(file);
            }}
            className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-500/60 bg-slate-50/60 dark:bg-slate-950/40 p-3 text-center text-[11px] text-slate-500 dark:text-slate-400 transition"
          >
            Drag &amp; drop any Component or Workflow `.json` file here, or paste JSON directly below
          </div>

          <textarea
            rows={11}
            value={rawJsonInput}
            onChange={(e) => setRawJsonInput(e.target.value)}
            placeholder='Paste a Catalog Component JSON ({ "id": "pam-calibrated-spl-v1", ... }) or Workflow JSON ({ "id": "...", "nodes": [...] })...'
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-950 text-slate-100 p-3.5 font-mono text-xs"
          />

          {jsonStatusMsg && (
            <div className="rounded-xl border border-catalog-500/35 bg-catalog-500/10 p-3 text-catalog-700 dark:text-catalog-300 font-medium">
              {jsonStatusMsg}
            </div>
          )}

          <button
            onClick={handleRawJsonImport}
            disabled={!rawJsonInput.trim()}
            className="rounded-xl bg-teal-500 hover:bg-teal-600 text-slate-950 font-semibold px-4 py-2 disabled:opacity-40"
          >
            Validate &amp; Load into Studio
          </button>
        </div>
      )}

      {/* MODE D: FLEXIBLE WISHLIST REQUEST */}
      {mode === 'wishlist' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!wishTitle.trim() || !wishComments.trim()) return;
            const item: WishlistItem = {
              id: `wish-${Date.now().toString(36)}`,
              title: wishTitle.trim(),
              request_type: wishType,
              suggested_category: wishCategory,
              submitted_by: submitterName.trim() || 'Community Member',
              email: submitterEmail.trim() || undefined,
              created_at: new Date().toISOString().slice(0, 10),
              upvotes: 1,
              comments: wishComments.trim(),
              desired_inputs: wishInputs.trim() || undefined,
              desired_outputs: wishOutputs.trim() || undefined,
              github_issue_label: 'wishlist',
            };
            addWishlistItem(item);
            if (!sandboxLocked) {
              const { issueUrl } = buildWishlistIssueUrl(config, item, submitterEmail);
              window.open(issueUrl, '_blank', 'noopener,noreferrer');
            }
            setWishTitle('');
            setWishComments('');
          }}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4 max-w-3xl"
        >
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Submit Community Wishlist Request (`wishlist` GitHub Issue)
            </h2>
            <p className="text-slate-500 dark:text-slate-400">
              Don't have code or strict schema paths yet? Describe the tool, detector, or workflow your research community needs—mandatory technical fields are relaxed here.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">Request Headline *</label>
              <input
                required
                value={wishTitle}
                onChange={(e) => setWishTitle(e.target.value)}
                placeholder="e.g., Automated sperm whale coda ICI clustering step"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Request Type</label>
              <select
                value={wishType}
                onChange={(e) => setWishType(e.target.value as 'component' | 'workflow')}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              >
                <option value="component">Single Component</option>
                <option value="workflow">End-to-End Workflow Mix</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Open-Ended Scientific Use Case, Context &amp; Wish Details *
            </label>
            <textarea
              required
              rows={5}
              value={wishComments}
              onChange={(e) => setWishComments(e.target.value)}
              placeholder="Share what instruments you use, pain points in current scripts, relevant papers, or desired community collaboration..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={wishCategory}
              onChange={(e) => setWishCategory(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            >
              <option value="">Suggested Category (Optional)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              value={wishInputs}
              onChange={(e) => setWishInputs(e.target.value)}
              placeholder="Desired Inputs (Optional)"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <input
              value={wishOutputs}
              onChange={(e) => setWishOutputs(e.target.value)}
              placeholder="Desired Outputs (Optional)"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              value={submitterName}
              onChange={(e) => setSubmitterName(e.target.value)}
              placeholder="Your Name / Working Group"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <input
              value={submitterEmail}
              onChange={(e) => setSubmitterEmail(e.target.value)}
              placeholder="Email (Optional)"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold px-4 py-2"
          >
            {sandboxLocked ? (
              <>
                <Plus className="w-3.5 h-3.5" />
                Add to Local Preview Wishlist
              </>
            ) : (
              <>
                <ExternalLink className="w-3.5 h-3.5" />
                Save &amp; Launch `wishlist` GitHub Issue
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
};
