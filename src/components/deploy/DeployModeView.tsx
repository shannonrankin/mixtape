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

  const [analystName, setAnalystName] = useState('Lead Domain Reviewer');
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
  const [manualQaqcNote, setManualQaqcNote] = useState('Verified call bounds and zero NaN features.');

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
    <div className="flex flex-col lg:flex-row h-[calc(100vh-57px)] overflow-hidden bg-canvas">
      {/* LEFT PANEL: My Mix Selector & Ordered Step Queue */}
      <aside className="w-full lg:w-80 shrink-0 border-r border-bordercol bg-surface flex flex-col overflow-hidden">
        <div className="p-3.5 border-b border-bordercol bg-subtle/40 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm text-ink">Select Mix to Deploy</h2>
            <InfoDrawer title="Control Plane vs. Data Plane" compact>
              <p>
                MixTape orchestrates human-in-the-loop verification gates, QAQC reports, and <code>run-receipt.json</code> provenance without ever requiring server-side credentials.
              </p>
            </InfoDrawer>
          </div>

          <select
            value={activeWf?.id ?? ''}
            onChange={(e) => {
              const found = selectableWorkflows.find((w) => w.id === e.target.value);
              if (found) startDeployForWorkflow(found);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas text-xs font-bold"
          >
            {selectableWorkflows.map((wf) => (
              <option key={wf.id} value={wf.id}>
                {wf.name} ({wf.nodes.length} steps)
              </option>
            ))}
          </select>

          <div className="flex items-center justify-between text-[11px] pt-1">
            <span className="text-muted font-semibold">Extension Policy:</span>
            <select
              value={extensionsPolicy}
              onChange={(e) =>
                setExtensionsPolicy(e.target.value as 'vetted_registry' | 'local_handoff_only')
              }
              className="px-2 py-0.5 rounded border border-bordercol bg-canvas font-mono text-[10px]"
            >
              <option value="vetted_registry">vetted_registry</option>
              <option value="local_handoff_only">local_handoff_only</option>
            </select>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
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
                    Step {idx + 1} (Stage {stageIndex + 1})
                  </span>
                  {st?.status === 'completed' && (
                    <span className="text-emerald-700 font-bold flex items-center gap-0.5">
                      <CheckCircle2 className="w-3 h-3" /> ACCEPTED
                    </span>
                  )}
                  {st?.status === 'locked_upstream' && (
                    <span className="text-muted flex items-center gap-0.5">
                      <Lock className="w-3 h-3" /> Upstream
                    </span>
                  )}
                  {st?.status === 'awaiting_pre_accept' && (
                    <span className="text-amber-700 font-bold">Gate 1: Accept</span>
                  )}
                  {st?.status === 'ready_to_run' && (
                    <span className="text-sky-700 font-bold">Ready to Run</span>
                  )}
                  {st?.status === 'awaiting_qaqc_or_post_accept' && (
                    <span className="text-teal-700 font-bold">Gate 2: Finalize</span>
                  )}
                </div>
                <div className="font-bold text-xs text-ink truncate">
                  {st?.stepTitle || node.label_override || node.component_id}
                </div>
                <div className="text-[10px] text-muted truncate">POC: {st?.poc}</div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* CENTER PANEL: The Play Studio (Prior QAQC + Human Gates + Adapter/Receipt Runner) */}
      <main className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
        {/* Connected Visual Pipeline Stepper */}
        <div className="mt-themed-card p-4 bg-surface flex items-center gap-2 overflow-x-auto">
          {ordered.map(({ node }, idx) => {
            const st = deploySession?.steps[node.node_id];
            const done = st?.status === 'completed';
            const current = activeStage?.node.node_id === node.node_id;
            return (
              <React.Fragment key={node.node_id}>
                <button
                  type="button"
                  onClick={() => setSelectedDeployNodeId(node.node_id)}
                  className={`mt-spring-btn flex items-center gap-2 px-3 py-2 rounded-xl font-bold whitespace-nowrap border transition-all ${
                    done
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-400 shadow-sm'
                      : current
                        ? 'bg-primary text-white border-primary shadow-md ring-2 ring-primary/30'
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
                    className={`w-6 h-0.5 shrink-0 rounded-full ${
                      done ? 'bg-emerald-500' : 'bg-bordercol'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {activeStage && activeStepState && activeComp && (
          <div className="space-y-4">
            {/* Step Header & Extension Provenance */}
            <div className="mt-themed-card mt-card-grain p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-bold uppercase text-[10px]">
                      {activeExt ? `Adapter: ${activeExt.adapter_kind}` : 'Adapter: handoff_kit'}
                    </span>
                    {activeExt && <TrustTierBadge tier={activeExt.trust_tier} />}
                    <SharingCodeBadge code={activeStepState.sharingCode} />
                  </div>
                  <h2 className="text-lg font-extrabold text-ink">{activeStepState.stepTitle}</h2>
                  <p className="text-muted mt-0.5">{activeComp.description}</p>
                </div>

                {/* Springy Archival Double-Rim Rubber-Stamp ACCEPTED Seal */}
                {(activeStepState.preRunAcceptedAt || activeStepState.postRunAcceptedAt) && (
                  <div className="animate-rubber-stamp p-0.5 rounded-xl border-2 border-emerald-700 bg-emerald-50/95 shadow-md">
                    <div className="px-3 py-1 rounded-lg border border-dashed border-emerald-700 text-emerald-800 font-mono font-extrabold text-xs uppercase tracking-widest flex items-center gap-1.5">
                      <Stamp className="w-3.5 h-3.5" />
                      <span>
                        {activeStepState.postRunAcceptedAt ? 'FINAL ACCEPTED' : 'START ACCEPTED'}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Analyst Identity Bar */}
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-bordercol">
                <label className="font-semibold text-muted">Human-in-the-Loop Reviewer:</label>
                <input
                  type="text"
                  value={analystName}
                  onChange={(e) => setAnalystName(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-bordercol bg-canvas font-semibold"
                />
                <span className="text-muted">
                  Target Output: <code className="text-ink">{activeStepState.outputLocationUri}</code>
                </span>
              </div>
            </div>

            {/* Prior Component's QAQC Report Inspection */}
            <div className="mt-themed-card p-4 space-y-2">
              <h3 className="font-bold text-ink flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-tertiary" />
                Upstream Component QAQC Inspection
              </h3>
              {priorQaqcReports.length === 0 ? (
                <p className="text-muted">
                  Entry step (Stage 1) — bound directly to initial dataset{' '}
                  <code>{deploySession?.initialDatasetUri}</code>.
                </p>
              ) : (
                priorQaqcReports.map(({ upstreamStep, report }) => (
                  <div
                    key={upstreamStep!.nodeId}
                    className="p-3 rounded-xl bg-subtle/70 border border-bordercol space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>Upstream: {upstreamStep!.stepTitle}</span>
                      <span className={report?.passed ? 'text-emerald-700' : 'text-amber-700'}>
                        {report
                          ? `${report.framework}: ${report.checks_passed}/${report.checks_total} passed`
                          : 'Pending upstream QAQC'}
                      </span>
                    </div>
                    {report?.assertions.map((a, i) => (
                      <div key={i} className="text-[11px] text-muted font-mono">
                        ✓ {a.rule} ({a.column}): {a.details}
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>

            {/* MANDATORY GATE 1: Pre-Run Human-in-the-Loop Accept */}
            <div className="mt-themed-card p-4 space-y-3 border-l-4 border-l-primary">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-extrabold text-sm text-ink">
                    Gate 1 · Mandatory Pre-Run Human Verification
                  </h3>
                  <p className="text-muted">
                    Confirm upstream QAQC report, input bindings, and configuration before starting execution.
                  </p>
                </div>
                {activeStepState.status === 'locked_upstream' ? (
                  <span className="px-3 py-1.5 rounded-xl bg-subtle text-muted font-bold">
                    Complete Upstream Step First
                  </span>
                ) : activeStepState.preRunAcceptedAt ? (
                  <span className="text-emerald-700 font-bold">
                    ✓ Accepted by {activeStepState.preRunAcceptedBy} at{' '}
                    {new Date(activeStepState.preRunAcceptedAt).toLocaleTimeString()}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => acceptPreRunGate(activeStage.node.node_id, analystName)}
                    className="mt-spring-btn px-4 py-2 rounded-xl bg-primary text-white font-extrabold shadow-sm"
                  >
                    ✓ Accept Inputs & Unlock Step
                  </button>
                )}
              </div>
            </div>

            {/* EXECUTION WORKBENCH: Extension Adapter OR External Run + Receipt Upload */}
            <div
              className={`mt-themed-card p-4 space-y-4 ${
                !activeStepState.preRunAcceptedAt ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-extrabold text-sm text-ink">
                    Step Execution — Adapter Runner & External Handoff
                  </h3>
                  <p className="text-muted">
                    Run via the vetted Extension Adapter, download the local Run Kit (config template + Marimo <code>.py</code>), or upload an external <code>run-receipt.json</code>.
                  </p>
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
                      Download Handoff Kit ({activeExt.config_template_filename})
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
                    className="mt-spring-btn inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-secondary text-slate-950 font-extrabold shadow-sm"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {activeExt?.adapter_kind === 'handoff_kit' || !activeExt
                      ? 'Prepare & Download Run Kit'
                      : `Run Contract Check (${activeExt.adapter_kind})`}
                  </button>

                  {config.templateSandboxMode && (
                    <button
                      type="button"
                      onClick={() =>
                        void runStepWithExtension(activeStage.node.node_id, analystName, {
                          sandboxDemoSimulation: true
                        })
                      }
                      className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-400 bg-amber-50 text-amber-950 font-bold"
                      title="Available only in Template Sandbox Mode — stamps [SYNTHETIC SANDBOX DEMO]"
                    >
                      Simulate Demo Run [Sandbox]
                    </button>
                  )}
                </div>
              </div>

              {/* Zero-CDN Isolated Web Worker Row-Level Pointblank Validator */}
              {(activeExt?.adapter_kind === 'wasm_sandbox' || activeComp.is_qaqc) && (
                <div className="p-3.5 rounded-xl bg-sky-50/80 border border-sky-300 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-sky-950 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-sky-700" />
                        Isolated Web Worker Row-Level Pointblank Validator (≤ 50 MB · Zero Network)
                      </div>
                      <p className="text-[11px] text-sky-900">
                        Evaluates declarative <code>tbl_validation</code> YAML rules against real local <code>.csv</code> / <code>.tsv</code> rows inside a network-disabled Worker and records SHA-256 provenance.
                      </p>
                    </div>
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
                      className="text-[11px] text-sky-950 file:mr-2 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-sky-700 file:text-white file:font-bold"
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
                          className="mt-spring-btn px-2.5 py-1.5 rounded-lg bg-white border border-sky-300 text-sky-900 font-bold text-[11px]"
                        >
                          Test Valid CSV [Sandbox]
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
                              'sandbox_nan_out_of_bounds.csv',
                              faultyCsv.length,
                              undefined,
                              analystName
                            );
                            if (!res.ok) setWorkerError(res.error ?? 'Validation error');
                          }}
                          className="mt-spring-btn px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 font-bold text-[11px]"
                        >
                          Test Faulty NaN CSV [Sandbox]
                        </button>
                      </>
                    )}
                  </div>

                  {workerError && (
                    <div className="text-[11px] font-bold text-rose-700">{workerError}</div>
                  )}
                </div>
              )}

              {/* External Workstation Execution + run-receipt.json Dropzone */}
              <details className="p-3 rounded-xl bg-subtle/60 border border-bordercol space-y-2.5">
                <summary className="font-bold text-ink cursor-pointer flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-primary" />
                  Run Externally on Workstation & Upload <code>run-receipt.json</code>
                </summary>
                <div className="pt-2 space-y-2.5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={externalUri}
                      onChange={(e) => setExternalUri(e.target.value)}
                      placeholder="External output path or URI (e.g., ./outputs/validated_results.csv)"
                      className="px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface font-mono"
                    />
                    <label className="inline-flex items-center gap-2 font-semibold text-ink">
                      <input
                        type="checkbox"
                        checked={offlineFlag}
                        onChange={(e) => setOfflineFlag(e.target.checked)}
                      />
                      Mark as Offline / Field Vessel Run
                    </label>
                  </div>

                  {/* Zero-Upload Browser SubtleCrypto SHA-256 File Hasher + Receipt File Loader */}
                  <div className="p-2.5 rounded-xl bg-surface border border-bordercol grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <div className="font-bold text-[11px] text-ink">
                        Zero-Upload Local Output SHA-256 Hasher (≤ 200 MB Cap)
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
                        <div className="font-mono text-[10px] text-emerald-800 truncate" title={hashedFileInfo.sha256Hex}>
                          SHA-256: {hashedFileInfo.sha256Hex.slice(0, 24)}… ({hashedFileInfo.sizeBytes.toLocaleString()} B · 0 bytes uploaded)
                        </div>
                      )}
                      {hashedFileInfo?.error && (
                        <div className="text-[10px] text-amber-900 bg-amber-50 border border-amber-300 rounded p-1.5 font-mono">
                          {hashedFileInfo.error}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="font-bold text-[11px] text-ink">
                        Or Load Existing <code>run-receipt.json</code> File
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
                      Fill Matching Receipt Template
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptText(buildSampleReceiptJson(true))}
                      className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 font-semibold"
                    >
                      Simulate Version-Drift Receipt
                    </button>
                  </div>

                  <textarea
                    rows={5}
                    value={receiptText}
                    onChange={(e) => setReceiptText(e.target.value)}
                    placeholder="Paste or drop run-receipt.json contents here..."
                    className="w-full p-2.5 rounded-lg border border-bordercol bg-slate-950 text-emerald-200 font-mono text-[11px]"
                  />

                  {receiptError && (
                    <div className="text-rose-700 font-bold">{receiptError}</div>
                  )}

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
                    Attach External Receipt & Trigger QAQC
                  </button>
                </div>
              </details>

              {/* Step QAQC Report + Manual QAQC Trigger */}
              {activeStepState.runReceipt && (
                <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-300 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-teal-950">
                      End-of-Step QAQC Report (
                      {activeStepState.qaqcReport
                        ? `${activeStepState.qaqcReport.framework} · ${activeStepState.qaqcReport.mode}`
                        : 'Pending'}
                      )
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={manualQaqcNote}
                        onChange={(e) => setManualQaqcNote(e.target.value)}
                        className="px-2 py-1 rounded border border-teal-300 bg-white text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          triggerManualStepQaqc(activeStage.node.node_id, true, manualQaqcNote)
                        }
                        className="px-2.5 py-1 rounded-lg bg-teal-700 text-white font-bold text-[11px]"
                      >
                        Run Manual QAQC
                      </button>
                    </div>
                  </div>
                  {activeStepState.qaqcReport?.assertions.map((a, idx) => (
                    <div key={idx} className="text-[11px] font-mono text-teal-900">
                      {a.passed ? '✓' : '⚠'} {a.rule} ({a.column}): {a.details}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* MANDATORY GATE 2: Post-Run Human-in-the-Loop Accept & Save */}
            <div
              className={`mt-themed-card p-4 border-l-4 border-l-tertiary flex flex-wrap items-center justify-between gap-3 ${
                !activeStepState.runReceipt ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              <div>
                <h3 className="font-extrabold text-sm text-ink">
                  Gate 2 · Mandatory Output Acceptance & Save Commit
                </h3>
                <p className="text-muted">
                  Review QAQC assertions and receipt provenance before finalizing outputs to{' '}
                  <code>{activeStepState.outputLocationUri}</code> and unlocking downstream POCs.
                </p>
              </div>
              {activeStepState.postRunAcceptedAt ? (
                <span className="text-emerald-700 font-extrabold">
                  ✓ Finalized & Saved by {activeStepState.postRunAcceptedBy}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    acceptPostRunAndFinalizeStep(activeStage.node.node_id, analystName)
                  }
                  className="mt-spring-btn px-4 py-2 rounded-xl bg-tertiary text-white font-extrabold shadow-sm"
                >
                  ✓ Accept QAQC & Save Outputs
                </button>
              )}
            </div>
          </div>
        )}
      </main>

      {/* RIGHT PANEL: Live Status & Studio Manager Sync */}
      <aside className="w-full lg:w-80 shrink-0 border-l border-bordercol bg-surface flex flex-col overflow-hidden p-4 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-sm text-ink">Live Run Status</h2>
          {deploySession && <SharingCodeBadge code={deploySession.effectiveSharingCode} />}
        </div>

        <SineWaveProgressBar
          percent={progressPct}
          label={`${completedSteps} of ${totalSteps} Steps Accepted`}
        />

        {activeStepState && (
          <div className="mt-themed-card p-3 space-y-1.5 bg-subtle/40">
            <div className="font-bold text-ink flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-primary" />
              Active Step Timestamps
            </div>
            <div className="font-mono text-[11px] text-muted space-y-0.5">
              <div>available_at: {activeStepState.availableAt?.slice(11, 19) || '—'}</div>
              <div>active_at: {activeStepState.activeAt?.slice(11, 19) || '—'}</div>
              <div>completed_at: {activeStepState.completedAt?.slice(11, 19) || '—'}</div>
            </div>
          </div>
        )}

        {/* Warnings & Version Drift */}
        {activeStepState && activeStepState.warnings.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 space-y-1">
            <div className="font-bold flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
              Provenance / Policy Diagnostics
            </div>
            {activeStepState.warnings.map((w, idx) => (
              <p key={idx} className="text-[11px]">
                • {w}
              </p>
            ))}
          </div>
        )}

        {/* Live Automation Feed */}
        <div className="flex-1 overflow-y-auto space-y-2">
          <div className="font-bold text-muted uppercase text-[10px] tracking-wider">
            Synced Automation Events
          </div>
          {automationEvents.length === 0 ? (
            <p className="text-[11px] text-muted italic">
              Accept and run a step to stream live QAQC & POC handoff events into Studio Manager.
            </p>
          ) : (
            automationEvents.slice(0, 8).map((ev) => (
              <div key={ev.id} className="p-2.5 rounded-xl bg-subtle/70 border border-bordercol text-[11px]">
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
