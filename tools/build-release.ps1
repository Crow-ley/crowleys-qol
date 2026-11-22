# Builds crowleys-qol-<version>.zip in the repo folder, ready to upload to burnbininn.live.
# Run from anywhere: powershell -ExecutionPolicy Bypass -File tools\build-release.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$manifest = Get-Content -Raw -Path "module.json" | ConvertFrom-Json
$version = $manifest.version
$zipName = "crowleys-qol-$version.zip"

# The manifest must name the zip this build makes, or Foundry downloads an old one
if (-not $manifest.download.EndsWith("/$zipName")) {
    throw "module.json download is '$($manifest.download)', expected it to end in /$zipName"
}

$files = @("module.json", "LICENSE", "README.md")
foreach ($folder in @("scripts", "styles", "lang")) {
    $files += Get-ChildItem -Path $folder -Recurse -File | ForEach-Object {
        $_.FullName.Substring($root.Length + 1)
    }
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zipPath = Join-Path $root $zipName
if (Test-Path $zipPath) { Remove-Item $zipPath }

# Forward slashes in entry names: Compress-Archive on PowerShell 5.1 writes backslashes, which break on Linux
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($file in $files) {
        $entry = $file -replace "\\", "/"
        [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, (Join-Path $root $file), $entry)
    }
}
finally {
    $zip.Dispose()
}

Write-Host "Built $zipName with $($files.Count) files."
Write-Host "Upload module.json and $zipName to https://burnbininn.live/modules/crowleys-qol/"
