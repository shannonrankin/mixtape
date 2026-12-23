import type {
  CatalogComponent,
  EdgeValidationResult,
  ReviewRuleset,
  SchemaDefinition,
  WorkflowDefinition
} from '../types/mixtape';
import { detectWorkflowCycleNodeIds } from '../engine/layout';

/**
 * Validates external documentation/repository links before rendering in `<a href={...}>`
 * to prevent `javascript:`, `data:`, or insecure `http:` URL injection from imported JSONs.
 */
export function safeHttpsUrl(rawUrl: string | undefined | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const CLIENT_SECRET_REGEXES = [
  {
    label: 'API Key or PAT (AIza / sk- / ghp_ / AKIA)',
    regex: new RegExp(
      '(?:AIza[0-9A-Za-z\\-_]{35}|gh[pousr]_[A-Za-z0-9_]{30,}|\\bsk-[A-Za-z0-9]{20,}\\b|\\bAKIA[0-9A-Z]{16}\\b)'
    )
  },
  {
    label: 'OAuth Access Token or JWT (ya29. / eyJ...)',
    regex: new RegExp(
      '(?:\\bya29\\.[0-9A-Za-z\\-_]{20,}|\\beyJ[A-Za-z0-9_-]{20,}\\.eyJ[A-Za-z0-9_-]{20,}\\.[A-Za-z0-9_-]{20,})'
    )
  },
  {
    label: 'OAuth Client Secret Assignment',
    regex: new RegExp('client_secret\\s*[:=]\\s*["\'][A-Za-z0-9\\-_]{12,}["\']', 'i')
  },
  {
    label: 'PEM Private Key',
    regex: new RegExp(['-----', 'BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE ', 'KEY-----'].join(''))
  },
  {
    label: 'Database Password URI',
    regex: new RegExp('postgres(?:ql)?://[^/\\s:@]+:[^/\\s@]+@', 'i')
  },
  {
    label: 'Private RFC1918 IP or Internal Endpoint',
    regex: new RegExp('(?:\\b10(?:\\.\\d{1,3}){3}\\b|https?://[a-z0-9-]+-\\d+\\.[a-z0-9-]+\\.run\\.app)', 'i')
  }
];

export function scanStringForSecrets(rawText: string): string[] {
  const hits: string[] = [];
  for (const rule of CLIENT_SECRET_REGEXES) {
    if (rule.regex.test(rawText)) {
      hits.push(rule.label);
    }
  }
  return hits;
}

export function scanObjectForSecrets(obj: unknown): string[] {
  const serialized = typeof obj === 'string' ? obj : JSON.stringify(obj);
  const hits: string[] = [];
  for (const rule of CLIENT_SECRET_REGEXES) {
    if (rule.regex.test(serialized)) {
      hits.push(`Detected ${rule.label} — remove credentials or private URLs before saving/sharing.`);
    }
  }
  return hits;
}

export interface ComponentAuditReport {
  score: number;
  passedChecks: string[];
  warnings: string[];
  blockers: string[];
  markdownSummary: string;
}

export function reviewComponentSpec(
  comp: CatalogComponent,
  _ruleset?: ReviewRuleset
): ComponentAuditReport {
  const passedChecks: string[] = [];
  const warnings: string[] = [];
  const blockers = scanObjectForSecrets(comp);
  let score = 100;

  if (blockers.length > 0) {
    score -= 40;
  } else {
    passedChecks.push('Zero embedded secrets, tokens, or internal URLs.');
  }

  if (comp.schema_ref && /^\d+\.\d+\.\d+$/.test(comp.schema_version)) {
    passedChecks.push(`Versioned schema contract (${comp.schema_ref}@${comp.schema_version}).`);
  } else {
    score -= 20;
    warnings.push('Missing semantic schema_ref or schema_version (e.g. 1.0.0).');
  }

  if (comp.is_qaqc || (comp.linked_qaqc && comp.linked_qaqc.length > 0)) {
    passedChecks.push(
      comp.is_qaqc
        ? `Component is a ${comp.qaqc_framework || 'pointblank'} QAQC validator.`
        : `Linked to QAQC step(s): ${comp.linked_qaqc.join(', ')}.`
    );
  } else {
    score -= 20;
    warnings.push('No pointblank or domain QAQC step linked (recommended for FAIR reproducibility).');
  }

  if (comp.inputs.length > 0 || comp.outputs.length > 0) {
    passedChecks.push(`Declares ${comp.inputs.length} input(s) and ${comp.outputs.length} output(s).`);
  } else {
    score -= 15;
    warnings.push('No typed input or output ports declared.');
  }

  if (comp.metadata?.readme_markdown && comp.metadata.readme_markdown.trim().length > 20) {
    passedChecks.push('Includes methodology README documentation.');
  } else {
    score -= 10;
    warnings.push('Add methodology README markdown to help collaborators reuse this track.');
  }

  const clampedScore = Math.max(0, score);

  const md = [
    `## MixTape v2 Component Review Summary — \`${comp.id}\` (v${comp.version})`,
    `- **Lifecycle State:** \`${comp.lifecycle}\``,
    `- **Preliminary FAIR & QAQC Score:** **${clampedScore}/100**`,
    `- **Schema Contract:** \`${comp.schema_ref}@${comp.schema_version}\``,
    '',
    '### Verified Checks',
    ...passedChecks.map((p) => `- [x] ${p}`),
    ...(warnings.length > 0 ? ['', '### Advisory Notes', ...warnings.map((w) => `- [ ] ${w}`)] : []),
    ...(blockers.length > 0 ? ['', '### Critical Hygiene Blockers', ...blockers.map((b) => `- 🚨 ${b}`)] : [])
  ].join('\n');

  return {
    score: clampedScore,
    passedChecks,
    warnings,
    blockers,
    markdownSummary: md
  };
}

export interface WorkflowAuditIssue {
  id: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  nodeId?: string;
  suggestedQaqcId?: string;
}

export interface WorkflowAuditReport {
  score: number;
  issues: WorkflowAuditIssue[];
  secretViolations: string[];
  missingQaqcRecommendations: { nodeId: string; stepTitle: string; qaqcComponentId: string }[];
}

export function reviewWorkflowMix(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  activeSchema: SchemaDefinition | undefined,
  edgeValidations: Record<string, EdgeValidationResult>
): WorkflowAuditReport {
  const catMap = new Map(catalog.map((c) => [c.id, c]));
  const issues: WorkflowAuditIssue[] = [];
  const missingQaqcRecommendations: { nodeId: string; stepTitle: string; qaqcComponentId: string }[] = [];
  let score = 100;

  const secretViolations = scanObjectForSecrets(workflow);
  if (secretViolations.length > 0) {
    score -= 35;
    for (const s of secretViolations) {
      issues.push({ id: `sec-${issues.length}`, severity: 'error', message: s });
    }
  }

  // 1. DAG Cycle Check (prevents upstream deadlocks in Play Mode)
  const cycleNodeIds = detectWorkflowCycleNodeIds(workflow);
  if (cycleNodeIds.length > 0) {
    score -= 20;
    issues.push({
      id: 'dag-cycle-warning',
      severity: 'error',
      message: `Circular wire loop detected across ${cycleNodeIds.length} step(s) (${cycleNodeIds.join(', ')}). Remove feedback loop so Play Mode stages unlock cleanly.`
    });
  }

  // 2. Red wires
  for (const edge of workflow.edges) {
    const val = edgeValidations[edge.id];
    if (val && !val.valid) {
      score -= 12;
      issues.push({
        id: `edge-${edge.id}`,
        severity: 'warning',
        message: `Port mismatch on wire ${edge.sourceHandle} -> ${edge.targetHandle}: ${val.reasons.join(' ')}`
      });
    }
  }

  // 2. Orphan nodes in multi-node workflows
  if (workflow.nodes.length > 1) {
    const connectedIds = new Set<string>();
    workflow.edges.forEach((e) => {
      connectedIds.add(e.source);
      connectedIds.add(e.target);
    });
    for (const node of workflow.nodes) {
      if (!connectedIds.has(node.node_id)) {
        score -= 8;
        issues.push({
          id: `orphan-${node.node_id}`,
          severity: 'info',
          nodeId: node.node_id,
          message: `Step "${node.label_override || node.component_id}" has no connected wires yet.`
        });
      }
    }
  }

  // 3. Branch QAQC coverage & linked_qaqc checks
  const presentComponentIds = new Set(workflow.nodes.map((n) => n.component_id));
  for (const node of workflow.nodes) {
    const comp = catMap.get(node.component_id);
    if (!comp) continue;
    const stepTitle = node.label_override || comp.short_name;

    for (const qaqcId of comp.linked_qaqc ?? []) {
      if (!presentComponentIds.has(qaqcId) && catMap.has(qaqcId)) {
        score -= 10;
        missingQaqcRecommendations.push({
          nodeId: node.node_id,
          stepTitle,
          qaqcComponentId: qaqcId
        });
        issues.push({
          id: `qaqc-${node.node_id}-${qaqcId}`,
          severity: 'warning',
          nodeId: node.node_id,
          suggestedQaqcId: qaqcId,
          message: `Step "${stepTitle}" recommends QAQC track "${qaqcId}" (not yet in My Mix).`
        });
      }
    }

    // 4. Official database intermediary metadata check
    const storage = node.intermediary_storage;
    if (storage?.mode === 'official_database') {
      if (
        !storage.standardized_name.trim() ||
        !storage.standardized_units.trim() ||
        !storage.standardized_definition.trim()
      ) {
        score -= 10;
        issues.push({
          id: `dbmeta-${node.node_id}`,
          severity: 'warning',
          nodeId: node.node_id,
          message: `Step "${stepTitle}" writes to an Official Database (${storage.target_uri || 'unspecified'}) — provide standardized field name, units, and definition.`
        });
      }
    }

    // 5. Schema version alignment
    if (
      activeSchema &&
      (comp.schema_ref !== activeSchema.schema_ref || comp.schema_version !== activeSchema.schema_version)
    ) {
      score -= 6;
      issues.push({
        id: `ver-${node.node_id}`,
        severity: 'warning',
        nodeId: node.node_id,
        message: `Schema drift: "${stepTitle}" uses ${comp.schema_ref}@${comp.schema_version} inside ${activeSchema.schema_ref}@${activeSchema.schema_version} mix.`
      });
    }

    // 6. Unbound optional input advisory (e.g., optional calibration/reference inputs)
    const wiredTargetHandles = new Set(workflow.edges.map((e) => `${e.target}::${e.targetHandle}`));
    for (const inPort of comp.inputs) {
      if (inPort.required) continue;
      const isWired = wiredTargetHandles.has(`${node.node_id}::in:${inPort.name}`);
      const isBound = Boolean(node.port_bindings?.[inPort.name]?.trim());
      const isMapped = workflow.schema_mappings.some(
        (m) => m.schema_path === inPort.schema_path && m.dataset_variable.trim()
      );
      if (!isWired && !isBound && !isMapped) {
        issues.push({
          id: `opt-in-${node.node_id}-${inPort.name}`,
          severity: 'info',
          nodeId: node.node_id,
          message: `Advisory: Optional input "in:${inPort.name}" on "${stepTitle}" is unbound — label downstream outputs explicitly as uncalibrated/default unless applied.`
        });
      }
    }
  }

  return {
    score: Math.max(0, score),
    issues,
    secretViolations,
    missingQaqcRecommendations
  };
}
