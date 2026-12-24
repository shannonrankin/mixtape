#!/usr/bin/env node
/**
 * MixTape v2 — Pre-Build Zero-Secret, Engine Purity & Schema Governance Gate
 *
 * Enforces:
 * 1. Zero hardcoded API keys, OAuth secrets, PEM keys, DB password URIs, or private Cloud Run / IP endpoints.
 * 2. Engine Purity ("Record Player vs. Albums"): Zero hardcoded acoustic MIME shortcuts, domain brand names,
 *    or internal URLs inside /src.
 * 3. Required `schema_ref` + `schema_version` on all declarative JSON models
 *    (schemas, catalog components, workflows, sample-manifests, extensions).
 * 4. Strict `extensions/extensions.json` validation: trust_tier, max_sharing_code, adapter_kind,
 *    and `allowlistDomains` compliance for any `linked_service` extension.
 * 5. Read-only HTTP GET guard verification in `/src/engine/cloudDryRun.ts`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const SECRET_PATTERNS = [
  { name: 'Google API Key', regex: /AIza[0-9A-Za-z\-_]{35}/ },
  { name: 'GitHub PAT', regex: /gh[pousr]_[A-Za-z0-9_]{36,255}/ },
  { name: 'OpenAI / Generic sk- Key', regex: /\bsk-[A-Za-z0-9]{20,}\b/ },
  { name: 'AWS Access Key ID', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Google OAuth Access Token', regex: /\bya29\.[0-9A-Za-z\-_]{20,}/ },
  { name: 'JWT Bearer Token Literal', regex: /\beyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/ },
  { name: 'Private Key PEM Header', regex: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/ },
  { name: 'Database Password URI', regex: /postgres(?:ql)?:\/\/[^/\s:@]+:[^/\s@]+@/i },
  { name: 'OAuth Client Secret Assignment', regex: /client_secret\s*[:=]\s*["'][A-Za-z0-9\-_]{12,}["']/i },
  { name: 'Internal Cloud Run URL', regex: /https?:\/\/[a-z0-9-]+-\d+\.[a-z0-9-]+\.run\.app/i },
  { name: 'Private RFC1918 IPv4 Literal', regex: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})\b/ }
];

// Domain strings / MIME shortcuts that belong strictly in JSON packs, NEVER in /src
const SRC_DOMAIN_LEAK_PATTERNS = [
  { name: 'Hardcoded acoustic MIME x-flac in /src', regex: /audio\/x-flac/i },
  { name: 'Hardcoded acoustic extension .x.wav in /src', regex: /\.x\.wav\b/i },
  { name: 'Hardcoded PAMGuard .psfx in /src', regex: /\.psfx\b/i },
  { name: 'Hardcoded PAMGuard brand string in /src', regex: /\bpamguard\b/i },
  { name: 'Hardcoded BANTER brand string in /src', regex: /\bbanter\b/i },
  { name: 'Hardcoded ADRIFT project string in /src', regex: /\bADRIFT\b/ },
  { name: 'Hardcoded NOAA bucket in /src', regex: /gs:\/\/[a-z0-9-]*nmfs/i },
  { name: 'Hardcoded HARP deployment string in /src', regex: /\bHARP_TF_/ }
];

const VALID_TRUST_TIERS = new Set(['vetted-org', 'community-static', 'local-user-code', 'external-manual']);
const VALID_ADAPTER_KINDS = new Set(['handoff_kit', 'wasm_sandbox', 'linked_service']);
const VALID_SHARING_CODES = new Set([
  'PUBLIC',
  'PUBLIC_DATA_ONLY',
  'PACM_SUMMARY_ONLY',
  'ORG_INTERNAL',
  'NOAA_INTERNAL'
]);

const SKIP_DIRS = new Set(['node_modules', '.tools', 'dist', '.git', '.user-config', '.secrets', 'user-workspace']);

let failures = [];
let scannedFiles = 0;

function walk(dir, fileList = []) {
  if (!fs.existsSync(dir)) return fileList;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, fileList);
    } else {
      fileList.push(full);
    }
  }
  return fileList;
}

function rel(filePath) {
  return path.relative(ROOT, filePath).replace(/\\/g, '/');
}

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    failures.push(`[INVALID JSON] ${rel(filePath)}: ${err.message}`);
    return null;
  }
}

function assertSchemaFields(obj, label) {
  if (!obj || typeof obj !== 'object') {
    failures.push(`[SCHEMA_REF] ${label}: expected object`);
    return;
  }
  if (typeof obj.schema_ref !== 'string' || obj.schema_ref.trim().length === 0) {
    failures.push(`[SCHEMA_REF] ${label}: missing non-empty "schema_ref"`);
  }
  if (typeof obj.schema_version !== 'string' || !/^\d+\.\d+\.\d+$/.test(obj.schema_version)) {
    failures.push(`[SCHEMA_VERSION] ${label}: missing semantic "schema_version" (e.g. "1.0.0")`);
  }
}

// 1 & 2. Scan all repository text files for secrets, and /src for domain leaks
const allFiles = walk(ROOT);
for (const file of allFiles) {
  const relative = rel(file);
  if (
    relative === 'scripts/security-audit.mjs' ||
    relative === 'scripts/verify-offline.ps1' ||
    relative === 'src/review-engine/index.ts' ||
    relative === 'package-lock.json'
  ) {
    continue;
  }
  const ext = path.extname(file).toLowerCase();
  if (
    ![
      '.ts',
      '.tsx',
      '.js',
      '.mjs',
      '.json',
      '.md',
      '.yml',
      '.yaml',
      '.html',
      '.css',
      '.py',
      '.bat',
      '.ps1'
    ].includes(ext)
  ) {
    continue;
  }

  scannedFiles += 1;
  const content = fs.readFileSync(file, 'utf8');

  for (const rule of SECRET_PATTERNS) {
    if (rule.regex.test(content)) {
      failures.push(`[SECRET/ENDPOINT VIOLATION] ${relative}: matched "${rule.name}"`);
    }
  }

  if (relative.startsWith('src/')) {
    for (const leak of SRC_DOMAIN_LEAK_PATTERNS) {
      if (leak.regex.test(content)) {
        failures.push(`[ENGINE PURITY LEAK] ${relative}: matched "${leak.name}" — move to profile/schema JSON`);
      }
    }
  }
}

// 3. Validate root mixtape.config.json
const rootConfigPath = path.join(ROOT, 'mixtape.config.json');
const rootConfig = fs.existsSync(rootConfigPath) ? readJson(rootConfigPath) : null;
if (!rootConfig) {
  failures.push('[CONFIG] Missing root mixtape.config.json');
} else {
  if (rootConfig.templateSandboxMode !== true) {
    failures.push('[SANDBOX] Root mixtape.config.json must default to "templateSandboxMode": true');
  }
  if (!Array.isArray(rootConfig.allowlistDomains)) {
    failures.push('[POLICY] Root mixtape.config.json must declare "allowlistDomains" array');
  }
}

function validateAgainstMetaSchema(instance, metaSchema, label) {
  if (!metaSchema || !instance || typeof instance !== 'object') return;
  for (const reqKey of metaSchema.required || []) {
    if (instance[reqKey] === undefined || instance[reqKey] === null) {
      failures.push(`[META-SCHEMA] ${label}: missing required property "${reqKey}"`);
    }
  }
  const props = metaSchema.properties || {};
  for (const [k, spec] of Object.entries(props)) {
    const val = instance[k];
    if (val === undefined || val === null) continue;
    if (Array.isArray(spec.enum) && !spec.enum.includes(val)) {
      failures.push(`[META-SCHEMA] ${label}.${k}: "${val}" not in allowed enum [${spec.enum.join(', ')}]`);
    }
    if (typeof spec.pattern === 'string' && typeof val === 'string') {
      const rx = new RegExp(spec.pattern);
      if (!rx.test(val)) {
        failures.push(`[META-SCHEMA] ${label}.${k}: "${val}" does not match pattern ${spec.pattern}`);
      }
    }
  }
}

const metaComponentSchema = readJson(path.join(ROOT, 'schemas', 'meta', 'component.schema.json'));
const metaWorkflowSchema = readJson(path.join(ROOT, 'schemas', 'meta', 'workflow.schema.json'));
const metaExtensionSchema = readJson(path.join(ROOT, 'schemas', 'meta', 'extension.schema.json'));
const metaDatasetSchema = readJson(path.join(ROOT, 'schemas', 'meta', 'schema-definition.schema.json'));

// 4. Validate all declarative JSON models for schema_ref + schema_version + meta-schema compliance
const modelJsonFiles = allFiles.filter((f) => {
  const r = rel(f);
  if (!r.endsWith('.json')) return false;
  if (r.startsWith('schemas/meta/')) return false;
  return (
    (r.startsWith('schemas/') && !r.startsWith('schemas/meta/')) ||
    r.includes('/catalog/') ||
    r.startsWith('catalog/') ||
    r.includes('/workflows/') ||
    r.startsWith('workflows/') ||
    r.includes('/explore/') ||
    r.endsWith('sample-manifests.json')
  );
});

for (const jf of modelJsonFiles) {
  const data = readJson(jf);
  if (!data) continue;
  const r = rel(jf);
  if (Array.isArray(data)) {
    data.forEach((item, idx) => assertSchemaFields(item, `${r}[${idx}]`));
  } else {
    assertSchemaFields(data, r);
    if (r.includes('/catalog/') || r.startsWith('catalog/')) {
      validateAgainstMetaSchema(data, metaComponentSchema, r);
    } else if (r.includes('/workflows/') || r.startsWith('workflows/')) {
      validateAgainstMetaSchema(data, metaWorkflowSchema, r);
    } else if (r.startsWith('schemas/')) {
      validateAgainstMetaSchema(data, metaDatasetSchema, r);
    }
  }
}

// 5. Validate extensions/extensions.json against allowlistDomains and trust policies
const extPath = path.join(ROOT, 'extensions', 'extensions.json');
if (!fs.existsSync(extPath)) {
  failures.push('[EXTENSIONS] Missing extensions/extensions.json');
} else {
  const extRegistry = readJson(extPath);
  if (extRegistry) {
    assertSchemaFields(extRegistry, 'extensions/extensions.json');
    const allowlist = new Set((rootConfig?.allowlistDomains || []).map((d) => String(d).toLowerCase()));
    if (!Array.isArray(extRegistry.extensions)) {
      failures.push('[EXTENSIONS] extensions/extensions.json must contain an "extensions" array');
    } else {
      for (const ext of extRegistry.extensions) {
        const label = `extensions/extensions.json#${ext.id || 'unknown'}`;
        assertSchemaFields(ext, label);
        validateAgainstMetaSchema(ext, metaExtensionSchema, label);
        if (!VALID_ADAPTER_KINDS.has(ext.adapter_kind)) {
          failures.push(`[EXTENSIONS] ${label}: invalid adapter_kind "${ext.adapter_kind}"`);
        }
        if (!VALID_TRUST_TIERS.has(ext.trust_tier)) {
          failures.push(`[EXTENSIONS] ${label}: invalid trust_tier "${ext.trust_tier}"`);
        }
        if (!VALID_SHARING_CODES.has(ext.max_sharing_code)) {
          failures.push(`[EXTENSIONS] ${label}: invalid max_sharing_code "${ext.max_sharing_code}"`);
        }
        if (ext.adapter_kind === 'linked_service') {
          const domain = String(ext.service_domain || '').toLowerCase();
          if (!domain || !allowlist.has(domain)) {
            failures.push(
              `[ALLOWLIST VIOLATION] ${label}: linked_service domain "${domain}" is not in mixtape.config.json allowlistDomains`
            );
          }
        }
      }
    }
  }
}

// 6. Verify Read-Only Cloud Dry-Run Guard exists in /src/engine/cloudDryRun.ts
const cloudGuardPath = path.join(ROOT, 'src', 'engine', 'cloudDryRun.ts');
if (fs.existsSync(cloudGuardPath)) {
  const cg = fs.readFileSync(cloudGuardPath, 'utf8');
  if (!cg.includes("method: 'GET'") || !cg.includes('/upload/') || !cg.includes('/jobs')) {
    failures.push('[CLOUD GUARD] src/engine/cloudDryRun.ts must enforce GET-only requests and block /jobs and /upload/ paths');
  }
} else {
  failures.push('[CLOUD GUARD] Missing src/engine/cloudDryRun.ts');
}

// 7. Verify .gitignore isolates local user configs (.user-config/), user-workspace/, and credentials (.secrets/)
const gitignorePath = path.join(ROOT, '.gitignore');
if (!fs.existsSync(gitignorePath)) {
  failures.push('[GITIGNORE] Missing .gitignore to protect local user configs and secrets');
} else {
  const gi = fs.readFileSync(gitignorePath, 'utf8');
  if (!gi.includes('.user-config/') || !gi.includes('.secrets/') || !gi.includes('user-workspace/')) {
    failures.push('[GITIGNORE] .gitignore must exclude user-workspace/*, .user-config/*, and .secrets/');
  }
}

const envExamplePath = path.join(ROOT, '.env.example');
if (!fs.existsSync(envExamplePath)) {
  failures.push('[ENV EXAMPLE] Missing .env.example documenting gitignored local secret rules');
}

if (failures.length > 0) {
  console.error('\n❌ MixTape v2 Security & Governance Audit FAILED:');
  for (const f of failures) {
    console.error(`  - ${f}`);
  }
  process.exit(1);
} else {
  console.log(`✅ MixTape v2 Security & Governance Audit PASSED (${scannedFiles} files verified, 0 secrets, 0 domain leaks, all schemas & extensions compliant).`);
}
