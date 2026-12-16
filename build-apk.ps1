# Release APK build (debug-signed) with persistent cache.
# Usage:  .\build-apk.ps1            (or double-click build-apk.cmd)
#         .\build-apk.ps1 -Prebuild  - force regenerate android/ (expo prebuild)
#
# Why the build runs outside the workspace: the workspace path contains Cyrillic
# ("пркт"), and gradlew.bat / CMake / ninja on Windows fail on it. Sources are
# synced into the ASCII folder C:\Users\dumitru\AndroidBuild\proj, where all
# caches live (node_modules, android/, .cxx, build). Rebuilds are incremental.
param([switch]$Prebuild)
$ErrorActionPreference = 'Stop'

$workRoot  = $PSScriptRoot
$srcApp    = Join-Path $workRoot 'app'
$buildRoot = 'C:\Users\dumitru\AndroidBuild'
$sdk       = Join-Path $buildRoot 'asdk'
$proj      = Join-Path $buildRoot 'proj'
$android   = Join-Path $proj 'android'
$nodeDir   = 'C:\Program Files\nodejs'

if (-not (Test-Path (Join-Path $sdk 'ndk'))) { throw "Android SDK not found in $sdk" }
if (-not (Test-Path (Join-Path $proj 'package.json'))) { throw "Project not found in $proj" }

$jdk = (Get-ChildItem (Join-Path $sdk 'jdk') -Directory | Select-Object -First 1).FullName
$env:JAVA_HOME = $jdk
$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk
$env:Path = "$jdk\bin;$sdk\platform-tools;$nodeDir;$env:Path"
$env:GRADLE_USER_HOME = Join-Path $env:USERPROFILE '.gradle'   # Gradle cache + wrapper survive restarts

# 1. Sync sources into the ASCII path (only new/changed files, build caches are kept)
robocopy $srcApp $proj /E /XD "$srcApp\.expo" /NFL /NDL /NJH /NJS /NP /MT:16 | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy failed with code $LASTEXITCODE" }
$global:LASTEXITCODE = 0

# 2. Generate android/ (needed on first run, after app.json changes, or with -Prebuild)
if ($Prebuild -or -not (Test-Path (Join-Path $android 'gradlew.bat'))) {
  Push-Location $proj
  try {
    & "$nodeDir\npx.cmd" expo prebuild --platform android --no-install
    if ($LASTEXITCODE -ne 0) { throw "expo prebuild failed with code $LASTEXITCODE" }
  } finally { Pop-Location }
}

# 3. Build (--build-cache enables the Gradle build cache; the daemon stays warm)
Push-Location $android
try {
  & .\gradlew.bat assembleRelease --build-cache --parallel "-PreactNativeArchitectures=arm64-v8a,armeabi-v7a" --console=plain
  $code = $LASTEXITCODE
} finally { Pop-Location }
if ($code -ne 0) { throw "Build failed (code $code)" }

# 4. Copy the APK into the apk\ folder next to this script
$apk = Join-Path $android 'app\build\outputs\apk\release\app-release.apk'
if (-not (Test-Path $apk)) { throw "APK not found: $apk" }
$outDir = Join-Path $workRoot 'apk'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$outApk = Join-Path $outDir 'AI-RP-Studio.apk'
Copy-Item $apk $outApk -Force
$sizeMb = [math]::Round((Get-Item $outApk).Length / 1MB, 1)
Write-Output "Done: $outApk ($sizeMb MB)"
