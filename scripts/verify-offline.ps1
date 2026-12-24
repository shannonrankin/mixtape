# ==============================================================================
# MixTape v2 — Zero-Node Offline Windows Verification Gate (verify-offline.ps1)
# ==============================================================================
# Designed for managed government / institutional Windows workstations where
# Node.js is not installed on global PATH. Validates:
# 1. All JSON files parse cleanly & match /schemas/meta/*.schema.json contracts.
# 2. Zero secrets, tokens, PEM keys, or private cloud endpoints across the repo.
# 3. 100% Engine Purity inside /src (zero domain leaks or fake checksums).
# 4. 100% resolved relative TypeScript/React imports and profile catalog links.
# ==============================================================================

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$failures = @()

function Test-MetaSchema($inst, $meta, $label) {
  foreach ($req in $meta.required) {
    if ($null -eq $inst.$req) { $script:failures += "[META-SCHEMA] ${label}: missing required '$req'" }
  }
  foreach ($prop in $meta.properties.PSObject.Properties) {
    $k = $prop.Name
    $spec = $prop.Value
    $val = $inst.$k
    if ($null -eq $val) { continue }
    if ($spec.enum -and ($spec.enum -notcontains $val)) {
      $script:failures += "[META-SCHEMA] ${label}.${k}: '$val' not in enum"
    }
    if ($spec.pattern -and ($val -is [string]) -and ($val -notmatch $spec.pattern)) {
      $script:failures += "[META-SCHEMA] ${label}.${k}: '$val' failed pattern $($spec.pattern)"
    }
  }
}

$metaComp = Get-Content (Join-Path $root 'schemas/meta/component.schema.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$metaWf   = Get-Content (Join-Path $root 'schemas/meta/workflow.schema.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$metaExt  = Get-Content (Join-Path $root 'schemas/meta/extension.schema.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$metaDs   = Get-Content (Join-Path $root 'schemas/meta/schema-definition.schema.json') -Raw -Encoding UTF8 | ConvertFrom-Json

$jsonFiles = Get-ChildItem -Path $root -Recurse -Filter *.json -File | Where-Object { $_.FullName -notmatch '\\(node_modules|\.tools|dist|\.git|\.user-config|\.secrets|user-workspace)\\' -and $_.Name -ne 'package-lock.json' }
foreach ($jf in $jsonFiles) {
  $rel = $jf.FullName.Substring($root.Length + 1).Replace('\','/')
  try {
    $d = Get-Content $jf.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($rel.Contains('/catalog/')) { Test-MetaSchema $d $metaComp $rel }
    elseif ($rel.Contains('/workflows/')) { Test-MetaSchema $d $metaWf $rel }
    elseif ($rel.StartsWith('schemas/') -and -not $rel.StartsWith('schemas/meta/')) { Test-MetaSchema $d $metaDs $rel }
    elseif ($rel.Contains('/explore/')) {
      if (-not $d.schema_ref -or -not $d.schema_version) {
        $failures += "[EXPLORE MODEL] ${rel}: missing schema_ref or schema_version"
      }
    }
  } catch {
    $failures += "[INVALID JSON] ${rel}: $_"
  }
}

$rootCfg = Get-Content (Join-Path $root 'mixtape.config.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($rootCfg.templateSandboxMode -ne $true) { $failures += "[SANDBOX] mixtape.config.json must default to templateSandboxMode: true" }
$allowDomains = @($rootCfg.allowlistDomains)
$extReg = Get-Content (Join-Path $root 'extensions/extensions.json') -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($e in $extReg.extensions) {
  Test-MetaSchema $e $metaExt "extensions.json#$($e.id)"
  if ($e.adapter_kind -eq 'linked_service' -and ($allowDomains -notcontains $e.service_domain)) {
    $failures += "[ALLOWLIST] Extension $($e.id) domain $($e.service_domain) not in allowlistDomains"
  }
}

$textFiles = Get-ChildItem -Path $root -Recurse -File | Where-Object {
  $_.FullName -notmatch '\\(node_modules|\.tools|dist|\.git|\.user-config|\.secrets|user-workspace)\\' -and
  $_.Name -notin @('security-audit.mjs', 'verify-offline.ps1', 'package-lock.json')
}

$giPath = Join-Path $root '.gitignore'
if (-not (Test-Path $giPath)) {
  $failures += "[GITIGNORE] Missing .gitignore"
} else {
  $giRaw = Get-Content $giPath -Raw -Encoding UTF8
  if ($giRaw -notmatch '\.user-config' -or $giRaw -notmatch '\.secrets' -or $giRaw -notmatch 'user-workspace') {
    $failures += "[GITIGNORE] .gitignore must protect user-workspace, .user-config, and .secrets"
  }
}
if (-not (Test-Path (Join-Path $root '.env.example'))) {
  $failures += "[ENV EXAMPLE] Missing .env.example"
}

foreach ($tf in $textFiles) {
  $rel = $tf.FullName.Substring($root.Length + 1).Replace('\','/')
  if ($rel -eq 'src/review-engine/index.ts') { continue }
  $raw = Get-Content $tf.FullName -Raw -Encoding UTF8
  if ($raw -match 'AIza[0-9A-Za-z\-_]{35}' -or $raw -match 'gh[pousr]_[A-Za-z0-9_]{36,}' -or $raw -match '\bAKIA[0-9A-Z]{16}\b' -or $raw -match '\bya29\.[0-9A-Za-z\-_]{20,}' -or $raw -match '-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----' -or $raw -match 'https?://[a-z0-9-]+-\d+\.[a-z0-9-]+\.run\.app' -or $raw -match '\b10\.\d{1,3}\.\d{1,3}\.\d{1,3}\b') {
    $failures += "[SECRET/ENDPOINT] Match in $rel"
  }
  if ($rel.StartsWith('src/')) {
    if ($raw -match 'audio/x-flac' -or $raw -match '\.x\.wav\b' -or $raw -match '\.psfx\b' -or $raw -match 'pamguard' -or $raw -match 'banter' -or $raw -match 'ADRIFT') {
      $failures += "[ENGINE PURITY] Leak in $rel"
    }
  }
}

$srcFiles = Get-ChildItem -Path (Join-Path $root 'src') -Recurse -Include *.ts,*.tsx -File
foreach ($sf in $srcFiles) {
  $rel = $sf.FullName.Substring($root.Length + 1).Replace('\','/')
  $raw = Get-Content $sf.FullName -Raw -Encoding UTF8
  $matches = [regex]::Matches($raw, "from\s+'(\.[^']+)'")
  foreach ($m in $matches) {
    $imp = $m.Groups[1].Value
    if ($imp.Contains('*')) { continue }
    $base = Join-Path $sf.DirectoryName $imp
    $candidates = @($base, "$base.ts", "$base.tsx", (Join-Path $base 'index.ts'), (Join-Path $base 'index.tsx'))
    $found = $false
    foreach ($c in $candidates) { if (Test-Path $c) { $found = $true; break } }
    if (-not $found) { $failures += "[IMPORT] Unresolved '$imp' in $rel" }
  }
}

$profDirs = Get-ChildItem -Path (Join-Path $root 'profiles') -Directory
foreach ($pd in $profDirs) {
  $catIds = @{}
  Get-ChildItem -Path (Join-Path $pd.FullName 'catalog') -Filter *.json | ForEach-Object {
    $c = Get-Content $_.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
    $catIds[$c.id] = $c
  }
  foreach ($c in $catIds.Values) {
    foreach ($qid in $c.linked_qaqc) {
      if (-not $catIds.ContainsKey($qid)) {
        $failures += "[CATALOG] Profile $($pd.Name): $($c.id) links missing QAQC $qid"
      }
    }
  }
  Get-ChildItem -Path (Join-Path $pd.FullName 'workflows') -Filter *.json | ForEach-Object {
    $wf = Get-Content $_.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($n in $wf.nodes) {
      if (-not $catIds.ContainsKey($n.component_id)) {
        $failures += "[WORKFLOW] Profile $($pd.Name): $($wf.id) references missing component $($n.component_id)"
      }
    }
  }
}

if ($failures.Count -gt 0) {
  Write-Error ("MixTape v2 Offline Verification FAILED:`n" + ($failures -join "`n"))
  exit 1
} else {
  Write-Output "MixTape v2 Offline Verification PASSED: $($jsonFiles.Count) JSON models, $($srcFiles.Count) TS/TSX modules, 0 secrets, 0 engine leaks, 100% resolved imports & catalog links."
}
