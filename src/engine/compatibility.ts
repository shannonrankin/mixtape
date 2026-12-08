import {
  CatalogComponent,
  EdgeValidationResult,
  IOPort,
  SchemaDefinition,
  SchemaMappingEntry,
  WorkflowDefinition,
  WorkflowEdgeInstance,
  WorkflowNodeInstance,
} from '../types/mixtape';

function normalizePortHandle(handle: string | undefined, prefix: 'in:' | 'out:'): string {
  if (!handle) return '';
  return handle.startsWith(prefix) ? handle.slice(prefix.length) : handle;
}

export function findPortOnComponent(
  component: CatalogComponent | undefined,
  handle: string | undefined,
  direction: 'in' | 'out'
): IOPort | undefined {
  if (!component) return undefined;
  const list = direction === 'in' ? component.inputs : component.outputs;
  if (!handle) return list[0];
  const portName = normalizePortHandle(handle, direction === 'in' ? 'in:' : 'out:');
  return list.find((p) => p.name === portName);
}

function areMimeTypesCompatible(
  sourceType: string,
  targetType: string,
  targetFieldCompatible?: string[],
  sourceFieldCompatible?: string[]
): boolean {
  if (sourceType === targetType) return true;
  if (targetFieldCompatible?.includes(sourceType)) return true;
  if (sourceFieldCompatible?.includes(targetType)) return true;

  // Lossless container interoperability (e.g., audio/x-flac <-> audio/wav when harp header preserved)
  const audioLosslessGroup = new Set(['audio/wav', 'audio/x-wav', 'audio/flac', 'audio/x-flac']);
  if (audioLosslessGroup.has(sourceType) && audioLosslessGroup.has(targetType)) {
    return true;
  }
  return false;
}

/**
 * Evaluates a single connection wire across linear, one-to-many fan-out, or parallel tracks
 * against the active schema_ref, schema_version, and user Schema Map.
 */
export function validateWorkflowEdge(
  edge: WorkflowEdgeInstance,
  nodes: WorkflowNodeInstance[],
  catalogMap: Map<string, CatalogComponent>,
  activeSchema: SchemaDefinition,
  schemaMappings: SchemaMappingEntry[]
): EdgeValidationResult {
  const sourceNode = nodes.find((n) => n.node_id === edge.source);
  const targetNode = nodes.find((n) => n.node_id === edge.target);
  const sourceComp = sourceNode ? catalogMap.get(sourceNode.component_id) : undefined;
  const targetComp = targetNode ? catalogMap.get(targetNode.component_id) : undefined;

  if (!sourceComp || !targetComp) {
    return {
      edgeId: edge.id,
      valid: false,
      status: 'mismatch',
      reasons: ['Missing catalog definition for source or target node.'],
      summary: 'Unresolved component reference',
    };
  }

  const sourcePort = findPortOnComponent(sourceComp, edge.sourceHandle, 'out');
  const targetPort = findPortOnComponent(targetComp, edge.targetHandle, 'in');

  if (!sourcePort || !targetPort) {
    return {
      edgeId: edge.id,
      valid: false,
      status: 'mismatch',
      sourcePort,
      targetPort,
      reasons: [
        !sourcePort
          ? `Source port "${edge.sourceHandle}" not found on ${sourceComp.short_name}.`
          : `Target port "${edge.targetHandle}" not found on ${targetComp.short_name}.`,
      ],
      summary: 'Unmatched port handle',
    };
  }

  const reasons: string[] = [];

  // 1. Check schema_version compatibility against active schema
  if (
    sourceComp.schema_ref !== activeSchema.schema_ref ||
    sourceComp.schema_version !== activeSchema.schema_version
  ) {
    reasons.push(
      `Upstream "${sourceComp.short_name}" targets ${sourceComp.schema_ref}@${sourceComp.schema_version} (active schema is ${activeSchema.schema_ref}@${activeSchema.schema_version}).`
    );
  }
  if (
    targetComp.schema_ref !== activeSchema.schema_ref ||
    targetComp.schema_version !== activeSchema.schema_version
  ) {
    reasons.push(
      `Downstream "${targetComp.short_name}" targets ${targetComp.schema_ref}@${targetComp.schema_version} (active schema is ${activeSchema.schema_ref}@${activeSchema.schema_version}).`
    );
  }

  // 2. Check schema path match or explicit Schema Map bridge
  const schemaFieldsByPath = new Map(activeSchema.fields.map((f) => [f.path, f]));
  const sourceField = schemaFieldsByPath.get(sourcePort.schema_path);
  const targetField = schemaFieldsByPath.get(targetPort.schema_path);

  const exactPathMatch = sourcePort.schema_path === targetPort.schema_path;
  const mappedSourceVar = schemaMappings.find(
    (m) => m.schema_path === sourcePort.schema_path && m.dataset_variable.trim().length > 0
  );
  const mappedTargetVar = schemaMappings.find(
    (m) => m.schema_path === targetPort.schema_path && m.dataset_variable.trim().length > 0
  );
  const bridgedBySchemaMap =
    !exactPathMatch &&
    Boolean(mappedSourceVar && mappedTargetVar) &&
    mappedSourceVar?.dataset_variable.trim() === mappedTargetVar?.dataset_variable.trim();

  if (!exactPathMatch && !bridgedBySchemaMap) {
    reasons.push(
      `Schema path mismatch: output "${sourcePort.schema_path}" does not match input "${targetPort.schema_path}".`
    );
  }

  // Verify paths exist in active schema version
  if (!sourceField) {
    reasons.push(
      `Output path "${sourcePort.schema_path}" is not registered in ${activeSchema.schema_ref} v${activeSchema.schema_version}.`
    );
  }
  if (!targetField) {
    reasons.push(
      `Input path "${targetPort.schema_path}" is not registered in ${activeSchema.schema_ref} v${activeSchema.schema_version}.`
    );
  }

  // 3. Check data_type compatibility
  const typesCompatible = areMimeTypesCompatible(
    sourcePort.data_type,
    targetPort.data_type,
    targetField?.compatible_types,
    sourceField?.compatible_types
  );
  if (!typesCompatible) {
    reasons.push(
      `MIME/Data type mismatch: "${sourcePort.data_type}" -> "${targetPort.data_type}".`
    );
  }

  const valid = reasons.length === 0;
  return {
    edgeId: edge.id,
    valid,
    status: valid ? (bridgedBySchemaMap ? 'mapped-valid' : 'valid') : 'mismatch',
    sourcePort,
    targetPort,
    reasons,
    summary: valid
      ? bridgedBySchemaMap
        ? `Valid via Schema Map (${sourcePort.name} -> ${targetPort.name})`
        : `Compatible (${sourcePort.schema_path} • ${sourcePort.data_type})`
      : reasons.join(' '),
  };
}

export function validateAllWorkflowEdges(
  workflow: Pick<WorkflowDefinition, 'nodes' | 'edges' | 'schema_mappings'>,
  catalogMap: Map<string, CatalogComponent>,
  activeSchema: SchemaDefinition
): EdgeValidationResult[] {
  return workflow.edges.map((edge) =>
    validateWorkflowEdge(edge, workflow.nodes, catalogMap, activeSchema, workflow.schema_mappings)
  );
}

/**
 * When a new node is added to My Mix, automatically aligns preliminary connections
 * where upstream outputs match downstream inputs (or vice versa) without duplicating edges.
 */
export function computePreliminaryAutoEdges(
  newNode: WorkflowNodeInstance,
  existingNodes: WorkflowNodeInstance[],
  existingEdges: WorkflowEdgeInstance[],
  catalogMap: Map<string, CatalogComponent>
): WorkflowEdgeInstance[] {
  const newComp = catalogMap.get(newNode.component_id);
  if (!newComp) return [];

  const createdEdges: WorkflowEdgeInstance[] = [];
  const occupiedTargetHandles = new Set(
    existingEdges.map((e) => `${e.target}::${e.targetHandle}`)
  );

  // 1. Connect matching upstream outputs -> newNode inputs (prefer most recently placed compatible upstream)
  for (const inPort of newComp.inputs) {
    const targetKey = `${newNode.node_id}::in:${inPort.name}`;
    if (occupiedTargetHandles.has(targetKey)) continue;

    for (let i = existingNodes.length - 1; i >= 0; i--) {
      const candidateNode = existingNodes[i];
      if (candidateNode.node_id === newNode.node_id) continue;
      const candidateComp = catalogMap.get(candidateNode.component_id);
      if (!candidateComp) continue;

      const matchingOut = candidateComp.outputs.find(
        (out) => out.schema_path === inPort.schema_path
      );
      if (matchingOut) {
        createdEdges.push({
          id: `edge-${candidateNode.node_id}-${matchingOut.name}-${newNode.node_id}-${inPort.name}`,
          source: candidateNode.node_id,
          sourceHandle: `out:${matchingOut.name}`,
          target: newNode.node_id,
          targetHandle: `in:${inPort.name}`,
        });
        occupiedTargetHandles.add(targetKey);
        break;
      }
    }
  }

  // 2. Connect newNode outputs -> any existing downstream nodes with still-unconnected matching inputs
  for (const outPort of newComp.outputs) {
    for (const downstreamNode of existingNodes) {
      if (downstreamNode.node_id === newNode.node_id) continue;
      const downstreamComp = catalogMap.get(downstreamNode.component_id);
      if (!downstreamComp) continue;

      for (const downIn of downstreamComp.inputs) {
        const downKey = `${downstreamNode.node_id}::in:${downIn.name}`;
        if (occupiedTargetHandles.has(downKey)) continue;
        if (downIn.schema_path === outPort.schema_path) {
          createdEdges.push({
            id: `edge-${newNode.node_id}-${outPort.name}-${downstreamNode.node_id}-${downIn.name}`,
            source: newNode.node_id,
            sourceHandle: `out:${outPort.name}`,
            target: downstreamNode.node_id,
            targetHandle: `in:${downIn.name}`,
          });
          occupiedTargetHandles.add(downKey);
        }
      }
    }
  }

  return createdEdges;
}
