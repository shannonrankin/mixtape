import type {
  CatalogComponent,
  ComponentPort,
  EdgeValidationResult,
  SchemaDefinition,
  SchemaMapping,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode
} from '../types/mixtape';

function stripHandlePrefix(handle: string, prefix: 'in:' | 'out:'): string {
  return handle.startsWith(prefix) ? handle.slice(prefix.length) : handle;
}

/**
 * Pure Schema-Driven MIME equivalence check.
 * Zero domain-specific MIME groups exist in engine code; equivalence is read strictly
 * from `compatible_types` on the relevant `SchemaField` in the active Schema JSON.
 */
export function areMimeTypesCompatible(
  sourceType: string,
  targetType: string,
  sourceFieldCompatible?: string[],
  targetFieldCompatible?: string[]
): boolean {
  const a = sourceType.trim().toLowerCase();
  const b = targetType.trim().toLowerCase();
  if (a === b) return true;

  const setA = new Set((sourceFieldCompatible ?? []).map((t) => t.toLowerCase()));
  const setB = new Set((targetFieldCompatible ?? []).map((t) => t.toLowerCase()));

  if (setA.has(b) && (setA.has(a) || a === sourceType.toLowerCase())) return true;
  if (setB.has(a) && (setB.has(b) || b === targetType.toLowerCase())) return true;
  return false;
}

export function validateEdgeCompatibility(
  edge: WorkflowEdge,
  nodes: WorkflowNode[],
  catalogMap: Map<string, CatalogComponent>,
  activeSchema: SchemaDefinition | undefined,
  schemaMappings: SchemaMapping[]
): EdgeValidationResult {
  const reasons: string[] = [];
  let bridgedByMapping = false;
  let versionDrift = false;

  const sourceNode = nodes.find((n) => n.node_id === edge.source);
  const targetNode = nodes.find((n) => n.node_id === edge.target);

  if (!sourceNode || !targetNode) {
    return {
      edgeId: edge.id,
      valid: false,
      reasons: ['Missing source or target workflow node.'],
      bridgedByMapping: false,
      versionDrift: false
    };
  }

  const sourceComp = catalogMap.get(sourceNode.component_id);
  const targetComp = catalogMap.get(targetNode.component_id);

  if (!sourceComp || !targetComp) {
    return {
      edgeId: edge.id,
      valid: false,
      reasons: ['Unresolved component specification in active Catalog.'],
      bridgedByMapping: false,
      versionDrift: false
    };
  }

  const outName = stripHandlePrefix(edge.sourceHandle, 'out:');
  const inName = stripHandlePrefix(edge.targetHandle, 'in:');

  const outPort: ComponentPort | undefined = sourceComp.outputs.find((p) => p.name === outName);
  const inPort: ComponentPort | undefined = targetComp.inputs.find((p) => p.name === inName);

  if (!outPort || !inPort) {
    return {
      edgeId: edge.id,
      valid: false,
      reasons: [`Port handle mismatch (${outName} -> ${inName}).`],
      bridgedByMapping: false,
      versionDrift: false
    };
  }

  // Check schema_version alignment
  if (activeSchema) {
    if (
      sourceComp.schema_ref !== activeSchema.schema_ref ||
      sourceComp.schema_version !== activeSchema.schema_version
    ) {
      versionDrift = true;
      reasons.push(
        `Source "${sourceComp.short_name}" targets ${sourceComp.schema_ref}@${sourceComp.schema_version} (active: ${activeSchema.schema_ref}@${activeSchema.schema_version}).`
      );
    }
    if (
      targetComp.schema_ref !== activeSchema.schema_ref ||
      targetComp.schema_version !== activeSchema.schema_version
    ) {
      versionDrift = true;
      reasons.push(
        `Target "${targetComp.short_name}" targets ${targetComp.schema_ref}@${targetComp.schema_version} (active: ${activeSchema.schema_ref}@${activeSchema.schema_version}).`
      );
    }
  }

  // Check schema_path match or dataset_variable bridge
  const exactPathMatch = outPort.schema_path === inPort.schema_path;
  if (!exactPathMatch) {
    const outMap = schemaMappings.find((m) => m.schema_path === outPort.schema_path && m.dataset_variable.trim());
    const inMap = schemaMappings.find((m) => m.schema_path === inPort.schema_path && m.dataset_variable.trim());
    if (outMap && inMap && outMap.dataset_variable.trim() === inMap.dataset_variable.trim()) {
      bridgedByMapping = true;
    } else {
      reasons.push(
        `Schema path mismatch: "${outPort.schema_path}" -> "${inPort.schema_path}" (map both to the same dataset_variable in Schema Mapper to bridge).`
      );
    }
  }

  // Check schema field existence + MIME compatibility from Schema JSON
  const sourceSchemaField = activeSchema?.fields.find((f) => f.path === outPort.schema_path);
  const targetSchemaField = activeSchema?.fields.find((f) => f.path === inPort.schema_path);

  if (activeSchema && !sourceSchemaField) {
    reasons.push(`Output path "${outPort.schema_path}" is not registered in ${activeSchema.schema_ref}@${activeSchema.schema_version}.`);
  }
  if (activeSchema && !targetSchemaField) {
    reasons.push(`Input path "${inPort.schema_path}" is not registered in ${activeSchema.schema_ref}@${activeSchema.schema_version}.`);
  }

  const mimeOk = areMimeTypesCompatible(
    outPort.data_type,
    inPort.data_type,
    sourceSchemaField?.compatible_types,
    targetSchemaField?.compatible_types
  );

  if (!mimeOk) {
    reasons.push(`Incompatible MIME data_type: "${outPort.data_type}" cannot feed "${inPort.data_type}".`);
  }

  return {
    edgeId: edge.id,
    valid: reasons.length === 0,
    reasons,
    bridgedByMapping,
    versionDrift
  };
}

export function validateAllEdges(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  activeSchema: SchemaDefinition | undefined
): Record<string, EdgeValidationResult> {
  const map = new Map(catalog.map((c) => [c.id, c]));
  const results: Record<string, EdgeValidationResult> = {};
  for (const edge of workflow.edges) {
    results[edge.id] = validateEdgeCompatibility(edge, workflow.nodes, map, activeSchema, workflow.schema_mappings);
  }
  return results;
}

/**
 * Preliminary auto-wiring when a new node (or nested Sub-Mix) is added to a workflow.
 */
export function computePreliminaryAutoEdges(
  existingNodes: WorkflowNode[],
  newNode: WorkflowNode,
  existingEdges: WorkflowEdge[],
  catalog: CatalogComponent[],
  activeSchema: SchemaDefinition | undefined
): WorkflowEdge[] {
  const catMap = new Map(catalog.map((c) => [c.id, c]));
  const newComp = catMap.get(newNode.component_id);
  if (!newComp) return existingEdges;

  const addedEdges: WorkflowEdge[] = [];
  const occupiedTargets = new Set(existingEdges.map((e) => `${e.target}::${e.targetHandle}`));

  // Try connecting upstream existing outputs -> newNode inputs
  for (const inPort of newComp.inputs) {
    const targetKey = `${newNode.node_id}::in:${inPort.name}`;
    if (occupiedTargets.has(targetKey)) continue;

    for (let i = existingNodes.length - 1; i >= 0; i -= 1) {
      const candidateNode = existingNodes[i];
      if (candidateNode.node_id === newNode.node_id) continue;
      const candComp = catMap.get(candidateNode.component_id);
      if (!candComp) continue;

      const matchingOut = candComp.outputs.find((outPort) => {
        if (outPort.schema_path !== inPort.schema_path) return false;
        const sf = activeSchema?.fields.find((f) => f.path === outPort.schema_path);
        const tf = activeSchema?.fields.find((f) => f.path === inPort.schema_path);
        return areMimeTypesCompatible(outPort.data_type, inPort.data_type, sf?.compatible_types, tf?.compatible_types);
      });

      if (matchingOut) {
        addedEdges.push({
          id: `e-auto-${candidateNode.node_id}-${newNode.node_id}-${inPort.name}`,
          source: candidateNode.node_id,
          sourceHandle: `out:${matchingOut.name}`,
          target: newNode.node_id,
          targetHandle: `in:${inPort.name}`,
          manual_override: false
        });
        occupiedTargets.add(targetKey);
        break;
      }
    }
  }

  return [...existingEdges, ...addedEdges];
}

/**
 * Composable Mixes: Nests/combines a reusable Sub-Mix (`subMix`) into `targetMix`,
 * preserving internal sub-mix edges, tagging nodes with `submix_id`/`submix_name`,
 * and auto-wiring entry ports to compatible upstream outputs in `targetMix`.
 */
export function composeSubMixIntoWorkflow(
  targetMix: WorkflowDefinition,
  subMix: WorkflowDefinition,
  catalog: CatalogComponent[],
  activeSchema: SchemaDefinition | undefined
): WorkflowDefinition {
  const stamp = Date.now().toString(36).slice(-4);
  const idMap = new Map<string, string>();
  const offsetX =
    targetMix.nodes.length > 0 ? Math.max(...targetMix.nodes.map((n) => n.position.x)) + 340 : 80;

  const clonedNodes: WorkflowNode[] = subMix.nodes.map((node, idx) => {
    const freshId = `${node.node_id}-sub-${stamp}-${idx}`;
    idMap.set(node.node_id, freshId);
    return {
      ...node,
      node_id: freshId,
      submix_id: subMix.id,
      submix_name: subMix.name,
      position: {
        x: offsetX + idx * 300,
        y: node.position.y
      }
    };
  });

  const clonedInternalEdges: WorkflowEdge[] = subMix.edges
    .map((e, idx) => {
      const src = idMap.get(e.source);
      const tgt = idMap.get(e.target);
      if (!src || !tgt) return null;
      return {
        ...e,
        id: `e-sub-${stamp}-${idx}`,
        source: src,
        target: tgt
      };
    })
    .filter((e): e is WorkflowEdge => e !== null);

  let combinedEdges = [...targetMix.edges, ...clonedInternalEdges];
  const currentNodes = [...targetMix.nodes];

  for (const cNode of clonedNodes) {
    combinedEdges = computePreliminaryAutoEdges(currentNodes, cNode, combinedEdges, catalog, activeSchema);
    currentNodes.push(cNode);
  }

  return {
    ...targetMix,
    updated_at: new Date().toISOString(),
    nodes: currentNodes,
    edges: combinedEdges
  };
}
