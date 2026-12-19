import type {
  CatalogComponent,
  SampleManifest,
  SchemaDefinition,
  WorkflowDefinition
} from '../types/mixtape';
import { areMimeTypesCompatible } from './compatibility';

/**
 * Ephemeral runtime-only cloud token memory (never persisted to localStorage or cookies).
 */
let ephemeralCloudAccessToken: string | null = null;

if (typeof window !== 'undefined') {
  // Immediately scrub any OAuth fragment from URL bar if present
  if (window.location.hash.includes('access_token=')) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  const purge = () => {
    ephemeralCloudAccessToken = null;
  };
  window.addEventListener('pagehide', purge);
  window.addEventListener('beforeunload', purge);
}

export function setEphemeralCloudToken(token: string | null): void {
  ephemeralCloudAccessToken = token;
}

const ALLOWED_GCP_METADATA_HOSTS = new Set(['storage.googleapis.com', 'bigquery.googleapis.com']);

/**
 * Universal Engine Guardrail: Enforces HTTPS, allowlisted Google Cloud metadata hosts,
 * HTTP GET-only semantics, and structurally blocks `/jobs` and `/upload/` endpoints.
 */
export async function safeReadOnlyGcpGet(endpointUrl: string): Promise<unknown> {
  const parsed = new URL(endpointUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Cloud dry-run guard requires HTTPS.');
  }
  if (!ALLOWED_GCP_METADATA_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Host "${parsed.hostname}" is not an allowlisted read-only metadata host.`);
  }
  const lowerPath = parsed.pathname.toLowerCase();
  if (lowerPath.includes('/jobs') || lowerPath.includes('/upload/')) {
    throw new Error('Blocked mutation/compute endpoint (/jobs or /upload/) in read-only dry-run guard.');
  }
  if (!ephemeralCloudAccessToken) {
    throw new Error('No ephemeral read-only OAuth token in runtime memory.');
  }

  const resp = await fetch(parsed.toString(), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${ephemeralCloudAccessToken}`,
      Accept: 'application/json'
    }
  });
  if (!resp.ok) {
    throw new Error(`Read-only metadata check returned HTTP ${resp.status}.`);
  }
  return resp.json();
}

export interface DryRunInputCheck {
  nodeId: string;
  stepTitle: string;
  portName: string;
  schemaPath: string;
  required: boolean;
  satisfied: boolean;
  matchedBy: string | null;
  diagnostic: string;
}

export interface DryRunReport {
  manifestId: string;
  manifestName: string;
  evaluatedAt: string;
  allRequiredSatisfied: boolean;
  archiveBatchWarnings: string[];
  checks: DryRunInputCheck[];
}

/**
 * Evaluates external (unwired) workflow inputs against a SampleManifest or user-uploaded manifest.
 * Uses strictly `expected_file_extensions` and `compatible_types` from the active Schema JSON
 * — zero hardcoded domain file extensions in engine code.
 */
export function runLocalManifestDryRun(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  activeSchema: SchemaDefinition | undefined,
  manifest: SampleManifest
): DryRunReport {
  const catMap = new Map(catalog.map((c) => [c.id, c]));
  const wiredTargetHandles = new Set(workflow.edges.map((e) => `${e.target}::${e.targetHandle}`));
  const checks: DryRunInputCheck[] = [];
  const archiveBatchWarnings: string[] = [];

  if (manifest.storageTier === 'ARCHIVE' || manifest.storageTier === 'COLDLINE') {
    archiveBatchWarnings.push(
      `Cloud Archive Guard: Selected manifest resides in ${manifest.storageTier} storage. Batch reads may trigger Autoclass promotion or retrieval fees — restrict exploratory checks to <= 6–12 Standard-tier segments.`
    );
  }
  if ((manifest.batchObjectCount ?? 0) > 12) {
    archiveBatchWarnings.push(
      `Batch Size Warning: Manifest references ${manifest.batchObjectCount} container objects (> 12 object exploratory cap).`
    );
  }

  for (const node of workflow.nodes) {
    const comp = catMap.get(node.component_id);
    if (!comp) continue;
    const stepTitle = node.label_override || comp.short_name;

    for (const inPort of comp.inputs) {
      if (wiredTargetHandles.has(`${node.node_id}::in:${inPort.name}`)) {
        continue; // Fed by an upstream step inside the workflow
      }

      const schemaField = activeSchema?.fields.find((f) => f.path === inPort.schema_path);
      const expectedExts = (schemaField?.expected_file_extensions ?? []).map((ext) => ext.toLowerCase());
      const directBinding = node.port_bindings?.[inPort.name]?.trim();
      const globalMapping = workflow.schema_mappings.find(
        (m) => m.schema_path === inPort.schema_path && m.dataset_variable.trim()
      );

      let satisfied = false;
      let matchedBy: string | null = null;

      if (manifest.availablePaths.includes(inPort.schema_path)) {
        satisfied = true;
        matchedBy = `Manifest path "${inPort.schema_path}"`;
      }

      if (!satisfied) {
        const matchedFile = manifest.availableFiles.find((f) => {
          const lowerUri = f.uri.toLowerCase();
          const extMatch = expectedExts.some((ext) => lowerUri.endsWith(ext));
          const mimeMatch = areMimeTypesCompatible(
            f.mimeType,
            inPort.data_type,
            schemaField?.compatible_types,
            schemaField?.compatible_types
          );
          return extMatch || mimeMatch;
        });
        if (matchedFile) {
          satisfied = true;
          matchedBy = `File "${matchedFile.uri}" (${matchedFile.mimeType})`;
        }
      }

      if (!satisfied && (directBinding || globalMapping)) {
        // Still warn if manifest itself lacks the file, while acknowledging the user's binding
        matchedBy = directBinding ? `Bound URI "${directBinding}" (not in test manifest)` : null;
      }

      checks.push({
        nodeId: node.node_id,
        stepTitle,
        portName: inPort.name,
        schemaPath: inPort.schema_path,
        required: inPort.required,
        satisfied,
        matchedBy,
        diagnostic: satisfied
          ? `Ready via ${matchedBy}`
          : inPort.required
            ? `Missing required "${inPort.schema_path}" (${inPort.data_type}) in manifest.`
            : `Optional input "${inPort.name}" not present in manifest (step will use uncalibrated/default fallback).`
      });
    }
  }

  const allRequiredSatisfied = checks.every((c) => !c.required || c.satisfied);

  return {
    manifestId: manifest.id,
    manifestName: manifest.name,
    evaluatedAt: new Date().toISOString(),
    allRequiredSatisfied,
    archiveBatchWarnings,
    checks
  };
}
