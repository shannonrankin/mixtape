import { WorkflowAuditReport } from '../review-engine';
import { CatalogComponent, SchemaDefinition, WorkflowDefinition } from '../types/mixtape';
import { topologicalSortNodes } from './layout';

function sanitizePythonIdent(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) return 'step_var';
  return /^[0-9]/.test(cleaned) ? `v_${cleaned}` : cleaned;
}

/**
 * 1. Full Machine-Readable JSON Export Bundle
 */
export function generateJsonExportBundle(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  activeSchema: SchemaDefinition,
  auditReport: WorkflowAuditReport
): string {
  const catalogMap = new Map(catalog.map((c) => [c.id, c]));
  const linkedComponents = workflow.nodes
    .map((n) => catalogMap.get(n.component_id))
    .filter((c): c is CatalogComponent => Boolean(c));

  const payload = {
    mixtape_export_version: '1.0.0',
    exported_at: new Date().toISOString(),
    workflow: {
      ...workflow,
      schema_ref: activeSchema.schema_ref,
      schema_version: activeSchema.schema_version,
    },
    active_schema_summary: {
      id: activeSchema.id,
      schema_ref: activeSchema.schema_ref,
      schema_version: activeSchema.schema_version,
      name: activeSchema.name,
    },
    linked_component_specs: linkedComponents,
    audit_report: auditReport,
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * 2. Human-Readable Markdown (.md) Documentation & FAIR Provenance Report
 */
export function generateMarkdownExport(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  activeSchema: SchemaDefinition,
  auditReport: WorkflowAuditReport
): string {
  const catalogMap = new Map(catalog.map((c) => [c.id, c]));
  const orderedNodes = topologicalSortNodes(workflow.nodes, workflow.edges);

  const lines: string[] = [];
  lines.push(`# ${workflow.name}`);
  lines.push('');
  lines.push(`> **MixTape FAIR Provenance & Workflow Specification**`);
  lines.push(`> - **Workflow ID**: \`${workflow.id}\` (v${workflow.version})`);
  lines.push(`> - **Author**: ${workflow.author || 'Unspecified'}`);
  lines.push(`> - **Active Schema**: \`${activeSchema.schema_ref}\` @ \`v${activeSchema.schema_version}\``);
  lines.push(`> - **Audit Health Score**: **${auditReport.overallHealthScore}/100** (${auditReport.readyForArchive ? 'Archive-Ready' : 'Review Recommended'})`);
  lines.push(`> - **Generated**: ${new Date().toISOString()}`);
  lines.push('');
  lines.push('## 1. Scientific Overview');
  lines.push(workflow.description || '_No overview provided._');
  lines.push('');

  // Mermaid Graph
  lines.push('## 2. Workflow Topology');
  lines.push('```mermaid');
  lines.push('flowchart LR');
  for (const node of orderedNodes) {
    const comp = catalogMap.get(node.component_id);
    const label = (node.label_override || comp?.short_name || node.component_id).replace(/"/g, "'");
    lines.push(`  ${sanitizePythonIdent(node.node_id)}["${label} (v${comp?.version ?? '1.0'})"]`);
  }
  for (const edge of workflow.edges) {
    const v = auditReport.edgeValidations.find((ev) => ev.edgeId === edge.id);
    const outName = edge.sourceHandle.replace(/^out:/, '');
    const arrow = v?.valid ? '-->' : '-. MISMATCH .->';
    lines.push(
      `  ${sanitizePythonIdent(edge.source)} ${arrow}|"${outName}"| ${sanitizePythonIdent(edge.target)}`
    );
  }
  lines.push('```');
  lines.push('');

  // Step-by-Step Catalog Specs
  lines.push('## 3. Execution Steps & I/O Contracts');
  orderedNodes.forEach((node, idx) => {
    const comp = catalogMap.get(node.component_id);
    if (!comp) return;
    lines.push(`### Step ${idx + 1}: ${comp.long_name} (\`${comp.id}\` v${comp.version})`);
    lines.push(`- **Category**: ${comp.category} | **Status**: \`${comp.status}\` | **Schema**: \`${comp.schema_ref}@${comp.schema_version}\``);
    lines.push(`- **Summary**: ${comp.description}`);
    if (comp.inputs.length > 0) {
      lines.push('- **Inputs**:');
      for (const inp of comp.inputs) {
        lines.push(
          `  - \`${inp.name}\` (\`${inp.data_type}\`, ${inp.required ? 'required' : 'optional'}) → \`${inp.schema_path}\``
        );
      }
    }
    if (comp.outputs.length > 0) {
      lines.push('- **Outputs**:');
      for (const out of comp.outputs) {
        lines.push(`  - \`${out.name}\` (\`${out.data_type}\`) → \`${out.schema_path}\``);
      }
    }
    if (comp.citations.length > 0) {
      lines.push(`- **Citations**: ${comp.citations.join(', ')}`);
    }
    lines.push('');
  });

  // Schema Mappings
  lines.push('## 4. Dataset Schema Mappings');
  if (workflow.schema_mappings.length === 0) {
    lines.push('_No custom dataset variable mappings recorded yet._');
  } else {
    lines.push('| Schema Path | Bound Dataset Variable / URI | Notes |');
    lines.push('| :--- | :--- | :--- |');
    for (const m of workflow.schema_mappings) {
      lines.push(`| \`${m.schema_path}\` | \`${m.dataset_variable}\` | ${m.notes || '—'} |`);
    }
  }
  lines.push('');

  // Audit summary
  lines.push('## 5. FAIR & QAQC Audit Summary');
  lines.push(`- **Valid Connections**: ${auditReport.edgeValidations.length - auditReport.invalidEdges.length} / ${auditReport.edgeValidations.length}`);
  lines.push(`- **Mismatched (Red) Connections**: ${auditReport.invalidEdges.length}`);
  lines.push(`- **Missing Recommended QAQC Branches**: ${auditReport.missingQaqcByBranch.length}`);
  lines.push(`- **Disconnected Orphan Nodes**: ${auditReport.orphanNodes.length}`);
  if (auditReport.missingQaqcByBranch.length > 0) {
    lines.push('');
    lines.push('### Recommended QAQC Additions');
    for (const q of auditReport.missingQaqcByBranch) {
      lines.push(`- **${q.componentName}**: Consider adding \`${q.missingQaqcIds.join('`, `')}\``);
    }
  }

  return lines.join('\n');
}

/**
 * 3. Valid, Runnable Reactive Marimo Python Notebook (.py)
 *    - Each workflow node is a reactive @app.cell
 *    - Step instructions + bound input/output Python variables + safe TODO execution stubs
 *    - Verbose raw JSON metadata is tucked inside a collapsed mo.accordion() block by default!
 */
export function generateMarimoNotebookExport(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  activeSchema: SchemaDefinition
): string {
  const catalogMap = new Map(catalog.map((c) => [c.id, c]));
  const orderedNodes = topologicalSortNodes(workflow.nodes, workflow.edges);

  // Map each (nodeId, outPortName) -> unique reactive Python variable name
  const outputVarMap = new Map<string, string>();
  orderedNodes.forEach((node, idx) => {
    const comp = catalogMap.get(node.component_id);
    if (!comp) return;
    for (const out of comp.outputs) {
      const pyVar = `step${idx + 1}_${sanitizePythonIdent(out.name)}`;
      outputVarMap.set(`${node.node_id}::out:${out.name}`, pyVar);
    }
  });

  const schemaMapDict = Object.fromEntries(
    workflow.schema_mappings.map((m) => [m.schema_path, m.dataset_variable])
  );

  const cells: string[] = [];

  // Header & Cell 1: Imports + Workflow Context
  cells.push(`import marimo

__generated_with = "0.10.9"
app = marimo.App(width="medium", app_title=${JSON.stringify(workflow.name)})


@app.cell
def _():
    import json
    from pathlib import Path
    import marimo as mo

    schema_config = {
        "workflow_id": ${JSON.stringify(workflow.id)},
        "workflow_version": ${JSON.stringify(workflow.version)},
        "schema_ref": ${JSON.stringify(activeSchema.schema_ref)},
        "schema_version": ${JSON.stringify(activeSchema.schema_version)},
        "schema_mappings": json.loads(${JSON.stringify(JSON.stringify(schemaMapDict))}),
    }

    mo.md(
        f"""
        # 🎛️ {${JSON.stringify(workflow.name)}}
        **Author:** {${JSON.stringify(workflow.author || 'Open Science Contributor')}} | **Schema:** \`{schema_config['schema_ref']}@{schema_config['schema_version']}\`

        {${JSON.stringify(workflow.description)}}

        > **Safety Note:** Generated by MixTape as a reproducible reactive scaffold. Execution stubs are read-safe \`TODO\` placeholders until bound to your local compute libraries.
        """
    )
    return Path, json, mo, schema_config`);

  // One reactive @app.cell per workflow node in topological order
  orderedNodes.forEach((node, idx) => {
    const comp = catalogMap.get(node.component_id);
    if (!comp) return;

    const incomingEdges = workflow.edges.filter((e) => e.target === node.node_id);
    const upstreamPyArgs = new Set<string>(['json', 'mo', 'schema_config']);

    const inputBindingLines: string[] = [];
    for (const inp of comp.inputs) {
      const wiredEdge = incomingEdges.find((e) => e.targetHandle === `in:${inp.name}`);
      const upstreamVar = wiredEdge
        ? outputVarMap.get(`${wiredEdge.source}::${wiredEdge.sourceHandle}`)
        : undefined;
      const pyLocalIn = `in_${sanitizePythonIdent(inp.name)}`;

      if (upstreamVar) {
        upstreamPyArgs.add(upstreamVar);
        inputBindingLines.push(
          `    ${pyLocalIn} = ${upstreamVar}  # Wired from upstream (${inp.schema_path})`
        );
      } else {
        inputBindingLines.push(
          `    ${pyLocalIn} = schema_config["schema_mappings"].get(${JSON.stringify(inp.schema_path)}, ${JSON.stringify(`UNMAPPED:${inp.schema_path}`)})`
        );
      }
    }

    const outputVars: string[] = [];
    const outputStubLines: string[] = [];
    for (const out of comp.outputs) {
      const pyOut = outputVarMap.get(`${node.node_id}::out:${out.name}`)!;
      outputVars.push(pyOut);
      outputStubLines.push(
        `    ${pyOut} = {`,
        `        "status": "stub_ready",`,
        `        "component_id": ${JSON.stringify(comp.id)},`,
        `        "schema_path": ${JSON.stringify(out.schema_path)},`,
        `        "data_type": ${JSON.stringify(out.data_type)},`,
        `    }`
      );
    }

    if (outputVars.length === 0) {
      const terminalVar = `step${idx + 1}_completed`;
      outputVars.push(terminalVar);
      outputStubLines.push(`    ${terminalVar} = True`);
    }

    const argsList = Array.from(upstreamPyArgs).join(', ');
    const returnTuple =
      outputVars.length === 1 ? `(${outputVars[0]},)` : `(${outputVars.join(', ')})`;

    const rawSpecJson = JSON.stringify(comp, null, 2);

    cells.push(`@app.cell
def _(${argsList}):
    # --- Step ${idx + 1}: ${comp.long_name} (${comp.id} v${comp.version}) ---
${inputBindingLines.length > 0 ? inputBindingLines.join('\n') : '    # Root source step (no upstream inputs)'}

    # TODO: Replace scaffold dictionary below with domain library call
    # Settings templates: ${comp.metadata.settings_files.join(', ') || 'default parameters'}
${outputStubLines.join('\n')}

    _raw_metadata_json = ${JSON.stringify(rawSpecJson)}
    _step_view = mo.vstack([
        mo.md(
            ${JSON.stringify(
              `### Step ${idx + 1}: ${comp.short_name} (\`${comp.category}\`)\n${comp.description}\n\n- **Status:** \`${comp.status}\` | **Version:** \`${comp.version}\``
            )}
        ),
        mo.accordion(
            {
                "📋 Raw Component & FAIR Metadata (JSON — click to expand)": mo.md(
                    f"\`\`\`json\\n{_raw_metadata_json}\\n\`\`\`"
                )
            }
        ),
    ])
    _step_view
    return ${returnTuple}`);
  });

  cells.push(`if __name__ == "__main__":
    app.run()
`);

  return cells.join('\n\n\n');
}

/**
 * 4. Clean Print-Formatted PDF Summary Report (launches print view)
 */
export function openPdfPrintSummary(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  activeSchema: SchemaDefinition,
  auditReport: WorkflowAuditReport
): void {
  const catalogMap = new Map(catalog.map((c) => [c.id, c]));
  const orderedNodes = topologicalSortNodes(workflow.nodes, workflow.edges);

  const rowsHtml = orderedNodes
    .map((node, idx) => {
      const c = catalogMap.get(node.component_id);
      if (!c) return '';
      return `<tr>
        <td><strong>${idx + 1}</strong></td>
        <td><strong>${escapeHtml(c.short_name)}</strong><br/><small>${escapeHtml(c.id)} v${escapeHtml(c.version)}</small></td>
        <td>${escapeHtml(c.category)}</td>
        <td><code>${escapeHtml(c.status)}</code></td>
        <td>${c.inputs.map((i) => `<div><code>${escapeHtml(i.schema_path)}</code></div>`).join('') || '<em>Source</em>'}</td>
        <td>${c.outputs.map((o) => `<div><code>${escapeHtml(o.schema_path)}</code></div>`).join('') || '<em>Sink</em>'}</td>
      </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(workflow.name)} — MixTape FAIR Workflow Report</title>
  <style>
    body { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
    h1 { font-size: 22px; margin: 0 0 4px 0; }
    h2 { font-size: 15px; text-transform: uppercase; letter-spacing: 0.05em; color: #334155; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 24px; }
    .meta { display: flex; gap: 20px; flex-wrap: wrap; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin: 14px 0; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 600; }
    code { font-family: Consolas, monospace; font-size: 11px; background: #f1f5f9; padding: 1px 4px; border-radius: 3px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-weight: 600; font-size: 11px; background: #dcfce7; color: #166534; }
    .warn { background: #fef3c7; color: #92400e; }
    @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(workflow.name)}</h1>
  <div style="color:#475569;font-size:13px;">${escapeHtml(workflow.description)}</div>
  <div class="meta">
    <div><strong>Workflow ID:</strong> ${escapeHtml(workflow.id)} (v${escapeHtml(workflow.version)})</div>
    <div><strong>Author:</strong> ${escapeHtml(workflow.author || 'Unspecified')}</div>
    <div><strong>Active Schema:</strong> <code>${escapeHtml(activeSchema.schema_ref)}@${escapeHtml(activeSchema.schema_version)}</code></div>
    <div><strong>Health Score:</strong> <span class="badge ${auditReport.overallHealthScore < 75 ? 'warn' : ''}">${auditReport.overallHealthScore}/100</span></div>
    <div><strong>Connections:</strong> ${auditReport.edgeValidations.length - auditReport.invalidEdges.length}/${auditReport.edgeValidations.length} valid</div>
  </div>

  <h2>Workflow Execution Sequence &amp; Schema Contracts</h2>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Component</th>
        <th>Category</th>
        <th>Status</th>
        <th>Inputs (Schema Path)</th>
        <th>Outputs (Schema Path)</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <h2>Audit &amp; QAQC Findings</h2>
  <ul style="font-size:12px;">
    <li><strong>Unresolved / Red I/O Wires:</strong> ${auditReport.invalidEdges.length}</li>
    <li><strong>Missing Recommended QAQC Branches:</strong> ${auditReport.missingQaqcByBranch.length}</li>
    <li><strong>Disconnected Orphan Nodes:</strong> ${auditReport.orphanNodes.length}</li>
    <li><strong>Unmapped Schema Paths:</strong> ${auditReport.unmappedSchemaPaths.length}</li>
  </ul>
  <script>window.onload = () => { setTimeout(() => window.print(), 250); };</script>
</body>
</html>`;

  const printWin = window.open('', '_blank', 'noopener,noreferrer,width=980,height=780');
  if (printWin) {
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function triggerBrowserDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
