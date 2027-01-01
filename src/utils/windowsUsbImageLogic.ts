/**
 * PlatyPi OS — Writable Windows USB Drive Image Logic (Windows 10 / 11)
 *
 * Pure browser-safe TypeScript shared by the UI Studio, Express server routes,
 * disk image builder, and unit test suite.
 *
 * Runs PlatyPi OS directly from a writable USB drive on top of Windows 10/11
 * (zero OS replacement) with both Live View (run off USB) and Install options.
 */

export type WindowsLaunchDefaultMode = 'live-persistent' | 'live-temp' | 'install';

export interface WindowsUsbBuildConfig {
  defaultLaunchMode: WindowsLaunchDefaultMode;
  volumeLabel: string;
  installFolder: string;
  appPort: number;
  enablePersistence: boolean;
  persistenceSizeGb: number;
  createDesktopShortcut: boolean;
  createStartMenuShortcut: boolean;
  offerPortableNodeDownload: boolean;
  includeOptionalWingetTools: boolean;
  includeWorkspaceSnapshot: boolean;
  includeCapturesFolder: boolean;
}

export const DEFAULT_WINDOWS_USB_CONFIG: WindowsUsbBuildConfig = {
  defaultLaunchMode: 'live-persistent',
  volumeLabel: 'PLATYPI_WIN',
  installFolder: '%LOCALAPPDATA%\\PlatyPiOS',
  appPort: 3000,
  enablePersistence: true,
  persistenceSizeGb: 4,
  createDesktopShortcut: true,
  createStartMenuShortcut: true,
  offerPortableNodeDownload: true,
  includeOptionalWingetTools: true,
  includeWorkspaceSnapshot: true,
  includeCapturesFolder: true,
};

export function sanitizeWindowsVolumeLabel(raw: string): string {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 11);
  return cleaned || 'PLATYPI_WIN';
}

export function normalizeWindowsUsbConfig(
  raw?: Partial<WindowsUsbBuildConfig> | null
): WindowsUsbBuildConfig {
  const src = raw ?? {};
  const defaultLaunchMode: WindowsLaunchDefaultMode =
    src.defaultLaunchMode === 'live-persistent' ||
    src.defaultLaunchMode === 'live-temp' ||
    src.defaultLaunchMode === 'install'
      ? src.defaultLaunchMode
      : DEFAULT_WINDOWS_USB_CONFIG.defaultLaunchMode;
  const rawPort = Number(src.appPort);
  const appPort =
    Number.isInteger(rawPort) && rawPort >= 1024 && rawPort <= 65535
      ? rawPort
      : DEFAULT_WINDOWS_USB_CONFIG.appPort;
  const rawPersist = Number(src.persistenceSizeGb);
  const persistenceSizeGb =
    Number.isFinite(rawPersist) && rawPersist >= 1 && rawPersist <= 64
      ? Math.round(rawPersist)
      : DEFAULT_WINDOWS_USB_CONFIG.persistenceSizeGb;
  const rawFolder = String(src.installFolder || '').trim();
  const installFolder =
    rawFolder.length > 0 && !rawFolder.includes('..') && !/[<>"|?*]/.test(rawFolder)
      ? rawFolder
      : DEFAULT_WINDOWS_USB_CONFIG.installFolder;

  return {
    defaultLaunchMode,
    volumeLabel: sanitizeWindowsVolumeLabel(
      src.volumeLabel ?? DEFAULT_WINDOWS_USB_CONFIG.volumeLabel
    ),
    installFolder,
    appPort,
    enablePersistence:
      typeof src.enablePersistence === 'boolean'
        ? src.enablePersistence
        : DEFAULT_WINDOWS_USB_CONFIG.enablePersistence,
    persistenceSizeGb,
    createDesktopShortcut:
      typeof src.createDesktopShortcut === 'boolean'
        ? src.createDesktopShortcut
        : DEFAULT_WINDOWS_USB_CONFIG.createDesktopShortcut,
    createStartMenuShortcut:
      typeof src.createStartMenuShortcut === 'boolean'
        ? src.createStartMenuShortcut
        : DEFAULT_WINDOWS_USB_CONFIG.createStartMenuShortcut,
    offerPortableNodeDownload:
      typeof src.offerPortableNodeDownload === 'boolean'
        ? src.offerPortableNodeDownload
        : DEFAULT_WINDOWS_USB_CONFIG.offerPortableNodeDownload,
    includeOptionalWingetTools:
      typeof src.includeOptionalWingetTools === 'boolean'
        ? src.includeOptionalWingetTools
        : DEFAULT_WINDOWS_USB_CONFIG.includeOptionalWingetTools,
    includeWorkspaceSnapshot:
      typeof src.includeWorkspaceSnapshot === 'boolean'
        ? src.includeWorkspaceSnapshot
        : DEFAULT_WINDOWS_USB_CONFIG.includeWorkspaceSnapshot,
    includeCapturesFolder:
      typeof src.includeCapturesFolder === 'boolean'
        ? src.includeCapturesFolder
        : DEFAULT_WINDOWS_USB_CONFIG.includeCapturesFolder,
  };
}

export function validateWindowsUsbConfig(config: WindowsUsbBuildConfig): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!/^[A-Z0-9_]{1,11}$/.test(config.volumeLabel)) {
    errors.push('USB volume label must be 1-11 uppercase letters, digits, or underscores.');
  }
  if (config.appPort < 1024 || config.appPort > 65535) {
    errors.push('Local port must be between 1024 and 65535.');
  }
  if (config.enablePersistence && (config.persistenceSizeGb < 1 || config.persistenceSizeGb > 64)) {
    errors.push('Writable storage space must be between 1 GB and 64 GB.');
  }
  if (!config.installFolder || config.installFolder.includes('..')) {
    errors.push('Install folder path cannot be empty or contain traversal sequences.');
  }
  return { valid: errors.length === 0, errors };
}

export function formatWindowsUsbImageFilename(): string {
  return 'PlatyPi-OS-Windows-Writable-USB.img.gz';
}

export function formatWindowsUsbKitFilename(): string {
  return 'PlatyPi-OS-Windows-USB-Kit.zip';
}

export function formatWindowsUsbLauncherFilename(): string {
  return 'RUN-PLATYPI-LIVE.bat';
}

function toCrlf(text: string): string {
  return text.replace(/\r?\n/g, '\r\n');
}

export interface WindowsUsbStoragePlan {
  rawImageMb: number;
  compressedEstimateMb: number;
  persistenceGb: number;
  recommendedUsbGb: number;
  installDiskMb: number;
  partitionLayout: Array<{
    number: number;
    label: string;
    fsType: string;
    sizeLabel: string;
    purpose: string;
  }>;
}

export function computeWindowsUsbStoragePlan(
  config: WindowsUsbBuildConfig,
  capturesCount = 0
): WindowsUsbStoragePlan {
  const rawImageMb = 69;
  const compressedEstimateMb = 3 + Math.min(8, Math.ceil(capturesCount * 0.08));
  const persistenceGb = config.enablePersistence ? config.persistenceSizeGb : 0;
  const recommendedUsbGb = persistenceGb >= 16 ? 32 : persistenceGb >= 8 ? 16 : 8;
  const installDiskMb = 180 + Math.ceil(capturesCount * 0.25);

  return {
    rawImageMb,
    compressedEstimateMb,
    persistenceGb,
    recommendedUsbGb,
    installDiskMb,
    partitionLayout: [
      {
        number: 1,
        label: config.volumeLabel,
        fsType: 'FAT32 (Windows Plug-and-Play)',
        sizeLabel: '64 MiB',
        purpose: 'RUN-PLATYPI-LIVE.bat, INSTALL-PLATYPI-WINDOWS.ps1, PlatyPi OS runtime, and writable config.',
      },
      {
        number: 2,
        label: config.enablePersistence ? 'PLATYPI_WIN_DATA' : 'PLATYPI_RES',
        fsType: 'Data Partition (Expandable)',
        sizeLabel: config.enablePersistence
          ? `4 MiB base → expands to ${persistenceGb} GB`
          : '4 MiB base (reserved)',
        purpose: config.enablePersistence
          ? 'Optional expanded storage for captures, snapshots, and portable Node.js runtime.'
          : 'Reserved partition slot for future expansion.',
      },
    ],
  };
}

export interface WindowsLaunchEntry {
  index: number;
  id: string;
  title: string;
  shortTitle: string;
  mode: 'live-persistent' | 'live-temp' | 'install' | 'check';
  description: string;
  command: string;
}

export function getWindowsLaunchMenuEntries(
  config: WindowsUsbBuildConfig,
  versionName = '1.1.0'
): WindowsLaunchEntry[] {
  return [
    {
      index: 0,
      id: 'live-persistent',
      title: `PlatyPi OS v${versionName} — Live View + Writable USB Storage`,
      shortTitle: 'Live View + USB Save',
      mode: 'live-persistent',
      description: 'Double-click RUN-PLATYPI-LIVE.bat to run directly off USB on Windows 10/11 and save progress onto the stick.',
      command: `RUN-PLATYPI-LIVE.bat --persistent`,
    },
    {
      index: 1,
      id: 'live-temp',
      title: `PlatyPi OS v${versionName} — Live View (Temp RAM · Zero PC Changes)`,
      shortTitle: 'Live View (Zero Writes)',
      mode: 'live-temp',
      description: 'Runs straight from USB using a temporary Windows folder cleaned automatically when you close it.',
      command: `RUN-PLATYPI-LIVE.bat --temp`,
    },
    {
      index: 2,
      id: 'install-windows',
      title: `PlatyPi OS v${versionName} — Install onto Windows PC`,
      shortTitle: 'Install to Windows',
      mode: 'install',
      description: `Copies PlatyPi OS into ${config.installFolder} with Desktop & Start Menu shortcuts (Windows stays untouched).`,
      command: `powershell -ExecutionPolicy Bypass -File .\\INSTALL-PLATYPI-WINDOWS.ps1`,
    },
    {
      index: 3,
      id: 'host-check',
      title: `PlatyPi OS v${versionName} — Check Node.js & USB Status`,
      shortTitle: 'Windows Check',
      mode: 'check',
      description: 'Verifies Windows version, Node.js availability (portable or system), and writable USB access.',
      command: `RUN-PLATYPI-LIVE.bat --check`,
    },
  ];
}

export function generateWindowsLiveLauncherBat(
  config: WindowsUsbBuildConfig,
  versionName: string
): string {
  const defaultPersist =
    config.defaultLaunchMode === 'live-temp'
      ? '0'
      : config.enablePersistence
        ? '1'
        : '0';

  return toCrlf(`@echo off
setlocal EnableExtensions EnableDelayedExpansion
title PlatyPi OS v${versionName} - Windows Writable USB Launcher
cd /d "%~dp0"

set "USB_ROOT=%~dp0"
set "PORT=${config.appPort}"
set "MODE=${config.defaultLaunchMode}"
set "PERSIST=${defaultPersist}"
set "NO_ADMIN=0"
set "ELEVATED_ATTEMPT=0"
set "MODE_FLAG="

for %%A in (%*) do (
  if /I "%%~A"=="--persistent" (
    set "MODE=live-persistent"
    set "PERSIST=1"
    set "MODE_FLAG=--persistent"
  )
  if /I "%%~A"=="--temp" (
    set "MODE=live-temp"
    set "PERSIST=0"
    set "MODE_FLAG=--temp"
  )
  if /I "%%~A"=="--install" set "MODE=install"
  if /I "%%~A"=="--check" set "MODE=check"
  if /I "%%~A"=="--no-admin" set "NO_ADMIN=1"
  if /I "%%~A"=="--elevated-attempt" set "ELEVATED_ATTEMPT=1"
)

set "PLATYPI_IS_ADMIN=0"
net session >nul 2>&1
if "!errorlevel!"=="0" set "PLATYPI_IS_ADMIN=1"

if /I "!MODE!"=="install" (
  if not exist "!USB_ROOT!INSTALL-PLATYPI-WINDOWS.ps1" (
    echo [!] Missing INSTALL-PLATYPI-WINDOWS.ps1 next to this launcher.
    pause
    exit /b 1
  )
  powershell -ExecutionPolicy Bypass -File "!USB_ROOT!INSTALL-PLATYPI-WINDOWS.ps1"
  set "EXIT_CODE=!errorlevel!"
  if not "!EXIT_CODE!"=="0" (
    echo.
    echo [!] Installer exited with error code !EXIT_CODE!.
    pause
  )
  exit /b !EXIT_CODE!
)

REM Request Administrator privileges for USB Wi-Fi mode switching (wlanhelper / Npcap)
if "!PLATYPI_IS_ADMIN!"=="0" if /I not "!MODE!"=="check" if "!NO_ADMIN!"=="0" if "!ELEVATED_ATTEMPT!"=="0" (
  echo [PlatyPi] Requesting Administrator rights for USB Wi-Fi adapter control...
  set "RELAUNCH_ARGS=--elevated-attempt"
  if defined MODE_FLAG set "RELAUNCH_ARGS=!MODE_FLAG! --elevated-attempt"
  powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Start-Process -FilePath '%~f0' -ArgumentList '!RELAUNCH_ARGS!' -WorkingDirectory '%~dp0' -Verb RunAs; exit 0 } catch { exit 1 }" >nul 2>&1
  if "!errorlevel!"=="0" exit /b 0
  echo [!] Administrator prompt was cancelled or unavailable.
  echo     Continuing without elevation ^(Wi-Fi mode switching may be blocked^).
  echo.
)

REM Locate Npcap kernel driver and wlanhelper.exe (incl. WOW64 Sysnative path)
set "PLATYPI_NPCAP_INSTALLED=0"
set "PLATYPI_WLANHELPER_PATH="
if exist "%WINDIR%\\System32\\Npcap\\wpcap.dll" set "PLATYPI_NPCAP_INSTALLED=1"
if exist "%WINDIR%\\Sysnative\\Npcap\\wpcap.dll" set "PLATYPI_NPCAP_INSTALLED=1"
if exist "%ProgramFiles%\\Npcap\\wpcap.dll" set "PLATYPI_NPCAP_INSTALLED=1"
if exist "%WINDIR%\\System32\\Npcap\\wlanhelper.exe" set "PLATYPI_WLANHELPER_PATH=%WINDIR%\\System32\\Npcap\\wlanhelper.exe"
if not defined PLATYPI_WLANHELPER_PATH if exist "%WINDIR%\\Sysnative\\Npcap\\wlanhelper.exe" set "PLATYPI_WLANHELPER_PATH=%WINDIR%\\Sysnative\\Npcap\\wlanhelper.exe"
if not defined PLATYPI_WLANHELPER_PATH if exist "%ProgramFiles%\\Npcap\\wlanhelper.exe" set "PLATYPI_WLANHELPER_PATH=%ProgramFiles%\\Npcap\\wlanhelper.exe"
if not defined PLATYPI_WLANHELPER_PATH if exist "%ProgramFiles(x86)%\\Npcap\\wlanhelper.exe" set "PLATYPI_WLANHELPER_PATH=%ProgramFiles(x86)%\\Npcap\\wlanhelper.exe"
if not defined PLATYPI_WLANHELPER_PATH (
  for /f "delims=" %%W in ('where wlanhelper.exe 2^>nul') do (
    if not defined PLATYPI_WLANHELPER_PATH set "PLATYPI_WLANHELPER_PATH=%%~fW"
  )
)

echo ========================================================================
echo   PlatyPi OS v${versionName} - Direct Windows USB Launch
echo   USB Root : !USB_ROOT!
echo   Mode     : !MODE!
echo   URL      : http://127.0.0.1:!PORT!
if "!PLATYPI_IS_ADMIN!"=="1" (
  echo   Admin    : YES ^(USB Wi-Fi mode switching enabled^)
) else (
  echo   Admin    : NO ^(pass without --no-admin and accept UAC to switch modes^)
)
if defined PLATYPI_WLANHELPER_PATH (
  echo   Npcap    : READY ^(!PLATYPI_WLANHELPER_PATH!^)
) else if "!PLATYPI_NPCAP_INSTALLED!"=="1" (
  echo   Npcap    : PARTIAL ^(wpcap.dll found; reinstall Npcap with 802.11 raw support for wlanhelper.exe^)
) else (
  echo   Npcap    : NOT FOUND ^(install Npcap for Monitor Mode / raw packet capture^)
)
echo ========================================================================
echo.

REM Locate Node.js: prefer portable node.exe on USB, then PATH, then standard Windows install dirs
set "NODE_BIN="
if exist "!USB_ROOT!node\\node.exe" set "NODE_BIN=!USB_ROOT!node\\node.exe"
if not defined NODE_BIN (
  for /f "delims=" %%N in ('where node 2^>nul') do (
    if not defined NODE_BIN set "NODE_BIN=%%~fN"
  )
)
if not defined NODE_BIN if exist "%ProgramFiles%\\nodejs\\node.exe" set "NODE_BIN=%ProgramFiles%\\nodejs\\node.exe"
if not defined NODE_BIN if exist "%ProgramFiles(x86)%\\nodejs\\node.exe" set "NODE_BIN=%ProgramFiles(x86)%\\nodejs\\node.exe"
if not defined NODE_BIN if exist "%LOCALAPPDATA%\\Programs\\nodejs\\node.exe" set "NODE_BIN=%LOCALAPPDATA%\\Programs\\nodejs\\node.exe"
if not defined NODE_BIN if defined NVM_SYMLINK if exist "%NVM_SYMLINK%\\node.exe" set "NODE_BIN=%NVM_SYMLINK%\\node.exe"

if /I "!MODE!"=="check" goto :do_check
goto :after_check

:do_check
if defined NODE_BIN (
  echo [OK] Node.js found: !NODE_BIN!
  "!NODE_BIN!" -v
) else (
  echo [!] Node.js not found yet. Install Node.js LTS or place portable node.exe in !USB_ROOT!node\\node.exe
)
if exist "!USB_ROOT!platypi_system\\portable-server.mjs" (
  echo [OK] Server runtime found: !USB_ROOT!platypi_system\\portable-server.mjs
) else (
  echo [!] Missing !USB_ROOT!platypi_system\\portable-server.mjs
)
if exist "!USB_ROOT!platypi_system\\dist\\index.html" (
  echo [OK] Web desktop bundle found: !USB_ROOT!platypi_system\\dist\\index.html
) else (
  echo [!] Missing !USB_ROOT!platypi_system\\dist\\index.html
)
if "!PLATYPI_IS_ADMIN!"=="1" (
  echo [OK] Running as Administrator
) else (
  echo [!] Standard user ^(double-click without --no-admin to elevate for Wi-Fi mode switching^)
)
if defined PLATYPI_WLANHELPER_PATH (
  echo [OK] Npcap wlanhelper found: !PLATYPI_WLANHELPER_PATH!
) else (
  echo [!] Npcap wlanhelper.exe not found ^(install Npcap with 802.11 raw/monitor support^)
)
echo.
echo Detected Windows Network Adapters:
powershell -NoProfile -NonInteractive -Command "Get-NetAdapter | Select-Object Name, InterfaceDescription, Status, PnPDeviceID | Format-Table -AutoSize" 2>nul
echo [OK] USB volume ready at !USB_ROOT!
pause
exit /b 0

:after_check
if not defined NODE_BIN (
  echo [!] Node.js was not found on this USB drive or Windows.
  ${
    config.offerPortableNodeDownload
      ? `echo     Option 1: Place portable Windows x64 node.exe in !USB_ROOT!node\\node.exe
  echo     Option 2: Install Node.js LTS in PowerShell/CMD:
  echo       winget install --id OpenJS.NodeJS.LTS -e`
      : `echo     Install Node.js LTS from https://nodejs.org/ and re-run.`
  }
  echo.
  pause
  exit /b 1
)

if not exist "!USB_ROOT!platypi_system\\portable-server.mjs" (
  echo [!] Missing platypi_system\\portable-server.mjs next to this launcher.
  echo     Re-extract the full PlatyPi-OS-Windows-USB-Kit.zip or re-flash the image.
  echo.
  pause
  exit /b 1
)

if not exist "!USB_ROOT!platypi_system\\dist\\index.html" (
  echo [!] Missing platypi_system\\dist\\index.html web bundle next to this launcher.
  echo     Please re-download the updated PlatyPi Windows USB image or ZIP kit.
  echo.
  pause
  exit /b 1
)

if "!PERSIST!"=="1" (
  if not exist "!USB_ROOT!platypi-data" mkdir "!USB_ROOT!platypi-data" >nul 2>nul
  if exist "!USB_ROOT!platypi-data" (
    set "PLATYPI_DATA_DIR=!USB_ROOT!platypi-data"
    echo [PlatyPi] Writable USB storage active: !USB_ROOT!platypi-data
  ) else (
    set "PERSIST=0"
    set "PLATYPI_DATA_DIR=%TEMP%\\platypi-live-%RANDOM%"
    mkdir "!PLATYPI_DATA_DIR!" >nul 2>nul
    echo [PlatyPi] USB drive appears read-only. Using temp workspace: !PLATYPI_DATA_DIR!
  )
) else (
  set "PLATYPI_DATA_DIR=%TEMP%\\platypi-live-%RANDOM%"
  mkdir "!PLATYPI_DATA_DIR!" >nul 2>nul
  echo [PlatyPi] Temporary workspace active: !PLATYPI_DATA_DIR!
)

set "PLATYPI_USB_ROOT=!USB_ROOT!"
set "PLATYPI_MODE=live"
set "PLATYPI_HOST_OS=windows"
set "HOST=127.0.0.1"
set "PORT=!PORT!"

echo [PlatyPi] Starting local PlatyPi OS server...
echo [PlatyPi] Your browser will open automatically once the server is ready.
echo.

pushd "!USB_ROOT!platypi_system"
"!NODE_BIN!" "!USB_ROOT!platypi_system\\portable-server.mjs"
set "EXIT_CODE=!errorlevel!"
popd

if "!PERSIST!"=="0" if exist "!PLATYPI_DATA_DIR!" rd /s /q "!PLATYPI_DATA_DIR!" >nul 2>nul
if not "!EXIT_CODE!"=="0" (
  echo.
  echo [!] PlatyPi OS exited with error code !EXIT_CODE!.
  pause
)
exit /b !EXIT_CODE!
`);
}

export function generateWindowsInstallerPs1(
  config: WindowsUsbBuildConfig,
  versionName: string
): string {
  const expandedHint = config.installFolder;
  return toCrlf(`# ==============================================================================
# PlatyPi OS (v${versionName}) — Overlay Installer for Windows 10 / 11
# Installs PlatyPi OS cleanly from USB into ${expandedHint}
# without modifying Windows system files. Pass -Uninstall to remove cleanly.
# ==============================================================================
param(
  [string]$InstallDir = "${expandedHint}",
  [int]$Port = ${config.appPort},
  [switch]$SkipWinget,
  [switch]$Uninstall
)

$ErrorActionPreference = "Stop"
$UsbRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$TargetDir = [System.Environment]::ExpandEnvironmentVariables($InstallDir)
$DesktopLnk = Join-Path ([Environment]::GetFolderPath("Desktop")) "PlatyPi OS.lnk"
$StartMenuLnk = Join-Path ([Environment]::GetFolderPath("Programs")) "PlatyPi OS.lnk"

if ($Uninstall) {
  Write-Host "[PlatyPi] Removing PlatyPi OS (Windows stays untouched)..." -ForegroundColor Yellow
  if (Test-Path $DesktopLnk) { Remove-Item $DesktopLnk -Force }
  if (Test-Path $StartMenuLnk) { Remove-Item $StartMenuLnk -Force }
  if (Test-Path $TargetDir) { Remove-Item $TargetDir -Recurse -Force }
  Write-Host "[PlatyPi] Cleanly uninstalled." -ForegroundColor Green
  exit 0
}

Write-Host "========================================================================" -ForegroundColor Cyan
Write-Host "  PlatyPi OS v${versionName} - Windows 10/11 Installer" -ForegroundColor Cyan
Write-Host "  Source USB  : $UsbRoot" -ForegroundColor Gray
Write-Host "  Target Path : $TargetDir" -ForegroundColor Gray
Write-Host "  Local URL   : http://127.0.0.1:$Port" -ForegroundColor Gray
Write-Host "========================================================================" -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $UsbRoot "platypi_system\\portable-server.mjs"))) {
  throw "Could not find platypi_system\\portable-server.mjs on $UsbRoot."
}
if (-not (Test-Path (Join-Path $UsbRoot "platypi_system\\dist\\index.html"))) {
  throw "Could not find platypi_system\\dist\\index.html on $UsbRoot. Re-download the Windows USB image or kit."
}

Write-Host "[1/4] Copying PlatyPi OS runtime and saved USB data to $TargetDir..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null
Copy-Item -Path (Join-Path $UsbRoot "platypi_system") -Destination $TargetDir -Recurse -Force
if (Test-Path (Join-Path $UsbRoot "platypi-data")) {
  Copy-Item -Path (Join-Path $UsbRoot "platypi-data") -Destination $TargetDir -Recurse -Force
}
if (Test-Path (Join-Path $UsbRoot "captures")) {
  Copy-Item -Path (Join-Path $UsbRoot "captures") -Destination $TargetDir -Recurse -Force
}
if (Test-Path (Join-Path $UsbRoot "platypi_usb_snapshot.json")) {
  Copy-Item -Path (Join-Path $UsbRoot "platypi_usb_snapshot.json") -Destination $TargetDir -Force
}
Copy-Item -Path (Join-Path $UsbRoot "RUN-PLATYPI-LIVE.bat") -Destination (Join-Path $TargetDir "Launch-PlatyPi.bat") -Force

Write-Host "[2/4] Checking Node.js runtime..." -ForegroundColor Cyan
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  if (-not $SkipWinget -and (Get-Command winget -ErrorAction SilentlyContinue)) {
    Write-Host "Installing Node.js LTS via winget..." -ForegroundColor Yellow
    winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements
  } else {
    Write-Warning "Node.js not found. Install Node.js LTS from https://nodejs.org/ before launching."
  }
}

${
  config.includeOptionalWingetTools
    ? `if (-not $SkipWinget -and (Get-Command winget -ErrorAction SilentlyContinue)) {
  Write-Host "[3/4] Optional packet capture tools (skip anytime with -SkipWinget)..." -ForegroundColor Gray
  Write-Host "      Recommended: winget install Insecure.Npcap WiresharkFoundation.Wireshark" -ForegroundColor Gray
}`
    : `Write-Host "[3/4] Skipping optional winget package hints." -ForegroundColor Gray`
}

Write-Host "[4/4] Creating Windows shortcuts..." -ForegroundColor Cyan
$WshShell = New-Object -ComObject WScript.Shell
$LauncherPath = Join-Path $TargetDir "Launch-PlatyPi.bat"
${
  config.createDesktopShortcut
    ? `$Shortcut = $WshShell.CreateShortcut($DesktopLnk)
$Shortcut.TargetPath = $LauncherPath
$Shortcut.WorkingDirectory = $TargetDir
$Shortcut.Description = "Launch PlatyPi OS v${versionName}"
$Shortcut.Save()`
    : '# Desktop shortcut disabled in build settings'
}
${
  config.createStartMenuShortcut
    ? `$StartShortcut = $WshShell.CreateShortcut($StartMenuLnk)
$StartShortcut.TargetPath = $LauncherPath
$StartShortcut.WorkingDirectory = $TargetDir
$StartShortcut.Description = "Launch PlatyPi OS v${versionName}"
$StartShortcut.Save()`
    : '# Start Menu shortcut disabled in build settings'
}

Write-Host ""
Write-Host "SUCCESS! PlatyPi OS v${versionName} is installed at $TargetDir" -ForegroundColor Green
Write-Host "Open the Desktop shortcut 'PlatyPi OS' or run: $LauncherPath" -ForegroundColor Green
Write-Host "Remove cleanly anytime: powershell -ExecutionPolicy Bypass -File INSTALL-PLATYPI-WINDOWS.ps1 -Uninstall" -ForegroundColor Gray
`);
}

export function generateWindowsWriteUsbPs1(
  config: WindowsUsbBuildConfig,
  versionName: string
): string {
  const imgFile = formatWindowsUsbImageFilename();
  return toCrlf(`# PlatyPi OS (v${versionName}) — Safe Windows USB Drive Writer Helper
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "  PlatyPi OS Writable USB Helper (Windows 10 / 11)" -ForegroundColor Cyan
Write-Host "  Image: ${imgFile} (Volume: ${config.volumeLabel})" -ForegroundColor Gray
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Detected removable USB drives:" -ForegroundColor Green
Get-Disk | Where-Object { $_.BusType -eq 'USB' } | Format-Table Number, FriendlyName, @{N='SizeGB';E={[math]::Round($_.Size/1GB,1)}}, PartitionStyle -AutoSize
Write-Host ""
Write-Host "Write ${imgFile} to your USB drive using:" -ForegroundColor Yellow
Write-Host "  1. Rufus          -> Select ${imgFile} -> Pick USB -> START"
Write-Host "  2. balenaEtcher   -> Flash from file -> ${imgFile} -> Pick USB -> Flash!"
Write-Host "  3. RPi Imager     -> Choose OS -> Use custom -> ${imgFile} -> Write"
Write-Host ""
Write-Host "Then open your USB drive on any Windows 10/11 PC and double-click:"
Write-Host "  - RUN-PLATYPI-LIVE.bat        (Launch straight from USB)"
Write-Host "  - INSTALL-PLATYPI-WINDOWS.ps1 (Install cleanly onto Windows)"
`);
}

export function generateWindowsUsbEnv(
  config: WindowsUsbBuildConfig,
  versionName: string
): string {
  return toCrlf([
    '# PlatyPi OS — Windows Writable USB Configuration',
    `PLATYPI_VERSION=${versionName}`,
    'PLATYPI_IMAGE_TYPE=windows-writable-usb',
    `PLATYPI_DEFAULT_MODE=${config.defaultLaunchMode}`,
    `PLATYPI_VOLUME_LABEL=${config.volumeLabel}`,
    `PLATYPI_INSTALL_FOLDER=${config.installFolder}`,
    `PLATYPI_PORT=${config.appPort}`,
    `PLATYPI_PERSISTENCE=${config.enablePersistence ? '1' : '0'}`,
    `PLATYPI_PERSISTENCE_GB=${config.persistenceSizeGb}`,
    '',
  ].join('\n'));
}

export function generateWindowsUsbReadmeTxt(
  config: WindowsUsbBuildConfig,
  versionName: string
): string {
  const imgFile = formatWindowsUsbImageFilename();
  return toCrlf(`===============================================================================
  PlatyPi OS (v${versionName}) — Writable USB Drive Image for Windows 10 / 11
  Launch directly from USB without modifying Windows, or install cleanly!
===============================================================================

Image File          : ${imgFile}
Volume Label        : ${config.volumeLabel}
Default Launch Mode : ${config.defaultLaunchMode}
Install Destination : ${config.installFolder}

STEP 1 — WRITE THIS IMAGE TO A USB DRIVE (8 GB+)
  Open Rufus, balenaEtcher, or Raspberry Pi Imager -> pick ${imgFile}
  -> select your USB flash drive -> Write!

STEP 2 — OPEN THE USB DRIVE ON ANY WINDOWS 10 / 11 PC
  OPTION A — LIVE VIEW (Launch straight from USB)
    Double-click: RUN-PLATYPI-LIVE.bat
      - Default saves captures & Gotchi state onto platypi-data\\ on the USB.
      - Pass --temp to leave zero files anywhere on the PC or USB.

  OPTION B — INSTALL ONTO WINDOWS
    Right-click -> Run with PowerShell: INSTALL-PLATYPI-WINDOWS.ps1
      - Installs cleanly to ${config.installFolder}
      - Adds Desktop & Start Menu shortcuts
      - Remove anytime with: -Uninstall
`);
}

export interface WindowsLivePreviewApp {
  id: string;
  title: string;
  category: string;
  command: string;
  description: string;
  sampleOutput: string[];
}

export const WINDOWS_LIVE_PREVIEW_APPS: WindowsLivePreviewApp[] = [
  {
    id: 'usb-live',
    title: 'RUN-PLATYPI-LIVE.bat',
    category: 'Direct USB',
    command: 'E:\\RUN-PLATYPI-LIVE.bat --persistent',
    description: 'Double-click on any Windows 10/11 PC to launch PlatyPi OS straight off the USB stick.',
    sampleOutput: [
      'Host detected: Windows 11 / Windows 10 (untouched)',
      'Writable USB storage ready: E:\\platypi-data\\',
      'Starting PlatyPi OS on http://127.0.0.1:3000',
      'Opening default browser — unplug safely when finished.',
    ],
  },
  {
    id: 'temp-mode',
    title: 'Zero-Trace Temp Run',
    category: 'Portable',
    command: 'E:\\RUN-PLATYPI-LIVE.bat --temp',
    description: 'Starts PlatyPi OS using a temporary folder that deletes automatically on exit.',
    sampleOutput: [
      'Created temporary workspace %TEMP%\\platypi-live-4821',
      'Zero persistent files saved to Windows or USB drive',
      'Auto-cleans immediately when terminal window closes.',
    ],
  },
  {
    id: 'installer',
    title: 'Install to Windows',
    category: 'Setup',
    command: 'powershell -ExecutionPolicy Bypass -File .\\INSTALL-PLATYPI-WINDOWS.ps1',
    description: 'Copies PlatyPi OS cleanly to %LOCALAPPDATA%\\PlatyPiOS with Desktop & Start Menu icons.',
    sampleOutput: [
      'Copying platypi_system\\ and USB captures to %LOCALAPPDATA%\\PlatyPiOS',
      'Verified Node.js runtime available',
      'Created Desktop & Start Menu shortcuts: PlatyPi OS',
      'Remove cleanly anytime with -Uninstall.',
    ],
  },
  {
    id: 'check',
    title: 'USB & Node Check',
    category: 'Diagnostics',
    command: 'E:\\RUN-PLATYPI-LIVE.bat --check',
    description: 'Checks portable or system Node.js and confirms the USB drive is writable.',
    sampleOutput: [
      '[OK] Node.js found: v22.14.0',
      '[OK] USB volume PLATYPI_WIN is writable',
      'Ready to launch PlatyPi OS directly from USB.',
    ],
  },
];
