import type {
  CatalogComponent,
  ComponentPort,
  ExploreArtifactKind,
  ExploreCheckpointState,
  ExploreDatasetPreview,
  ExploreExecutionMode,
  ExploreNotebookDraft,
  ExploreReviewFinding,
  ExploreReviewReport,
  ExploreReviewRule,
  ExploreRuleOverride,
  ExploreStarterTemplate,
  ExtensionsPolicy,
  SavedUserFunction,
  SchemaDefinition,
  SharingCode
} from '../../types/mixtape';
import { scanStringForSecrets } from '../../review-engine';

const PYTHON_STDLIB = new Set([
  'os',
  'sys',
  're',
  'json',
  'csv',
  'math',
  'time',
  'datetime',
  'pathlib',
  'typing',
  'collections',
  'itertools',
  'functools',
  'statistics',
  'hashlib',
  'io',
  'urllib',
  'user_workspace'
]);

const R_BASE_PKGS = new Set(['base', 'stats', 'utils', 'graphics', 'grDevices', 'methods', 'datasets']);

let ephemeralExploreAssistantKey: string | null = null;

if (typeof window !== 'undefined') {
  const purgeExploreKey = () => {
    ephemeralExploreAssistantKey = null;
  };
  window.addEventListener('pagehide', purgeExploreKey);
  window.addEventListener('beforeunload', purgeExploreKey);
}

export function setEphemeralExploreApiKey(key: string | null): void {
  ephemeralExploreAssistantKey = key ? key.trim() : null;
}

export function hasEphemeralExploreApiKey(): boolean {
  return Boolean(ephemeralExploreAssistantKey);
}

export function formatDefaultExploreName(topic = 'feature-qc', dataTag = 'survey01', dateIso?: string): string {
  const day = (dateIso || new Date().toISOString()).slice(0, 10);
  const cleanTopic = topic
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'explore';
  const cleanData = dataTag
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'dataset';
  return `${cleanTopic}-${cleanData}-${day}`;
}

export function createBlankExploreDraft(params: {
  name: string;
  author: string;
  dateInitiated: string;
  description: string;
  kind: ExploreArtifactKind;
  executionMode: ExploreExecutionMode;
  schemaRef: string;
  schemaVersion: string;
  sharingCode: SharingCode;
  suggestedCategory: string;
  targetGithubRepo?: string;
  linkedGithubIssue?: string;
  linkedManagerProjectId?: string | null;
  primaryInPath?: string;
  primaryOutPath?: string;
}): ExploreNotebookDraft {
  const now = new Date().toISOString();
  const inPath = params.primaryInPath || 'raw.survey.observations';
  const outPath = params.primaryOutPath || 'validated.survey.clean_table';

  const marimoStarter = `import marimo as mo
import pandas as pd
import pointblank as pb
from user_workspace.checkpoints import human_review_checkpoint

# @mixtape_input: ${inPath} (text/csv)
# @mixtape_output: ${outPath} (text/csv)

app = mo.App(width="medium")

@app.cell
def load_sample_data():
    # Row-capped preview protects browser memory and avoids cloud archive batch charges
    df = pd.read_csv("./datasets/sample_preview.csv", nrows=100)
    return (df,)

@app.cell
def interactive_filter_widget():
    threshold = mo.ui.slider(start=0.0, stop=1.0, step=0.05, value=0.65, label="Quality / Confidence Cutoff")
    return (threshold,)

@app.cell
def run_pointblank_qaqc(df):
    validation = (
        pb.Validate(data=df)
        .col_vals_not_null(columns=list(df.columns[:1]))
        .interrogate()
    )
    return (validation,)

@app.cell
def pause_for_outlier_review(df, threshold):
    human_review_checkpoint(
        step_name="Inspect Flagged Outliers Before Track Graduation",
        flagged_count=3,
        reason="Confirm threshold edge cases before publishing reusable workflow component"
    )
    return ()

if __name__ == "__main__":
    app.run()
`;

  const quartoStarter = `## Exploratory Method & QAQC Summary

<!-- @mixtape_input: ${inPath} -->
<!-- @mixtape_output: ${outPath} -->

${params.description}

$$Q_{\\text{pass}} = \\frac{N_{\\text{valid}}}{N_{\\text{total}}}$$

\`\`\`{mermaid}
flowchart LR
  In["${inPath}"] --> QC["Pointblank Validation"]
  QC --> Out["${outPath}"]
\`\`\`

\`\`\`{python}
import pandas as pd
import pointblank as pb

df = pd.read_csv("./datasets/sample_preview.csv", nrows=100)
pb.Validate(data=df).interrogate()
\`\`\`
`;

  const codeContent = params.kind === 'marimo' ? marimoStarter : quartoStarter;
  const frontmatter =
    params.kind === 'quarto'
      ? {
          title: params.name,
          author: params.author,
          date: params.dateInitiated,
          format: 'html' as const,
          execute_echo: true
        }
      : undefined;

  return {
    id: `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name: params.name.trim(),
    title: params.name.trim(),
    author: params.author.trim(),
    date_initiated: params.dateInitiated,
    description: params.description.trim(),
    kind: params.kind,
    execution_mode: params.executionMode,
    schema_ref: params.schemaRef,
    schema_version: params.schemaVersion,
    sharing_code: params.sharingCode,
    suggested_category: params.suggestedCategory,
    tags: [params.kind, 'explore-draft'],
    target_github_repo: params.targetGithubRepo,
    linked_github_issue: params.linkedGithubIssue,
    linked_manager_project_id: params.linkedManagerProjectId ?? null,
    forked_from_id: null,
    stripped_prior_receipt: false,
    created_at: now,
    updated_at: now,
    code_content: codeContent,
    quarto_frontmatter: frontmatter,
    dataset_preview: null,
    checkpoint_state: null,
    snapshots: [
      {
        id: `snap-init-${Date.now().toString(36)}`,
        saved_at: now,
        label: 'Initial Starter State',
        code_content: codeContent,
        quarto_frontmatter: frontmatter
      }
    ],
    run_receipt: null
  };
}

/**
 * 1-Click Fork / Clone of any community starter example or existing draft:
 * Explicitly strips any historical `run_receipt` / `prior_run_receipt` and assigns a new `<topic>-<data>-<date>` name.
 */
export function forkExploreTemplateOrDraft(
  source: ExploreStarterTemplate | ExploreNotebookDraft,
  newName: string,
  newAuthor: string
): ExploreNotebookDraft {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const hadReceipt = Boolean(
    ('prior_run_receipt' in source && source.prior_run_receipt) ||
      ('run_receipt' in source && source.run_receipt)
  );
  const clonedFrontmatter = source.quarto_frontmatter
    ? {
        ...source.quarto_frontmatter,
        title: newName,
        author: newAuthor || source.author,
        date: today
      }
    : undefined;

  return {
    id: `exp-fork-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name: newName.trim(),
    title: source.title || newName.trim(),
    author: newAuthor.trim() || source.author,
    date_initiated: today,
    description: source.description,
    kind: source.kind,
    execution_mode: source.execution_mode,
    schema_ref: source.schema_ref,
    schema_version: source.schema_version,
    sharing_code: source.sharing_code,
    suggested_category: source.suggested_category || '5. Analysis & Modeling',
    tags: Array.from(new Set([...(source.tags ?? []), 'forked'])),
    forked_from_id: source.id,
    stripped_prior_receipt: hadReceipt,
    created_at: now,
    updated_at: now,
    code_content: source.code_content,
    quarto_frontmatter: clonedFrontmatter,
    dataset_preview: null,
    checkpoint_state: null,
    snapshots: [
      {
        id: `snap-fork-${Date.now().toString(36)}`,
        saved_at: now,
        label: `Forked from ${source.name} (Receipts Stripped)`,
        code_content: source.code_content,
        quarto_frontmatter: clonedFrontmatter
      }
    ],
    run_receipt: null
  };
}

/**
 * Large File & Memory Guardrail Parser:
 * Parses only the first `maxRows` lines/records so browser RAM & Pyodide/WASM stay snappy.
 */
export function parseDatasetWithRowGuardrail(
  rawText: string,
  fileName: string,
  sizeBytes: number,
  maxRows: number
): ExploreDatasetPreview {
  const safeLimit = Math.max(5, Math.min(5000, Math.floor(maxRows || 100)));
  const trimmed = rawText.trim();

  if (fileName.toLowerCase().endsWith('.json') && trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed) as Record<string, unknown>[];
      const totalRows = arr.length;
      const sliced = arr.slice(0, safeLimit);
      const columns = sliced[0] ? Object.keys(sliced[0]) : [];
      const sampleRows = sliced.slice(0, 25).map((row) => {
        const rec: Record<string, string> = {};
        for (const col of columns) rec[col] = String(row[col] ?? '');
        return rec;
      });
      return {
        name: fileName,
        uri: `./datasets/${fileName}`,
        totalRows,
        loadedRowLimit: safeLimit,
        truncated: totalRows > safeLimit,
        schemaOnly: false,
        sizeBytes,
        columns,
        sampleRows
      };
    } catch {
      // fall through to line parser
    }
  }

  const sep = fileName.toLowerCase().endsWith('.tsv') || rawText.includes('\t') ? '\t' : ',';
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const headerLine = lines[0] ?? '';
  const columns = headerLine
    .split(sep)
    .map((c) => c.trim().replace(/^"|"$/g, ''))
    .filter(Boolean);

  const totalRows = Math.max(0, lines.length - 1);
  const dataLines = lines.slice(1, 1 + safeLimit);
  const sampleRows = dataLines.slice(0, 25).map((line) => {
    const vals = line.split(sep).map((v) => v.trim().replace(/^"|"$/g, ''));
    const rec: Record<string, string> = {};
    columns.forEach((col, i) => {
      rec[col] = vals[i] ?? '';
    });
    return rec;
  });

  return {
    name: fileName,
    uri: `./datasets/${fileName}`,
    totalRows,
    loadedRowLimit: safeLimit,
    truncated: totalRows > safeLimit,
    schemaOnly: false,
    sizeBytes,
    columns,
    sampleRows
  };
}

/**
 * Generates a 0-cloud-cost, schema-typed synthetic preview table directly from the active SchemaDefinition.
 */
export function buildSchemaOnlyDraftDataset(schema?: SchemaDefinition): ExploreDatasetPreview {
  const fields = schema?.fields ?? [];
  const columns =
    fields.length > 0
      ? fields.slice(0, 6).map((f) => f.column || f.path.split('.').pop() || 'value')
      : ['record_id', 'timestamp_utc', 'metric_value', 'confidence_score'];

  const sampleRows = Array.from({ length: 6 }).map((_, idx) => {
    const rec: Record<string, string> = {};
    columns.forEach((col, cIdx) => {
      if (col.includes('id')) rec[col] = `SYNTH_${1001 + idx}`;
      else if (col.includes('time') || col.includes('date') || col.includes('utc')) {
        rec[col] = `2026-12-22T0${idx}:15:00Z`;
      } else if (col.includes('prob') || col.includes('conf')) {
        rec[col] = (0.58 + idx * 0.07).toFixed(2);
      } else {
        rec[col] = String((cIdx + 1) * 12.5 + idx * 3.2);
      }
    });
    return rec;
  });

  return {
    name: `${schema?.schema_ref || 'schema'}_draft_preview.csv`,
    uri: `./scratch/${schema?.schema_ref || 'schema'}_draft_preview.csv`,
    totalRows: 6,
    loadedRowLimit: 6,
    truncated: false,
    schemaOnly: true,
    sizeBytes: 0,
    columns,
    sampleRows
  };
}

export interface ParsedMarimoCell {
  index: number;
  fnName: string;
  body: string;
  hasSlider: boolean;
  hasQaqc: boolean;
  hasCheckpoint: boolean;
}

export function parseMarimoCells(code: string): ParsedMarimoCell[] {
  const parts = code.split(/@app\.cell\s*\r?\n/);
  if (parts.length <= 1) {
    return [
      {
        index: 1,
        fnName: 'script_main',
        body: code.trim(),
        hasSlider: /mo\.ui\.slider|anywidget/i.test(code),
        hasQaqc: /pointblank|pb\.Validate|create_agent/i.test(code),
        hasCheckpoint: /human_review_checkpoint\s*\(/.test(code)
      }
    ];
  }
  return parts.slice(1).map((chunk, i) => {
    const fnMatch = chunk.match(/def\s+([A-Za-z0-9_]+)\s*\(/);
    return {
      index: i + 1,
      fnName: fnMatch ? fnMatch[1] : `cell_${i + 1}`,
      body: chunk.trim(),
      hasSlider: /mo\.ui\.slider|anywidget/i.test(chunk),
      hasQaqc: /pointblank|pb\.Validate|create_agent/i.test(chunk),
      hasCheckpoint: /human_review_checkpoint\s*\(/.test(chunk)
    };
  });
}

export function detectCheckpointCallInCode(code: string): Omit<
  ExploreCheckpointState,
  'active' | 'pausedAt' | 'decisionNote'
> | null {
  if (!/human_review_checkpoint\s*\(/.test(code)) return null;
  const stepMatch = code.match(/step_name\s*=\s*["']([^"']+)["']/);
  const countMatch = code.match(/flagged_count\s*=\s*(\d+)/);
  const reasonMatch = code.match(/reason\s*=\s*["']([^"']+)["']/);
  return {
    stepName: stepMatch ? stepMatch[1] : 'Human Outlier & QAQC Review Checkpoint',
    flaggedCount: countMatch ? Number(countMatch[1]) : 3,
    reason:
      reasonMatch
        ? reasonMatch[1]
        : 'Review flagged edge cases before continuing or graduating this notebook to a Track.'
  };
}

/**
 * Deterministic Red / Yellow / Green Code & Safety Review Engine.
 * Reads declarative base rules and applies user overrides ONLY on `userOverridable === true` rules.
 */
export function evaluateExploreNotebookReview(
  draft: ExploreNotebookDraft,
  baseRules: ExploreReviewRule[],
  userOverrides: Record<string, ExploreRuleOverride> | undefined,
  extensionsPolicy: ExtensionsPolicy,
  allowlistDomains: string[]
): ExploreReviewReport {
  const findings: ExploreReviewFinding[] = [];
  const code = draft.code_content || '';

  const getEffectiveRule = (ruleId: string): { enabled: boolean; level: 'red' | 'yellow' | 'green'; rule?: ExploreReviewRule } => {
    const rule = baseRules.find((r) => r.id === ruleId);
    if (!rule) return { enabled: true, level: 'yellow' };
    if (!rule.userOverridable) {
      return { enabled: true, level: rule.level, rule };
    }
    const ov = userOverrides?.[ruleId];
    if (!ov) return { enabled: true, level: rule.level, rule };
    return {
      enabled: ov.enabled,
      level: ov.levelOverride ?? rule.level,
      rule
    };
  };

  // 1. exp-zero-secrets (IMMUTABLE RED)
  const secretHits = scanStringForSecrets(
    `${code}\n${draft.description}\n${JSON.stringify(draft.quarto_frontmatter ?? {})}`
  );
  if (secretHits.length > 0) {
    const r = getEffectiveRule('exp-zero-secrets');
    findings.push({
      ruleId: 'exp-zero-secrets',
      level: 'red',
      title: r.rule?.title || 'Hardcoded Secret or Private Endpoint Detected',
      detail: `Matched prohibited pattern(s): ${secretHits.join(', ')}`,
      remediation:
        r.rule?.remediation || 'Move credentials to gitignored .secrets/ or .env.local immediately.'
    });
  } else {
    findings.push({
      ruleId: 'exp-zero-secrets-pass',
      level: 'green',
      title: 'Zero Embedded Secrets or Private Endpoints',
      detail: 'Passed static secret, token, PEM, and private IP hygiene checks.',
      remediation: ''
    });
  }

  // 2. exp-mandatory-metadata (IMMUTABLE RED)
  const missingMeta: string[] = [];
  if (!draft.author.trim()) missingMeta.push('author');
  if (!draft.date_initiated.trim()) missingMeta.push('date_initiated');
  if (!draft.description.trim()) missingMeta.push('description');
  if (!draft.name.trim()) missingMeta.push('name');
  if (!draft.schema_ref.trim() || !draft.schema_version.trim()) missingMeta.push('schema_ref/version');
  if (missingMeta.length > 0) {
    const r = getEffectiveRule('exp-mandatory-metadata');
    findings.push({
      ruleId: 'exp-mandatory-metadata',
      level: 'red',
      title: r.rule?.title || 'Missing Mandatory Metadata Fields',
      detail: `Missing required field(s): ${missingMeta.join(', ')}`,
      remediation: r.rule?.remediation || 'Complete all 4 mandatory metadata fields.'
    });
  } else {
    findings.push({
      ruleId: 'exp-mandatory-metadata-pass',
      level: 'green',
      title: 'Mandatory Provenance Metadata Complete',
      detail: `Author (${draft.author}), date (${draft.date_initiated}), and ${draft.schema_ref}@${draft.schema_version} verified.`,
      remediation: ''
    });
  }

  // 3. exp-extension-policy-guard (IMMUTABLE RED)
  const urlMatches = Array.from(code.matchAll(/https?:\/\/([A-Za-z0-9.-]+)/gi)).map((m) =>
    m[1].toLowerCase()
  );
  const allowedSet = new Set([
    ...allowlistDomains.map((d) => d.toLowerCase()),
    'doi.org',
    'github.com',
    'rstudio.github.io'
  ]);
  const unallowedHosts = urlMatches.filter((h) => !allowedSet.has(h));
  if (extensionsPolicy === 'local_handoff_only' && urlMatches.length > 0) {
    findings.push({
      ruleId: 'exp-extension-policy-guard',
      level: 'red',
      title: 'Outbound URL Blocked Under `local_handoff_only` Policy',
      detail: `Detected network host(s) [${Array.from(new Set(urlMatches)).join(', ')}] while workstation policy is local_handoff_only.`,
      remediation: 'Use local file paths in ./datasets/ or switch to vetted_registry for allowlisted hosts.'
    });
  } else if (unallowedHosts.length > 0) {
    findings.push({
      ruleId: 'exp-extension-policy-guard',
      level: 'red',
      title: 'Unvetted External Domain Detected',
      detail: `Host(s) [${Array.from(new Set(unallowedHosts)).join(', ')}] are not in allowlistDomains.`,
      remediation: 'Restrict network calls to allowlisted scientific repositories or use local Handoff Kits.'
    });
  }

  // 4. exp-destructive-fs-guard (IMMUTABLE RED)
  if (/\b(shutil\.rmtree|os\.remove|os\.unlink|DROP\s+TABLE)\b/i.test(code)) {
    const r = getEffectiveRule('exp-destructive-fs-guard');
    findings.push({
      ruleId: 'exp-destructive-fs-guard',
      level: 'red',
      title: r.rule?.title || 'Destructive File or Table Command Detected',
      detail: 'Found destructive delete/drop call in exploratory script.',
      remediation: r.rule?.remediation || 'Write outputs strictly to ./scratch/ without deleting inputs.'
    });
  }

  // 5. exp-name-convention (OVERRIDABLE YELLOW)
  const nameRule = getEffectiveRule('exp-name-convention');
  if (nameRule.enabled) {
    const matchesPattern = /^[a-z0-9]+(?:-[a-z0-9]+)+-\d{4}-\d{2}-\d{2}$/.test(draft.name.trim());
    if (!matchesPattern) {
      findings.push({
        ruleId: 'exp-name-convention',
        level: nameRule.level,
        title: nameRule.rule?.title || 'Name Does Not Match `<topic>-<data>-<YYYY-MM-DD>`',
        detail: `Current name "${draft.name}" differs from standard <topic>-<data>-<YYYY-MM-DD> format.`,
        remediation: nameRule.rule?.remediation || 'Use lowercase hyphenated <topic>-<data>-<YYYY-MM-DD>.'
      });
    }
  }

  // 6. exp-qaqc-assertion (OVERRIDABLE YELLOW)
  const qaqcRule = getEffectiveRule('exp-qaqc-assertion');
  const hasQaqc = /\b(pointblank|pb\.Validate|create_agent|col_vals_)\b/i.test(code);
  if (hasQaqc) {
    findings.push({
      ruleId: 'exp-qaqc-assertion-pass',
      level: 'green',
      title: 'Pointblank QAQC Validation Block Present',
      detail: 'Detected declarative Pointblank data validation assertions.',
      remediation: ''
    });
  } else if (qaqcRule.enabled) {
    findings.push({
      ruleId: 'exp-qaqc-assertion',
      level: qaqcRule.level,
      title: qaqcRule.rule?.title || 'No Pointblank QAQC Assertions Detected',
      detail: 'Adding a Pointblank block strengthens FAIR Track graduation.',
      remediation: qaqcRule.rule?.remediation || 'Insert a Pointblank snippet from Snippets & Widgets.'
    });
  }

  // 7. exp-no-workstation-abs-paths (OVERRIDABLE YELLOW)
  const pathRule = getEffectiveRule('exp-no-workstation-abs-paths');
  if (pathRule.enabled && (/[A-Za-z]:\\Users\\/i.test(code) || /\/Users\/[A-Za-z0-9._-]+\//.test(code))) {
    findings.push({
      ruleId: 'exp-no-workstation-abs-paths',
      level: pathRule.level,
      title: pathRule.rule?.title || 'Hardcoded Workstation User Path Detected',
      detail: 'Personal home-directory paths break portability across collaborators.',
      remediation: pathRule.rule?.remediation || 'Use relative ./datasets/ paths or mapped schema variables.'
    });
  }

  // 7b. Cloud Archive / Object Bucket Uncapped Read Guard
  if (/\b(?:gs|s3):\/\//i.test(code) && !/\b(?:nrows|max_results|maxResults|limit)\b/i.test(code)) {
    findings.push({
      ruleId: 'exp-cloud-batch-cap',
      level: 'yellow',
      title: 'Cloud Bucket URI Without Explicit Row / Object Cap',
      detail: 'Detected gs:// or s3:// URI without nrows/max_results cap — may trigger Coldline/Archive retrieval costs.',
      remediation: 'Pass nrows=100 or max_results=6 during exploratory runs.'
    });
  }

  // 8. exp-human-checkpoint (OVERRIDABLE YELLOW)
  const cpRule = getEffectiveRule('exp-human-checkpoint');
  const filtersOutliers = /\b(outlier|marginal|cutoff|threshold|< 0\.|> 0\.)\b/i.test(code);
  const hasCheckpoint = /human_review_checkpoint\s*\(/.test(code);
  if (hasCheckpoint) {
    findings.push({
      ruleId: 'exp-human-checkpoint-pass',
      level: 'green',
      title: 'Human-in-the-Loop Checkpoint Wired',
      detail: 'Includes `human_review_checkpoint` synced with local Manage board.',
      remediation: ''
    });
  } else if (cpRule.enabled && filtersOutliers) {
    findings.push({
      ruleId: 'exp-human-checkpoint',
      level: cpRule.level,
      title: cpRule.rule?.title || 'Threshold/Outlier Filter Without `human_review_checkpoint`',
      detail: 'Detected threshold or outlier filtering without a human inspection pause.',
      remediation: cpRule.rule?.remediation || 'Insert `human_review_checkpoint(...)` from the toolbar.'
    });
  }

  // 9. exp-io-schema-tags
  const hasIoTags = /@mixtape_input:|@mixtape_output:/.test(code);
  if (hasIoTags) {
    findings.push({
      ruleId: 'exp-io-schema-tags',
      level: 'green',
      title: 'Explicit `@mixtape_input` / `@mixtape_output` Contracts Declared',
      detail: 'Ready for 1-click Track port extraction.',
      remediation: ''
    });
  }

  const redCount = findings.filter((f) => f.level === 'red').length;
  const yellowCount = findings.filter((f) => f.level === 'yellow').length;
  const greenCount = findings.filter((f) => f.level === 'green').length;
  const now = new Date().toISOString();

  const mdLines = [
    `# MixTape Explore — Code & Safety Audit Report`,
    `- **Notebook / Doc:** \`${draft.name}\` (${draft.kind.toUpperCase()})`,
    `- **Author:** ${draft.author} · **Date Initiated:** ${draft.date_initiated}`,
    `- **Schema Contract:** \`${draft.schema_ref}@${draft.schema_version}\` · **Sharing Scope:** \`${draft.sharing_code}\``,
    `- **Summary:** 🔴 ${redCount} MUST Fix · 🟡 ${yellowCount} Recommended · 🟢 ${greenCount} Verified`,
    ''
  ];

  for (const level of ['red', 'yellow', 'green'] as const) {
    const group = findings.filter((f) => f.level === level);
    if (group.length === 0) continue;
    const heading =
      level === 'red'
        ? '## 🔴 RED (MUST Fix Before Publishing)'
        : level === 'yellow'
          ? '## 🟡 YELLOW (Recommended Improvements)'
          : '## 🟢 GREEN (Verified Good to Go)';
    mdLines.push(heading);
    for (const item of group) {
      mdLines.push(
        `- **${item.title}:** ${item.detail}${item.remediation ? ` *(Fix: ${item.remediation})*` : ''}`
      );
    }
    mdLines.push('');
  }

  return {
    evaluatedAt: now,
    passedForPublish: redCount === 0,
    redCount,
    yellowCount,
    greenCount,
    findings,
    markdownReport: mdLines.join('\n')
  };
}

export interface ExtractedNotebookContract {
  pythonPackages: string[];
  rPackages: string[];
  inputs: ComponentPort[];
  outputs: ComponentPort[];
  hasPointblankQaqc: boolean;
  qaqcSnippets: string[];
  pyprojectToml: string;
  environmentYml: string;
  componentDraft: CatalogComponent;
}

/**
 * Automatic Reproducibility Envelope & Pre-Flight Track Contract Extractor:
 * Extracts Python/R packages, `@mixtape_input` / `@mixtape_output` schema paths, and `pointblank` QAQC blocks,
 * generating `pyproject.toml`, `environment.yml`, and a ready-to-confirm `CatalogComponent`.
 */
export function extractReproducibilityEnvelope(
  draft: ExploreNotebookDraft,
  activeSchema?: SchemaDefinition
): ExtractedNotebookContract {
  const code = draft.code_content || '';

  // 1. Detect Python imports
  const pySet = new Set<string>();
  if (draft.kind === 'marimo') pySet.add('marimo');
  for (const m of code.matchAll(/^\s*import\s+([A-Za-z0-9_]+)/gm)) {
    const pkg = m[1].trim();
    if (!PYTHON_STDLIB.has(pkg)) pySet.add(pkg);
  }
  for (const m of code.matchAll(/^\s*from\s+([A-Za-z0-9_]+)(?:\.[A-Za-z0-9_.]+)?\s+import\b/gm)) {
    const pkg = m[1].trim();
    if (!PYTHON_STDLIB.has(pkg)) pySet.add(pkg);
  }

  // 2. Detect R packages
  const rSet = new Set<string>();
  for (const m of code.matchAll(/\b(?:library|require)\s*\(\s*["']?([A-Za-z0-9.]+)["']?\s*\)/g)) {
    const pkg = m[1].trim();
    if (!R_BASE_PKGS.has(pkg)) rSet.add(pkg);
  }
  for (const m of code.matchAll(/\b([A-Za-z0-9.]+)::[A-Za-z0-9_.]+/g)) {
    const pkg = m[1].trim();
    if (!R_BASE_PKGS.has(pkg)) rSet.add(pkg);
  }

  const pythonPackages = Array.from(pySet).sort();
  const rPackages = Array.from(rSet).sort();

  // 3. Detect @mixtape_input and @mixtape_output + schema field matches
  const schemaFieldMap = new Map((activeSchema?.fields ?? []).map((f) => [f.path, f]));

  const inputs: ComponentPort[] = [];
  const outputs: ComponentPort[] = [];

  for (const m of code.matchAll(/@mixtape_input:\s*([A-Za-z0-9_.-]+)(?:\s*\(([^)]+)\))?/g)) {
    const sPath = m[1].trim();
    const matchedField = schemaFieldMap.get(sPath);
    const mime = (m[2] || matchedField?.data_type || 'text/csv').trim();
    const portName = sPath.split('.').pop() || 'input_data';
    if (!inputs.some((p) => p.schema_path === sPath)) {
      inputs.push({
        name: portName,
        schema_path: sPath,
        data_type: mime,
        required: true,
        description: matchedField?.description || `Extracted from ${draft.name}`
      });
    }
  }

  for (const m of code.matchAll(/@mixtape_output:\s*([A-Za-z0-9_.-]+)(?:\s*\(([^)]+)\))?/g)) {
    const sPath = m[1].trim();
    const matchedField = schemaFieldMap.get(sPath);
    const mime = (m[2] || matchedField?.data_type || 'text/csv').trim();
    const portName = sPath.split('.').pop() || 'output_data';
    if (!outputs.some((p) => p.schema_path === sPath)) {
      outputs.push({
        name: portName,
        schema_path: sPath,
        data_type: mime,
        required: true,
        description: matchedField?.description || `Produced by ${draft.name}`
      });
    }
  }

  // Fallback to first/second schema fields if none explicitly annotated yet
  if (inputs.length === 0) {
    const f0 = activeSchema?.fields[0];
    inputs.push({
      name: f0 ? f0.path.split('.').pop() || 'primary_input' : 'primary_input',
      schema_path: f0?.path || 'raw.survey.observations',
      data_type: f0?.data_type || 'text/csv',
      required: true,
      description: f0?.description || 'Primary input table'
    });
  }
  if (outputs.length === 0) {
    const f1 = activeSchema?.fields[1] ?? activeSchema?.fields[0];
    outputs.push({
      name: f1 ? f1.path.split('.').pop() || 'processed_output' : 'processed_output',
      schema_path: f1?.path || 'validated.survey.clean_table',
      data_type: f1?.data_type || 'text/csv',
      required: true,
      description: f1?.description || 'Standardized output product'
    });
  }

  // 4. Detect Pointblank QAQC blocks
  const qaqcSnippets: string[] = [];
  for (const m of code.matchAll(/((?:pb\.Validate|create_agent)[\s\S]{0,280}?interrogate\(\))/g)) {
    qaqcSnippets.push(m[1].trim());
  }
  const hasPointblankQaqc =
    qaqcSnippets.length > 0 || /\b(pointblank|pb\.Validate|create_agent)\b/i.test(code);

  // 5. Reproducibility Envelope Files (pyproject.toml & environment.yml)
  const cleanSlug =
    draft.name
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'explore-track';

  const pyprojectToml = `[project]
name = "${cleanSlug}"
version = "0.1.0"
description = ${JSON.stringify(draft.description)}
requires-python = ">=3.11"
dependencies = [
${pythonPackages.map((p) => `  "${p}",`).join('\n') || '  "marimo",'}
]

[tool.mixtape]
schema_ref = "${draft.schema_ref}"
schema_version = "${draft.schema_version}"
sharing_code = "${draft.sharing_code}"
author = ${JSON.stringify(draft.author)}
date_initiated = "${draft.date_initiated}"
`;

  const environmentYml = `# MixTape v2 Automatic Reproducibility Envelope
# schema_ref: ${draft.schema_ref}
# schema_version: ${draft.schema_version}
name: ${cleanSlug}
channels:
  - conda-forge
dependencies:
  - python>=3.11
${rPackages.length > 0 ? '  - r-base>=4.3\n' + rPackages.map((r) => `  - r-${r.toLowerCase()}`).join('\n') : '  # Add R packages here if needed'}
  - pip
  - pip:
${pythonPackages.map((p) => `      - ${p}`).join('\n') || '      - marimo'}
`;

  const componentDraft: CatalogComponent = {
    id: `${cleanSlug}-v1`.slice(0, 64),
    short_name: draft.title.slice(0, 36) || draft.name.slice(0, 36),
    long_name: draft.title || draft.name,
    version: '1.0.0',
    category: draft.suggested_category || '5. Analysis & Modeling',
    status: 'draft',
    lifecycle: 'Local Draft',
    description: draft.description,
    keywords: Array.from(
      new Set([
        ...draft.tags,
        ...pythonPackages.slice(0, 4),
        ...rPackages.slice(0, 3),
        ...(hasPointblankQaqc ? ['pointblank'] : [])
      ])
    ),
    citations: [],
    schema_ref: draft.schema_ref,
    schema_version: draft.schema_version,
    extension_id: draft.execution_mode === 'wasm_sandbox' ? 'ext-wasm-pointblank-validator' : null,
    default_sharing_code: draft.sharing_code,
    is_qaqc: false,
    qaqc_framework: hasPointblankQaqc ? 'pointblank' : null,
    inputs,
    outputs,
    linked_qaqc: [],
    metadata: {
      submitted_by: draft.author,
      related_issues: draft.linked_github_issue ? [draft.linked_github_issue] : [],
      readme_markdown: `### Graduated from MixTape Explore (${draft.kind.toUpperCase()})\n- **Source Notebook:** \`${draft.name}\`\n- **Date Initiated:** ${draft.date_initiated}\n- **Detected Packages:** ${[...pythonPackages, ...rPackages].join(', ') || 'None'}\n- **Pointblank QAQC Embedded:** ${hasPointblankQaqc ? 'Yes' : 'No'}`,
      settings_files: ['pyproject.toml', 'environment.yml']
    }
  };

  return {
    pythonPackages,
    rPackages,
    inputs,
    outputs,
    hasPointblankQaqc,
    qaqcSnippets,
    pyprojectToml,
    environmentYml,
    componentDraft
  };
}

export function buildQuartoDocumentString(draft: ExploreNotebookDraft): string {
  const fm = draft.quarto_frontmatter ?? {
    title: draft.title || draft.name,
    author: draft.author,
    date: draft.date_initiated,
    format: 'html',
    execute_echo: true
  };
  return `---
title: ${JSON.stringify(fm.title)}
author: ${JSON.stringify(fm.author)}
date: "${fm.date}"
format: ${fm.format}
execute:
  echo: ${fm.execute_echo}
mixtape_schema_ref: "${draft.schema_ref}"
mixtape_schema_version: "${draft.schema_version}"
---

${draft.code_content}
`;
}

export function buildExploreRunKitFiles(
  draft: ExploreNotebookDraft,
  activeSchema?: SchemaDefinition
): { filename: string; mimeType: string; content: string }[] {
  const env = extractReproducibilityEnvelope(draft, activeSchema);
  if (draft.kind === 'quarto') {
    const qmdContent = buildQuartoDocumentString(draft);
    const quartoYml = `project:\n  type: default\n  output-dir: _site\n\nformat:\n  ${draft.quarto_frontmatter?.format || 'html'}:\n    toc: true\n`;
    const dataPointers = JSON.stringify(
      {
        schema_ref: draft.schema_ref,
        schema_version: draft.schema_version,
        sharing_code: draft.sharing_code,
        bound_dataset: draft.dataset_preview?.uri ?? './datasets/sample_preview.csv',
        inputs: env.inputs,
        outputs: env.outputs
      },
      null,
      2
    );
    return [
      { filename: `${draft.name}.qmd`, mimeType: 'text/markdown;charset=utf-8', content: qmdContent },
      { filename: '_quarto.yml', mimeType: 'text/yaml;charset=utf-8', content: quartoYml },
      { filename: 'environment.yml', mimeType: 'text/yaml;charset=utf-8', content: env.environmentYml },
      { filename: 'data_pointers.json', mimeType: 'application/json', content: dataPointers }
    ];
  }

  return [
    { filename: `${draft.name}.py`, mimeType: 'text/x-python;charset=utf-8', content: draft.code_content },
    { filename: 'pyproject.toml', mimeType: 'text/plain;charset=utf-8', content: env.pyprojectToml },
    { filename: 'environment.yml', mimeType: 'text/yaml;charset=utf-8', content: env.environmentYml }
  ];
}

export function exportUserFunctionsBundlePy(functions: SavedUserFunction[]): string {
  const header = `"""
MixTape v2 — Portable User Saved Functions Bundle (/user-workspace/functions/)
Gitignored by default so personal helpers stay separated from base application code.
"""\n\n`;
  const pyFns = functions
    .filter((f) => f.language === 'python')
    .map((f) => `# Function: ${f.name} — ${f.description}\n${f.code.trim()}\n`)
    .join('\n');
  return header + (pyFns || '# No Python functions saved yet.\n');
}

export function exportUserFunctionsBundleJson(functions: SavedUserFunction[]): string {
  return JSON.stringify(
    {
      bundleType: 'mixtape-user-functions-bundle',
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
      workspacePath: '/user-workspace/functions/',
      functions
    },
    null,
    2
  );
}

/**
 * Zero-Secret Explore Assistant Generator:
 * Generates deterministic, schema-aware code blocks offline by default; never embeds API keys in `/src`.
 */
export function generateDeterministicExploreSnippet(
  topicPrompt: string,
  draft: ExploreNotebookDraft,
  activeSchema?: SchemaDefinition
): { replySummary: string; codeBlock: string } {
  const q = topicPrompt.toLowerCase();
  const sampleField =
    activeSchema?.fields[0]?.column ||
    activeSchema?.fields[0]?.path.split('.').pop() ||
    'metric_value';
  const samplePath = activeSchema?.fields[0]?.path || 'raw.survey.observations';

  if (q.includes('qaqc') || q.includes('pointblank') || q.includes('valid')) {
    return {
      replySummary: `Drafted a Pointblank QAQC cell targeting schema field \`${sampleField}\` (\`${samplePath}\`).`,
      codeBlock:
        draft.kind === 'quarto'
          ? `\`\`\`{python}\nimport pointblank as pb\nvalidation = (\n    pb.Validate(data=df)\n    .col_vals_not_null(columns=["${sampleField}"])\n    .interrogate()\n)\nvalidation\n\`\`\``
          : `@app.cell\ndef qaqc_schema_check(df):\n    validation = (\n        pb.Validate(data=df)\n        .col_vals_not_null(columns=["${sampleField}"])\n        .interrogate()\n    )\n    return (validation,)`
    };
  }

  if (q.includes('plot') || q.includes('figure') || q.includes('chart') || q.includes('hist')) {
    return {
      replySummary: `Drafted a lightweight diagnostic figure cell over your row-capped preview (\`${sampleField}\`).`,
      codeBlock:
        draft.kind === 'quarto'
          ? `\`\`\`{python}\nimport matplotlib.pyplot as plt\nfig, ax = plt.subplots(figsize=(6, 3.2))\ndf["${sampleField}"].hist(ax=ax, bins=20)\nax.set_title("Distribution of ${sampleField} (Preview)")\nplt.tight_layout()\n\`\`\``
          : `@app.cell\ndef plot_distribution(df):\n    import matplotlib.pyplot as plt\n    fig, ax = plt.subplots(figsize=(6, 3.2))\n    df["${sampleField}"].hist(ax=ax, bins=20)\n    ax.set_title("Distribution of ${sampleField}")\n    return (fig,)`
    };
  }

  if (q.includes('checkpoint') || q.includes('outlier') || q.includes('human')) {
    return {
      replySummary:
        'Drafted a `human_review_checkpoint` cell that pauses execution and logs a review item on your local Manage board.',
      codeBlock: `@app.cell\ndef review_outliers(df):\n    human_review_checkpoint(\n        step_name="Inspect ${sampleField} Outliers",\n        flagged_count=4,\n        reason="Verify extreme values before graduating to a Catalog Track"\n    )\n    return ()`
    };
  }

  return {
    replySummary: `Drafted a reusable helper & \`anywidget\`-compatible slider cell aligned with \`${draft.schema_ref}@${draft.schema_version}\`.`,
    codeBlock: `@app.cell\ndef custom_explore_step(df):\n    cutoff = mo.ui.slider(start=0.1, stop=0.95, step=0.05, value=0.70, label="Filter Threshold")\n    subset = df.head(50)\n    return (cutoff, subset)`
  };
}
