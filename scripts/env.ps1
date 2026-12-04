# Dot-source this:  . .\scripts\env.ps1
# Puts the LOSTLINK toolchain (D:\lostlink-toolchain) on PATH for the current shell only.
$Root = 'D:\lostlink-toolchain'
$jdk = Get-ChildItem $Root -Directory -Filter 'jdk-21*' -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $jdk) { Write-Warning 'JDK 21 not found - run scripts\setup-toolchain.ps1 first'; return }
$env:JAVA_HOME = $jdk.FullName
$env:ANDROID_HOME = "$Root\android-sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:GRADLE_USER_HOME = "$Root\gradle-home"
$env:Path = "$($env:JAVA_HOME)\bin;$($env:ANDROID_HOME)\platform-tools;$($env:ANDROID_HOME)\cmdline-tools\latest\bin;$env:Path"
Write-Host "LOSTLINK toolchain loaded: JAVA_HOME=$($env:JAVA_HOME)  ANDROID_HOME=$($env:ANDROID_HOME)"
