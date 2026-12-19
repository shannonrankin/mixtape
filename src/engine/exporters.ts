import YAML from 'yaml';
import type {
  CatalogComponent,
  DeployRunSession,
  EdgeValidationResult,
  SharingCode,
  WorkflowDefinition
} from '../types/mixtape';
import { computeTopologicalOrder } from './layout';
import { propagateSharingCode } from './extensions';

export function computeWorkflowSharingScope(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[]
): SharingCode {
  const catMap = new Map(catalog.map((c) => [c.id, c]));
  return propagateSharingCode(
    workflow.nodes.map((n) => catMap.get(n.component_id)?.default_sharing_code)
  );
}

/**
 * Strips dataset URIs (`port_bindings`, `schema_mappings`, and local scratch paths)
 * so workflows with restricted data (`ORG_INTERNAL` / `NOAA_INTERNAL`) can be safely
 * shared externally as clean method templates without leaking internal bucket paths.
 */
export function sanitizeWorkflowDatasetBindings(workflow: WorkflowDefinition): WorkflowDefinition {
  return {
    ...workflow,
    schema_mappings: [],
    nodes: workflow.nodes.map((n) => ({
      ...n,
      port_bindings: {},
      intermediary_storage: n.intermediary_storage
        ? {
            ...n.intermediary_storage,
            target_uri:
              n.intermediary_storage.mode === 'official_database'
                ? n.intermediary_storage.standardized_name || 'standardized_table'
                : `./scratch/${n.node_id}_out`
          }
        : undefined
    }))
  };
}

/**
 * Converts any canonical MixTape JSON object to formatted YAML while preserving order.
 */
export function serializeToYaml(obj: unknown): string {
  return YAML.stringify(obj, { indent: 2 });
}

/**
 * Parses either JSON or YAML string and enforces preservation of mandatory keys
 * (`id`, `schema_ref`, `schema_version`, `version`) from the original object if omitted.
 */
export function parseSettingsPreservingMandatoryKeys<T extends Record<string, unknown>>(
  rawText: string,
  original: T,
  mandatoryKeys: (keyof T)[]
): { data?: T; error?: string } {
  try {
    const trimmed = rawText.trim();
    const parsed = (trimmed.startsWith('{') || trimmed.startsWith('[')
      ? JSON.parse(trimmed)
      : YAML.parse(trimmed)) as Record<string, unknown>;

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { error: 'Parsed document must be a JSON or YAML key-value object.' };
    }

    const merged: Record<string, unknown> = { ...parsed };
    for (const key of mandatoryKeys) {
      const k = String(key);
      if (merged[k] === undefined || merged[k] === null || String(merged[k]).trim() === '') {
        merged[k] = original[key];
      }
    }

    return { data: merged as T };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Unable to parse JSON/YAML.' };
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Exports a Markdown FAIR Provenance Report with an inline Mermaid `flowchart LR` topology diagram.
 */
export function exportWorkflowMarkdown(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  edgeValidations: Record<string, EdgeValidationResult>,
  healthScore: number
): string {
  const catMap = new Map(catalog.map((c) => [c.id, c]));
  const ordered = computeTopologicalOrder(workflow);
  const effectiveSharing = computeWorkflowSharingScope(workflow, catalog);

  const mermaidLines: string[] = ['```mermaid', 'flowchart LR'];
  for (const { node } of ordered) {
    const comp = catMap.get(node.component_id);
    const label = (node.label_override || comp?.short_name || node.component_id).replace(/"/g, "'");
    mermaidLines.push(`  ${node.node_id}["${label}"]`);
  }
  for (const edge of workflow.edges) {
    const val = edgeValidations[edge.id];
    const port = edge.sourceHandle.replace(/^out:/, '');
    if (val?.valid) {
      mermaidLines.push(`  ${edge.source} -->|"${port} (OK)"| ${edge.target}`);
    } else {
      mermaidLines.push(`  ${edge.source} -.->|"${port} (CHECK)"| ${edge.target}`);
    }
  }
  mermaidLines.push('```');

  const stepSections = ordered.map(({ stageIndex, node }, idx) => {
    const comp = catMap.get(node.component_id);
    const storage = node.intermediary_storage;
    const storageNote =
      storage?.mode === 'official_database'
        ? `Official Database (\`${storage.target_uri}\` · **${storage.standardized_name || 'unnamed'}** · units: \`${storage.standardized_units || 'unspecified'}\`)`
        : `Temporary File (\`${storage?.target_uri || './scratch/'}\`)`;

    return [
      `### ${idx + 1}. ${node.label_override || comp?.long_name || node.component_id} *(Stage ${stageIndex + 1})*`,
      `- **Component ID:** \`${node.component_id}\` (v${comp?.version ?? 'unknown'} · ${comp?.lifecycle ?? 'Local Draft'})`,
      `- **Assigned POC:** ${node.assigned_poc || 'Unassigned'}`,
      `- **Output Destination:** ${storageNote}`,
      `- **QAQC Framework:** ${comp?.is_qaqc ? ` Validator (${comp.qaqc_framework || 'pointblank'})` : comp?.linked_qaqc?.join(', ') || 'None linked'}`,
      comp?.citations?.length ? `- **Citations:** ${comp.citations.join(', ')}` : ''
    ]
      .filter(Boolean)
      .join('\n');
  });

  return [
    `# ${workflow.name}`,
    '',
    `> **SHARING GOVERNANCE SCOPE:** \`${effectiveSharing}\`  `,
    `> **MixTape v2 FAIR Workflow Specification** · Version \`${workflow.version}\` · Schema \`${workflow.schema_ref}@${workflow.schema_version}\` · Preliminary Health Score: **${healthScore}/100**`,
    '',
    workflow.description,
    '',
    '## Pipeline Topology',
    '',
    ...mermaidLines,
    '',
    '## Ordered Step Contracts',
    '',
    ...stepSections,
    ''
  ].join('\n');
}

/**
 * Generates a runnable, topologically ordered Marimo (`.py`) reactive Python 3 notebook
 * with collapsed `mo.accordion` component JSON specs and pointblank QAQC stubs.
 */
export function exportWorkflowMarimoPy(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[]
): string {
  const catMap = new Map(catalog.map((c) => [c.id, c]));
  const ordered = computeTopologicalOrder(workflow);
  const effectiveSharing = computeWorkflowSharingScope(workflow, catalog);

  const cells: string[] = [
    `import marimo`,
    ``,
    `__generated_with = "0.9.30"`,
    `app = marimo.App(width="medium")`,
    ``,
    `@app.cell`,
    `def __():`,
    `    import json`,
    `    import marimo as mo`,
    `    mo.md(r"""`,
    `    # ${workflow.name.replace(/"/g, "'")}`,
    `    **Sharing Governance Scope:** \`${effectiveSharing}\` | **Schema:** \`${workflow.schema_ref}@${workflow.schema_version}\` | **Version:** \`${workflow.version}\``,
    `    """)`,
    `    return json, mo`
  ];

  ordered.forEach(({ node, upstreamNodeIds }, idx) => {
    const comp = catMap.get(node.component_id);
    const fnVar = `step_${idx + 1}_out`;
    const upArgs = upstreamNodeIds
      .map((uid) => {
        const upIdx = ordered.findIndex((o) => o.node.node_id === uid);
        return upIdx >= 0 ? `step_${upIdx + 1}_out` : null;
      })
      .filter(Boolean);
    const allArgs = ['mo', ...upArgs].join(', ');
    const specJson = JSON.stringify(comp ?? { id: node.component_id }, null, 2).replace(/"""/g, "'''");

    cells.push(
      ``,
      `@app.cell`,
      `def __(${allArgs}):`,
      `    # Step ${idx + 1}: ${(node.label_override || comp?.long_name || node.component_id).replace(/\n/g, ' ')}`,
      `    # TODO: Connect local execution or pointblank QAQC assertion below`,
      `    ${fnVar} = {`,
      `        "node_id": "${node.node_id}",`,
      `        "component_id": "${node.component_id}",`,
      `        "target_uri": "${node.intermediary_storage?.target_uri || './scratch/output'}",`,
      `        "status": "ready"`,
      `    }`,
      `    mo.accordion({`,
      `        "Step ${idx + 1} Specification (${comp?.short_name || node.component_id})": mo.md(f"""\`\`\`json\\n${specJson}\\n\`\`\`""")`,
      `    })`,
      `    return (${fnVar},)`
    );
  });

  cells.push(``, `if __name__ == "__main__":`, `    app.run()`, ``);
  return cells.join('\n');
}

/**
 * Editable Draw.io Diagram Exporter (`.drawio.svg`).
 * Embeds a complete `<mxGraphModel>` inside the SVG `content` attribute while rendering
 * clean standalone SVG rectangles and Green solid / Red dashed arrows for GitHub & browsers.
 */
export function exportWorkflowDrawioSvg(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  edgeValidations: Record<string, EdgeValidationResult>
): string {
  const catMap = new Map(catalog.map((c) => [c.id, c]));
  const effectiveSharing = computeWorkflowSharingScope(workflow, catalog);
  const nodeW = 240;
  const nodeH = 98;
  const bannerOffset = 44;

  const maxX = Math.max(800, ...workflow.nodes.map((n) => n.position.x + nodeW + 100));
  const maxY = Math.max(460, ...workflow.nodes.map((n) => n.position.y + bannerOffset + nodeH + 100));

  const bannerFill =
    effectiveSharing === 'PUBLIC'
      ? '#dcfce7'
      : effectiveSharing === 'PUBLIC_DATA_ONLY' || effectiveSharing === 'PACM_SUMMARY_ONLY'
        ? '#ccfbf1'
        : '#ffe4e6';
  const bannerStroke =
    effectiveSharing === 'PUBLIC'
      ? '#16a34a'
      : effectiveSharing === 'PUBLIC_DATA_ONLY' || effectiveSharing === 'PACM_SUMMARY_ONLY'
        ? '#0d9488'
        : '#e11d48';

  const bannerLabel = `SHARING GOVERNANCE SCOPE: ${effectiveSharing}  |  ${workflow.name} (${workflow.schema_ref}@${workflow.schema_version})`;

  const mxCells: string[] = [
    `<mxCell id="0"/>`,
    `<mxCell id="1" parent="0"/>`,
    `<mxCell id="governance-banner" value="${escapeXml(bannerLabel)}" style="rounded=1;whiteSpace=wrap;html=1;fillColor=${bannerFill};strokeColor=${bannerStroke};fontStyle=1;" vertex="1" parent="1"><mxGeometry x="20" y="10" width="${maxX - 40}" height="32" as="geometry"/></mxCell>`
  ];

  const svgShapes: string[] = [
    `<g transform="translate(20,10)">`,
    `  <rect width="${maxX - 40}" height="32" rx="8" fill="${bannerFill}" stroke="${bannerStroke}" stroke-width="1.5"/>`,
    `  <text x="14" y="21" font-family="monospace" font-size="12" font-weight="700" fill="#0f172a">${escapeXml(bannerLabel)}</text>`,
    `</g>`
  ];

  for (const node of workflow.nodes) {
    const comp = catMap.get(node.component_id);
    const title = node.label_override || comp?.short_name || node.component_id;
    const category = comp?.category || 'Track';
    const nodeSharing = comp?.default_sharing_code || effectiveSharing;
    const x = Math.max(20, Math.round(node.position.x));
    const y = Math.max(20, Math.round(node.position.y)) + bannerOffset;
    const fill = comp?.is_qaqc ? '#ecfdf5' : '#f0f9ff';
    const stroke = comp?.is_qaqc ? '#0d9488' : '#0284c7';

    mxCells.push(
      `<mxCell id="${escapeXml(node.node_id)}" value="${escapeXml(`${title}\n[${category} · ${nodeSharing}]`)}" style="rounded=1;whiteSpace=wrap;html=1;fillColor=${fill};strokeColor=${stroke};strokeWidth=2;fontStyle=1;" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="${nodeW}" height="${nodeH}" as="geometry"/></mxCell>`
    );

    svgShapes.push(
      `<g transform="translate(${x},${y})">`,
      `  <rect width="${nodeW}" height="${nodeH}" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`,
      `  <text x="14" y="24" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="${stroke}">${escapeXml(`${category.toUpperCase()} · ${nodeSharing}`)}</text>`,
      `  <text x="14" y="48" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#0f172a">${escapeXml(title.slice(0, 30))}</text>`,
      `  <text x="14" y="72" font-family="monospace" font-size="10" fill="#475569">${escapeXml(node.component_id.slice(0, 32))}</text>`,
      `</g>`
    );
  }

  for (const edge of workflow.edges) {
    const src = workflow.nodes.find((n) => n.node_id === edge.source);
    const tgt = workflow.nodes.find((n) => n.node_id === edge.target);
    if (!src || !tgt) continue;

    const valid = edgeValidations[edge.id]?.valid ?? true;
    const stroke = valid ? '#16a34a' : '#dc2626';
    const dashedAttr = valid ? '' : 'stroke-dasharray="6,4"';
    const mxDashed = valid ? '0' : '1';
    const portLabel = `${edge.sourceHandle.replace(/^out:/, '')} -> ${edge.targetHandle.replace(/^in:/, '')}`;

    mxCells.push(
      `<mxCell id="${escapeXml(edge.id)}" value="${escapeXml(portLabel)}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=${stroke};strokeWidth=2;dashed=${mxDashed};" edge="1" parent="1" source="${escapeXml(edge.source)}" target="${escapeXml(edge.target)}"><mxGeometry relative="1" as="geometry"/></mxCell>`
    );

    const x1 = Math.max(20, Math.round(src.position.x)) + nodeW;
    const y1 = Math.max(20, Math.round(src.position.y)) + bannerOffset + Math.round(nodeH / 2);
    const x2 = Math.max(20, Math.round(tgt.position.x));
    const y2 = Math.max(20, Math.round(tgt.position.y)) + bannerOffset + Math.round(nodeH / 2);
    const midX = Math.round((x1 + x2) / 2);

    svgShapes.push(
      `<g>`,
      `  <path d="M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="2.5" ${dashedAttr} marker-end="url(#arrow-${valid ? 'ok' : 'err'})"/>`,
      `  <text x="${midX}" y="${Math.min(y1, y2) - 6}" text-anchor="middle" font-family="monospace" font-size="10" fill="${stroke}">${escapeXml(edge.sourceHandle.replace(/^out:/, ''))}</text>`,
      `</g>`
    );
  }

  const mxFileXml = `<mxfile host="app.diagrams.net" agent="MixTape-v2"><diagram id="${escapeXml(workflow.id)}" name="${escapeXml(workflow.name)}"><mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="${maxX}" pageHeight="${maxY}"><root>${mxCells.join('')}</root></mxGraphModel></diagram></mxfile>`;

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${maxX}" height="${maxY}" viewBox="0 0 ${maxX} ${maxY}" content="${escapeXml(mxFileXml)}">`,
    `  <defs>`,
    `    <marker id="arrow-ok" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#16a34a"/></marker>`,
    `    <marker id="arrow-err" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#dc2626"/></marker>`,
    `  </defs>`,
    `  <rect width="100%" height="100%" fill="#fdfbf7"/>`,
    ...svgShapes,
    `</svg>`
  ].join('\n');
}

/**
 * Governance-Gated Research Object Crate 1.1 (`ro-crate-metadata.json`) Exporter.
 * - Packages ComputationalWorkflow, SoftwareApplication tracks, DOIs, and human-accepted RunReceipts.
 * - Stamps explicit `conditionsOfAccess` (`sharing_code`), calibration/optional input status,
 *   and `verificationStatus` (`HUMAN_ACCEPTED` vs `UNVERIFIED_TEMPLATE`) to prevent premature public release.
 */
export function exportWorkflowRoCrateJson(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  deploySession: DeployRunSession | null
): string {
  const catMap = new Map(catalog.map((c) => [c.id, c]));
  const ordered = computeTopologicalOrder(workflow);
  const effectiveSharing = computeWorkflowSharingScope(workflow, catalog);
  const publicCleared = effectiveSharing === 'PUBLIC';
  const wiredTargetHandles = new Set(workflow.edges.map((e) => `${e.target}::${e.targetHandle}`));

  // Check optional reference/calibration inputs across workflow
  const unboundOptionalPorts: string[] = [];
  for (const { node } of ordered) {
    const comp = catMap.get(node.component_id);
    if (!comp) continue;
    for (const inp of comp.inputs) {
      if (inp.required) continue;
      const isWired = wiredTargetHandles.has(`${node.node_id}::in:${inp.name}`);
      const isBound = Boolean(node.port_bindings?.[inp.name]?.trim());
      const isMapped = workflow.schema_mappings.some(
        (m) => m.schema_path === inp.schema_path && m.dataset_variable.trim()
      );
      if (!isWired && !isBound && !isMapped) {
        unboundOptionalPorts.push(`${node.node_id}:in:${inp.name}`);
      }
    }
  }

  const matchingSession =
    deploySession && deploySession.workflowId === workflow.id ? deploySession : null;
  const allAccepted =
    matchingSession !== null &&
    ordered.length > 0 &&
    ordered.every(({ node }) => matchingSession.steps[node.node_id]?.status === 'completed');

  const stepEntities: Record<string, unknown>[] = [];
  const stepRefs: { '@id': string }[] = [];

  ordered.forEach(({ stageIndex, node }, idx) => {
    const comp = catMap.get(node.component_id);
    const stepId = `#step-${idx + 1}-${node.node_id}`;
    stepRefs.push({ '@id': stepId });

    const stepRun = matchingSession?.steps[node.node_id];
    const receipt = stepRun?.status === 'completed' ? stepRun.runReceipt : null;

    stepEntities.push({
      '@id': stepId,
      '@type': ['SoftwareSourceCode', 'HowToStep'],
      position: idx + 1,
      stageDepth: stageIndex + 1,
      name: node.label_override || comp?.long_name || node.component_id,
      identifier: `${node.component_id}@${comp?.version || '1.0.0'}`,
      schemaVersion: `${comp?.schema_ref || workflow.schema_ref}@${comp?.schema_version || workflow.schema_version}`,
      conditionsOfAccess: comp?.default_sharing_code || effectiveSharing,
      isQaqcValidator: Boolean(comp?.is_qaqc),
      citation: comp?.citations ?? [],
      verificationStatus: receipt ? 'HUMAN_ACCEPTED' : 'UNVERIFIED_TEMPLATE_OR_PENDING_GATE',
      ...(receipt
        ? {
            executionReceipt: {
              receiptId: receipt.receipt_id,
              executedAt: receipt.executed_at,
              executedBy: receipt.executed_by,
              executionMode: receipt.execution_mode,
              qaqcSummary: receipt.qaqc_summary,
              outputs: receipt.outputs
            }
          }
        : {})
    });
  });

  const crate = {
    '@context': 'https://w3id.org/ro/crate/1.1/context',
    '@graph': [
      {
        '@id': 'ro-crate-metadata.json',
        '@type': 'CreativeWork',
        conformsTo: [
          { '@id': 'https://w3id.org/ro/crate/1.1' },
          { '@id': 'https://w3id.org/workflowhub/workflow-ro-crate/1.0' }
        ],
        about: { '@id': './' }
      },
      {
        '@id': './',
        '@type': 'Dataset',
        name: workflow.name,
        description: workflow.description,
        version: workflow.version,
        datePublished: new Date().toISOString(),
        schema_ref: workflow.schema_ref,
        schema_version: workflow.schema_version,
        conditionsOfAccess: publicCleared
          ? 'SHARING_GOVERNANCE_SCOPE: PUBLIC — Cleared for public FAIR repository archiving.'
          : `SHARING_GOVERNANCE_SCOPE: ${effectiveSharing} — RESTRICTED: Do NOT upload restricted data or internal URIs to public DOI archives until cleared for PUBLIC release.`,
        publicArchiveCleared: publicCleared,
        workflowVerificationState: allAccepted
          ? 'ALL_STEPS_HUMAN_ACCEPTED'
          : 'WORKFLOW_METHOD_SPECIFICATION_OR_PARTIAL_RUN',
        calibrationAndOptionalInputAdvisory:
          unboundOptionalPorts.length === 0
            ? 'All optional reference/calibration inputs are wired or bound.'
            : `Unbound optional inputs [${unboundOptionalPorts.join(', ')}] — report uncalibrated/default relative units explicitly.`,
        mainEntity: { '@id': `#workflow-${workflow.id}` },
        hasPart: [{ '@id': `${workflow.id}.json` }, ...stepRefs]
      },
      {
        '@id': `#workflow-${workflow.id}`,
        '@type': ['File', 'SoftwareSourceCode', 'ComputationalWorkflow'],
        name: workflow.name,
        version: workflow.version,
        author: { '@type': 'Organization', name: workflow.author },
        programmingLanguage: { '@id': '#mixtape-declarative-json' },
        hasPart: stepRefs
      },
      {
        '@id': '#mixtape-declarative-json',
        '@type': 'ComputerLanguage',
        name: 'MixTape v2 Declarative FAIR Workflow JSON',
        version: '2.0.0'
      },
      ...stepEntities
    ]
  };

  return JSON.stringify(crate, null, 2);
}

export function triggerFileDownload(filename: string, content: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
