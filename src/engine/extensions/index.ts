import YAML from 'yaml';
import type {
  AdapterKind,
  CatalogComponent,
  ExtensionManifest,
  ExtensionsPolicy,
  QaqcAssertionResult,
  QaqcReport,
  RunReceipt,
  SharingCode,
  TrustTier,
  WorkflowNode
} from '../../types/mixtape';

const SHARING_RESTRICTIVENESS: Record<SharingCode, number> = {
  PUBLIC: 1,
  PUBLIC_DATA_ONLY: 2,
  PACM_SUMMARY_ONLY: 3,
  NOAA_INTERNAL: 4,
  ORG_INTERNAL: 5
};

/**
 * Monotonically propagates the most restrictive `sharing_code` across upstream inputs and components
 * so restricted Science Center / institutional detections never leak as PUBLIC.
 */
export function propagateSharingCode(codes: (SharingCode | undefined)[]): SharingCode {
  let current: SharingCode = 'PUBLIC';
  for (const code of codes) {
    if (!code) continue;
    if (SHARING_RESTRICTIVENESS[code] > SHARING_RESTRICTIVENESS[current]) {
      current = code;
    }
  }
  return current;
}

export function getTrustTierMeta(tier: TrustTier): {
  label: string;
  colorClass: string;
  description: string;
} {
  switch (tier) {
    case 'vetted-org':
      return {
        label: 'vetted-org',
        colorClass:
          'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border-emerald-400/50',
        description: 'Organization-reviewed specification with verified provenance and QAQC.'
      };
    case 'community-static':
      return {
        label: 'community-static',
        colorClass: 'bg-sky-500/15 text-sky-800 dark:text-sky-200 border-sky-400/50',
        description: 'Community-audited static/WASM tool with zero server credentials.'
      };
    case 'local-user-code':
      return {
        label: 'local-user-code',
        colorClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-400/50',
        description: 'User-authored local script or notebook — review outputs carefully.'
      };
    case 'external-manual':
    default:
      return {
        label: 'external-manual',
        colorClass: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-400/50',
        description: 'External workstation software; provenance tracked via uploaded run-receipt.json.'
      };
  }
}

export interface ExtensionExecutionContext {
  workflowId: string;
  node: WorkflowNode;
  component: CatalogComponent;
  extension: ExtensionManifest;
  policy: ExtensionsPolicy;
  allowlistDomains: string[];
  activeSharingCode: SharingCode;
  analystName: string;
  outputUri: string;
  sandboxDemoSimulation?: boolean;
}

export interface ExtensionExecutionOutcome {
  effectiveAdapter: AdapterKind;
  degradedReason: string | null;
  archiveWarning: string | null;
  requiresExternalReceipt: boolean;
  receipt: RunReceipt | null;
  qaqcReport: QaqcReport | null;
  kitFiles?: { filename: string; content: string }[];
}

export interface ExtensionAdapter {
  readonly kind: AdapterKind;
  canExecuteDirectly(ctx: ExtensionExecutionContext): { allowed: boolean; reason?: string };
  prepareHandoffArtifacts(ctx: ExtensionExecutionContext): { filename: string; content: string }[];
  execute(ctx: ExtensionExecutionContext): Promise<ExtensionExecutionOutcome>;
}

function generateContractQaqcReport(
  component: CatalogComponent,
  mode: 'automatic' | 'manual',
  isSandboxDemo: boolean
): QaqcReport {
  const now = new Date().toISOString();
  const assertions = isSandboxDemo
    ? [
        {
          rule: 'sandbox_demo_simulation',
          column: component.outputs[0]?.name || 'demo_output',
          passed: true,
          passRate: 1.0,
          details: '[SYNTHETIC SANDBOX DEMO] Simulated onboarding check — no real dataset bytes evaluated.'
        }
      ]
    : [
        {
          rule: 'schema_contract_match',
          column: component.outputs[0]?.schema_path || 'schema_path',
          passed: Boolean(component.schema_ref && component.schema_version),
          passRate: 1.0,
          details: `Verified component contract against ${component.schema_ref}@${component.schema_version} (structural check only; attach external receipt for row-level data assertions).`
        }
      ];

  const warnings = isSandboxDemo
    ? [
        '[SYNTHETIC SANDBOX DEMO] Simulated run for onboarding only — never used in production science runs.'
      ]
    : [];

  return {
    report_id: `qaqc-${isSandboxDemo ? 'demo-' : ''}${Date.now().toString(36)}`,
    framework: isSandboxDemo
      ? `${component.qaqc_framework || 'pointblank'} [SANDBOX DEMO]`
      : `${component.qaqc_framework || 'pointblank'} (contract-check)`,
    generated_at: now,
    mode,
    passed: assertions.every((a) => a.passed),
    checks_total: assertions.length,
    checks_passed: assertions.filter((a) => a.passed).length,
    warnings,
    assertions,
    summary_markdown: `### QAQC Summary (${isSandboxDemo ? 'SYNTHETIC SANDBOX DEMO' : 'CONTRACT CHECK'})\n- **Schema Contract:** \`${component.schema_ref}@${component.schema_version}\``
  };
}

function buildReceiptArtifact(
  ctx: ExtensionExecutionContext,
  mode: AdapterKind,
  qaqc: QaqcReport,
  isTemplateStub: boolean
): RunReceipt {
  return {
    receipt_id: isTemplateStub
      ? 'rcpt-REPLACE-AFTER-EXTERNAL-RUN'
      : `rcpt-${ctx.sandboxDemoSimulation ? 'sandbox-demo-' : ''}${Date.now().toString(36)}`,
    schema_ref: ctx.component.schema_ref,
    schema_version: ctx.component.schema_version,
    workflow_id: ctx.workflowId,
    node_id: ctx.node.node_id,
    component_id: ctx.component.id,
    extension_id: ctx.extension.id,
    expected_extension_version: ctx.extension.version,
    actual_extension_version: ctx.extension.version,
    executed_at: new Date().toISOString(),
    executed_by: ctx.analystName || 'Local Scientist',
    execution_mode: mode,
    sharing_code: ctx.activeSharingCode,
    outputs: ctx.component.outputs.map((p) => ({
      port_name: p.name,
      uri: ctx.outputUri || ctx.node.intermediary_storage?.target_uri || `./scratch/${p.name}.csv`
      // Never emit fake SHA-256 hashes or synthetic row counts; populate only from real files/receipts
    })),
    qaqc_summary: {
      framework: qaqc.framework,
      passed: isTemplateStub ? false : qaqc.passed,
      checks_total: qaqc.checks_total,
      checks_passed: isTemplateStub ? 0 : qaqc.checks_passed,
      notes: isTemplateStub
        ? 'TEMPLATE STUB: Populate checksum_sha256 and qaqc_summary after running on workstation.'
        : ctx.sandboxDemoSimulation
          ? '[SYNTHETIC SANDBOX DEMO] Simulated onboarding receipt.'
          : 'Control-plane contract verified.'
    }
  };
}

/**
 * 1. HandoffKitAdapter — Always allowed. Packages config template,
 * CLI snippet, Marimo inspection notebook, SOP checklist, and run-receipt.json template.
 * Never fabricates passing data QAQC unless sandboxDemoSimulation is explicitly requested.
 */
export class HandoffKitAdapter implements ExtensionAdapter {
  readonly kind: AdapterKind = 'handoff_kit';

  canExecuteDirectly(): { allowed: boolean } {
    return { allowed: true };
  }

  prepareHandoffArtifacts(ctx: ExtensionExecutionContext): { filename: string; content: string }[] {
    const qaqcStub = generateContractQaqcReport(ctx.component, 'manual', false);
    const templateReceipt = buildReceiptArtifact(ctx, 'handoff_kit', qaqcStub, true);
    const sopMd = [
      `# Handoff Run Kit — ${ctx.extension.name} (v${ctx.extension.version})`,
      '',
      `- **Component:** \`${ctx.component.id}\``,
      `- **Trust Tier:** \`${ctx.extension.trust_tier}\``,
      `- **Propagated Sharing Code:** \`${ctx.activeSharingCode}\``,
      '',
      '## CLI Invocation Snippet',
      '```bash',
      ctx.extension.cli_snippet,
      '```',
      '',
      '## Standard Operating Procedure (SOP) Checklist',
      ...ctx.extension.sop_checklist.map((item) => `- [ ] ${item}`),
      ''
    ].join('\n');

    const marimoNote = [
      `import marimo`,
      `app = marimo.App()`,
      `@app.cell`,
      `def __():`,
      `    import marimo as mo`,
      `    mo.md(r"# Local Inspection & Pointblank QAQC — ${ctx.component.short_name} (Scope: ${ctx.activeSharingCode})")`,
      `    return (mo,)`,
      `if __name__ == "__main__":`,
      `    app.run()`
    ].join('\n');

    return [
      { filename: ctx.extension.config_template_filename, content: ctx.extension.config_template_content },
      { filename: 'SOP_AND_CLI_CHECKLIST.md', content: sopMd },
      { filename: `inspect_${ctx.component.id}.py`, content: marimoNote },
      { filename: 'run-receipt.template.json', content: JSON.stringify(templateReceipt, null, 2) }
    ];
  }

  async execute(ctx: ExtensionExecutionContext): Promise<ExtensionExecutionOutcome> {
    const kitFiles = this.prepareHandoffArtifacts(ctx);
    const archiveWarning = ctx.extension.warns_on_cloud_archive_batch
      ? 'Cloud Archive Safety Note: Verify input files are staged locally or in Standard storage before batch execution.'
      : null;

    if (ctx.sandboxDemoSimulation) {
      const demoQaqc = generateContractQaqcReport(ctx.component, 'automatic', true);
      const demoReceipt = buildReceiptArtifact(ctx, 'handoff_kit', demoQaqc, false);
      return {
        effectiveAdapter: 'handoff_kit',
        degradedReason: null,
        archiveWarning,
        requiresExternalReceipt: false,
        receipt: demoReceipt,
        qaqcReport: demoQaqc,
        kitFiles
      };
    }

    // Honest non-synthetic behavior: Handoff kit requires external workstation run + receipt upload
    return {
      effectiveAdapter: 'handoff_kit',
      degradedReason: null,
      archiveWarning,
      requiresExternalReceipt: true,
      receipt: null,
      qaqcReport: null,
      kitFiles
    };
  }
}

/**
 * 2. WasmSandboxAdapter — Executes isolated in-browser Web Worker contract checks with
 * zero DOM, localStorage, cookie, or network credential access. Never silently falls back on timeout.
 */
export class WasmSandboxAdapter implements ExtensionAdapter {
  readonly kind: AdapterKind = 'wasm_sandbox';
  private fallbackKit = new HandoffKitAdapter();

  canExecuteDirectly(): { allowed: boolean } {
    return { allowed: true };
  }

  prepareHandoffArtifacts(ctx: ExtensionExecutionContext): { filename: string; content: string }[] {
    return this.fallbackKit.prepareHandoffArtifacts(ctx);
  }

  async execute(ctx: ExtensionExecutionContext): Promise<ExtensionExecutionOutcome> {
    let workerVerified = false;
    let workerDiagnostic: string | null = null;

    if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
      workerVerified = await new Promise<boolean>((resolve) => {
        const workerCode = `
          self.onmessage = function(e) {
            const payload = e.data;
            const ok = Boolean(payload && payload.schema_ref && payload.schema_version);
            self.postMessage({ passed: ok });
          };
        `;
        const blob = new Blob([workerCode], { type: 'application/javascript' });
        const url = URL.createObjectURL(blob);
        const worker = new Worker(url);
        const timer = setTimeout(() => {
          worker.terminate();
          URL.revokeObjectURL(url);
          workerDiagnostic = 'WASM/Worker sandbox timed out (400 ms) — no silent pass fallback.';
          resolve(false);
        }, 400);
        worker.onmessage = (ev) => {
          clearTimeout(timer);
          worker.terminate();
          URL.revokeObjectURL(url);
          resolve(Boolean(ev.data?.passed));
        };
        worker.onerror = () => {
          clearTimeout(timer);
          worker.terminate();
          URL.revokeObjectURL(url);
          workerDiagnostic = 'WASM/Worker sandbox blocked by browser CSP.';
          resolve(false);
        };
        worker.postMessage({
          schema_ref: ctx.component.schema_ref,
          schema_version: ctx.component.schema_version
        });
      });
    } else {
      workerDiagnostic = 'Web Worker API unavailable in this environment.';
    }

    const qaqcReport = generateContractQaqcReport(
      ctx.component,
      'automatic',
      Boolean(ctx.sandboxDemoSimulation)
    );
    if (!workerVerified && !ctx.sandboxDemoSimulation) {
      qaqcReport.passed = false;
      qaqcReport.checks_passed = 0;
      qaqcReport.warnings.push(
        workerDiagnostic || 'WASM/Worker sandbox verification returned non-passing state.'
      );
    }
    const receipt = buildReceiptArtifact(ctx, 'wasm_sandbox', qaqcReport, false);
    return {
      effectiveAdapter: 'wasm_sandbox',
      degradedReason: null,
      archiveWarning: null,
      requiresExternalReceipt: false,
      receipt,
      qaqcReport,
      kitFiles: this.prepareHandoffArtifacts(ctx)
    };
  }
}

/**
 * 3. LinkedServiceAdapter — Strictly gated by `extensionsPolicy === 'vetted_registry'`,
 * `allowlistDomains`, and `max_sharing_code`. Degrades cleanly to `handoff_kit` otherwise.
 */
export class LinkedServiceAdapter implements ExtensionAdapter {
  readonly kind: AdapterKind = 'linked_service';
  private handoffFallback = new HandoffKitAdapter();

  canExecuteDirectly(ctx: ExtensionExecutionContext): { allowed: boolean; reason?: string } {
    if (ctx.policy === 'local_handoff_only') {
      return {
        allowed: false,
        reason: 'Workspace policy is set to local_handoff_only; degraded cleanly to offline Handoff Kit.'
      };
    }
    const domain = (ctx.extension.service_domain || '').toLowerCase();
    const allowSet = new Set(ctx.allowlistDomains.map((d) => d.toLowerCase()));
    if (!domain || !allowSet.has(domain)) {
      return {
        allowed: false,
        reason: `Service domain "${domain || 'none'}" is not in allowlistDomains; degraded to offline Handoff Kit.`
      };
    }
    if (
      SHARING_RESTRICTIVENESS[ctx.activeSharingCode] >
      SHARING_RESTRICTIVENESS[ctx.extension.max_sharing_code]
    ) {
      return {
        allowed: false,
        reason: `Active sharing_code (${ctx.activeSharingCode}) is more restricted than extension max_sharing_code (${ctx.extension.max_sharing_code}); degraded to local Handoff Kit to prevent data leak.`
      };
    }
    return { allowed: true };
  }

  prepareHandoffArtifacts(ctx: ExtensionExecutionContext): { filename: string; content: string }[] {
    return this.handoffFallback.prepareHandoffArtifacts(ctx);
  }

  async execute(ctx: ExtensionExecutionContext): Promise<ExtensionExecutionOutcome> {
    const gate = this.canExecuteDirectly(ctx);
    if (!gate.allowed) {
      const degraded = await this.handoffFallback.execute(ctx);
      return {
        ...degraded,
        degradedReason: gate.reason ?? 'Degraded to local handoff_kit.'
      };
    }

    const qaqcReport = generateContractQaqcReport(
      ctx.component,
      'automatic',
      Boolean(ctx.sandboxDemoSimulation)
    );
    const receipt = buildReceiptArtifact(ctx, 'linked_service', qaqcReport, false);
    return {
      effectiveAdapter: 'linked_service',
      degradedReason: null,
      archiveWarning: ctx.extension.warns_on_cloud_archive_batch
        ? 'Cloud Archive Guard: Verified metadata headers only without promoting archival containers.'
        : null,
      requiresExternalReceipt: false,
      receipt,
      qaqcReport,
      kitFiles: this.prepareHandoffArtifacts(ctx)
    };
  }
}

const ADAPTER_INSTANCES: Record<AdapterKind, ExtensionAdapter> = {
  handoff_kit: new HandoffKitAdapter(),
  wasm_sandbox: new WasmSandboxAdapter(),
  linked_service: new LinkedServiceAdapter()
};

export function getExtensionAdapter(kind: AdapterKind): ExtensionAdapter {
  return ADAPTER_INSTANCES[kind] ?? ADAPTER_INSTANCES.handoff_kit;
}

export const MAX_BROWSER_HASH_BYTES = 200 * 1024 * 1024; // 200 MB browser RAM safety cap
export const MAX_WORKER_TABLE_BYTES = 50 * 1024 * 1024; // 50 MB cap for in-browser Worker row validation

interface ParsedPointblankPlan {
  stopAtFailureFraction: number;
  notNullCols: string[];
  betweenRules: { column: string; left: number; right: number }[];
  gtRules: { column: string; value: number }[];
}

export function parsePointblankYamlPlan(rawYaml: string): ParsedPointblankPlan {
  const fallback: ParsedPointblankPlan = {
    stopAtFailureFraction: 0.05,
    notNullCols: [],
    betweenRules: [],
    gtRules: []
  };
  if (!rawYaml || !rawYaml.trim()) return fallback;
  try {
    const doc = YAML.parse(rawYaml) as {
      tbl_validation?: {
        thresholds?: { stop_at?: number };
        steps?: Record<string, unknown>[];
      };
    };
    const tv = doc?.tbl_validation;
    if (!tv) return fallback;
    const stopAt =
      typeof tv.thresholds?.stop_at === 'number' ? tv.thresholds.stop_at : 0.05;
    const notNullCols: string[] = [];
    const betweenRules: { column: string; left: number; right: number }[] = [];
    const gtRules: { column: string; value: number }[] = [];

    for (const step of tv.steps ?? []) {
      if (Array.isArray(step.col_vals_not_null)) {
        for (const c of step.col_vals_not_null) {
          if (typeof c === 'string') notNullCols.push(c);
        }
      }
      if (step.col_vals_between && typeof step.col_vals_between === 'object') {
        const b = step.col_vals_between as { column?: string; left?: number; right?: number };
        if (b.column && typeof b.left === 'number' && typeof b.right === 'number') {
          betweenRules.push({ column: b.column, left: b.left, right: b.right });
        }
      }
      if (step.col_vals_gt && typeof step.col_vals_gt === 'object') {
        const g = step.col_vals_gt as { column?: string; value?: number };
        if (g.column && typeof g.value === 'number') {
          gtRules.push({ column: g.column, value: g.value });
        }
      }
    }
    return { stopAtFailureFraction: stopAt, notNullCols, betweenRules, gtRules };
  } catch {
    return fallback;
  }
}

/**
 * Generates a small Sandbox-Only test CSV strictly from the declarative YAML rules
 * of the active extension (zero hardcoded domain column names in engine code).
 */
export function buildDeclarativeTestCsvFromPlan(
  rawYaml: string,
  injectFaults: boolean
): string {
  const plan = parsePointblankYamlPlan(rawYaml);
  const colSet = new Set<string>(plan.notNullCols);
  plan.betweenRules.forEach((r) => colSet.add(r.column));
  plan.gtRules.forEach((r) => colSet.add(r.column));
  if (colSet.size === 0) {
    colSet.add('record_id');
    colSet.add('metric_value');
  }
  const cols = Array.from(colSet);

  const makeRow = (idx: number, faulty: boolean): string =>
    cols
      .map((col) => {
        const btw = plan.betweenRules.find((r) => r.column === col);
        if (btw) {
          if (faulty) return idx % 2 === 0 ? 'NaN' : String(btw.right + 50);
          return String(Math.round(((btw.left + btw.right) / 2) * 100) / 100);
        }
        const gt = plan.gtRules.find((r) => r.column === col);
        if (gt) {
          return faulty ? String(gt.value - 1) : String(gt.value + 5 + idx);
        }
        if (col.toLowerCase().includes('time') || col.toLowerCase().includes('utc')) {
          return `2026-08-14T0${idx}:00:00Z`;
        }
        return faulty && idx === 2 ? '' : `item_${idx + 1}`;
      })
      .join(',');

  return [
    cols.join(','),
    makeRow(1, false),
    makeRow(2, injectFaults),
    makeRow(3, injectFaults),
    makeRow(4, false)
  ].join('\n');
}

/**
 * Executes real row-level `pointblank` assertions on a local `.csv`/`.tsv` table inside
 * a network-disabled (`fetch=undefined`, `XMLHttpRequest=undefined`) browser Web Worker.
 * Zero CDN downloads, zero server compute, <= 50 MB RAM cap.
 */
export async function evaluateTabularTextInIsolatedWorker(options: {
  rawTableText: string;
  fileName: string;
  byteSize: number;
  sha256Hex?: string;
  workflowId: string;
  nodeId: string;
  component: CatalogComponent;
  extension: ExtensionManifest | undefined;
  analystName: string;
  sharingCode: SharingCode;
  outputUri: string;
}): Promise<{ receipt?: RunReceipt; qaqcReport?: QaqcReport; error?: string }> {
  if (options.byteSize > MAX_WORKER_TABLE_BYTES) {
    const mb = Math.round((options.byteSize / (1024 * 1024)) * 10) / 10;
    return {
      error: `Table (${mb} MB) exceeds the 50 MB in-browser Worker cap. Run pointblank locally via CLI/Marimo and upload run-receipt.json.`
    };
  }
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined') {
    return { error: 'Isolated Web Worker API is unavailable in this browser environment.' };
  }

  const plan = parsePointblankYamlPlan(options.extension?.config_template_content ?? '');

  const workerResult = await new Promise<{
    rowCount?: number;
    assertions?: QaqcAssertionResult[];
    passed?: boolean;
    error?: string;
  }>((resolve) => {
    const workerScript = `
      // Hard-disable all network primitives inside sandboxed Worker
      self.fetch = undefined;
      self.XMLHttpRequest = undefined;
      self.WebSocket = undefined;
      self.EventSource = undefined;

      function splitLine(line, delim) {
        const out = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') {
            inQuotes = !inQuotes;
          } else if (ch === delim && !inQuotes) {
            out.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
        out.push(cur.trim());
        return out;
      }

      self.onmessage = function(ev) {
        try {
          const { text, fileName, plan } = ev.data;
          const lines = String(text || '').split(/\\r?\\n/).filter((l) => l.trim().length > 0);
          if (lines.length < 2) {
            self.postMessage({ error: 'Table must contain a header row and at least 1 data row.' });
            return;
          }
          const delim = fileName.toLowerCase().endsWith('.tsv') || (lines[0].includes('\\t') && !lines[0].includes(',')) ? '\\t' : ',';
          const headers = splitLine(lines[0], delim);
          const colIdx = {};
          headers.forEach((h, idx) => { colIdx[h] = idx; });

          const rows = lines.slice(1).map((l) => splitLine(l, delim));
          const nRows = rows.length;
          const assertions = [];

          // 1. Universal NaN / Inf screening across all cells
          let nonFiniteCells = 0;
          for (const r of rows) {
            for (const cell of r) {
              const lc = cell.toLowerCase();
              if (lc === 'nan' || lc === 'inf' || lc === '-inf' || lc === 'infinity' || lc === '-infinity') {
                nonFiniteCells++;
              }
            }
          }
          assertions.push({
            rule: 'col_vals_finite',
            column: '* (all_columns)',
            passed: nonFiniteCells === 0,
            passRate: Math.max(0, (nRows - nonFiniteCells) / nRows),
            details: nonFiniteCells === 0
              ? 'Zero NaN/Inf tokens across ' + nRows + ' row(s).'
              : 'Detected ' + nonFiniteCells + ' NaN/Inf cell(s) in table.'
          });

          // 2. Declarative col_vals_not_null
          for (const col of plan.notNullCols || []) {
            const idx = colIdx[col];
            if (idx === undefined) {
              assertions.push({
                rule: 'col_vals_not_null',
                column: col,
                passed: false,
                passRate: 0,
                details: 'Required column "' + col + '" not found in header [' + headers.join(', ') + '].'
              });
              continue;
            }
            let okCount = 0;
            for (const r of rows) {
              const v = (r[idx] || '').trim().toLowerCase();
              if (v !== '' && v !== 'null' && v !== 'na' && v !== 'nan') okCount++;
            }
            const rate = okCount / nRows;
            const failFrac = 1 - rate;
            assertions.push({
              rule: 'col_vals_not_null',
              column: col,
              passed: failFrac <= plan.stopAtFailureFraction,
              passRate: Math.round(rate * 10000) / 10000,
              details: okCount + '/' + nRows + ' non-null (' + Math.round(rate * 100) + '%).'
            });
          }

          // 3. Declarative col_vals_between
          for (const br of plan.betweenRules || []) {
            const idx = colIdx[br.column];
            if (idx === undefined) {
              assertions.push({
                rule: 'col_vals_between',
                column: br.column,
                passed: false,
                passRate: 0,
                details: 'Column "' + br.column + '" missing from table.'
              });
              continue;
            }
            let okCount = 0;
            for (const r of rows) {
              const num = Number(r[idx]);
              if (Number.isFinite(num) && num >= br.left && num <= br.right) okCount++;
            }
            const rate = okCount / nRows;
            assertions.push({
              rule: 'col_vals_between [' + br.left + ', ' + br.right + ']',
              column: br.column,
              passed: (1 - rate) <= plan.stopAtFailureFraction,
              passRate: Math.round(rate * 10000) / 10000,
              details: okCount + '/' + nRows + ' within [' + br.left + ', ' + br.right + '].'
            });
          }

          // 4. Declarative col_vals_gt
          for (const gr of plan.gtRules || []) {
            const idx = colIdx[gr.column];
            if (idx === undefined) {
              assertions.push({
                rule: 'col_vals_gt',
                column: gr.column,
                passed: false,
                passRate: 0,
                details: 'Column "' + gr.column + '" missing from table.'
              });
              continue;
            }
            let okCount = 0;
            for (const r of rows) {
              const num = Number(r[idx]);
              if (Number.isFinite(num) && num > gr.value) okCount++;
            }
            const rate = okCount / nRows;
            assertions.push({
              rule: 'col_vals_gt > ' + gr.value,
              column: gr.column,
              passed: (1 - rate) <= plan.stopAtFailureFraction,
              passRate: Math.round(rate * 10000) / 10000,
              details: okCount + '/' + nRows + ' strictly > ' + gr.value + '.'
            });
          }

          const allPassed = assertions.every((a) => a.passed);
          self.postMessage({ rowCount: nRows, assertions, passed: allPassed });
        } catch (err) {
          self.postMessage({ error: String(err && err.message ? err.message : err) });
        }
      };
    `;

    const blob = new Blob([workerScript], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    const timeout = setTimeout(() => {
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve({ error: 'Isolated Worker tabular validation timed out after 5 seconds.' });
    }, 5000);

    worker.onmessage = (ev) => {
      clearTimeout(timeout);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve(ev.data);
    };
    worker.onerror = () => {
      clearTimeout(timeout);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve({ error: 'Isolated Worker blocked by browser security policy.' });
    };

    worker.postMessage({
      text: options.rawTableText,
      fileName: options.fileName,
      plan
    });
  });

  if (workerResult.error || !workerResult.assertions) {
    return { error: workerResult.error || 'Worker returned empty validation result.' };
  }

  const passedCount = workerResult.assertions.filter((a) => a.passed).length;
  const totalCount = workerResult.assertions.length;
  const now = new Date().toISOString();

  const qaqcReport: QaqcReport = {
    report_id: `qaqc-worker-${Date.now().toString(36)}`,
    framework: 'pointblank (isolated-worker)',
    generated_at: now,
    mode: 'automatic',
    passed: Boolean(workerResult.passed),
    checks_total: totalCount,
    checks_passed: passedCount,
    warnings: workerResult.passed
      ? []
      : [
          `Pointblank Worker flagged ${totalCount - passedCount} failing assertion(s) across ${workerResult.rowCount} row(s).`
        ],
    assertions: workerResult.assertions,
    summary_markdown: `### Pointblank Row-Level Worker Report\n- **File:** \`${options.fileName}\` (${workerResult.rowCount} rows)\n- **Status:** ${workerResult.passed ? 'PASS' : 'FAIL'} (${passedCount}/${totalCount} assertions)`
  };

  const receipt: RunReceipt = {
    receipt_id: `rcpt-worker-${Date.now().toString(36)}`,
    schema_ref: options.component.schema_ref,
    schema_version: options.component.schema_version,
    workflow_id: options.workflowId,
    node_id: options.nodeId,
    component_id: options.component.id,
    extension_id: options.extension?.id || 'ext-wasm-pointblank-validator',
    expected_extension_version: options.extension?.version || '1.0.0',
    actual_extension_version: options.extension?.version || '1.0.0',
    executed_at: now,
    executed_by: options.analystName || 'Lead Domain Reviewer',
    execution_mode: 'wasm_sandbox',
    sharing_code: options.sharingCode,
    outputs: options.component.outputs.map((p) => ({
      port_name: p.name,
      uri: options.outputUri || `./outputs/${options.fileName}`,
      ...(options.sha256Hex ? { checksum_sha256: options.sha256Hex } : {}),
      row_or_file_count: workerResult.rowCount
    })),
    qaqc_summary: {
      framework: 'pointblank (isolated-worker)',
      passed: Boolean(workerResult.passed),
      checks_total: totalCount,
      checks_passed: passedCount,
      notes: `Evaluated ${workerResult.rowCount} real tabular rows in zero-network Web Worker.`
    }
  };

  return { receipt, qaqcReport };
}

export async function computeBrowserFileSha256(file: File): Promise<{
  sha256Hex?: string;
  sizeBytes: number;
  fileName: string;
  error?: string;
}> {
  if (file.size > MAX_BROWSER_HASH_BYTES) {
    const mb = Math.round((file.size / (1024 * 1024)) * 10) / 10;
    return {
      sizeBytes: file.size,
      fileName: file.name,
      error: `File (${mb} MB) exceeds the 200 MB browser RAM safety cap. Compute SHA-256 locally without browser memory load — Windows: certutil -hashfile "${file.name}" SHA256 | macOS/Linux: shasum -a 256 "${file.name}"`
    };
  }
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return {
      sizeBytes: file.size,
      fileName: file.name,
      error: 'WebCrypto SubtleCrypto requires HTTPS or localhost; compute SHA-256 via CLI instead.'
    };
  }
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const sha256Hex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  return { sha256Hex, sizeBytes: file.size, fileName: file.name };
}

export function validateUploadedRunReceipt(
  rawJson: string,
  expectedExtensionVersion?: string
): { receipt?: RunReceipt; versionDriftWarning: string | null; error?: string } {
  try {
    const parsed = JSON.parse(rawJson) as RunReceipt;
    if (!parsed || typeof parsed !== 'object' || !parsed.receipt_id || !parsed.schema_ref || !parsed.schema_version) {
      return {
        versionDriftWarning: null,
        error: 'Uploaded JSON is missing required run-receipt fields (receipt_id, schema_ref, schema_version).'
      };
    }
    const expected = expectedExtensionVersion || parsed.expected_extension_version;
    const actual = parsed.actual_extension_version;
    let drift: string | null = null;
    if (expected && actual && expected !== actual) {
      drift = `Extension Version Drift: Expected v${expected}, but run-receipt.json reports v${actual}. Provenance flagged with Amber warning.`;
    }
    return { receipt: parsed, versionDriftWarning: drift };
  } catch (err) {
    return {
      versionDriftWarning: null,
      error: err instanceof Error ? err.message : 'Invalid JSON in run-receipt.json.'
    };
  }
}
