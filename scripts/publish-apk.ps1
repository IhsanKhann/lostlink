# Publishes a built APK to the website: copies it into apps/site/downloads under a versioned name and
# writes downloads/release.json (version, size, SHA-256, date). The site reads only that file, so the
# checksum on the page always comes from the real APK.
#   powershell -File scripts\publish-apk.ps1 -Apk apps\mobile\android\app\build\outputs\apk\release\app-release.apk -Version 0.1.0
# Measured numbers (APK size is automatic; the rest from your tests) go in apps/site/downloads/measured.json
# with the shape  { "mRam": { "value": "41 MB PSS", "device": "Infinix Hot 30, Android 13, 4 GB" }, ... }
param(
  [Parameter(Mandatory)] [string]$Apk,
  [Parameter(Mandatory)] [ValidatePattern('^\d+\.\d+\.\d+$')] [string]$Version,
  [string]$MinAndroid = '8.0'
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$dest = Join-Path $repo 'apps\site\downloads'
if (-not (Test-Path $Apk)) { throw "APK not found: $Apk" }
New-Item -ItemType Directory -Force -Path $dest | Out-Null

$name = "lostlink-$Version.apk"
$target = Join-Path $dest $name
Copy-Item -LiteralPath $Apk -Destination $target -Force
$item = Get-Item -LiteralPath $target
$sha = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()

$measured = [ordered]@{}
$measuredFile = Join-Path $dest 'measured.json'
if (Test-Path $measuredFile) {
  (Get-Content -Raw $measuredFile | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $measured[$_.Name] = $_.Value }
}
$measured['mApk'] = [ordered]@{ value = ('{0:N2} MB' -f ($item.Length / 1MB)); device = 'release build' }

$release = [ordered]@{
  version     = $Version
  file        = $name
  bytes       = $item.Length
  sha256      = $sha
  minAndroid  = $MinAndroid
  publishedAt = (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd')
  measured    = $measured
}
$json = $release | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText((Join-Path $dest 'release.json'), $json, (New-Object System.Text.UTF8Encoding $false))

Write-Host "Published $name ($('{0:N2}' -f ($item.Length / 1MB)) MB)"
Write-Host "SHA-256 $sha"
Write-Host 'Next: commit apps/site/downloads, then deploy apps/site (vercel deploy --prod from apps/site).'
