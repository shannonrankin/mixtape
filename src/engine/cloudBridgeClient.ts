import type { CloudBridgeHealthStatus, UserSpecifications } from '../types/mixtape';

function normalizeLoopbackBridgeUrl(rawUrl: string): string | null {
  const trimmed = (rawUrl || 'http://127.0.0.1:8765').trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    // Security Guardrail: Local bridge requests may ONLY target loopback (127.0.0.1 / localhost)
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (host === '127.0.0.1' || host === 'localhost')
    ) {
      return parsed.toString().replace(/\/+$/, '');
    }
    return null;
  } catch {
    return null;
  }
}

const BRIDGE_HEADERS = {
  'Content-Type': 'application/json',
  'X-MixTape-Local-Bridge': '1'
};

export async function checkLocalCloudBridgeHealth(
  bridgeUrl: string
): Promise<{
  status: CloudBridgeHealthStatus;
  diskUserSpecs?: Partial<UserSpecifications> | null;
}> {
  const base = normalizeLoopbackBridgeUrl(bridgeUrl);
  const fallback: CloudBridgeHealthStatus = {
    checkedAt: new Date().toISOString(),
    bridgeOnline: false,
    gcloudSignedIn: false,
    gcloudAccount: null,
    gcpProject: null,
    gcloudMessage: 'Local bridge offline — run Start_MixTape_Bridge.bat for gcloud & VPN DB access.',
    dbConnected: false,
    dbHost: null,
    dbName: null,
    dbUser: null,
    dbCounts: null,
    dbError: null,
    hasSecretEnvPassword: false
  };

  if (!base) {
    return {
      status: {
        ...fallback,
        gcloudMessage: 'Blocked non-loopback bridge URL (must be 127.0.0.1 or localhost).'
      }
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const resp = await fetch(`${base}/api/health`, {
      method: 'GET',
      headers: BRIDGE_HEADERS,
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!resp.ok) {
      return { status: fallback };
    }
    const data = (await resp.json()) as {
      gcloud?: {
        signedIn?: boolean;
        account?: string | null;
        project?: string | null;
        message?: string | null;
      };
      database?: {
        connected?: boolean;
        host?: string | null;
        database?: string | null;
        user?: string | null;
        counts?: Record<string, number> | null;
        error?: string | null;
        hasSecretPassword?: boolean;
      };
      userSpecs?: Partial<UserSpecifications> | null;
    };

    return {
      status: {
        checkedAt: new Date().toISOString(),
        bridgeOnline: true,
        gcloudSignedIn: Boolean(data.gcloud?.signedIn),
        gcloudAccount: data.gcloud?.account ?? null,
        gcpProject: data.gcloud?.project ?? null,
        gcloudMessage: data.gcloud?.message ?? null,
        dbConnected: Boolean(data.database?.connected),
        dbHost: data.database?.host ?? null,
        dbName: data.database?.database ?? null,
        dbUser: data.database?.user ?? null,
        dbCounts: data.database?.counts ?? null,
        dbError: data.database?.error ?? null,
        hasSecretEnvPassword: Boolean(data.database?.hasSecretPassword)
      },
      diskUserSpecs: data.userSpecs ?? null
    };
  } catch {
    clearTimeout(timer);
    return { status: fallback };
  }
}

export async function syncUserSpecsToLocalBridge(
  bridgeUrl: string,
  userSpecs: UserSpecifications,
  optionalDbPassword?: string
): Promise<{ ok: boolean; savedPath?: string; error?: string }> {
  const base = normalizeLoopbackBridgeUrl(bridgeUrl);
  if (!base) {
    return { ok: false, error: 'Bridge URL must be loopback (127.0.0.1 or localhost).' };
  }
  try {
    const resp = await fetch(`${base}/api/user-specs`, {
      method: 'POST',
      headers: BRIDGE_HEADERS,
      body: JSON.stringify({
        userSpecs,
        ...(optionalDbPassword && optionalDbPassword.trim()
          ? { dbPasswordForSecretsEnv: optionalDbPassword.trim() }
          : {})
      })
    });
    if (!resp.ok) {
      return { ok: false, error: `Bridge returned HTTP ${resp.status}` };
    }
    const data = (await resp.json()) as { ok?: boolean; savedPath?: string; error?: string };
    return { ok: Boolean(data.ok), savedPath: data.savedPath, error: data.error };
  } catch {
    return { ok: false, error: 'Local bridge is not running.' };
  }
}

export async function triggerPersonalGcloudLoginViaBridge(
  bridgeUrl: string,
  includeAdc = true
): Promise<{ ok: boolean; message: string }> {
  const base = normalizeLoopbackBridgeUrl(bridgeUrl);
  if (!base) {
    return { ok: false, message: 'Bridge URL must be 127.0.0.1 or localhost.' };
  }
  try {
    const resp = await fetch(`${base}/api/auth/gcloud-login`, {
      method: 'POST',
      headers: BRIDGE_HEADERS,
      body: JSON.stringify({ includeAdc })
    });
    const data = (await resp.json()) as { ok?: boolean; message?: string };
    return {
      ok: Boolean(data.ok),
      message: data.message || 'Launched Google Sign-In in your browser.'
    };
  } catch {
    return {
      ok: false,
      message: 'Start Start_MixTape_Bridge.bat first, or run `gcloud auth login` in PowerShell.'
    };
  }
}

export async function runReadOnlyBridgeSqlPreview(
  bridgeUrl: string,
  sql: string,
  maxRows = 100
): Promise<{
  ok: boolean;
  columns?: string[];
  rows?: Record<string, string>[];
  rowCount?: number;
  truncated?: boolean;
  error?: string;
}> {
  const base = normalizeLoopbackBridgeUrl(bridgeUrl);
  if (!base) {
    return { ok: false, error: 'Bridge URL must be 127.0.0.1 or localhost.' };
  }
  try {
    const resp = await fetch(`${base}/api/db/query-preview`, {
      method: 'POST',
      headers: BRIDGE_HEADERS,
      body: JSON.stringify({ sql, maxRows: Math.min(250, Math.max(5, maxRows)) })
    });
    return (await resp.json()) as {
      ok: boolean;
      columns?: string[];
      rows?: Record<string, string>[];
      rowCount?: number;
      truncated?: boolean;
      error?: string;
    };
  } catch {
    return { ok: false, error: 'Local bridge is offline or NOAA VPN is disconnected.' };
  }
}

export async function listGcsPrefixViaBridge(
  bridgeUrl: string,
  gsUri: string,
  maxObjects = 6
): Promise<{
  ok: boolean;
  objects?: { uri: string; sizeBytes: number; storageClass: string }[];
  error?: string;
}> {
  const base = normalizeLoopbackBridgeUrl(bridgeUrl);
  if (!base) {
    return { ok: false, error: 'Bridge URL must be 127.0.0.1 or localhost.' };
  }
  try {
    const resp = await fetch(`${base}/api/gcs/list-prefix`, {
      method: 'POST',
      headers: BRIDGE_HEADERS,
      body: JSON.stringify({ gsUri, maxObjects: Math.min(12, Math.max(1, maxObjects)) })
    });
    return (await resp.json()) as {
      ok: boolean;
      objects?: { uri: string; sizeBytes: number; storageClass: string }[];
      error?: string;
    };
  } catch {
    return { ok: false, error: 'Local bridge is offline.' };
  }
}
