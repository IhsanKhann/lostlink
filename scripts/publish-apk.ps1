# Publishes a built APK to the website: copies it into apps/site/downloads under a versioned name and
# writes downloads/release.json (version, size, SHA-256, date). The site reads only that file, so the
# checksum on the page always comes from the real APK.
#   powershell -File scripts\publish-apk.ps1 -Apk apps\mobile\android\app\build\outputs\apk\release\app-release.apk -Version 0.1.0
# Measured numbers (APK size is automatic; the rest from your tests) go in apps/site/downloads/measured.json
# with the shape  { "mRam": { "value": "41 MB PSS", "device": "Infinix Hot 30, Android 13, 4 GB" }, ... }
param(
  [Parameter(Mandatory)] [string]$Apk,
  [Parameter(Mandatory)] [ValidatePattern('^\d+\.\d+\.\d+$')] [string]$Version,
  [string]$MinAndroid = '8.0',
  # Optional cross-check: the fingerprint the builder reports. The script always computes its own.
  [string]$CertSha256
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$dest = Join-Path $repo 'apps\site\downloads'
if (-not (Test-Path $Apk)) { throw "APK not found: $Apk" }

# The signing certificate fingerprint is read from the APK itself, never typed in. Refuse unsigned or
# debug-signed APKs: anyone can make a debug key, so it proves nothing about who built the file.
$bt = Get-ChildItem (Join-Path $env:ANDROID_HOME 'build-tools') -Directory -ErrorAction SilentlyContinue
if (-not $bt) { $bt = Get-ChildItem 'D:\lostlink-toolchainndroid-sdkuild-tools' -Directory }
$apksigner = Join-Path ($bt | Sort-Object { [version]$_.Name } | Select-Object -Last 1).FullName 'apksigner.bat'
if (-not (Test-Path $apksigner)) { throw "apksigner not found: $apksigner" }
$certOut = & $apksigner verify --print-certs $Apk 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "APK signature does not verify:`n$certOut" }
if ($certOut -match '(Signer #1|V[0-9.]+ Signer):? certificate DN: .*CN=Android Debug') { throw 'APK is debug-signed. Publish only the release build.' }
if ($certOut -notmatch '(?:Signer #1|V[0-9.]+ Signer):? certificate SHA-256 digest: ([0-9a-fA-F]{64})') { throw "No signer certificate found:`n$certOut" }
$certSha = $Matches[1].ToLowerInvariant()
if ($CertSha256 -and ($CertSha256 -replace '[:\s]', '').ToLowerInvariant() -ne $certSha) {
  throw "Certificate fingerprint mismatch: APK has $certSha, builder reported $CertSha256"
}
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
  certSha256  = $certSha
  minAndroid  = $MinAndroid
  publishedAt = (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd')
  measured    = $measured
}
$json = $release | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText((Join-Path $dest 'release.json'), $json, (New-Object System.Text.UTF8Encoding $false))

# The stable short link /download is a 302 to the current APK; point it at this file, never an old one.
$vj = Join-Path $repo 'apps/site/vercel.json'
$vtext = [System.IO.File]::ReadAllText($vj)
$vnew = [regex]::Replace($vtext, '"/downloads/lostlink-[^"]*\.apk"', '"/downloads/' + $name + '"')
if ($vnew -notmatch [regex]::Escape('"/downloads/' + $name + '"')) { throw 'vercel.json has no /download redirect to update' }
[System.IO.File]::WriteAllText($vj, $vnew, (New-Object System.Text.UTF8Encoding $false))

Write-Host "Published $name ($('{0:N2}' -f ($item.Length / 1MB)) MB)"
Write-Host "SHA-256 $sha"
Write-Host "Signing certificate SHA-256 $certSha"
Write-Host 'Next: commit apps/site/downloads and apps/site/vercel.json, then deploy apps/site (vercel deploy --prod from apps/site).'
