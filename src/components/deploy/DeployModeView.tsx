import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Kanban,
  Lock,
  Play,
  ShieldCheck,
  Stamp,
  Upload
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import { computeTopologicalOrder } from '../../engine/layout';
import {
  buildDeclarativeTestCsvFromPlan,
  computeBrowserFileSha256,
  getExtensionAdapter
} from '../../engine/extensions';
import { triggerFileDownload } from '../../engine/exporters';
import {
  SharingCodeBadge,
  SineWaveProgressBar,
  TrustTierBadge
} from '../common/Badges';
import { InfoDrawer } from '../common/InfoDrawer';

export const DeployModeView: React.FC = () => {
  const {
    myMix,
    workflows,
    catalog,
    extensions,
    extensionsPolicy,
    setExtensionsPolicy,
    config,
    deployWorkflow,
    deploySession,
    selectedDeployNodeId,
    startDeployForWorkflow,
    setSelectedDeployNodeId,
    acceptPreRunGate,
    runStepWithExtension,
    runIsolatedWorkerTableValidation,
    attachExternalRunReceipt,
    triggerManualStepQaqc,
    acceptPostRunAndFinalizeStep,
    automationEvents,
    setAppMode
  } = useMixStore();

  const [analystName, setAnalystName] = useState('Lead Biologist');
  const [externalUri, setExternalUri] = useState('');
  const [receiptText, setReceiptText] = useState('');
  const [offlineFlag, setOfflineFlag] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [workerError, setWorkerError] = useState<string | null>(null);
  const [hashedFileInfo, setHashedFileInfo] = useState<{
    sha256Hex?: string;
    sizeBytes: number;
    fileName: string;
    error?: string;
  } | null>(null);
  const [manualQaqcNote, setManualQaqcNote] = useState('Verified detections and zero NaN features.');

  const selectableWorkflows =
    myMix.nodes.length > 0 && !workflows.some((w) => w.id === myMix.id)
      ? [myMix, ...workflows]
      : workflows;

  const activeWf = deployWorkflow ?? selectableWorkflows[0];
  const ordered = activeWf ? computeTopologicalOrder(activeWf) : [];
  const totalSteps = ordered.length;
  const completedSteps = ordered.filter(
    ({ node }) => deploySession?.steps[node.node_id]?.status === 'completed'
  ).length;
  const progressPct = totalSteps > 0 ? (completedSteps / totalSteps) * 100 : 0;

  const activeStage =
    ordered.find(({ node }) => node.node_id === selectedDeployNodeId) ?? ordered[0];
  const activeStepState = activeStage ? deploySession?.steps[activeStage.node.node_id] : undefined;
  const activeComp = activeStage
    ? catalog.find((c) => c.id === activeStage.node.component_id)
    : undefined;
  const activeExt = activeComp
    ? extensions.find((e) => e.id === activeComp.extension_id)
    : undefined;

  const priorQaqcReports = (activeStage?.upstreamNodeIds ?? [])
    .map((uid) => ({
      upstreamStep: deploySession?.steps[uid],
      report: deploySession?.steps[uid]?.qaqcReport
    }))
    .filter((item) => Boolean(item.upstreamStep));

  const buildSampleReceiptJson = (
    simulateVersionDrift: boolean,
    customHash?: { sha256Hex?: string; fileName: string } | null
  ) => {
    if (!activeWf || !activeStage || !activeComp) return '';
    const expectedVer = activeExt?.version || '1.0.0';
    const actualVer = simulateVersionDrift ? '0.8.1-legacy' : expectedVer;
    const hashInfo = customHash ?? hashedFileInfo;
    return JSON.stringify(
      {
        receipt_id: `rcpt-ext-${Date.now().toString(36)}`,
        schema_ref: activeComp.schema_ref,
        schema_version: activeComp.schema_version,
        workflow_id: activeWf.id,
        node_id: activeStage.node.node_id,
        component_id: activeComp.id,
        extension_id: activeExt?.id || 'external-workstation-tool',
        expected_extension_version: expectedVer,
        actual_extension_version: actualVer,
        executed_at: new Date().toISOString(),
        executed_by: analystName,
        execution_mode: 'external_manual',
        sharing_code: deploySession?.effectiveSharingCode || 'ORG_INTERNAL',
        outputs: (activeComp.outputs ?? []).map((p) => ({
          port_name: p.name,
          uri:
            externalUri ||
            (hashInfo ? `./outputs/${hashInfo.fileName}` : activeStepState?.outputLocationUri) ||
            `./outputs/${p.name}.csv`,
          ...(hashInfo?.sha256Hex ? { checksum_sha256: hashInfo.sha256Hex } : {})
        })),
        qaqc_summary: {
          framework: 'pointblank',
          passed: true,
          checks_total: 4,
          checks_passed: 4,
          notes: simulateVersionDrift
            ? 'Executed on workstation with older extension build.'
            : 'Verified external workstation run.'
        }
      },
      null,
      2
    );
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col lg:flex-row overflow-hidden bg-canvas">
      {/* LEFT PANEL: Workflow Selector & Step Queue */}
      <aside className="w-full lg:w-80 shrink-0 border-r border-bordercol border-t-[3px] border-t-tertiary bg-surface flex flex-col overflow-hidden">
        <div className="p-3.5 border-b border-bordercol bg-tertiary/5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-xs uppercase tracking-wider text-ink">
              Play: Run Workflows
            </h2>
            <InfoDrawer title="Workflow Selection & Execution Policy" compact>
              <p>
                Pick a workflow to run step-by-step. MixTape coordinates input checks, QAQC reports, and verifiable <code>run-receipt.json</code> files without requiring cloud credentials.
              </p>
              <p>
                <strong>Extension Policy:</strong> Switch to <code>local_handoff_only</code> when working offline on a field vessel or air-gapped workstation.
              </p>
            </InfoDrawer>
          </div>

          <select
            value={activeWf?.id ?? ''}
            onChange={(e) => {
              const found = selectableWorkflows.find((w) => w.id === e.target.value);
              if (found) startDeployForWorkflow(found);
            }}
            className="w-full px-2.5 py-1.5 rounded-xl border border-bordercol bg-canvas text-xs font-bold text-ink"
          >
            {selectableWorkflows.map((wf) => (
              <option key={wf.id} value={wf.id}>
                {wf.name} ({wf.nodes.length} steps)
              </option>
            ))}
          </select>

          <div className="flex items-center justify-between text-[11px]">
            <span className="text-muted font-semibold">Run Policy:</span>
            <select
              value={extensionsPolicy}
              onChange={(e) =>
                setExtensionsPolicy(e.target.value as 'vetted_registry' | 'local_handoff_only')
              }
              className="px-2 py-0.5 rounded-lg border border-bordercol bg-canvas font-mono text-[10px] text-ink"
            >
              <option value="vetted_registry">vetted_registry</option>
              <option value="local_handoff_only">local_handoff_only</option>
            </select>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
              Ordered Workflow Steps
            </span>
            <InfoDrawer title="Ordered Step Queue" compact>
              <p>
                Steps follow your workflow’s topological order. Completing and saving an upstream step automatically unlocks the next step in line.
              </p>
            </InfoDrawer>
          </div>

          {ordered.map(({ stageIndex, node }, idx) => {
            const st = deploySession?.steps[node.node_id];
            const isSelected = activeStage?.node.node_id === node.node_id;
            return (
              <button
                key={node.node_id}
                type="button"
                onClick={() => setSelectedDeployNodeId(node.node_id)}
                className={`w-full text-left mt-themed-card p-2.5 space-y-1 ${
                  isSelected ? 'ring-2 ring-primary border-primary' : ''
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="font-bold text-primary">
                    Step {idx + 1} · Stage {stageIndex + 1}
                  </span>
                  {st?.status === 'completed' && (
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-0.5">
                      <CheckCircle2 className="w-3 h-3" /> SAVED
                    </span>
                  )}
                  {st?.status === 'locked_upstream' && (
                    <span className="text-muted flex items-center gap-0.5">
                      <Lock className="w-3 h-3" /> Waiting
                    </span>
                  )}
                  {st?.status === 'awaiting_pre_accept' && (
                    <span className="text-amber-600 dark:text-amber-400 font-bold">1. Confirm</span>
                  )}
                  {st?.status === 'ready_to_run' && (
                    <span className="text-sky-600 dark:text-sky-400 font-bold">2. Run</span>
                  )}
                  {st?.status === 'awaiting_qaqc_or_post_accept' && (
                    <span className="text-teal-600 dark:text-teal-400 font-bold">3. Save</span>
                  )}
                </div>
                <div className="font-bold text-xs text-ink truncate">
                  {st?.stepTitle || node.label_override || node.component_id}
                </div>
                <div className="text-[10px] text-muted truncate">Lead: {st?.poc}</div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* CENTER PANEL: Clean Step-by-Step Runner with ⓘ on Every Box */}
      <main className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
        {/* BOX A: Connected Pipeline Progress Bar */}
        <div className="mt-themed-card p-3.5 bg-surface flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto py-0.5">
            {ordered.map(({ node }, idx) => {
              const st = deploySession?.steps[node.node_id];
              const done = st?.status === 'completed';
              const current = activeStage?.node.node_id === node.node_id;
              return (
                <React.Fragment key={node.node_id}>
                  <button
                    type="button"
                    onClick={() => setSelectedDeployNodeId(node.node_id)}
                    className={`mt-spring-btn flex items-center gap-2 px-3 py-1.5 rounded-xl font-bold whitespace-nowrap border transition-all ${
                      done
                        ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border-emerald-400/50'
                        : current
                          ? 'bg-primary text-white border-primary shadow-sm'
                          : 'bg-subtle/80 text-muted border-bordercol hover:text-ink'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-extrabold ${
                        done
                          ? 'bg-emerald-600 text-white'
                          : current
                            ? 'bg-white text-primary'
                            : 'bg-surface text-muted border border-bordercol'
                      }`}
                    >
                      {done ? '✓' : idx + 1}
                    </span>
                    <span>{st?.stepTitle || node.component_id}</span>
                  </button>
                  {idx < ordered.length - 1 && (
                    <div
                      className={`w-5 h-0.5 shrink-0 rounded-full ${
                        done ? 'bg-emerald-500' : 'bg-bordercol'
                      }`}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>
          <InfoDrawer title="Workflow Progress Strip" compact>
            <p>
              Click any step pill to inspect its inputs, run status, QAQC results, or saved outputs. Green checkmarks indicate verified & saved steps.
            </p>
          </InfoDrawer>
        </div>

        {activeStage && activeStepState && activeComp && (
          <div className="space-y-4">
            {/* BOX B: Active Step Overview */}
            <div className="mt-themed-card mt-card-grain p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-primary/15 text-primary font-bold uppercase text-[10px]">
                      {activeExt ? activeExt.adapter_kind : 'handoff_kit'}
                    </span>
                    {activeExt && <TrustTierBadge tier={activeExt.trust_tier} />}
                    <SharingCodeBadge code={activeStepState.sharingCode} />
                    <InfoDrawer title="Active Step Details & Governance" compact>
                      <p>{activeComp.description}</p>
                      <p>
                        <strong>Adapter:</strong> Determines whether this step downloads a local Run Kit, runs an isolated browser check, or calls an allowlisted service.
                      </p>
                      <p>
                        <strong>Sharing Scope:</strong> Automatically carries forward the strictest upstream data-sharing rule.
                      </p>
                    </InfoDrawer>
                  </div>
                  <h2 className="font-display text-lg font-extrabold text-ink">
                    {activeStepState.stepTitle}
                  </h2>
                </div>

                {(activeStepState.preRunAcceptedAt || activeStepState.postRunAcceptedAt) && (
                  <div className="animate-rubber-stamp p-0.5 rounded-xl border-2 border-emerald-600 bg-emerald-500/15 shadow-sm">
                    <div className="px-3 py-1 rounded-lg border border-dashed border-emerald-600 text-emerald-800 dark:text-emerald-200 font-mono font-extrabold text-xs uppercase tracking-widest flex items-center gap-1.5">
                      <Stamp className="w-3.5 h-3.5" />
                      <span>
                        {activeStepState.postRunAcceptedAt ? 'SAVED & VERIFIED' : 'READY TO RUN'}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-bordercol">
                <div className="flex items-center gap-2">
                  <label className="font-semibold text-muted">Reviewer / Biologist:</label>
                  <input
                    type="text"
                    value={analystName}
                    onChange={(e) => setAnalystName(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-bordercol bg-canvas font-semibold text-ink"
                  />
                </div>
                <span className="text-muted">
                  Output Path: <code className="text-ink">{activeStepState.outputLocationUri}</code>
                </span>
              </div>
            </div>

            {/* BOX C: Prior Step QAQC Check */}
            <div className="mt-themed-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-ink flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-tertiary" />
                  <span>Prior Step Quality Check (QAQC)</span>
                </h3>
                <InfoDrawer title="Prior Step QAQC Summary" compact>
                  <p>
                    Displays the data quality report from the immediately preceding step so you can verify data health (e.g., zero NaNs, valid timestamps, expected row counts) before running this step.
                  </p>
                </InfoDrawer>
              </div>

              {priorQaqcReports.length === 0 ? (
                <div className="text-muted">
                  Starting dataset: <code className="text-ink">{deploySession?.initialDatasetUri}</code>
                </div>
              ) : (
                priorQaqcReports.map(({ upstreamStep, report }) => (
                  <div
                    key={upstreamStep!.nodeId}
                    className="p-2.5 rounded-xl bg-subtle/60 border border-bordercol space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>From: {upstreamStep!.stepTitle}</span>
                      <span
                        className={
                          report?.passed
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }
                      >
                        {report
                          ? `${report.framework}: ${report.checks_passed}/${report.checks_total} passed`
                          : 'Pending'}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* BOX 1: Confirm Inputs & Start Step */}
            <div className="mt-themed-card p-4 border-l-4 border-l-primary flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-sm text-ink">1. Confirm Inputs & Start Step</h3>
                <InfoDrawer title="Why Confirm Before Running?" compact>
                  <p>
                    Ensures a biologist or analyst reviews the input dataset path and prior QAQC report before launching long-running detectors, feature extractors, or models.
                  </p>
                </InfoDrawer>
              </div>

              {activeStepState.status === 'locked_upstream' ? (
                <span className="px-3 py-1.5 rounded-xl bg-subtle text-muted font-bold">
                  Complete Prior Step First
                </span>
              ) : activeStepState.preRunAcceptedAt ? (
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                  ✓ Confirmed by {activeStepState.preRunAcceptedBy} (
                  {new Date(activeStepState.preRunAcceptedAt).toLocaleTimeString()})
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => acceptPreRunGate(activeStage.node.node_id, analystName)}
                  className="mt-spring-btn px-4 py-2 rounded-xl bg-primary text-white font-extrabold shadow-sm"
                >
                  ✓ Confirm Inputs & Unlock Step
                </button>
              )}
            </div>

            {/* BOX 2: Run Step or Attach External Receipt */}
            <div
              className={`mt-themed-card p-4 space-y-3.5 ${
                !activeStepState.preRunAcceptedAt ? 'opacity-55 pointer-events-none' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-sm text-ink">
                    2. Run Step or Attach Workstation Receipt
                  </h3>
                  <InfoDrawer title="Running Steps Locally or in Browser" compact>
                    <p>
                      <strong>Download Run Kit:</strong> Generates ready-to-run config files, CLI commands, and a Marimo <code>.py</code> notebook for your local workstation.
                    </p>
                    <p>
                      <strong>Browser Table Validator:</strong> For QAQC steps, test local <code>.csv</code>/<code>.tsv</code> files directly in an isolated zero-network Web Worker.
                    </p>
                    <p>
                      <strong>Workstation Receipt:</strong> Ran the tool in R, Python, or desktop software? Attach or generate a <code>run-receipt.json</code> below to log provenance.
                    </p>
                  </InfoDrawer>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeExt && (
                    <button
                      type="button"
                      onClick={() => {
                        const adapter = getExtensionAdapter(activeExt.adapter_kind);
                        const files = adapter.prepareHandoffArtifacts({
                          workflowId: activeWf.id,
                          node: activeStage.node,
                          component: activeComp,
                          extension: activeExt,
                          policy: extensionsPolicy,
                          allowlistDomains: config.allowlistDomains ?? [],
                          activeSharingCode: deploySession!.effectiveSharingCode,
                          analystName,
                          outputUri: activeStepState.outputLocationUri
                        });
                        files.forEach((f) => triggerFileDownload(f.filename, f.content));
                      }}
                      className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-bordercol bg-surface hover:border-primary font-bold"
                    >
                      <Download className="w-3.5 h-3.5 text-primary" />
                      Run Kit ({activeExt.config_template_filename})
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={async () => {
                      const res = await runStepWithExtension(
                        activeStage.node.node_id,
                        analystName,
                        { sandboxDemoSimulation: false }
                      );
                      if (res.requiresExternalReceipt && res.kitFiles) {
                        res.kitFiles.forEach((f) => triggerFileDownload(f.filename, f.content));
                      }
                    }}
                    className="mt-spring-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-secondary text-slate-950 font-extrabold shadow-sm"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {activeExt?.adapter_kind === 'handoff_kit' || !activeExt
                      ? 'Prepare Run Kit'
                      : `Run (${activeExt.adapter_kind})`}
                  </button>

                  {config.templateSandboxMode && (
                    <button
                      type="button"
                      onClick={() =>
                        void runStepWithExtension(activeStage.node.node_id, analystName, {
                          sandboxDemoSimulation: true
                        })
                      }
                      className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-400/60 bg-amber-500/15 text-ink font-bold"
                      title="Sandbox demo simulation"
                    >
                      Simulate Run [Sandbox]
                    </button>
                  )}
                </div>
              </div>

              {/* Isolated Browser Table QAQC Runner (when applicable) */}
              {(activeExt?.adapter_kind === 'wasm_sandbox' || activeComp.is_qaqc) && (
                <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-400/40 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-ink flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-primary" />
                      Browser CSV/TSV Pointblank Check (Offline Worker)
                    </span>
                    <InfoDrawer title="Zero-Network Browser Table Validator" compact>
                      <p>
                        Evaluates declarative <code>pointblank</code> rules against local <code>.csv</code> or <code>.tsv</code> files (up to 50 MB) inside a network-disabled Web Worker and computes a local SHA-256 checksum.
                      </p>
                    </InfoDrawer>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="file"
                      accept=".csv,.tsv,text/csv,text/tab-separated-values"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setWorkerError(null);
                        const hashed = await computeBrowserFileSha256(file);
                        const rawText = await file.text();
                        const res = await runIsolatedWorkerTableValidation(
                          activeStage.node.node_id,
                          rawText,
                          file.name,
                          file.size,
                          hashed.sha256Hex,
                          analystName
                        );
                        if (!res.ok) setWorkerError(res.error ?? 'Validation error');
                      }}
                      className="text-[11px] text-ink file:mr-2 file:px-3 file:py-1 file:rounded-lg file:border-0 file:bg-primary file:text-white file:font-bold"
                    />

                    {config.templateSandboxMode && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            setWorkerError(null);
                            const sampleCsv = buildDeclarativeTestCsvFromPlan(
                              activeExt?.config_template_content ?? '',
                              false
                            );
                            const res = await runIsolatedWorkerTableValidation(
                              activeStage.node.node_id,
                              sampleCsv,
                              'sandbox_valid_sample.csv',
                              sampleCsv.length,
                              undefined,
                              analystName
                            );
                            if (!res.ok) setWorkerError(res.error ?? 'Validation error');
                          }}
                          className="mt-spring-btn px-2.5 py-1 rounded-lg bg-surface border border-bordercol font-bold text-[11px]"
                        >
                          Test Clean CSV
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setWorkerError(null);
                            const faultyCsv = buildDeclarativeTestCsvFromPlan(
                              activeExt?.config_template_content ?? '',
                              true
                            );
                            const res = await runIsolatedWorkerTableValidation(
                              activeStage.node.node_id,
                              faultyCsv,
                              'sandbox_nan_sample.csv',
                              faultyCsv.length,
                              undefined,
                              analystName
                            );
                            if (!res.ok) setWorkerError(res.error ?? 'Validation error');
                          }}
                          className="mt-spring-btn px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/50 font-bold text-[11px]"
                        >
                          Test NaN CSV
                        </button>
                      </>
                    )}
                  </div>

                  {workerError && (
                    <div className="text-[11px] font-bold text-rose-600">{workerError}</div>
                  )}
                </div>
              )}

              {/* Collapsible Workstation Receipt Dropzone */}
              <details className="p-3 rounded-xl bg-subtle/60 border border-bordercol space-y-2.5">
                <summary className="font-bold text-ink cursor-pointer flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-primary" />
                    Ran on Workstation? Attach or Generate <code>run-receipt.json</code>
                  </span>
                </summary>
                <div className="pt-2.5 space-y-2.5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={externalUri}
                      onChange={(e) => setExternalUri(e.target.value)}
                      placeholder="Output path (e.g., ./outputs/results.csv)"
                      className="px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface font-mono"
                    />
                    <label className="inline-flex items-center gap-2 font-semibold text-ink">
                      <input
                        type="checkbox"
                        checked={offlineFlag}
                        onChange={(e) => setOfflineFlag(e.target.checked)}
                        className="accent-primary"
                      />
                      Offline / Field Vessel Run
                    </label>
                  </div>

                  <div className="p-2.5 rounded-xl bg-surface border border-bordercol grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <div className="font-bold text-[11px] text-ink">
                        Hash Local Output File (SHA-256 · Zero Upload)
                      </div>
                      <input
                        type="file"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const hashed = await computeBrowserFileSha256(file);
                          setHashedFileInfo(hashed);
                          if (!hashed.error && hashed.sha256Hex) {
                            if (!externalUri) setExternalUri(`./outputs/${hashed.fileName}`);
                            setReceiptText(buildSampleReceiptJson(false, hashed));
                          }
                        }}
                        className="text-[11px] text-muted file:mr-2 file:px-2 file:py-1 file:rounded file:border-0 file:bg-primary/15 file:text-primary file:font-bold"
                      />
                      {hashedFileInfo?.sha256Hex && (
                        <div className="font-mono text-[10px] text-emerald-600 truncate">
                          SHA-256: {hashedFileInfo.sha256Hex.slice(0, 20)}…
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="font-bold text-[11px] text-ink">
                        Or Load <code>run-receipt.json</code>
                      </div>
                      <input
                        type="file"
                        accept=".json,application/json"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const text = await file.text();
                          setReceiptText(text);
                        }}
                        className="text-[11px] text-muted file:mr-2 file:px-2 file:py-1 file:rounded file:border-0 file:bg-tertiary/15 file:text-tertiary file:font-bold"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReceiptText(buildSampleReceiptJson(false))}
                      className="px-2.5 py-1 rounded-lg bg-surface border border-bordercol font-semibold hover:border-primary"
                    >
                      Fill Receipt Template
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptText(buildSampleReceiptJson(true))}
                      className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/50 font-semibold"
                    >
                      Test Version-Drift Warning
                    </button>
                  </div>

                  <textarea
                    rows={4}
                    value={receiptText}
                    onChange={(e) => setReceiptText(e.target.value)}
                    placeholder="Paste run-receipt.json here..."
                    className="w-full p-2.5 rounded-lg border border-bordercol bg-slate-950 text-emerald-200 font-mono text-[11px]"
                  />

                  {receiptError && <div className="text-rose-600 font-bold">{receiptError}</div>}

                  <button
                    type="button"
                    onClick={() => {
                      setReceiptError(null);
                      const res = attachExternalRunReceipt(
                        activeStage.node.node_id,
                        receiptText,
                        externalUri,
                        offlineFlag
                      );
                      if (!res.ok) setReceiptError(res.error ?? 'Invalid receipt');
                    }}
                    className="mt-spring-btn px-3.5 py-1.5 rounded-xl bg-primary text-white font-bold"
                  >
                    Attach Receipt & Check QAQC
                  </button>
                </div>
              </details>

              {activeStepState.runReceipt && (
                <div className="p-3 rounded-xl bg-tertiary/10 border border-tertiary/35 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-ink">
                      Step QAQC (
                      {activeStepState.qaqcReport
                        ? `${activeStepState.qaqcReport.framework} · ${activeStepState.qaqcReport.checks_passed}/${activeStepState.qaqcReport.checks_total} passed`
                        : 'Pending'}
                      )
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={manualQaqcNote}
                        onChange={(e) => setManualQaqcNote(e.target.value)}
                        className="px-2 py-1 rounded border border-bordercol bg-surface text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          triggerManualStepQaqc(activeStage.node.node_id, true, manualQaqcNote)
                        }
                        className="px-2.5 py-1 rounded-lg bg-tertiary text-white font-bold text-[11px]"
                      >
                        Log Manual QAQC
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* BOX 3: Review QAQC & Save Outputs */}
            <div
              className={`mt-themed-card p-4 border-l-4 border-l-tertiary flex flex-wrap items-center justify-between gap-3 ${
                !activeStepState.runReceipt ? 'opacity-55 pointer-events-none' : ''
              }`}
            >
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-sm text-ink">3. Review QAQC & Save Outputs</h3>
                <InfoDrawer title="Finalizing & Unlocking Next Step" compact>
                  <p>
                    Confirms that this step’s QAQC checks passed, commits outputs to{' '}
                    <code>{activeStepState.outputLocationUri}</code>, syncs timestamps to Studio Manager, and unlocks the next workflow step.
                  </p>
                </InfoDrawer>
              </div>

              {activeStepState.postRunAcceptedAt ? (
                <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                  ✓ Saved & Verified by {activeStepState.postRunAcceptedBy}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    acceptPostRunAndFinalizeStep(activeStage.node.node_id, analystName)
                  }
                  className="mt-spring-btn px-4 py-2 rounded-xl bg-tertiary text-white font-extrabold shadow-sm"
                >
                  ✓ Review QAQC & Save Outputs
                </button>
              )}
            </div>
          </div>
        )}
      </main>

      {/* RIGHT PANEL: Clean Live Status with ⓘ on Each Box */}
      <aside className="w-full lg:w-80 shrink-0 border-l border-bordercol border-t-[3px] border-t-secondary bg-surface flex flex-col overflow-hidden p-4 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <h2 className="font-extrabold text-xs uppercase tracking-wider text-ink">
              Run Status
            </h2>
            <InfoDrawer title="Live Workflow Run Status" compact>
              <p>
                Tracks overall step completion, monotonic data-sharing scope, timestamps, and live handoffs synced directly with Studio Manager.
              </p>
            </InfoDrawer>
          </div>
          {deploySession && <SharingCodeBadge code={deploySession.effectiveSharingCode} />}
        </div>

        <SineWaveProgressBar
          percent={progressPct}
          label={`${completedSteps} of ${totalSteps} Steps Saved`}
        />

        {activeStepState && (
          <div className="mt-themed-card p-3 space-y-1.5 bg-subtle/40">
            <div className="flex items-center justify-between">
              <span className="font-bold text-ink flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-primary" />
                Step Timestamps
              </span>
              <InfoDrawer title="Step Timing & Bottleneck Tracking" compact>
                <p>
                  Records when a step became available, when execution started, and when outputs were verified — feeding Studio Manager friction analysis.
                </p>
              </InfoDrawer>
            </div>
            <div className="font-mono text-[11px] text-muted space-y-0.5">
              <div>Available: {activeStepState.availableAt?.slice(11, 19) || '—'}</div>
              <div>Started:   {activeStepState.activeAt?.slice(11, 19) || '—'}</div>
              <div>Saved:     {activeStepState.completedAt?.slice(11, 19) || '—'}</div>
            </div>
          </div>
        )}

        {activeStepState && activeStepState.warnings.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/50 text-ink space-y-1">
            <div className="font-bold flex items-center justify-between">
              <span className="flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                Run Diagnostics
              </span>
              <InfoDrawer title="Non-Blocking Run Warnings" compact>
                <p>
                  Flags extension version drift or offline runs for scientific transparency without blocking your workflow.
                </p>
              </InfoDrawer>
            </div>
            {activeStepState.warnings.map((w, idx) => (
              <p key={idx} className="text-[11px] text-muted">
                • {w}
              </p>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-muted uppercase text-[10px] tracking-wider">
              Activity Stream
            </span>
            <InfoDrawer title="Synced Manager Activity" compact>
              <p>
                Every step completion, QAQC attachment, and next-person notification streams automatically into Studio Manager.
              </p>
            </InfoDrawer>
          </div>
          {automationEvents.length === 0 ? (
            <p className="text-[11px] text-muted italic">No step completions logged yet.</p>
          ) : (
            automationEvents.slice(0, 8).map((ev) => (
              <div key={ev.id} className="p-2.5 rounded-xl bg-subtle/60 border border-bordercol text-[11px]">
                <div className="font-mono text-[10px] text-muted">{ev.timestamp.slice(11, 19)}</div>
                <div className="text-ink font-medium">{ev.message}</div>
              </div>
            ))
          )}
        </div>

        <button
          type="button"
          onClick={() => setAppMode('manager')}
          className="mt-spring-btn w-full py-2 px-3 rounded-xl bg-primary text-white font-bold flex items-center justify-center gap-1.5"
        >
          <Kanban className="w-3.5 h-3.5" />
          Open in Studio Manager
          <ExternalLink className="w-3 h-3" />
        </button>
      </aside>
    </div>
  );
};
