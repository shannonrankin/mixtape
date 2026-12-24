# ==============================================================================
# MixTape v2 — Unified Local Launcher (Web Studio + Cloud/VPN Bridge)
# ==============================================================================
# Mirrors `annomate/run_annomate.ps1`:
# - Starts the local Cloud & VPN Database Bridge (127.0.0.1:8765) in Live Mode
# - Starts the MixTape Vite Web Studio (http://localhost:5173) or serves ./dist
# - Opens your default web browser automatically
# - Cleans up background child processes cleanly when closed
# ==============================================================================

param(
  [switch]$DemoMode
)

$ErrorActionPreference = "Continue"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectRoot

function Find-PythonExe {
  $candidates = @(
    (Join-Path $ProjectRoot "..\annomate\.venv\Scripts\python.exe"),
    (Join-Path $ProjectRoot ".venv\Scripts\python.exe"),
    "python",
    (Join-Path $env:LOCALAPPDATA "Programs\Python\Python312\python.exe"),
    (Join-Path $env:LOCALAPPDATA "Programs\Python\Python311\python.exe"),
    "C:\Users\Administrator\Documents\Anaconda\python.exe"
  )
  foreach ($c in $candidates) {
    if ($c -eq "python") {
      $cmd = Get-Command python -ErrorAction SilentlyContinue
      if ($cmd) { return $cmd.Source }
    } elseif (Test-Path $c) {
      return (Resolve-Path $c).Path
    }
  }
  return $null
}

function Find-NpmCmd {
  $cmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }

  $localToolsNode = Join-Path $ProjectRoot ".tools\node"
  if (Test-Path $localToolsNode) {
    $portableNpm = Get-ChildItem -Path $localToolsNode -Filter "npm.cmd" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($portableNpm) { return $portableNpm.FullName }
  }

  $candidates = @(
    "C:\Program Files\nodejs\npm.cmd",
    (Join-Path $env:LOCALAPPDATA "Programs\nodejs\npm.cmd"),
    (Join-Path $env:APPDATA "nvm\current\npm.cmd"),
    "C:\Users\Administrator\Documents\Anaconda\Library\bin\npm.cmd"
  )
  if (Test-Path (Join-Path $env:USERPROFILE "tools")) {
    $userToolsNpm = Get-ChildItem -Path (Join-Path $env:USERPROFILE "tools") -Filter "npm.cmd" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($userToolsNpm) { $candidates += $userToolsNpm.FullName }
  }
  foreach ($c in $candidates) {
    if ($c -and (Test-Path $c)) { return $c }
  }
  return $null
}

function Download-FileSafe($Url, $OutFile) {
  $curlExe = "C:\Windows\System32\curl.exe"
  if (Test-Path $curlExe) {
    & $curlExe -fL --retry 2 -o $OutFile $Url
    if ($LASTEXITCODE -eq 0 -and (Test-Path $OutFile)) { return }
  }
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $oldProg = $ProgressPreference
  $ProgressPreference = 'SilentlyContinue'
  try {
    Invoke-WebRequest -Uri $Url -OutFile $OutFile -UseBasicParsing
  } finally {
    $ProgressPreference = $oldProg
  }
}

function Install-PortableNodeLts {
  $NodeVer = "v20.19.0"
  $ZipName = "node-$NodeVer-win-x64.zip"
  $BaseUrl = "https://nodejs.org/dist/$NodeVer"
  $ToolsDir = Join-Path $ProjectRoot ".tools\node"
  New-Item -ItemType Directory -Force -Path $ToolsDir | Out-Null

  $ShaPath = Join-Path $ToolsDir "SHASUMS256.txt"
  $ZipPath = Join-Path $ToolsDir $ZipName

  Write-Host "[First-Time Setup] Node.js not found on PATH." -ForegroundColor Yellow
  Write-Host "                   Downloading official Portable Node.js LTS ($NodeVer) into .tools\node ..." -ForegroundColor Cyan
  Write-Host "                   (Local gitignored folder only — zero Admin rights or global Windows changes)" -ForegroundColor DarkGray

  try {
    Download-FileSafe "$BaseUrl/SHASUMS256.txt" $ShaPath
    Download-FileSafe "$BaseUrl/$ZipName" $ZipPath

    $expectedLine = Get-Content $ShaPath | Where-Object { $_ -match [regex]::Escape($ZipName) } | Select-Object -First 1
    if (-not $expectedLine) {
      throw "Could not locate $ZipName checksum in official SHASUMS256.txt."
    }
    $expectedHash = (($expectedLine -split '\s+')[0]).Trim().ToLower()
    $actualHash = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLower()
    if ($expectedHash -ne $actualHash) {
      throw "SHA-256 checksum mismatch for $ZipName (expected $expectedHash, got $actualHash)."
    }
    Write-Host "[Verified] Official Node.js SHA-256 checksum matched." -ForegroundColor Green

    Write-Host "[Extracting] Unpacking portable Node.js runtime..." -ForegroundColor Cyan
    $tarExe = "C:\Windows\System32\tar.exe"
    if (Test-Path $tarExe) {
      & $tarExe -xf $ZipPath -C $ToolsDir
      if ($LASTEXITCODE -ne 0) {
        Expand-Archive -Path $ZipPath -DestinationPath $ToolsDir -Force
      }
    } else {
      Expand-Archive -Path $ZipPath -DestinationPath $ToolsDir -Force
    }

    Remove-Item $ZipPath -Force -ErrorAction SilentlyContinue
    Remove-Item $ShaPath -Force -ErrorAction SilentlyContinue

    $extractedNode = Join-Path $ToolsDir "node-$NodeVer-win-x64\node.exe"
    $extractedNpm  = Join-Path $ToolsDir "node-$NodeVer-win-x64\npm.cmd"
    if (-not (Test-Path $extractedNode) -or -not (Test-Path $extractedNpm)) {
      throw "Portable Node.js archive extracted without node.exe/npm.cmd."
    }

    $sig = Get-AuthenticodeSignature -FilePath $extractedNode
    if ($sig.Status -ne 'Valid') {
      Remove-Item (Join-Path $ToolsDir "node-$NodeVer-win-x64") -Recurse -Force -ErrorAction SilentlyContinue
      throw "Authenticode signature check did not return Valid ($($sig.Status)) on $extractedNode."
    }
    Write-Host "[Verified] OpenJS Foundation Authenticode digital signature valid." -ForegroundColor Green
    return $extractedNpm
  } catch {
    Remove-Item $ZipPath -Force -ErrorAction SilentlyContinue
    Remove-Item $ShaPath -Force -ErrorAction SilentlyContinue
    Write-Host "[Setup Error] Automatic portable Node.js setup failed: $_" -ForegroundColor Red
    return $null
  }
}

function Test-TcpPort($Port) {
  try {
    $client = New-Object System.Net.Sockets.TcpClient
    $iar = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
    $ok = $iar.AsyncWaitHandle.WaitOne(350, $false)
    if ($ok -and $client.Connected) {
      $client.Close()
      return $true
    }
    $client.Close()
    return $false
  } catch {
    return $false
  }
}

Write-Host "==================================================================" -ForegroundColor Cyan
if ($DemoMode) {
  Write-Host "  MixTape v2 · OFFLINE DEMO / SANDBOX MODE (No VPN Needed)" -ForegroundColor Cyan
} else {
  Write-Host "  MixTape v2 · Open Science Workflows + Cloud/VPN Bridge" -ForegroundColor Cyan
}
Write-Host "  User Config  : .user-config\user-specifications.json (gitignored)" -ForegroundColor DarkGray
Write-Host "  DB Secrets   : .secrets\cloud_db.env (gitignored)" -ForegroundColor DarkGray
Write-Host "==================================================================" -ForegroundColor Cyan

$BridgeProc = $null
$PythonExe = Find-PythonExe

if (-not $DemoMode) {
  if (Test-TcpPort 8765) {
    Write-Host "[Bridge] Local Cloud & VPN Bridge already active on http://127.0.0.1:8765" -ForegroundColor Green
  } elseif ($PythonExe) {
    Write-Host "[Bridge] Starting Local Cloud & VPN Bridge on http://127.0.0.1:8765 ..." -ForegroundColor Green
    $BridgeProc = Start-Process -FilePath $PythonExe -ArgumentList "bridge\mixtape_cloud_bridge.py" -WorkingDirectory $ProjectRoot -WindowStyle Hidden -PassThru
  } else {
    Write-Host "[Bridge] Python not found on PATH — running browser studio without local DB bridge." -ForegroundColor Yellow
  }
}

$NpmCmd = Find-NpmCmd
if (-not $NpmCmd -and -not (Test-TcpPort 5173) -and -not (Test-Path (Join-Path $ProjectRoot "dist\index.html"))) {
  $NpmCmd = Install-PortableNodeLts
}

try {
  if (Test-TcpPort 5173) {
    $TargetUrl = "http://localhost:5173"
    Write-Host "[Studio] MixTape dev server is already running at $TargetUrl" -ForegroundColor Green
    Start-Process $TargetUrl
    if ($BridgeProc) {
      Write-Host "[Active] Keeping Cloud/VPN Bridge alive. Press Ctrl+C or close this window to stop." -ForegroundColor Cyan
      Wait-Process -Id $BridgeProc.Id
    }
  } elseif ($NpmCmd) {
    $NodeDir = Split-Path -Parent $NpmCmd
    if ($env:PATH -notlike "*$NodeDir*") {
      $env:PATH = "$NodeDir;$env:PATH"
    }
    if (-not (Test-Path (Join-Path $ProjectRoot "node_modules"))) {
      Write-Host "[First-Time Setup] Installing MixTape packages (runs once, takes ~30-60 seconds)..." -ForegroundColor Yellow
      & $NpmCmd install
      if ($LASTEXITCODE -ne 0) {
        Write-Host "[Error] npm install encountered an issue." -ForegroundColor Red
        Read-Host "Press Enter to close"
        return
      }
    }
    $TargetUrl = "http://localhost:5173"
    Write-Host "[Studio] Launching MixTape at $TargetUrl ..." -ForegroundColor Green
    Write-Host "[Note]   Keep this window open while using MixTape. Close this window to stop." -ForegroundColor DarkGray
    Start-Job -ScriptBlock { param($u) Start-Sleep -Seconds 2; Start-Process $u } -ArgumentList $TargetUrl | Out-Null
    & $NpmCmd run dev -- --host 127.0.0.1 --port 5173
    if ($LASTEXITCODE -ne 0) {
      Read-Host "Press Enter to close"
    }
  } elseif ($PythonExe -and (Test-Path (Join-Path $ProjectRoot "dist\index.html"))) {
    $TargetUrl = "http://127.0.0.1:8765"
    Write-Host "[Studio] Node.js not found; serving pre-built ./dist bundle at $TargetUrl ..." -ForegroundColor Green
    if (-not $BridgeProc -and -not (Test-TcpPort 8765)) {
      Start-Job -ScriptBlock { param($u) Start-Sleep -Seconds 2; Start-Process $u } -ArgumentList $TargetUrl | Out-Null
      & $PythonExe bridge\mixtape_cloud_bridge.py
    } else {
      Start-Process $TargetUrl
      if ($BridgeProc) { Wait-Process -Id $BridgeProc.Id }
    }
  } else {
    Write-Host "[Setup Needed] Node.js (npm) was not found and automatic portable setup could not complete." -ForegroundColor Red
    Write-Host "               Check your internet connection or unzip Node.js LTS (.zip) from https://nodejs.org/dist/latest-v20.x/ into .tools\node\" -ForegroundColor Yellow
    Read-Host "Press Enter to close"
  }
} finally {
  if ($BridgeProc -and -not $BridgeProc.HasExited) {
    Stop-Process -Id $BridgeProc.Id -Force -ErrorAction SilentlyContinue
  }
}
