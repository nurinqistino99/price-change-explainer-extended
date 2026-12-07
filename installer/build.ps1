# Builds the Windows installer for Novaria Insight (SUBMISSION.md section 3).
# Run from the repository root in PowerShell:
#   powershell -ExecutionPolicy Bypass -File installer\build.ps1            (version 1.0.0)
#   powershell -ExecutionPolicy Bypass -File installer\build.ps1 -Version 1.1.0
# Needs: Node.js 22.13 or later (its node.exe is copied into the installer) and Inno Setup 6.
# Output: dist\NovariaInsight-Setup-<version>.exe
param(
  [string]$Version = "1.0.0",
  [switch]$SkipNpm
)
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $root

# 1. production build of the Nuxt app (.output)
if (-not $SkipNpm) {
  npm ci
  if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }
}
if (-not (Test-Path ".output\server\index.mjs")) { throw ".output is missing: run npm run build first" }

# 2. stage everything the installer carries in build\NovariaInsight
$stage = Join-Path $root "build\NovariaInsight"
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force "$stage\node", "$stage\launcher", "$stage\sample_data" | Out-Null

$node = (Get-Command node).Source
$nodeVersion = (& $node -v)
Copy-Item $node "$stage\node\node.exe"
Copy-Item -Recurse ".output" "$stage\app"
Copy-Item "installer\launcher\launcher.mjs", "installer\launcher\setup.html", "installer\launcher\setup.js", "installer\launcher\setup.css" "$stage\launcher\"
Copy-Item -Recurse "sample_data\exports", "sample_data\company_files" "$stage\sample_data\"
Copy-Item "sample_data\README.md" "$stage\sample_data\"
Copy-Item "installer\app.ico", "LICENSE" "$stage\"
Write-Host "Staged with Node $nodeVersion in $stage"

# 3. nothing secret may be inside
if (Get-ChildItem -Recurse -Force $stage -Include ".env", "*.sqlite", "*.db") { throw ".env or a database found in the build" }
$text = (Get-ChildItem -Recurse -File $stage -Include *.mjs, *.js, *.json, *.txt, *.csv, *.html, *.md).FullName
if ($text -and (Select-String -Path $text -Pattern "sk-[A-Za-z0-9_-]{20,}" -Quiet)) { throw "key-like text found in the build" }

# 4. the installer
$iscc = @(
  "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
  "$env:ProgramFiles\Inno Setup 6\ISCC.exe",
  "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { throw "Inno Setup 6 not found. Install it from https://jrsoftware.org/isdl.php" }
& $iscc "/DAppVersion=$Version" "installer\setup.iss"
if ($LASTEXITCODE -ne 0) { throw "Inno Setup failed" }
Write-Host "Installer: dist\NovariaInsight-Setup-$Version.exe"
