/**
 * PlatyPi Native Windows Desktop Application Engine
 *
 * Pure TypeScript generator for:
 *  - Persistent Windows desktop configuration (`platypi-windows-config.json`)
 *  - Transparent, Windows Defender-friendly native PowerShell launcher (`WINDOWS_NATIVE_POWERSHELL_SCRIPT`)
 *    supporting Edge/Chrome WebView2-style chromeless `--app=` windows, real online connectivity/update checks,
 *    optional LAN binding for Android/Pi 5 pairing, Desktop & Start Menu shortcuts, and honest OS tool checks
 *    (OpenSSH, Npcap, Wireshark/tshark, USB serial COM ports for Heltec T114 / BLE / MCU gear).
 *  - Full Windows Install (`Install-PlatyPi-Windows.ps1`), Uninstall (`Uninstall-PlatyPi-Windows.ps1`),
 *    and ready-to-build Electron + System Tray wrapper kit (`electron/main.cjs`, `preload.cjs`, `package.json`,
 *    `electron-builder.yml`) for creating a signed NSIS Windows installer.
 */

import { normalizeOnlineServerOrigin } from './hybridConnectivityEngine.ts';

export type WindowsWindowMode = 'native-window' | 'browser-tab';

export interface WindowsAppConfig {
  appMode: WindowsWindowMode;
  launchFullscreen: boolean;
  createDesktopShortcut: boolean;
  createStartMenuShortcut: boolean;
  checkOnlineUpdates: boolean;
  onlineServerOrigin: string;
  bindLan: boolean;
  preferredPort: number;
  autoDetectPi5: boolean;
}

export interface WindowsAppCapability {
  id: string;
  title: string;
  detail: string;
  mode: 'online' | 'native' | 'hybrid';
}

export interface WindowsWrapperFile {
  path: string;
  content: string;
}

export const PLATYPI_WINDOWS_CONFIG_STORAGE_KEY = 'platypi_windows_app_config_v1';

export const DEFAULT_WINDOWS_APP_CONFIG: WindowsAppConfig = {
  appMode: 'native-window',
  launchFullscreen: false,
  createDesktopShortcut: true,
  createStartMenuShortcut: true,
  checkOnlineUpdates: true,
  onlineServerOrigin: '',
  bindLan: false,
  preferredPort: 3000,
  autoDetectPi5: true,
};

export const WINDOWS_APP_CAPABILITIES: WindowsAppCapability[] = [
  {
    id: 'native-window',
    title: 'Dedicated Native App Window',
    detail:
      'Launches inside a chromeless Edge/Chrome app window with its own profile, taskbar icon, and optional fullscreen kiosk mode.',
    mode: 'native',
  },
  {
    id: 'online-hybrid',
    title: 'Full Online & Offline Hybrid Engine',
    detail:
      'Connects directly to your live server URL, online APIs, and release update checks when internet is available, with automatic offline fallback.',
    mode: 'online',
  },
  {
    id: 'shortcuts-protocol',
    title: 'Desktop, Start Menu & Uninstall',
    detail:
      'Installs clean Windows shortcuts pointing to Start-PlatyPi.bat (or optional PlatyPi.exe), registers platypi:// links, and includes a clean uninstaller.',
    mode: 'native',
  },
  {
    id: 'windows-hw-probe',
    title: 'Honest Windows Hardware & Tool Check',
    detail:
      'Checks real Windows OpenSSH, Npcap, Wireshark/tshark, and plugged USB serial COM ports (Heltec T114 / BLE / MCU dongles) on launch.',
    mode: 'hybrid',
  },
  {
    id: 'lan-phone-bridge',
    title: 'Android Phone & Pi 5 LAN Bridge',
    detail:
      'Optional LAN binding lets your Android phone use your Windows PC PlatyPi workspace over Wi-Fi while probing Pi 5 at 10.42.0.1 / 10.55.0.1.',
    mode: 'online',
  },
  {
    id: 'electron-tray-kit',
    title: 'System Tray & NSIS Installer Kit',
    detail:
      'Includes ready-to-build Electron main/preload scripts and electron-builder.yml for packaging a standalone tray-enabled Windows installer.',
    mode: 'native',
  },
];

export function clampWindowsPort(raw: unknown, fallback = 3000): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const rounded = Math.round(n);
  if (rounded < 1024 || rounded > 65535) return fallback;
  return rounded;
}

export function normalizeWindowsAppConfig(raw: unknown): WindowsAppConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_WINDOWS_APP_CONFIG };
  }
  const obj = raw as Record<string, unknown>;
  const appMode: WindowsWindowMode =
    obj.appMode === 'browser-tab' ? 'browser-tab' : 'native-window';
  const rawOrigin = typeof obj.onlineServerOrigin === 'string' ? obj.onlineServerOrigin : '';
  const safeOrigin = normalizeOnlineServerOrigin(rawOrigin);

  return {
    appMode,
    launchFullscreen:
      typeof obj.launchFullscreen === 'boolean'
        ? obj.launchFullscreen
        : DEFAULT_WINDOWS_APP_CONFIG.launchFullscreen,
    createDesktopShortcut:
      typeof obj.createDesktopShortcut === 'boolean'
        ? obj.createDesktopShortcut
        : DEFAULT_WINDOWS_APP_CONFIG.createDesktopShortcut,
    createStartMenuShortcut:
      typeof obj.createStartMenuShortcut === 'boolean'
        ? obj.createStartMenuShortcut
        : DEFAULT_WINDOWS_APP_CONFIG.createStartMenuShortcut,
    checkOnlineUpdates:
      typeof obj.checkOnlineUpdates === 'boolean'
        ? obj.checkOnlineUpdates
        : DEFAULT_WINDOWS_APP_CONFIG.checkOnlineUpdates,
    onlineServerOrigin: safeOrigin,
    bindLan:
      typeof obj.bindLan === 'boolean' ? obj.bindLan : DEFAULT_WINDOWS_APP_CONFIG.bindLan,
    preferredPort: clampWindowsPort(obj.preferredPort, DEFAULT_WINDOWS_APP_CONFIG.preferredPort),
    autoDetectPi5:
      typeof obj.autoDetectPi5 === 'boolean'
        ? obj.autoDetectPi5
        : DEFAULT_WINDOWS_APP_CONFIG.autoDetectPi5,
  };
}

export function loadStoredWindowsAppConfig(): WindowsAppConfig {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_WINDOWS_APP_CONFIG };
  }
  try {
    if (!window.localStorage) {
      return { ...DEFAULT_WINDOWS_APP_CONFIG };
    }
    const raw = window.localStorage.getItem(PLATYPI_WINDOWS_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_WINDOWS_APP_CONFIG };
    return normalizeWindowsAppConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_WINDOWS_APP_CONFIG };
  }
}

export function saveStoredWindowsAppConfig(config: WindowsAppConfig): void {
  if (typeof window === 'undefined') return;
  try {
    if (!window.localStorage) return;
    window.localStorage.setItem(
      PLATYPI_WINDOWS_CONFIG_STORAGE_KEY,
      JSON.stringify(normalizeWindowsAppConfig(config))
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export interface WindowsKitDownloadOptions {
  includeExe?: boolean;
}

/**
 * Generates a query string for `/api/windows-app-kit` reflecting the user's exact Windows settings.
 * Pass `{ includeExe: false }` to request the Defender-safe `.exe`-free plain-text kit.
 */
export function buildWindowsKitDownloadPath(
  config: WindowsAppConfig,
  options?: WindowsKitDownloadOptions
): string {
  const safe = normalizeWindowsAppConfig(config);
  const params = new URLSearchParams();
  params.set('appMode', safe.appMode);
  params.set('fullscreen', safe.launchFullscreen ? '1' : '0');
  params.set('desktopShortcut', safe.createDesktopShortcut ? '1' : '0');
  params.set('startMenuShortcut', safe.createStartMenuShortcut ? '1' : '0');
  params.set('checkUpdates', safe.checkOnlineUpdates ? '1' : '0');
  params.set('bindLan', safe.bindLan ? '1' : '0');
  params.set('port', String(safe.preferredPort));
  params.set('autoDetectPi5', safe.autoDetectPi5 ? '1' : '0');
  if (safe.onlineServerOrigin) {
    params.set('onlineUrl', safe.onlineServerOrigin);
  }
  if (options?.includeExe === false) {
    params.set('includeExe', '0');
  }
  return `/api/windows-app-kit?${params.toString()}`;
}

/**
 * Clean, plain-text Windows PowerShell launcher embedded inside `PlatyPi.exe` and
 * shipped standalone in the Windows Native App Kit.
 *
 * Features:
 *  - Extracts embedded overlay ZIP when `platypi_system` isn't next to `PlatyPi.exe`
 *  - Reads/writes `%LOCALAPPDATA%\PlatyPi\platypi-windows-config.json`
 *  - Checks real online status / optional remote update manifest without faking connectivity
 *  - Reports real Windows OpenSSH, Npcap, Wireshark/tshark, and COM serial ports
 *  - Launches a dedicated chromeless Microsoft Edge / Chrome `--app=` native window
 *  - Optionally creates Desktop & Start Menu `.lnk` shortcuts pointing to `PlatyPi.exe`
 */
export function buildWindowsNativeLauncherScript(overrides?: Partial<WindowsAppConfig>): string {
  const cfg = normalizeWindowsAppConfig(overrides ?? DEFAULT_WINDOWS_APP_CONFIG);
  const cfgJson = JSON.stringify(cfg).replace(/'/g, "''");

  return [
    '$ErrorActionPreference = "Stop"',
    '$ProgressPreference = "SilentlyContinue"',
    'try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch {}',
    'try {',
    '  Write-Host ""',
    '  Write-Host "  ============================================================" -ForegroundColor Cyan',
    '  Write-Host "    PlatyPi Native Windows App — Online & Local Launcher" -ForegroundColor Cyan',
    '  Write-Host "  ============================================================" -ForegroundColor Cyan',
    '  $self = $env:PLATYPI_SELF',
    '  if (-not $self -or -not (Test-Path -LiteralPath $self)) {',
    '    $self = Join-Path $PSScriptRoot "PlatyPi.exe"',
    '  }',
    '  $base = if ($self -and (Test-Path -LiteralPath $self)) { Split-Path -Parent $self } else { $PSScriptRoot }',
    '  if (-not $base) { $base = Join-Path $env:LOCALAPPDATA "PlatyPi" }',
    '  $sys = Join-Path $base "platypi_system"',
    '  $appData = Join-Path $env:LOCALAPPDATA "PlatyPi"',
    '  New-Item -ItemType Directory -Path $appData -Force | Out-Null',
    '  $cfgPath = Join-Path $appData "platypi-windows-config.json"',
    `  $defaultCfgJson = '${cfgJson}'`,
    '  if (-not (Test-Path -LiteralPath $cfgPath)) {',
    '    Set-Content -LiteralPath $cfgPath -Value $defaultCfgJson -Encoding UTF8',
    '  }',
    '  $cfg = Get-Content -LiteralPath $cfgPath -Raw | ConvertFrom-Json',
    '  if (-not (Test-Path -LiteralPath (Join-Path $sys "portable-server.mjs")) -or -not (Test-Path -LiteralPath (Join-Path $sys "dist\\index.html"))) {',
    '    if ($self -and (Test-Path -LiteralPath $self)) {',
    '      $fs = [IO.File]::OpenRead($self)',
    '      try {',
    '        if ($fs.Length -lt 32) { throw "Missing embedded PlatyPi bundle." }',
    '        $tail = New-Object byte[] 16',
    '        [void]$fs.Seek(-16, [IO.SeekOrigin]::End)',
    '        [void]$fs.Read($tail, 0, 16)',
    '        $magic = [Text.Encoding]::ASCII.GetString($tail, 4, 12)',
    '        if ($magic -ne "PLATYPI_END!") { throw "PlatyPi.exe has no platypi_system folder nearby and no embedded bundle." }',
    '        $zipLen = [BitConverter]::ToUInt32($tail, 0)',
    '        $zipStart = $fs.Length - 16 - [int64]$zipLen',
    '        if ($zipStart -le 0) { throw "Corrupt PlatyPi overlay offset." }',
    '        try {',
    '          $probe = Join-Path $base ".platypi_write_test"',
    '          [IO.File]::WriteAllText($probe, "ok")',
    '          Remove-Item -LiteralPath $probe -Force',
    '        } catch {',
    '          $base = $appData',
    '        }',
    '        $sys = Join-Path $base "platypi_system"',
    '        $tmpZip = Join-Path $env:TEMP ("platypi_" + [Guid]::NewGuid().ToString("N") + ".zip")',
    '        [void]$fs.Seek($zipStart, [IO.SeekOrigin]::Begin)',
    '        $out = [IO.File]::Create($tmpZip)',
    '        try {',
    '          $buf = New-Object byte[] 65536',
    '          [int64]$rem = $zipLen',
    '          while ($rem -gt 0) {',
    '            $n = $fs.Read($buf, 0, [int][Math]::Min(65536, $rem))',
    '            if ($n -le 0) { break }',
    '            $out.Write($buf, 0, $n)',
    '            $rem -= $n',
    '          }',
    '        } finally { $out.Dispose() }',
    '      } finally { $fs.Dispose() }',
    '      Write-Host "  [1/4] Unpacking PlatyPi onto $base..." -ForegroundColor Gray',
    '      Expand-Archive -LiteralPath $tmpZip -DestinationPath $base -Force',
    '      Remove-Item -LiteralPath $tmpZip -Force -ErrorAction SilentlyContinue',
    '    }',
    '    if (-not (Test-Path -LiteralPath (Join-Path $sys "portable-server.mjs")) -or -not (Test-Path -LiteralPath (Join-Path $sys "dist\\index.html"))) {',
    '      throw "Unpack completed but platypi_system\\dist\\index.html was not found."',
    '    }',
    '  }',
    '  # Create Desktop & Start Menu shortcuts when enabled and running from PlatyPi.exe',
    '  if ($self -and (Test-Path -LiteralPath $self)) {',
    '    try {',
    '      $shell = New-Object -ComObject WScript.Shell',
    '      if ($cfg.createDesktopShortcut -eq $true) {',
    '        $dLnk = Join-Path ([Environment]::GetFolderPath("Desktop")) "PlatyPi.lnk"',
    '        if (-not (Test-Path -LiteralPath $dLnk)) {',
    '          $sc = $shell.CreateShortcut($dLnk); $sc.TargetPath = $self; $sc.WorkingDirectory = $base; $sc.IconLocation = "$self,0"; $sc.Description = "PlatyPi Native Windows App"; $sc.Save()',
    '        }',
    '      }',
    '      if ($cfg.createStartMenuShortcut -eq $true) {',
    '        $sDir = Join-Path ([Environment]::GetFolderPath("Programs")) "PlatyPi"',
    '        New-Item -ItemType Directory -Path $sDir -Force | Out-Null',
    '        $sLnk = Join-Path $sDir "PlatyPi.lnk"',
    '        if (-not (Test-Path -LiteralPath $sLnk)) {',
    '          $sc = $shell.CreateShortcut($sLnk); $sc.TargetPath = $self; $sc.WorkingDirectory = $base; $sc.IconLocation = "$self,0"; $sc.Description = "PlatyPi Native Windows App"; $sc.Save()',
    '        }',
    '      }',
    '    } catch {}',
    '  }',
    '  # Honest Windows OS Hardware & Online Capability Check',
    '  $hasSsh = [bool](Get-Command ssh.exe -ErrorAction SilentlyContinue)',
    '  $hasNpcap = Test-Path -LiteralPath "$env:SystemRoot\\System32\\Npcap"',
    '  $hasTshark = [bool](Get-Command tshark.exe -ErrorAction SilentlyContinue) -or (Test-Path -LiteralPath "$env:ProgramFiles\\Wireshark\\tshark.exe")',
    '  $comPorts = @()',
    '  try { $comPorts = @([System.IO.Ports.SerialPort]::GetPortNames()) } catch {}',
    '  Write-Host ("  [OS] OpenSSH: " + $(if($hasSsh){"Ready"}else{"Not Installed"}) + " | Npcap: " + $(if($hasNpcap){"Ready"}else{"Missing"}) + " | tshark: " + $(if($hasTshark){"Ready"}else{"Missing"}) + " | COM Ports: " + $(if($comPorts.Count -gt 0){$comPorts -join ","}else{"None"})) -ForegroundColor Gray',
    '  $onlineOk = $false',
    '  $onlineTarget = if ($cfg.onlineServerOrigin) { [string]$cfg.onlineServerOrigin } else { "" }',
    '  if ($cfg.checkOnlineUpdates -eq $true -and $onlineTarget) {',
    '    try {',
    '      $u = $onlineTarget.TrimEnd("/") + "/api/release/manifest"',
    '      $resp = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri $u',
    '      if ($resp.StatusCode -eq 200) {',
    '        $onlineOk = $true',
    '        Write-Host ("  [Online] Connected to live server: " + $onlineTarget) -ForegroundColor Green',
    '      }',
    '    } catch {',
    '      Write-Host ("  [Online] Server not reachable right now — running local hybrid mode.") -ForegroundColor Yellow',
    '    }',
    '  }',
    '  $nodeExe = $null',
    '  $bundled = Join-Path $sys "node\\node.exe"',
    '  if (Test-Path -LiteralPath $bundled) { $nodeExe = $bundled }',
    '  else {',
    '    foreach ($cand in @("node.exe", "$env:ProgramFiles\\nodejs\\node.exe", "$env:LOCALAPPDATA\\Programs\\nodejs\\node.exe")) {',
    '      $cmd = Get-Command $cand -ErrorAction SilentlyContinue',
    '      if ($cmd) {',
    '        try {',
    '          $maj = [int]((& $cmd.Source -p "process.versions.node.split(\x27.\x27)[0]") 2>$null)',
    '          if ($maj -ge 18) { $nodeExe = $cmd.Source; break }',
    '        } catch {}',
    '      }',
    '    }',
    '  }',
    '  if (-not $nodeExe) {',
    '    Write-Host "  [2/4] Downloading portable Node.js v22 LTS into $sys\\node..." -ForegroundColor Gray',
    '    $nZip = Join-Path $env:TEMP ("platypi_node_" + [Guid]::NewGuid().ToString("N") + ".zip")',
    '    Invoke-WebRequest -UseBasicParsing -Uri "https://nodejs.org/dist/v22.14.0/node-v22.14.0-win-x64.zip" -OutFile $nZip',
    '    $nTmp = Join-Path $sys "_node_tmp"',
    '    Expand-Archive -LiteralPath $nZip -DestinationPath $nTmp -Force',
    '    $nDir = Get-ChildItem -LiteralPath $nTmp -Directory | Select-Object -First 1',
    '    if (Test-Path -LiteralPath (Join-Path $sys "node")) { Remove-Item -LiteralPath (Join-Path $sys "node") -Recurse -Force }',
    '    Move-Item -LiteralPath $nDir.FullName -Destination (Join-Path $sys "node") -Force',
    '    Remove-Item -LiteralPath $nTmp, $nZip -Recurse -Force -ErrorAction SilentlyContinue',
    '    $nodeExe = $bundled',
    '  }',
    '  $startPort = if ($cfg.preferredPort -and [int]$cfg.preferredPort -ge 1024 -and [int]$cfg.preferredPort -le 65535) { [int]$cfg.preferredPort } else { 3000 }',
    '  $endPort = [Math]::Min(65535, $startPort + 15)',
    '  $port = 0',
    '  $alreadyUp = $false',
    '  for ($p = $startPort; $p -le $endPort; $p++) {',
    '    try {',
    '      $h = Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 -Uri ("http://127.0.0.1:" + $p + "/api/health")',
    '      if ($h.StatusCode -eq 200 -and $h.Content -match \x27"app"\\s*:\\s*"PlatyPi"\x27 -and $h.Content -match \x27"distReady"\\s*:\\s*true\x27) {',
    '        $port = $p; $alreadyUp = $true; break',
    '      }',
    '    } catch {}',
    '  }',
    '  if (-not $alreadyUp) {',
    '    for ($p = $startPort; $p -le $endPort; $p++) {',
    '      try {',
    '        $l = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $p)',
    '        $l.Start(); $l.Stop(); $port = $p; break',
    '      } catch {}',
    '    }',
    '    if ($port -eq 0) { throw ("Ports " + $startPort + "-" + $endPort + " are all in use. Close an existing server and retry.") }',
    '    Write-Host ("  [3/4] Starting PlatyPi runtime on http://127.0.0.1:" + $port + "...") -ForegroundColor Green',
    '    $env:PORT = "$port"; $env:NO_OPEN = "1"',
    '    if ($cfg.bindLan -eq $true) { $env:HOST = "0.0.0.0" } else { $env:HOST = "127.0.0.1" }',
    '    if ($onlineTarget) { $env:PLATYPI_ONLINE_ORIGIN = $onlineTarget }',
    '    $errLog = Join-Path $sys "platypi-server.err.log"',
    '    $outLog = Join-Path $sys "platypi-server.out.log"',
    '    Start-Process -FilePath $nodeExe -ArgumentList "`"$sys\\portable-server.mjs`"" -WorkingDirectory $sys -WindowStyle Hidden -RedirectStandardOutput $outLog -RedirectStandardError $errLog',
    '    for ($i = 0; $i -lt 50; $i++) {',
    '      Start-Sleep -Milliseconds 200',
    '      try {',
    '        $h = Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 -Uri ("http://127.0.0.1:" + $port + "/api/health")',
    '        if ($h.StatusCode -eq 200 -and $h.Content -match \x27"app"\\s*:\\s*"PlatyPi"\x27) { $alreadyUp = $true; break }',
    '      } catch {}',
    '    }',
    '    if (-not $alreadyUp) {',
    '      $details = if (Test-Path -LiteralPath $errLog) { Get-Content -LiteralPath $errLog -Raw } else { "No stderr output." }',
    '      throw ("PlatyPi server did not respond on http://127.0.0.1:" + $port + ". Log: " + $details)',
    '    }',
    '  }',
    '  $appUrl = "http://localhost:" + $port',
    '  if ($cfg.appMode -ne "browser-tab") {',
    '    $edge = @( "$env:ProgramFiles(x86)\\Microsoft\\Edge\\Application\\msedge.exe", "$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe" ) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1',
    '    $chrome = @( "$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe", "$env:ProgramFiles(x86)\\Google\\Chrome\\Application\\chrome.exe", "$env:LOCALAPPDATA\\Google\\Chrome\\Application\\chrome.exe" ) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1',
    '    $browserExe = if ($edge) { $edge } elseif ($chrome) { $chrome } else { $null }',
    '    if ($browserExe) {',
    '      $profileDir = Join-Path $appData "WindowProfile"',
    '      New-Item -ItemType Directory -Path $profileDir -Force | Out-Null',
    '      $winArgs = @("--app=$appUrl", "--user-data-dir=$profileDir", "--no-first-run", "--disable-features=TranslateUI", "--window-size=1360,860")',
    '      if ($cfg.launchFullscreen -eq $true) { $winArgs += "--start-fullscreen" }',
    '      Start-Process -FilePath $browserExe -ArgumentList $winArgs',
    '      Write-Host ("  [4/4] Launched Native Windows App Window -> " + $appUrl) -ForegroundColor Cyan',
    '    } else {',
    '      Start-Process $appUrl',
    '      Write-Host ("  [4/4] Opened default browser -> " + $appUrl) -ForegroundColor Cyan',
    '    }',
    '  } else {',
    '    Start-Process $appUrl',
    '    Write-Host ("  [4/4] Opened browser tab -> " + $appUrl) -ForegroundColor Cyan',
    '  }',
    '  if ($cfg.bindLan -eq $true) {',
    '    Write-Host ("  [LAN] Phone/Pi 5 link enabled on port " + $port + " (allow TCP " + $port + " in Windows Firewall if prompted).") -ForegroundColor Yellow',
    '    try {',
    '      $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -match "^(192\\.168\\.|10\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.|100\\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\\.)" } | Select-Object -ExpandProperty IPAddress -Unique',
    '      foreach ($ip in $ips) {',
    '        Write-Host ("  [Android Link] http://" + $ip + ":" + $port + "/?touch=1&kiosk=1") -ForegroundColor Cyan',
    '      }',
    '    } catch {}',
    '  }',
    '  Start-Sleep -Seconds 2',
    '} catch {',
    '  Write-Host ("  [PlatyPi Error] " + $_.Exception.Message) -ForegroundColor Red',
    '  Read-Host "  Press Enter to close"',
    '}',
    '',
  ].join('\r\n');
}

/**
 * Generates `Install-PlatyPi-Windows.ps1` for permanent user-scoped Windows installation
 * (no Admin rights required): installs to `%LOCALAPPDATA%\PlatyPi`, saves config JSON,
 * registers optional `platypi://` URI scheme in HKCU, creates shortcuts, and launches.
 */
export function buildWindowsInstallScript(config: WindowsAppConfig): string {
  const safe = normalizeWindowsAppConfig(config);
  const cfgJson = JSON.stringify(safe, null, 2).replace(/'/g, "''");

  return [
    '# PlatyPi Full Native Windows Installer (User Scope — No Admin Required)',
    '# Works cleanly with BOTH the .exe-free Defender-Safe Kit and the legacy PlatyPi.exe kit.',
    '$ErrorActionPreference = "Stop"',
    '$appDir = Join-Path $env:LOCALAPPDATA "PlatyPi"',
    'New-Item -ItemType Directory -Path $appDir -Force | Out-Null',
    '$exeSrc = Join-Path $PSScriptRoot "PlatyPi.exe"',
    '$exeDst = Join-Path $appDir "PlatyPi.exe"',
    '$psLauncherSrc = Join-Path $PSScriptRoot "Launch-PlatyPi-Windows.ps1"',
    '$psLauncherDst = Join-Path $appDir "Launch-PlatyPi-Windows.ps1"',
    '$batSrc = Join-Path $PSScriptRoot "Launch-PlatyPi-Window.bat"',
    '$batDst = Join-Path $appDir "Launch-PlatyPi-Window.bat"',
    '$icoSrc = Join-Path $PSScriptRoot "platypi.ico"',
    '$icoDst = Join-Path $appDir "platypi.ico"',
    '$sysSrc = Join-Path $PSScriptRoot "platypi_system"',
    '$sysDst = Join-Path $appDir "platypi_system"',
    '$launchTarget = $null',
    '$iconLocation = $null',
    'if (Test-Path -LiteralPath $sysSrc) {',
    '  if (Test-Path -LiteralPath $sysDst) { Remove-Item -LiteralPath $sysDst -Recurse -Force }',
    '  Copy-Item -LiteralPath $sysSrc -Destination $sysDst -Recurse -Force',
    '  Write-Host "[1/4] Installed platypi_system web & local server bundle to $sysDst" -ForegroundColor Green',
    '}',
    'if (Test-Path -LiteralPath $icoSrc) {',
    '  Copy-Item -LiteralPath $icoSrc -Destination $icoDst -Force',
    '}',
    'if (Test-Path -LiteralPath $psLauncherSrc) {',
    '  Copy-Item -LiteralPath $psLauncherSrc -Destination $psLauncherDst -Force',
    '}',
    'if (Test-Path -LiteralPath $batSrc) {',
    '  Copy-Item -LiteralPath $batSrc -Destination $batDst -Force',
    '}',
    'if (Test-Path -LiteralPath $exeSrc) {',
    '  Unblock-File -LiteralPath $exeSrc -ErrorAction SilentlyContinue',
    '  Copy-Item -LiteralPath $exeSrc -Destination $exeDst -Force',
    '  $launchTarget = $exeDst',
    '  $iconLocation = "$exeDst,0"',
    '  Write-Host "[1/4] Installed PlatyPi.exe to $exeDst" -ForegroundColor Green',
    '} elseif (Test-Path -LiteralPath $batDst) {',
    '  $launchTarget = $batDst',
    '  if (Test-Path -LiteralPath $icoDst) { $iconLocation = $icoDst }',
    '  Write-Host "[1/4] Installed .exe-free Safe Launcher to $appDir" -ForegroundColor Green',
    '} else {',
    '  Write-Host "[!] Neither PlatyPi.exe nor Launch-PlatyPi-Window.bat was found next to this installer script." -ForegroundColor Yellow',
    '}',
    `$cfg = '${cfgJson}'`,
    '$cfgPath = Join-Path $appDir "platypi-windows-config.json"',
    'Set-Content -LiteralPath $cfgPath -Value $cfg -Encoding UTF8',
    'Write-Host "[2/4] Saved native Windows config -> $cfgPath" -ForegroundColor Green',
    'if ($launchTarget -and (Test-Path -LiteralPath $launchTarget)) {',
    '  $shell = New-Object -ComObject WScript.Shell',
    safe.createDesktopShortcut
      ? '  $dLnk = Join-Path ([Environment]::GetFolderPath("Desktop")) "PlatyPi.lnk"; $sc = $shell.CreateShortcut($dLnk); $sc.TargetPath = $launchTarget; $sc.WorkingDirectory = $appDir; if ($iconLocation) { $sc.IconLocation = $iconLocation }; $sc.Description = "PlatyPi Native Windows App"; $sc.Save()'
      : '  Write-Host "  (Desktop shortcut skipped per config)" -ForegroundColor Gray',
    safe.createStartMenuShortcut
      ? '  $sDir = Join-Path ([Environment]::GetFolderPath("Programs")) "PlatyPi"; New-Item -ItemType Directory -Path $sDir -Force | Out-Null; $sLnk = Join-Path $sDir "PlatyPi.lnk"; $sc = $shell.CreateShortcut($sLnk); $sc.TargetPath = $launchTarget; $sc.WorkingDirectory = $appDir; if ($iconLocation) { $sc.IconLocation = $iconLocation }; $sc.Description = "PlatyPi Native Windows App"; $sc.Save()'
      : '  Write-Host "  (Start Menu shortcut skipped per config)" -ForegroundColor Gray',
    '  # Register platypi:// custom URI scheme under HKCU',
    '  $proto = "HKCU:\\Software\\Classes\\platypi"',
    '  New-Item -Path $proto -Force | Out-Null',
    '  Set-ItemProperty -Path $proto -Name "(Default)" -Value "URL:PlatyPi Protocol"',
    '  Set-ItemProperty -Path $proto -Name "URL Protocol" -Value ""',
    '  $cmdKey = Join-Path $proto "shell\\open\\command"',
    '  New-Item -Path $cmdKey -Force | Out-Null',
    '  Set-ItemProperty -Path $cmdKey -Name "(Default)" -Value ("`"" + $launchTarget + "`" `"%1`"")',
    '  Write-Host "[3/4] Shortcuts & platypi:// protocol registered." -ForegroundColor Green',
    '  Write-Host "[4/4] Launching PlatyPi Native Windows App..." -ForegroundColor Cyan',
    '  if (Test-Path -LiteralPath $psLauncherDst) {',
    '    & $psLauncherDst',
    '  } else {',
    '    Start-Process -FilePath $launchTarget',
    '  }',
    '}',
    '',
  ].join('\r\n');
}

export function buildWindowsUninstallScript(): string {
  return [
    '# PlatyPi Native Windows Uninstaller',
    '$ErrorActionPreference = "Continue"',
    '$dLnk = Join-Path ([Environment]::GetFolderPath("Desktop")) "PlatyPi.lnk"',
    'if (Test-Path -LiteralPath $dLnk) { Remove-Item -LiteralPath $dLnk -Force; Write-Host "Removed Desktop shortcut." }',
    '$sDir = Join-Path ([Environment]::GetFolderPath("Programs")) "PlatyPi"',
    'if (Test-Path -LiteralPath $sDir) { Remove-Item -LiteralPath $sDir -Recurse -Force; Write-Host "Removed Start Menu folder." }',
    'if (Test-Path "HKCU:\\Software\\Classes\\platypi") { Remove-Item "HKCU:\\Software\\Classes\\platypi" -Recurse -Force; Write-Host "Removed platypi:// protocol handler." }',
    'Write-Host ""',
    'Write-Host "App data in $env:LOCALAPPDATA\\PlatyPi was preserved so your captures and settings stay safe." -ForegroundColor Yellow',
    '$ans = Read-Host "Type DELETE to also remove $env:LOCALAPPDATA\\PlatyPi (or press Enter to keep)"',
    'if ($ans -eq "DELETE") {',
    '  $appDir = Join-Path $env:LOCALAPPDATA "PlatyPi"',
    '  if (Test-Path -LiteralPath $appDir) { Remove-Item -LiteralPath $appDir -Recurse -Force; Write-Host "Removed $appDir." }',
    '}',
    '',
  ].join('\r\n');
}

export function buildWindowsBatchLauncher(): string {
  return [
    '@echo off',
    'title PlatyPi Native Windows App',
    'echo.',
    'echo   Starting PlatyPi for Windows...',
    'echo.',
    'if exist "%~dp0Launch-PlatyPi-Windows.ps1" (',
    '  powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Launch-PlatyPi-Windows.ps1"',
    '  if errorlevel 1 (',
    '    echo.',
    '    echo   [!] PlatyPi stopped with an error. Read the message above and press any key to close.',
    '    pause >nul',
    '  )',
    '  exit /b %ERRORLEVEL%',
    ')',
    'if exist "%~dp0PlatyPi.exe" (',
    '  start "" "%~dp0PlatyPi.exe"',
    '  exit /b 0',
    ')',
    'powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Install-PlatyPi-Windows.ps1"',
    'if errorlevel 1 pause',
    '',
  ].join('\r\n');
}

/**
 * Generates a ready-to-build Electron + System Tray + Hybrid Online/Offline wrapper
 * for operators who want a full signed NSIS `.exe` installer on Windows 10/11.
 */
export function buildWindowsElectronWrapperFiles(config: WindowsAppConfig): WindowsWrapperFile[] {
  const safe = normalizeWindowsAppConfig(config);
  const pkgJson = JSON.stringify(
    {
      name: 'platypi-windows-desktop',
      productName: 'PlatyPi',
      version: '1.1.0',
      description: 'PlatyPi Full Native Windows Desktop Application (Online + Offline Hybrid)',
      main: 'main.cjs',
      scripts: {
        start: 'electron .',
        dist: 'electron-builder --win nsis portable',
      },
      devDependencies: {
        electron: '^33.2.0',
        'electron-builder': '^25.1.8',
      },
    },
    null,
    2
  );

  const builderYml = [
    'appId: com.platypi.desktop',
    'productName: PlatyPi',
    'win:',
    '  target:',
    '    - target: nsis',
    '      arch: [x64]',
    '    - target: portable',
    '      arch: [x64]',
    '  artifactName: PlatyPi-Setup-${version}.${ext}',
    'nsis:',
    '  oneClick: false',
    '  allowToChangeInstallationDirectory: true',
    '  createDesktopShortcut: true',
    '  createStartMenuShortcut: true',
    '  shortcutName: PlatyPi',
  ].join('\n');

  const mainCjs = [
    'const { app, BrowserWindow, Tray, Menu, shell, nativeImage, net } = require("electron");',
    'const path = require("node:path");',
    'const fs = require("node:fs");',
    'const { spawn } = require("node:child_process");',
    '',
    `const DEFAULT_CFG = ${JSON.stringify(safe, null, 2)};`,
    'let mainWindow = null;',
    'let tray = null;',
    'let serverProc = null;',
    'let activeUrl = "http://127.0.0.1:" + DEFAULT_CFG.preferredPort;',
    '',
    'function loadConfig() {',
    '  const cfgPath = path.join(app.getPath("userData"), "platypi-windows-config.json");',
    '  try {',
    '    if (fs.existsSync(cfgPath)) return { ...DEFAULT_CFG, ...JSON.parse(fs.readFileSync(cfgPath, "utf8")) };',
    '  } catch {}',
    '  return { ...DEFAULT_CFG };',
    '}',
    '',
    'async function checkOnlineUrl(origin) {',
    '  if (!origin) return false;',
    '  try {',
    '    const resp = await net.fetch(origin.replace(/\\/+$/, "") + "/api/health");',
    '    return resp.ok;',
    '  } catch {',
    '    return false;',
    '  }',
    '}',
    '',
    'async function startLocalRuntime(cfg) {',
    '  const localServer = path.join(process.resourcesPath || __dirname, "..", "platypi_system", "portable-server.mjs");',
    '  if (!fs.existsSync(localServer)) return;',
    '  serverProc = spawn(process.execPath, [localServer], {',
    '    env: {',
    '      ...process.env,',
    '      ELECTRON_RUN_AS_NODE: "1",',
    '      PORT: String(cfg.preferredPort || 3000),',
    '      HOST: cfg.bindLan ? "0.0.0.0" : "127.0.0.1",',
    '      NO_OPEN: "1",',
    '      PLATYPI_ONLINE_ORIGIN: cfg.onlineServerOrigin || "",',
    '    },',
    '    stdio: "ignore",',
    '  });',
    '  await new Promise((r) => setTimeout(r, 900));',
    '}',
    '',
    'function createWindow(cfg) {',
    '  mainWindow = new BrowserWindow({',
    '    width: 1360,',
    '    height: 860,',
    '    minWidth: 390,',
    '    minHeight: 540,',
    '    fullscreen: Boolean(cfg.launchFullscreen),',
    '    autoHideMenuBar: true,',
    '    backgroundColor: "#0B0F14",',
    '    title: "PlatyPi — Native Windows App",',
    '    webPreferences: {',
    '      preload: path.join(__dirname, "preload.cjs"),',
    '      contextIsolation: true,',
    '      nodeIntegration: false,',
    '    },',
    '  });',
    '  mainWindow.webContents.setWindowOpenHandler(({ url }) => {',
    '    if (/^https?:\\/\\//i.test(url)) shell.openExternal(url);',
    '    return { action: "deny" };',
    '  });',
    '  mainWindow.loadURL(activeUrl);',
    '  mainWindow.on("closed", () => { mainWindow = null; });',
    '}',
    '',
    'function createTray() {',
    '  tray = new Tray(nativeImage.createEmpty());',
    '  tray.setToolTip("PlatyPi Native Windows App");',
    '  tray.setContextMenu(Menu.buildFromTemplate([',
    '    { label: "Show PlatyPi", click: () => mainWindow ? mainWindow.show() : createWindow(loadConfig()) },',
    '    { label: "Open in Browser", click: () => shell.openExternal(activeUrl) },',
    '    { type: "separator" },',
    '    { label: "Quit PlatyPi", click: () => app.quit() },',
    '  ]));',
    '}',
    '',
    'if (!app.requestSingleInstanceLock()) {',
    '  app.quit();',
    '} else {',
    '  app.whenReady().then(async () => {',
    '    const cfg = loadConfig();',
    '    const onlineOk = await checkOnlineUrl(cfg.onlineServerOrigin);',
    '    if (onlineOk) {',
    '      activeUrl = cfg.onlineServerOrigin;',
    '    } else {',
    '      await startLocalRuntime(cfg);',
    '      activeUrl = "http://127.0.0.1:" + (cfg.preferredPort || 3000);',
    '    }',
    '    createWindow(cfg);',
    '    try { createTray(); } catch {}',
    '  });',
    '}',
    '',
    'app.on("before-quit", () => {',
    '  if (serverProc && !serverProc.killed) serverProc.kill();',
    '});',
  ].join('\n');

  const preloadCjs = [
    'const { contextBridge } = require("electron");',
    'contextBridge.exposeInMainWorld("PlatyPiDesktop", {',
    '  platform: "win32",',
    '  runtime: "electron-native",',
    '  isNativeDesktop: true,',
    '});',
  ].join('\n');

  return [
    { path: 'electron/package.json', content: pkgJson },
    { path: 'electron/electron-builder.yml', content: builderYml },
    { path: 'electron/main.cjs', content: mainCjs },
    { path: 'electron/preload.cjs', content: preloadCjs },
  ];
}

export function buildWindowsReadmeMarkdown(config: WindowsAppConfig): string {
  const safe = normalizeWindowsAppConfig(config);
  return [
    '# PlatyPi — Easy Windows Installation (Zero Unsigned .exe Warnings)',
    '',
    '## Quick 3-Step Install (Recommended)',
    '1. Extract this `.zip` archive completely to a folder (Right-click -> **Extract All...**).',
    '2. Double-click **`Start-PlatyPi.bat`** (or `Launch-PlatyPi-Window.bat`) to launch immediately!',
    '   - Want Desktop & Start Menu shortcuts? Right-click **`Install-PlatyPi-Windows.ps1`** -> **Run with PowerShell**.',
    '3. PlatyPi automatically starts the local Node.js runtime (auto-downloads Node 22 LTS from `nodejs.org` if missing) and opens a clean chromeless Microsoft Edge / Chrome desktop window.',
    '',
    '## Why Is There No `.exe` Inside the Safe Kit?',
    'Windows Defender and SmartScreen commonly flag unsigned standalone `.exe` launchers that unpack PowerShell scripts (`PlatyPi.exe`).',
    'Every script in **`PlatyPi-Windows-Safe-Kit.zip`** is plain, human-readable text you can inspect in Notepad.',
    '',
    '## Configured Settings (`platypi-windows-config.json`)',
    `- Window Mode: \`${safe.appMode}\``,
    `- Fullscreen Kiosk: \`${safe.launchFullscreen}\``,
    `- Desktop / Start Menu Shortcuts: \`${safe.createDesktopShortcut}\` / \`${safe.createStartMenuShortcut}\``,
    `- Online Update Check: \`${safe.checkOnlineUpdates}\``,
    `- Online Server URL: \`${safe.onlineServerOrigin || '(local hybrid mode)'}\``,
    `- LAN Binding (for Android phone / Pi 5): \`${safe.bindLan}\``,
    `- Preferred Port: \`${safe.preferredPort}\``,
    '',
    '## Optional: Build Your Own Signed Electron NSIS Installer',
    'If you want a traditional installed `.exe` with a system tray icon and your own code-signing certificate:',
    '```powershell',
    'cd electron',
    'npm install',
    'npm run dist',
    '```',
    '',
    '## Honest OS Requirements on Windows',
    '- **Node.js 18+ / 22 LTS**: Auto-detected if installed (or downloaded cleanly from `nodejs.org` on first run).',
    '- **OpenSSH Client**: Windows Settings → System → Optional Features → OpenSSH Client (for Pi 5 SSH linking).',
    '- **Npcap + Wireshark/tshark**: Install for live Wi-Fi / Ethernet packet capture on Windows.',
    '- **USB Serial Drivers**: Plug in Heltec T114 / BLE / MCU dongles to detect real COM ports automatically.',
    '',
    '## Uninstall',
    'Run `Uninstall-PlatyPi-Windows.ps1` to remove shortcuts and protocol handlers cleanly.',
    '',
  ].join('\n');
}

export function buildWindowsPowerShellOneLiner(onlineOrigin?: string): string {
  const cleanOrigin = normalizeOnlineServerOrigin(onlineOrigin || '');
  if (cleanOrigin) {
    return `powershell -NoP -ExecutionPolicy RemoteSigned -C "$z=Join-Path $env:TEMP 'PlatyPi-Windows-Safe-Kit.zip'; $d=Join-Path $env:LOCALAPPDATA 'PlatyPi-Setup'; Write-Host 'Downloading PlatyPi Safe Kit (No .exe)...' -ForegroundColor Cyan; Invoke-WebRequest -UseBasicParsing -Uri '${cleanOrigin}/api/windows-app-kit?includeExe=0' -OutFile $z; if(Test-Path $d){Remove-Item $d -Recurse -Force}; Expand-Archive -LiteralPath $z -DestinationPath $d -Force; Remove-Item $z -Force -EA 0; & (Join-Path $d 'Install-PlatyPi-Windows.ps1')"`;
  }
  return `powershell -NoP -ExecutionPolicy RemoteSigned -C "$z=@((Join-Path $env:USERPROFILE 'Downloads\\PlatyPi-Windows-Safe-Kit.zip'),(Join-Path $env:USERPROFILE 'Desktop\\PlatyPi-Windows-Safe-Kit.zip'))|?{Test-Path $_}|select -First 1; if($z){$d=Join-Path $env:LOCALAPPDATA 'PlatyPi-Setup'; if(Test-Path $d){Remove-Item $d -Recurse -Force}; Expand-Archive -LiteralPath $z -DestinationPath $d -Force; & (Join-Path $d 'Install-PlatyPi-Windows.ps1')}elseif(Test-Path (Join-Path $env:LOCALAPPDATA 'PlatyPi\\Launch-PlatyPi-Windows.ps1')){& (Join-Path $env:LOCALAPPDATA 'PlatyPi\\Launch-PlatyPi-Windows.ps1')}else{Write-Host 'Download PlatyPi-Windows-Safe-Kit.zip first, then re-run this command.' -ForegroundColor Yellow}"`;
}

export function buildWindowsPhonePairingFirewallCommand(port = 3000): string {
  const safePort = clampWindowsPort(port, 3000);
  return `New-NetFirewallRule -DisplayName "PlatyPi Android Link (${safePort})" -Direction Inbound -Protocol TCP -LocalPort ${safePort} -Action Allow -Profile Private`;
}

export function buildWindowsShowIpUrlsCommand(port = 3000): string {
  const safePort = clampWindowsPort(port, 3000);
  return `Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -match '^(192\\.168\\.|10\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.|100\\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\\.)' } | ForEach-Object { "http://$($_.IPAddress):${safePort}/?touch=1&kiosk=1" }`;
}

export function buildWindowsEnableOpenSshCommand(): string {
  return `Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0; Start-Service sshd; Set-Service -Name sshd -StartupType Automatic`;
}
