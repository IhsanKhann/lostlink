# Checks the LOSTLINK toolchain and connected phones. Exit code 0 = ready.
. "$PSScriptRoot\env.ps1"
$ok = $true
function Check($name, [scriptblock]$test, $fix) {
  try { $r = & $test; if ($r) { Write-Host "[ OK ] $name  $r" -ForegroundColor Green; return } } catch {}
  Write-Host "[FAIL] $name  -> $fix" -ForegroundColor Red; $script:ok = $false
}
Check 'JDK 21'        { (& "$env:JAVA_HOME\bin\java.exe" -version 2>&1 | Select-Object -First 1) -match '"21' } 'run scripts\setup-toolchain.ps1'
Check 'Android SDK'   { (Get-ChildItem "$env:ANDROID_HOME\platforms" -Directory -Filter 'android-37*' -ErrorAction SilentlyContinue | Select-Object -First 1).Name } 'run scripts\setup-toolchain.ps1'
Check 'adb'           { (& adb version | Select-Object -First 1) } 'run scripts\setup-toolchain.ps1'
Check 'Node'          { (& node -v) } 'install Node 24'
$devices = (& adb devices 2>$null) | Select-Object -Skip 1 | Where-Object { $_ -match "\tdevice$" }
if ($devices) { Write-Host "[ OK ] Phones: $($devices.Count)  $($devices -join ', ')" -ForegroundColor Green }
else { Write-Host '[WARN] No phone connected. Enable Developer options + USB debugging, plug in, tap Allow.' -ForegroundColor Yellow }
if ($ok) { exit 0 } else { exit 1 }
