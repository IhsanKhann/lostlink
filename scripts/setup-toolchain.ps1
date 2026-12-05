# Wave 0 — toolchain installer for LOSTLINK.
# Installs JDK 21 (Temurin) + Android command-line SDK into D:\lostlink-toolchain.
# No admin rights, no global environment changes, idempotent (re-run safely).
# Load the toolchain into a shell afterwards with:  . .\scripts\env.ps1
param(
  [string]$Root = 'D:\lostlink-toolchain',
  [string]$CmdlineToolsUrl = 'https://dl.google.com/android/repository/commandlinetools-win-13114758_latest.zip',
  [string]$JdkUrl = 'https://api.adoptium.net/v3/binary/latest/21/ga/windows/x64/jdk/hotspot/normal/eclipse',
  [string[]]$SdkPackages = @('platform-tools', 'platforms;android-37.0', 'build-tools;37.0.0')
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Invoke-WebRequest is 10x faster without the progress bar

function Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }
New-Item -ItemType Directory -Force -Path $Root, "$Root\downloads" | Out-Null

# ---- 1. JDK 21 -------------------------------------------------------------
$jdkHome = Get-ChildItem $Root -Directory -Filter 'jdk-21*' -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $jdkHome) {
  Step 'Downloading JDK 21 (Temurin, ~190 MB)'
  $zip = "$Root\downloads\jdk21.zip"
  Invoke-WebRequest -Uri $JdkUrl -OutFile $zip
  Step 'Unpacking JDK'
  Expand-Archive -Path $zip -DestinationPath $Root -Force
  $jdkHome = Get-ChildItem $Root -Directory -Filter 'jdk-21*' | Select-Object -First 1
} else { Step "JDK already present: $($jdkHome.FullName)" }
$env:JAVA_HOME = $jdkHome.FullName

# ---- 2. Android command-line tools ----------------------------------------
$sdk = "$Root\android-sdk"
$sdkmanager = "$sdk\cmdline-tools\latest\bin\sdkmanager.bat"
if (-not (Test-Path $sdkmanager)) {
  Step 'Downloading Android command-line tools (~150 MB)'
  $zip = "$Root\downloads\cmdline-tools.zip"
  Invoke-WebRequest -Uri $CmdlineToolsUrl -OutFile $zip
  Step 'Unpacking command-line tools'
  $tmp = "$Root\downloads\clt"
  if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
  Expand-Archive -Path $zip -DestinationPath $tmp -Force
  New-Item -ItemType Directory -Force -Path "$sdk\cmdline-tools" | Out-Null
  if (Test-Path "$sdk\cmdline-tools\latest") { Remove-Item -Recurse -Force "$sdk\cmdline-tools\latest" }
  Move-Item "$tmp\cmdline-tools" "$sdk\cmdline-tools\latest"
} else { Step 'Command-line tools already present' }
$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk

# ---- 3. Licences + SDK packages -------------------------------------------
Step 'Accepting SDK licences'
$yesFile = "$Root\downloads\yes.txt"
Set-Content -Path $yesFile -Value (@('y') * 40) -Encoding ascii
cmd /c "`"$sdkmanager`" --sdk_root=`"$sdk`" --licenses < `"$yesFile`"" | Out-Null
if (-not (Test-Path (Join-Path $sdk 'licenses\android-sdk-license'))) { throw 'SDK licences were not accepted' }
Step "Installing SDK packages: $($SdkPackages -join ', ')"
& $sdkmanager --sdk_root=$sdk @SdkPackages
if ($LASTEXITCODE -ne 0) { throw "sdkmanager failed ($LASTEXITCODE)" }
foreach ($p in $SdkPackages) { if (-not (Test-Path (Join-Path $sdk ($p.Replace(';', '\'))))) { throw "SDK package missing after install: $p" } }

# ---- 4. Gradle cache on D: (C: is nearly full) -----------------------------
New-Item -ItemType Directory -Force -Path "$Root\gradle-home" | Out-Null

Step 'Done. Now run:  . .\scripts\env.ps1 ; powershell -File scripts\doctor.ps1'
