#!/usr/bin/env node
/**
 * MixTape Mandatory Gate 1: Security & Template Hygiene Audit
 *
 * Scans all repository files to guarantee:
 *  1. Zero credentials, API keys, GCP project IDs, tokens, or connection passwords.
 *  2. Every /catalog/*.json, /schemas/*.json, and /workflows/*.json explicitly declares
 *     both "schema_ref" and "schema_version".
 *  3. Cloud Dry-Run module strictly enforces read-only OAuth scopes and HTTP GET only,
 *     and never persists tokens to localStorage.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist']);

const FORBIDDEN_SECRET_PATTERNS = [
  { name: 'Google API Key', regex: /AIza[0-9A-Za-z\-_]{35}/ },
  { name: 'Google OAuth Access Token', regex: /ya29\.[0-9A-Za-z\-_]+/ },
  { name: 'Google OAuth Client Secret', regex: /GOCSPX-[0-9A-Za-z\-_]{20,}/ },
  { name: 'GitHub Token', regex: /gh[pousr]_[A-Za-z0-9_]{30,}/ },
  { name: 'AWS Access Key', regex: /AKIA[0-9A-Z]{16}/ },
  { name: 'Private Key PEM', regex: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: 'Postgres Password URI', regex: /postgres(ql)?:\/\/[^/\s:@]+:[^/\s@]+@/i },
  { name: 'Hardcoded OAuth Web Client ID', regex: /[0-9]{11,13}-[a-z0-9]{24,32}\.apps\.googleusercontent\.com/ },
];

let failures = 0;

function fail(msg) {
  console.error(`  [FAIL] ${msg}`);
  failures += 1;
}

function pass(msg) {
  console.log(`  [PASS] ${msg}`);
}

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

console.log('=== MixTape Security & Template Hygiene Audit ===');

const allFiles = walkFiles(ROOT);
for (const filePath of allFiles) {
  const rel = path.relative(ROOT, filePath);
  if (rel === path.join('scripts', 'security-audit.mjs') || rel.endsWith('secretScanner.ts')) {
    continue;
  }
  const content = fs.readFileSync(filePath, 'utf8');
  for (const pat of FORBIDDEN_SECRET_PATTERNS) {
    if (pat.regex.test(content)) {
      fail(`${pat.name} pattern detected in ${rel}`);
    }
  }
}
if (failures === 0) {
  pass(`Scanned ${allFiles.length} tracked workspace files: zero credentials, API keys, or hardcoded OAuth IDs found.`);
}

// Check explicit schema_ref and schema_version across catalog, schemas, workflows, and profile packs
const jsonModelDirs = [
  'catalog',
  'schemas',
  'workflows',
  path.join('profiles', 'template-starter', 'catalog'),
  path.join('profiles', 'template-starter', 'workflows'),
  path.join('profiles', 'edna-demo', 'catalog'),
  path.join('profiles', 'edna-demo', 'workflows'),
];
for (const folder of jsonModelDirs) {
  const dirPath = path.join(ROOT, folder);
  if (!fs.existsSync(dirPath)) continue;
  const jsonFiles = fs.readdirSync(dirPath).filter((f) => f.endsWith('.json'));
  for (const jf of jsonFiles) {
    const parsed = JSON.parse(fs.readFileSync(path.join(dirPath, jf), 'utf8'));
    if (!parsed.schema_ref || !parsed.schema_version) {
      fail(`${folder}/${jf} is missing explicit "schema_ref" or "schema_version".`);
    }
  }
  pass(`Verified explicit schema_ref & schema_version on all ${jsonFiles.length} files in /${folder.replace(/\\/g, '/')}.`);
}

// Verify cloudDryRun.ts read-only invariants
const cloudDryRunSrc = fs.readFileSync(path.join(ROOT, 'src', 'engine', 'cloudDryRun.ts'), 'utf8');
if (cloudDryRunSrc.includes('localStorage.setItem')) {
  fail('cloudDryRun.ts must NEVER persist OAuth tokens in localStorage.');
} else {
  pass('Verified cloudDryRun.ts never writes tokens to localStorage (memory/ephemeral session only).');
}

if (
  cloudDryRunSrc.includes('devstorage.read_only') &&
  cloudDryRunSrc.includes('bigquery.readonly') &&
  !cloudDryRunSrc.includes('devstorage.full_control') &&
  !cloudDryRunSrc.includes('devstorage.read_write')
) {
  pass('Verified strict read_only OAuth scopes in cloudDryRun.ts.');
} else {
  fail('cloudDryRun.ts scope check failed.');
}

if (
  cloudDryRunSrc.includes("method: 'GET'") &&
  !/method:\s*['"](POST|PUT|PATCH|DELETE)['"]/.test(cloudDryRunSrc)
) {
  pass('Verified strict HTTP GET-only data connector enforcement.');
} else {
  fail('cloudDryRun.ts must only allow HTTP GET.');
}

if (failures > 0) {
  console.error(`\nSecurity & Hygiene Audit failed with ${failures} issue(s).`);
  process.exit(1);
} else {
  console.log('\nAll Security & Template Hygiene Gates PASSED.');
}
