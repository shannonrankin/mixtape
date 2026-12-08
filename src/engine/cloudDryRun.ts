/**
 * Read-Only Data Schema Dry-Run Engine (Local Manifests + Ephemeral Sandbox GCP).
 *
 * SECURITY GUARANTEES:
 * 1. ZERO hardcoded credentials, GCP Project IDs, or OAuth Client Secrets.
 * 2. Ephemeral OAuth tokens live strictly in JS runtime memory (never localStorage or cookies)
 *    and are automatically purged on pagehide / unload or manual disconnect.
 * 3. Only strict read-only Google Cloud OAuth scopes are ever requested:
 *      - https://www.googleapis.com/auth/devstorage.read_only
 *      - https://www.googleapis.com/auth/bigquery.readonly
 * 4. safeReadOnlyGcpGet() enforces HTTP GET ONLY against allowlisted metadata endpoints;
 *    it is structurally incapable of executing BigQuery jobs or mutating/deleting objects.
 */

import { CatalogComponent, SchemaMappingEntry, WorkflowDefinition } from '../types/mixtape';

export const ALLOWED_READONLY_GCP_SCOPES = [
  'https://www.googleapis.com/auth/devstorage.read_only',
  'https://www.googleapis.com/auth/bigquery.readonly',
] as const;

export interface LocalSampleManifest {
  id: string;
  name: string;
  description: string;
  availablePaths: string[];
  availableFiles: { uri: string; mimeType: string; sizeBytes: number }[];
  availableColumns: string[];
}

export interface DryRunCheckItem {
  nodeName: string;
  portName: string;
  schemaPath: string;
  mappedTarget: string;
  required: boolean;
  found: boolean;
  evidence: string;
}

export interface DryRunReport {
  mode: 'local-manifest' | 'gcp-gcs-readonly' | 'gcp-bq-readonly';
  executedAt: string;
  targetSummary: string;
  readOnlyVerified: true;
  allRequiredPresent: boolean;
  checks: DryRunCheckItem[];
}

// Ephemeral in-memory token store (NEVER persisted to localStorage)
let ephemeralAccessToken: string | null = null;
let ephemeralTokenExpiryMs = 0;

if (typeof window !== 'undefined') {
  const purge = () => {
    ephemeralAccessToken = null;
    ephemeralTokenExpiryMs = 0;
    try {
      window.sessionStorage.removeItem('mixtape_ephemeral_oauth_state');
    } catch {
      // Ignore storage access errors in sandboxed iframes
    }
  };
  window.addEventListener('pagehide', purge);
  window.addEventListener('beforeunload', purge);
}

export function setEphemeralGcpToken(token: string, expiresInSeconds = 3600): void {
  ephemeralAccessToken = token.trim();
  ephemeralTokenExpiryMs = Date.now() + expiresInSeconds * 1000;
}

export function clearEphemeralGcpToken(): void {
  ephemeralAccessToken = null;
  ephemeralTokenExpiryMs = 0;
}

export function hasActiveEphemeralGcpToken(): boolean {
  return Boolean(ephemeralAccessToken && Date.now() < ephemeralTokenExpiryMs);
}

export function buildEphemeralGcpOAuthUrl(clientId: string, redirectUri: string): string {
  const cleanClientId = clientId.trim();
  if (!cleanClientId) {
    throw new Error('An OAuth 2.0 Web Client ID is required to start ephemeral login.');
  }
  const stateNonce = crypto.randomUUID();
  try {
    window.sessionStorage.setItem('mixtape_ephemeral_oauth_state', stateNonce);
  } catch {
    // Non-fatal
  }
  const params = new URLSearchParams({
    client_id: cleanClientId,
    redirect_uri: redirectUri,
    response_type: 'token',
    scope: ALLOWED_READONLY_GCP_SCOPES.join(' '),
    include_granted_scopes: 'false',
    prompt: 'login consent',
    state: stateNonce,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/**
 * Architectural read-only HTTP guard. Rejects any non-GET call or non-metadata host/endpoint.
 */
export async function safeReadOnlyGcpGet(urlString: string): Promise<unknown> {
  if (!hasActiveEphemeralGcpToken() || !ephemeralAccessToken) {
    throw new Error('No active ephemeral GCP OAuth session. Authenticate with read-only scopes first.');
  }

  const parsed = new URL(urlString);
  const allowedHosts = new Set(['storage.googleapis.com', 'bigquery.googleapis.com']);
  if (parsed.protocol !== 'https:' || !allowedHosts.has(parsed.hostname)) {
    throw new Error(`Blocked host "${parsed.hostname}": only HTTPS read-only Google Cloud metadata APIs are allowed.`);
  }

  // Explicitly forbid BigQuery job execution / query endpoints even over GET
  if (parsed.pathname.includes('/jobs') || parsed.pathname.includes('/upload/')) {
    throw new Error('Blocked endpoint: MixTape strictly forbids compute job execution or uploads.');
  }

  const response = await fetch(parsed.toString(), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${ephemeralAccessToken}`,
      Accept: 'application/json',
    },
    credentials: 'omit',
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`GCP read-only metadata check returned HTTP ${response.status}`);
  }
  return response.json();
}

export const BUILTIN_SAMPLE_MANIFESTS: LocalSampleManifest[] = [
  {
    id: 'sample-complete-harp-xflac',
    name: 'Sample 1: Complete HARP Deployment + Makara + Cloud Annotation Manifest',
    description:
      'Full reference dataset containing .x.flac subfiles, hydrophone transfer function JSON, Makara deployment/recording rows, and unpacked core.audio_segments.',
    availablePaths: [
      'instrument.platform.config_spec',
      'instrument.hydrophone.sensitivity_curve',
      'deployment.mission.field_log',
      'deployment.audio.raw_hrp',
      'deployment.audio.raw_wav',
      'deployment.audio.xflac_container',
      'makara.deployments.record',
      'makara.recordings.recording_uri',
      'makara.tracks.track_positions',
      'core.acoustic_files.inventory',
      'core.audio_segments.stream',
      'core.recording_channels.timeline',
      'core.effort.sampled_bins',
      'core.annotations.candidates',
      'core.annotations.verified',
    ],
    availableFiles: [
      { uri: 'calibrations/HARP_TF_894.json', mimeType: 'application/json', sizeBytes: 18420 },
      { uri: 'deployments/SOCAL_H_72_001.x.flac', mimeType: 'audio/x-flac', sizeBytes: 982451200 },
      { uri: 'deployments/SOCAL_H_72_field_log.json', mimeType: 'application/json', sizeBytes: 6410 },
    ],
    availableColumns: [
      'makara.recordings.recording_uri',
      'core.acoustic_files.obj_gsuri',
      'core.audio_segments.tstzrange',
      'core.recording_channels.id',
      'core.annotations.recording_channel_id',
      'core.annotations.organization_code',
    ],
  },
  {
    id: 'sample-incomplete-deck-offload',
    name: 'Sample 2: Partial Deck Offload (Missing Hydrophone Calibration Curve)',
    description:
      'Simulates an uncalibrated raw audio offload so you can verify how Dry-Run flags missing required calibration inputs before analysis.',
    availablePaths: [
      'instrument.platform.config_spec',
      'deployment.mission.field_log',
      'deployment.audio.raw_wav',
      'makara.deployments.record',
    ],
    availableFiles: [
      { uri: 'offload/Glider_SG639_001.wav', mimeType: 'audio/wav', sizeBytes: 412000000 },
    ],
    availableColumns: ['makara.deployments.code'],
  },
];

function collectExternalWorkflowInputs(
  workflow: WorkflowDefinition,
  catalogMap: Map<string, CatalogComponent>,
  mappings: SchemaMappingEntry[]
) {
  const wiredTargetHandles = new Set(
    workflow.edges.map((e) => `${e.target}::${e.targetHandle}`)
  );
  const mapByPath = new Map(mappings.map((m) => [m.schema_path, m.dataset_variable]));

  const items: {
    nodeName: string;
    portName: string;
    schemaPath: string;
    mappedTarget: string;
    required: boolean;
  }[] = [];

  for (const node of workflow.nodes) {
    const comp = catalogMap.get(node.component_id);
    if (!comp) continue;
    for (const input of comp.inputs) {
      // Check root/unwired inputs OR explicitly schema-mapped inputs
      const isWired = wiredTargetHandles.has(`${node.node_id}::in:${input.name}`);
      const mappedVar = mapByPath.get(input.schema_path);
      if (!isWired || mappedVar) {
        items.push({
          nodeName: comp.short_name,
          portName: input.name,
          schemaPath: input.schema_path,
          mappedTarget: mappedVar || input.schema_path,
          required: input.required,
        });
      }
    }
  }
  return items;
}

export function runLocalManifestDryRun(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  manifest: LocalSampleManifest
): DryRunReport {
  const catalogMap = new Map(catalog.map((c) => [c.id, c]));
  const inputsToVerify = collectExternalWorkflowInputs(
    workflow,
    catalogMap,
    workflow.schema_mappings
  );

  const pathSet = new Set(manifest.availablePaths);
  const colSet = new Set(manifest.availableColumns);

  const checks: DryRunCheckItem[] = inputsToVerify.map((item) => {
    const matchedPath = pathSet.has(item.schemaPath);
    const matchedCol = colSet.has(item.mappedTarget);
    const matchedFile = manifest.availableFiles.some((f) =>
      item.mappedTarget.includes(f.uri.split('/').pop() ?? '__none__')
    );
    const found = matchedPath || matchedCol || matchedFile;
    return {
      ...item,
      found,
      evidence: found
        ? matchedFile
          ? `Matched file entry in manifest (${manifest.availableFiles.length} objects indexed)`
          : `Verified "${item.schemaPath}" in local manifest`
        : `Missing required "${item.schemaPath}" (mapped to "${item.mappedTarget}") in manifest`,
    };
  });

  const allRequiredPresent = checks.filter((c) => c.required).every((c) => c.found);

  return {
    mode: 'local-manifest',
    executedAt: new Date().toISOString(),
    targetSummary: manifest.name,
    readOnlyVerified: true,
    allRequiredPresent,
    checks,
  };
}

export async function runGcsBucketReadOnlyDryRun(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  bucketName: string,
  prefix: string
): Promise<DryRunReport> {
  const cleanBucket = bucketName.replace(/^gs:\/\//, '').split('/')[0].trim();
  if (!cleanBucket) {
    throw new Error('Provide a valid GCS bucket name.');
  }
  const params = new URLSearchParams({
    maxResults: '200',
    fields: 'items(name,size,contentType,crc32c,generation),prefixes',
  });
  if (prefix.trim()) params.set('prefix', prefix.trim());

  const apiUrl = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(cleanBucket)}/o?${params.toString()}`;
  const data = (await safeReadOnlyGcpGet(apiUrl)) as {
    items?: { name: string; contentType?: string; size?: string }[];
  };

  const objects = data.items ?? [];
  const catalogMap = new Map(catalog.map((c) => [c.id, c]));
  const inputsToVerify = collectExternalWorkflowInputs(
    workflow,
    catalogMap,
    workflow.schema_mappings
  );

  const checks: DryRunCheckItem[] = inputsToVerify.map((item) => {
    const token = item.mappedTarget.replace(/^gs:\/\/[^/]+\//, '').replace(/\*/g, '');
    const match = objects.find(
      (obj) =>
        (token && obj.name.includes(token)) ||
        (item.schemaPath.includes('audio') && /\.(wav|flac)$/i.test(obj.name)) ||
        (item.schemaPath.includes('sensitivity') && /\.json$/i.test(obj.name))
    );
    return {
      ...item,
      found: Boolean(match),
      evidence: match
        ? `Found GCS object: gs://${cleanBucket}/${match.name}`
        : `No matching object observed in first ${objects.length} listed objects under gs://${cleanBucket}/${prefix}`,
    };
  });

  return {
    mode: 'gcp-gcs-readonly',
    executedAt: new Date().toISOString(),
    targetSummary: `gs://${cleanBucket}/${prefix} (${objects.length} objects inspected, GET read-only)`,
    readOnlyVerified: true,
    allRequiredPresent: checks.filter((c) => c.required).every((c) => c.found),
    checks,
  };
}

export async function runBigQuerySchemaReadOnlyDryRun(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  gcpProjectInput: string,
  datasetId: string,
  tableId: string
): Promise<DryRunReport> {
  const p = gcpProjectInput.trim();
  const d = datasetId.trim();
  const t = tableId.trim();
  if (!p || !d || !t) {
    throw new Error('Provide Project, Dataset, and Table identifiers for BigQuery metadata inspection.');
  }

  // Strictly metadata GET endpoint (tables.get — zero query job execution!)
  const apiUrl = `https://bigquery.googleapis.com/bigquery/v2/projects/${encodeURIComponent(p)}/datasets/${encodeURIComponent(d)}/tables/${encodeURIComponent(t)}?fields=tableReference,schema,numRows`;
  const data = (await safeReadOnlyGcpGet(apiUrl)) as {
    schema?: { fields?: { name: string; type: string }[] };
  };

  const columns = new Set((data.schema?.fields ?? []).map((f) => f.name.toLowerCase()));
  const catalogMap = new Map(catalog.map((c) => [c.id, c]));
  const inputsToVerify = collectExternalWorkflowInputs(
    workflow,
    catalogMap,
    workflow.schema_mappings
  );

  const checks: DryRunCheckItem[] = inputsToVerify.map((item) => {
    const leafCol = item.mappedTarget.split('.').pop()?.toLowerCase() ?? '';
    const found = columns.has(leafCol);
    return {
      ...item,
      found,
      evidence: found
        ? `Column "${leafCol}" verified in ${d}.${t} metadata schema`
        : `Column "${leafCol}" not found in ${d}.${t} schema`,
    };
  });

  return {
    mode: 'gcp-bq-readonly',
    executedAt: new Date().toISOString(),
    targetSummary: `${d}.${t} (${columns.size} columns inspected via tables.get read-only)`,
    readOnlyVerified: true,
    allRequiredPresent: checks.filter((c) => c.required).every((c) => c.found),
    checks,
  };
}
