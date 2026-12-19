import type { SchemaDefinition, SchemaField, WorkflowDefinition } from '../types/mixtape';

export type SchemaFieldDiffKind =
  | 'unchanged'
  | 'added'
  | 'renamed_steward'
  | 'modified_contract'
  | 'removed';

export interface SchemaFieldDiffItem {
  kind: SchemaFieldDiffKind;
  path: string;
  previousPath?: string;
  sourceField?: SchemaField;
  targetField?: SchemaField;
  contractChanges: string[];
  stewardNote?: string;
}

export interface DeterministicSchemaDiffReport {
  sourceRef: string;
  sourceVersion: string;
  targetRef: string;
  targetVersion: string;
  requiresStewardConfirmation: boolean;
  items: SchemaFieldDiffItem[];
}

/**
 * Computes a 100% deterministic diff between two versions of a SchemaDefinition.
 * Zero fuzzy string matching: relies strictly on exact `path` identity or explicit
 * steward-authored `renamed_from` declarations in the target Schema JSON.
 */
export function computeDeterministicSchemaDiff(
  source: SchemaDefinition,
  target: SchemaDefinition
): DeterministicSchemaDiffReport {
  const sourceByPath = new Map(source.fields.map((f) => [f.path, f]));
  const consumedSourcePaths = new Set<string>();
  const items: SchemaFieldDiffItem[] = [];

  for (const tf of target.fields) {
    if (tf.renamed_from && sourceByPath.has(tf.renamed_from)) {
      const sf = sourceByPath.get(tf.renamed_from)!;
      consumedSourcePaths.add(sf.path);
      const changes: string[] = [`Path renamed by steward: ${sf.path} -> ${tf.path}`];
      if (sf.data_type !== tf.data_type) {
        changes.push(`MIME: ${sf.data_type} -> ${tf.data_type}`);
      }
      if ((sf.units || '') !== (tf.units || '')) {
        changes.push(`Units: "${sf.units || 'unspecified'}" -> "${tf.units || 'unspecified'}"`);
      }
      items.push({
        kind: 'renamed_steward',
        path: tf.path,
        previousPath: sf.path,
        sourceField: sf,
        targetField: tf,
        contractChanges: changes,
        stewardNote: tf.steward_migration_note
      });
      continue;
    }

    if (sourceByPath.has(tf.path)) {
      const sf = sourceByPath.get(tf.path)!;
      consumedSourcePaths.add(sf.path);
      const changes: string[] = [];
      if (sf.data_type !== tf.data_type) {
        changes.push(`MIME: ${sf.data_type} -> ${tf.data_type}`);
      }
      if ((sf.units || '') !== (tf.units || '')) {
        changes.push(`Units/Indexing: "${sf.units || 'unspecified'}" -> "${tf.units || 'unspecified'}"`);
      }
      if (sf.required !== tf.required) {
        changes.push(`Required: ${sf.required} -> ${tf.required}`);
      }
      if (tf.steward_migration_note) {
        changes.push(tf.steward_migration_note);
      }

      items.push({
        kind: changes.length > 0 ? 'modified_contract' : 'unchanged',
        path: tf.path,
        sourceField: sf,
        targetField: tf,
        contractChanges: changes,
        stewardNote: tf.steward_migration_note
      });
      continue;
    }

    items.push({
      kind: 'added',
      path: tf.path,
      targetField: tf,
      contractChanges: [`Added in ${target.schema_version} (${tf.data_type})`],
      stewardNote: tf.steward_migration_note
    });
  }

  for (const sf of source.fields) {
    if (!consumedSourcePaths.has(sf.path)) {
      items.push({
        kind: 'removed',
        path: sf.path,
        sourceField: sf,
        contractChanges: [
          `Removed in ${target.schema_version} with no steward renamed_from mapping — manual port review required.`
        ]
      });
    }
  }

  const requiresStewardConfirmation = items.some(
    (it) =>
      it.kind === 'renamed_steward' ||
      it.kind === 'modified_contract' ||
      it.kind === 'removed'
  );

  return {
    sourceRef: source.schema_ref,
    sourceVersion: source.schema_version,
    targetRef: target.schema_ref,
    targetVersion: target.schema_version,
    requiresStewardConfirmation,
    items
  };
}

function bumpMinorVersion(ver: string): string {
  const parts = ver.split('.').map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '1.1.0';
  return `${parts[0]}.${parts[1] + 1}.0`;
}

/**
 * Creates a new forked WorkflowDefinition targeting `targetSchema` without mutating
 * the historical workflow in place. Migrates `schema_mappings` strictly along exact
 * matches or explicit steward `renamed_from` paths (never fuzzy guessing).
 */
export function forkWorkflowToSchemaVersion(
  workflow: WorkflowDefinition,
  sourceSchema: SchemaDefinition,
  targetSchema: SchemaDefinition
): WorkflowDefinition {
  const diff = computeDeterministicSchemaDiff(sourceSchema, targetSchema);
  const renameMap = new Map<string, string>();
  const validTargetPaths = new Set(targetSchema.fields.map((f) => f.path));

  for (const item of diff.items) {
    if (item.kind === 'renamed_steward' && item.previousPath) {
      renameMap.set(item.previousPath, item.path);
    }
  }

  const migratedMappings = workflow.schema_mappings
    .map((m) => {
      if (renameMap.has(m.schema_path)) {
        const nextPath = renameMap.get(m.schema_path)!;
        return {
          ...m,
          schema_path: nextPath,
          notes: `${m.notes ? `${m.notes} · ` : ''}Migrated via steward rule (${m.schema_path} -> ${nextPath})`
        };
      }
      if (validTargetPaths.has(m.schema_path)) {
        return { ...m };
      }
      return null;
    })
    .filter((m): m is NonNullable<typeof m> => m !== null);

  const stamp = targetSchema.schema_version.replace(/\./g, '-');
  const now = new Date().toISOString();

  return {
    ...JSON.parse(JSON.stringify(workflow)),
    id: `${workflow.id}-schema-${stamp}`,
    name: `${workflow.name} (${targetSchema.schema_ref}@${targetSchema.schema_version})`,
    version: bumpMinorVersion(workflow.version),
    lifecycle: 'Local Draft',
    schema_ref: targetSchema.schema_ref,
    schema_version: targetSchema.schema_version,
    schema_mappings: migratedMappings,
    updated_at: now
  };
}
