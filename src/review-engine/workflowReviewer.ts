import { validateAllWorkflowEdges } from '../engine/compatibility';
import { CatalogComponent, SchemaDefinition, WorkflowDefinition } from '../types/mixtape';
import { getRegisteredReviewPlugins } from './componentReviewer';
import { scanObjectForSecrets } from './secretScanner';
import {
  ComplementaryRecommendation,
  MissingQaqcRecommendation,
  ReviewFinding,
  WorkflowAuditReport,
} from './types';

export function auditWorkflow(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  activeSchema: SchemaDefinition
): WorkflowAuditReport {
  const catalogMap = new Map(catalog.map((c) => [c.id, c]));
  const edgeValidations = validateAllWorkflowEdges(workflow, catalogMap, activeSchema);
  const invalidEdges = edgeValidations.filter((e) => !e.valid);

  // 1. Orphan nodes (in workflows with >1 node, or standalone notice)
  const connectedNodeIds = new Set<string>();
  for (const edge of workflow.edges) {
    connectedNodeIds.add(edge.source);
    connectedNodeIds.add(edge.target);
  }
  const orphanNodes =
    workflow.nodes.length > 1
      ? workflow.nodes
          .filter((n) => !connectedNodeIds.has(n.node_id))
          .map((n) => ({
            nodeId: n.node_id,
            componentName: catalogMap.get(n.component_id)?.short_name ?? n.component_id,
          }))
      : [];

  // 2. Unsatisfied required inputs (unless satisfied by an explicit dataset variable in schema_mappings)
  const mappedPaths = new Set(
    workflow.schema_mappings
      .filter((m) => m.dataset_variable.trim().length > 0)
      .map((m) => m.schema_path)
  );
  const wiredTargetHandles = new Set(
    workflow.edges.map((e) => `${e.target}::${e.targetHandle}`)
  );

  const unsatisfiedRequiredInputs: WorkflowAuditReport['unsatisfiedRequiredInputs'] = [];
  for (const node of workflow.nodes) {
    const comp = catalogMap.get(node.component_id);
    if (!comp) continue;
    for (const input of comp.inputs) {
      if (!input.required) continue;
      const isWired = wiredTargetHandles.has(`${node.node_id}::in:${input.name}`);
      const isMappedToSourceDataset = mappedPaths.has(input.schema_path);
      if (!isWired && !isMappedToSourceDataset) {
        unsatisfiedRequiredInputs.push({
          nodeId: node.node_id,
          componentName: comp.short_name,
          portName: input.name,
          schemaPath: input.schema_path,
        });
      }
    }
  }

  // 3. Missing recommended QAQC modules across branches
  const presentComponentIds = new Set(workflow.nodes.map((n) => n.component_id));
  const missingQaqcByBranch: MissingQaqcRecommendation[] = [];
  for (const node of workflow.nodes) {
    const comp = catalogMap.get(node.component_id);
    if (!comp || !comp.linked_qaqc?.length) continue;
    const missing = comp.linked_qaqc.filter((qId) => !presentComponentIds.has(qId));
    if (missing.length > 0) {
      missingQaqcByBranch.push({
        nodeId: node.node_id,
        componentId: comp.id,
        componentName: comp.short_name,
        missingQaqcIds: missing,
      });
    }
  }

  // 4. Unmapped schema paths referenced by workflow inputs/outputs
  const referencedPaths = new Set<string>();
  for (const node of workflow.nodes) {
    const comp = catalogMap.get(node.component_id);
    if (!comp) continue;
    for (const p of [...comp.inputs, ...comp.outputs]) {
      if (p.schema_path) referencedPaths.add(p.schema_path);
    }
  }
  const unmappedSchemaPaths = Array.from(referencedPaths).filter((p) => !mappedPaths.has(p));

  // 5. Schema version drift nodes
  const schemaVersionDriftNodes = workflow.nodes
    .map((n) => {
      const comp = catalogMap.get(n.component_id);
      if (!comp) return null;
      if (
        comp.schema_ref !== activeSchema.schema_ref ||
        comp.schema_version !== activeSchema.schema_version
      ) {
        return {
          nodeId: n.node_id,
          componentName: comp.short_name,
          componentSchemaRef: comp.schema_ref,
          componentSchemaVersion: comp.schema_version,
        };
      }
      return null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  // 6. Security & FAIR hygiene checks
  const hygieneFindings: ReviewFinding[] = [];
  const secretHits = scanObjectForSecrets(workflow);
  hygieneFindings.push({
    ruleId: 'WF-SEC-1',
    dimension: 'security',
    severity: 'error',
    passed: secretHits.length === 0,
    title: 'Credential & Token Hygiene',
    message:
      secretHits.length === 0
        ? 'Zero credentials, API keys, or tokens detected in workflow metadata or mappings.'
        : `Detected potential secret pattern(s): ${secretHits.join(', ')}`,
    recommendation:
      'Strip any tokens, passwords, or private keys before exporting or publishing workflows.',
  });

  const retiredNodes = workflow.nodes.filter(
    (n) => catalogMap.get(n.component_id)?.status === 'retired'
  );
  hygieneFindings.push({
    ruleId: 'WF-FAIR-1',
    dimension: 'reproducible',
    severity: 'warning',
    passed: retiredNodes.length === 0,
    title: 'Active Component Lifecycle Check',
    message:
      retiredNodes.length === 0
        ? 'All workflow steps use active (non-retired) catalog components.'
        : `${retiredNodes.length} step(s) rely on retired components.`,
    recommendation: 'Replace retired steps with current calibrated equivalents where feasible.',
  });

  const uncitedNodes = workflow.nodes.filter(
    (n) => (catalogMap.get(n.component_id)?.citations.length ?? 0) === 0
  );
  hygieneFindings.push({
    ruleId: 'WF-FAIR-2',
    dimension: 'findable',
    severity: 'info',
    passed: uncitedNodes.length === 0,
    title: 'Complete Methodological Citations',
    message:
      uncitedNodes.length === 0
        ? 'Every workflow step includes at least one DOI or technical reference.'
        : `${uncitedNodes.length} step(s) lack formal DOI/literature citations.`,
    recommendation: 'Attach DOIs or NOAA Tech Memo citations to strengthen archival provenance.',
  });

  for (const plugin of getRegisteredReviewPlugins()) {
    if (plugin.evaluateWorkflow) {
      const res = plugin.evaluateWorkflow(workflow, catalog, activeSchema);
      if (res.extraFindings?.length) hygieneFindings.push(...res.extraFindings);
    }
  }

  // 7. Complementary catalog component recommendations (matching open inputs or terminal outputs)
  const complementaryComponents: ComplementaryRecommendation[] = [];
  const seenCompIds = new Set<string>(presentComponentIds);

  // Recommend upstream providers for unsatisfied inputs
  for (const openIn of unsatisfiedRequiredInputs) {
    for (const candidate of catalog) {
      if (seenCompIds.has(candidate.id) || candidate.status === 'retired') continue;
      const outMatch = candidate.outputs.find((o) => o.schema_path === openIn.schemaPath);
      if (outMatch) {
        complementaryComponents.push({
          component: candidate,
          direction: 'upstream',
          matchingPortName: outMatch.name,
          matchingSchemaPath: openIn.schemaPath,
          reason: `Provides "${openIn.schemaPath}" required by ${openIn.componentName}.`,
        });
        seenCompIds.add(candidate.id);
      }
    }
  }

  // Recommend downstream consumers (e.g., Archive / Management Products) for terminal outputs
  const wiredSourceHandles = new Set(
    workflow.edges.map((e) => `${e.source}::${e.sourceHandle}`)
  );
  for (const node of workflow.nodes) {
    const comp = catalogMap.get(node.component_id);
    if (!comp) continue;
    for (const outPort of comp.outputs) {
      if (wiredSourceHandles.has(`${node.node_id}::out:${outPort.name}`)) continue;
      for (const candidate of catalog) {
        if (seenCompIds.has(candidate.id) || candidate.status === 'retired') continue;
        const inMatch = candidate.inputs.find((i) => i.schema_path === outPort.schema_path);
        if (inMatch) {
          complementaryComponents.push({
            component: candidate,
            direction: 'downstream',
            matchingPortName: inMatch.name,
            matchingSchemaPath: outPort.schema_path,
            reason: `Consumes terminal output "${outPort.name}" from ${comp.short_name}.`,
          });
          seenCompIds.add(candidate.id);
        }
      }
    }
  }

  // Compute health score (100 base minus weighted deductions)
  let score = 100;
  if (workflow.nodes.length === 0) {
    score = 0;
  } else {
    score -= invalidEdges.length * 18;
    score -= orphanNodes.length * 12;
    score -= unsatisfiedRequiredInputs.length * 10;
    score -= missingQaqcByBranch.length * 8;
    score -= schemaVersionDriftNodes.length * 10;
    score -= Math.min(12, unmappedSchemaPaths.length * 2);
    score -= retiredNodes.length * 8;
    if (secretHits.length > 0) score -= 40;
  }
  const overallHealthScore = Math.max(0, Math.min(100, Math.round(score)));
  const readyForArchive =
    workflow.nodes.length > 0 &&
    invalidEdges.length === 0 &&
    orphanNodes.length === 0 &&
    secretHits.length === 0 &&
    overallHealthScore >= 75;

  return {
    workflowId: workflow.id,
    workflowName: workflow.name,
    evaluatedAt: new Date().toISOString(),
    schemaRef: activeSchema.schema_ref,
    schemaVersion: activeSchema.schema_version,
    overallHealthScore,
    readyForArchive,
    edgeValidations,
    invalidEdges,
    orphanNodes,
    unsatisfiedRequiredInputs,
    missingQaqcByBranch,
    unmappedSchemaPaths,
    schemaVersionDriftNodes,
    hygieneFindings,
    complementaryComponents: complementaryComponents.slice(0, 6),
  };
}
