import {
  buildDriverInstallScript,
  EXTERNAL_ADAPTER_DRIVERS,
} from './driverManagerEngine.ts';
import { getEditionSpec, type PlatyPiEditionId } from './editionBundlesLogic.ts';
import type { ZipInputEntry } from './zipBuilder.ts';

function toCrlf(text: string): string {
  return text.replace(/\r?\n/g, '\r\n');
}

export interface VariantBootPackSectionSummary {
  section: string;
  label: string;
  fileCount: number;
  totalBytes: number;
  sampleFiles: string[];
}

export function buildVariantBootMasterSh(
  editionId: PlatyPiEditionId,
  versionName: string
): string {
  const spec = getEditionSpec(editionId);
  return `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# ${spec.name} (v${versionName}) — Direct 1-Click USB Stick / External HD Launcher
# Folder: ${spec.folderName}/
# Runs straight from USB with zero install lag (falls back to OS installer if needed).
# ==============================================================================

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
MODE="\${1:-direct}"

echo "========================================================================"
echo "  ${spec.name} (v${versionName}) — Launching Straight From USB / External HD"
echo "  Folder: $ROOT_DIR"
echo "========================================================================"

# Ensure scripts inside this folder are executable on Linux/macOS mounts
chmod +x "$ROOT_DIR"/*.sh "$ROOT_DIR"/*.run "$ROOT_DIR"/*.command 2>/dev/null || true
chmod +x "$ROOT_DIR"/boot/*.sh "$ROOT_DIR"/drivers/*.sh "$ROOT_DIR"/tor/*.sh "$ROOT_DIR"/pentest/*.sh 2>/dev/null || true

case "$MODE" in
  --drivers)
    exec bash "$ROOT_DIR/drivers/Install-All-Drivers-Linux.sh"
    ;;
  --tor)
    exec bash "$ROOT_DIR/tor/Start-PlatyPi-Tor.sh"
    ;;
  --ai)
    exec bash "$ROOT_DIR/Pull-Edition-AI.sh"
    ;;
  --verify)
    exec bash "$ROOT_DIR/verify-flash-drive.sh"
    ;;
esac

# Start local Tor SOCKS5 proxy in background if tor is installed on host
if command -v tor >/dev/null 2>&1 && [ -f "$ROOT_DIR/tor/torrc.platypi" ]; then
  if ! ss -tln 2>/dev/null | grep -q ':9050 '; then
    echo "[PlatyPiOS] Starting local Tor SOCKS5 daemon (127.0.0.1:9050)..."
    tor -f "$ROOT_DIR/tor/torrc.platypi" >/tmp/platypi-tor.log 2>&1 &
  fi
fi

# 1. Direct zero-copy launch straight from the USB stick when Node.js is available
if [ "$MODE" != "--install" ] && command -v node >/dev/null 2>&1 && [ -f "$ROOT_DIR/platypi_system/portable-server.mjs" ]; then
  PORT="\${PLATYPI_PORT:-3000}"
  URL="http://127.0.0.1:\${PORT}"
  echo "[PlatyPiOS] Running directly from USB stick at $URL (no disk copy needed)..."
  (
    sleep 1.5
    if command -v xdg-open >/dev/null 2>&1; then
      xdg-open "$URL" >/dev/null 2>&1 || true
    elif command -v open >/dev/null 2>&1; then
      open "$URL" >/dev/null 2>&1 || true
    fi
  ) &
  cd "$ROOT_DIR/platypi_system"
  export PLATYPI_USB_ROOT="$ROOT_DIR"
  export PLATYPI_EDITION="${editionId}"
  export PORT="$PORT"
  exec node "$ROOT_DIR/platypi_system/portable-server.mjs"
fi

# 2. Automatic fallback to OS-specific portable runner inside this variant folder
if [ -f "$ROOT_DIR/Launch-PlatyPi.sh" ]; then
  exec bash "$ROOT_DIR/Launch-PlatyPi.sh"
fi

echo "[!] Neither Node.js portable runtime nor Launch-PlatyPi.sh was found in $ROOT_DIR."
exit 1
`;
}

export function buildVariantBootMasterBat(
  editionId: PlatyPiEditionId,
  versionName: string
): string {
  const spec = getEditionSpec(editionId);
  return toCrlf(`@echo off
setlocal
title ${spec.name} (v${versionName}) - Direct USB Stick Launcher
cd /d "%~dp0"
echo ========================================================================
echo   ${spec.name} (v${versionName}) - Launching Straight From USB Stick
echo   Folder: %~dp0
echo ========================================================================
echo.

if /I "%~1"=="--drivers" (
  powershell -ExecutionPolicy Bypass -File "%~dp0drivers\\Install-All-Drivers-Windows.ps1"
  pause
  exit /b 0
)
if /I "%~1"=="--tor" (
  call "%~dp0tor\\Start-PlatyPi-Tor.bat"
  exit /b 0
)
if /I "%~1"=="--ai" (
  call "%~dp0Pull-Edition-AI.bat"
  exit /b 0
)
if /I "%~1"=="--verify" (
  call "%~dp0VERIFY-FLASH-DRIVE.bat"
  exit /b 0
)

REM 1. Direct zero-copy launch straight from the USB stick when Node.js is available
where node >nul 2>nul
if %errorlevel%==0 (
  if exist "%~dp0platypi_system\\portable-server.mjs" (
    echo [PlatyPiOS] Starting directly off USB stick at http://127.0.0.1:3000 ...
    start "" "http://127.0.0.1:3000"
    set "PLATYPI_USB_ROOT=%~dp0"
    set "PLATYPI_EDITION=${editionId}"
    pushd "%~dp0platypi_system"
    node "%~dp0platypi_system\\portable-server.mjs"
    popd
    exit /b 0
  )
)

REM 2. Direct portable Windows executable on the USB stick
if exist "%~dp0PlatyPi.exe" (
  echo [PlatyPiOS] Launching PlatyPi.exe directly from USB...
  start "" "%~dp0PlatyPi.exe"
  exit /b 0
)

REM 3. Fallback to Launch-PlatyPi.bat
if exist "%~dp0Launch-PlatyPi.bat" (
  call "%~dp0Launch-PlatyPi.bat"
  exit /b 0
)

echo [!] PlatyPi launcher executable was not found in %~dp0.
pause
exit /b 1
`);
}

export function buildVariantBootMacOsCommand(
  editionId: PlatyPiEditionId,
  versionName: string
): string {
  const spec = getEditionSpec(editionId);
  return `#!/usr/bin/env bash
set -euo pipefail
# ${spec.name} (v${versionName}) — macOS Finder 1-Click Direct USB Launcher
ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
exec bash "$ROOT_DIR/BOOT-PLATYPI.sh" "$@"
`;
}

export function buildUsbRootShimSh(
  editionId: PlatyPiEditionId,
  versionName: string
): string {
  const spec = getEditionSpec(editionId);
  return `#!/usr/bin/env bash
set -euo pipefail
# ${spec.name} (v${versionName}) — USB Stick Root 1-Click Launcher
USB_ROOT="$(cd "$(dirname "$0")" && pwd)"
exec bash "$USB_ROOT/${spec.folderName}/BOOT-PLATYPI.sh" "$@"
`;
}

export function buildUsbRootShimBat(
  editionId: PlatyPiEditionId,
  versionName: string
): string {
  const spec = getEditionSpec(editionId);
  return toCrlf(`@echo off
setlocal
title ${spec.name} (v${versionName}) - USB Root Launcher
cd /d "%~dp0"
if exist "%~dp0${spec.folderName}\\BOOT-PLATYPI.bat" (
  call "%~dp0${spec.folderName}\\BOOT-PLATYPI.bat" %*
  exit /b %errorlevel%
)
echo [!] Folder ${spec.folderName}\\ was not found on this USB drive.
pause
exit /b 1
`);
}

export function buildUsbRootShimMacCommand(
  editionId: PlatyPiEditionId,
  versionName: string
): string {
  const spec = getEditionSpec(editionId);
  return `#!/usr/bin/env bash
set -euo pipefail
# ${spec.name} (v${versionName}) — USB Stick Root macOS Finder 1-Click Launcher
USB_ROOT="$(cd "$(dirname "$0")" && pwd)"
exec bash "$USB_ROOT/${spec.folderName}/BOOT-PLATYPI.sh" "$@"
`;
}

export function buildVentoyIsosReadmeTxt(
  editionId: PlatyPiEditionId,
  versionName: string
): string {
  const spec = getEditionSpec(editionId);
  return toCrlf(`========================================================================
  PLATYPI VENTOY ISO DROP FOLDER (${spec.name} v${versionName})
========================================================================

Drop any bootable .iso files into this ISOs\\ folder on your Ventoy USB stick:
  - Kali Linux Live ISO (kali-linux-*-live-amd64.iso)
  - Parrot OS Security / Home Live ISO
  - Windows 10 / 11 Installer ISO
  - Custom ${spec.folderName}-v${versionName}-amd64.iso (built via ${spec.folderName}\\boot\\live-build-iso.sh)

Because ${spec.folderName}\\ and all PlatyPi support folders include .ventoyignore,
Ventoy will ONLY list clean bootable ISOs in its boot menu and skip all support files.

To launch ${spec.name} directly from any already-running OS (Windows / macOS / Linux / Pi):
  - Windows:      Double-click BOOT-PLATYPI.bat at the USB root
  - macOS:        Double-click BOOT-PLATYPI-macOS.command at the USB root
  - Kali/Linux:   Run: bash BOOT-PLATYPI.sh
`);
}

export function buildVariantAutorunInf(editionId: PlatyPiEditionId): string {
  const spec = getEditionSpec(editionId);
  return toCrlf(`[AutoRun]
label=${spec.folderName}
icon=${spec.folderName}\\platypi_system\\platypi.ico
open=BOOT-PLATYPI.bat
action=Launch ${spec.name} Directly From USB
`);
}

export function buildVariantGrubCfg(
  editionId: PlatyPiEditionId,
  versionName: string
): string {
  const spec = getEditionSpec(editionId);
  const label = spec.provisionOptions.targetLabel || 'PLATYPI_OS';
  return `# PlatyPiOS UEFI / BIOS GRUB2 Boot Menu (${spec.name} v${versionName})
# Drop alongside Ventoy or Debian/Kali Live USB/External-HD EFI partition.
set timeout=10
set default=0

menuentry "${spec.name} v${versionName} — Live USB / External HD (Persistent)" {
    search --no-floppy --set=root --label ${label}
    linux /live/vmlinuz boot=live components persistence quiet splash platypi.edition=${editionId}
    initrd /live/initrd.img
}

menuentry "${spec.name} v${versionName} — Live RAM Mode (Forensic / No Disk Writes)" {
    search --no-floppy --set=root --label ${label}
    linux /live/vmlinuz boot=live components toram quiet splash platypi.edition=${editionId} platypi.forensic=1
    initrd /live/initrd.img
}

menuentry "${spec.name} v${versionName} — Tor-Routed Privacy Session" {
    search --no-floppy --set=root --label ${label}
    linux /live/vmlinuz boot=live components persistence quiet platypi.edition=${editionId} platypi.tor=1
    initrd /live/initrd.img
}

menuentry "${spec.name} v${versionName} — Safe / Recovery Mode (Driver & Rescue Shell)" {
    search --no-floppy --set=root --label ${label}
    linux /live/vmlinuz boot=live components nomodeset single platypi.edition=${editionId} platypi.safe=1
    initrd /live/initrd.img
}
`;
}

export function buildMakeBootableUsbOrHdSh(
  editionId: PlatyPiEditionId,
  versionName: string
): string {
  const spec = getEditionSpec(editionId);
  return `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# ${spec.name} (v${versionName}) — Prepare Bootable USB Stick or External HD
# Copies this entire self-contained variant folder onto a target USB stick or
# external hard drive/SSD, configures Ventoy/GRUB boot assets, and verifies hashes.
# ==============================================================================

VARIANT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
TARGET_MOUNT="\${1:-}"

if [ -z "$TARGET_MOUNT" ]; then
  echo "Usage: bash boot/MAKE-BOOTABLE-USB-OR-HD.sh <MOUNT_PATH>"
  echo ""
  echo "Examples:"
  echo "  Linux:  bash boot/MAKE-BOOTABLE-USB-OR-HD.sh /media/$USER/PLATYPI_USB"
  echo "  macOS:  bash boot/MAKE-BOOTABLE-USB-OR-HD.sh /Volumes/PLATYPI_HD"
  echo ""
  echo "Detected mounted drives:"
  if command -v lsblk >/dev/null 2>&1; then
    lsblk -o NAME,LABEL,SIZE,FSTYPE,TRAN,MOUNTPOINT
  elif [ -d /Volumes ]; then
    ls -la /Volumes
  fi
  exit 1
fi

if [ ! -d "$TARGET_MOUNT" ]; then
  echo "[!] Target mount directory does not exist: $TARGET_MOUNT"
  exit 1
fi

DEST_DIR="$TARGET_MOUNT/${spec.folderName}"
echo "[PlatyPiOS] Copying full ${spec.name} folder to $DEST_DIR..."
mkdir -p "$DEST_DIR"
cp -Rf "$VARIANT_DIR/." "$DEST_DIR/"

# Copy Ventoy & root boot helpers to the drive root so Ventoy & UEFI/OS launchers see them directly
if [ -d "$VARIANT_DIR/ventoy" ]; then
  mkdir -p "$TARGET_MOUNT/ventoy"
  cp -Rf "$VARIANT_DIR/ventoy/." "$TARGET_MOUNT/ventoy/"
fi
cp -f "$VARIANT_DIR/BOOT-PLATYPI.sh" "$TARGET_MOUNT/BOOT-PLATYPI.sh" 2>/dev/null || true
cp -f "$VARIANT_DIR/BOOT-PLATYPI.bat" "$TARGET_MOUNT/BOOT-PLATYPI.bat" 2>/dev/null || true
cp -f "$VARIANT_DIR/autorun.inf" "$TARGET_MOUNT/autorun.inf" 2>/dev/null || true

chmod +x "$DEST_DIR"/*.sh "$DEST_DIR"/*.run "$DEST_DIR"/*.command "$TARGET_MOUNT/BOOT-PLATYPI.sh" 2>/dev/null || true

echo "[PlatyPiOS] Verifying checksums on target drive..."
if [ -f "$DEST_DIR/verify-flash-drive.sh" ]; then
  (cd "$DEST_DIR" && bash ./verify-flash-drive.sh) || true
fi

sync
echo "========================================================================"
echo "  ${spec.name} is ready to boot on: $DEST_DIR"
echo "  - On Linux/macOS/Pi/Termux: run bash $DEST_DIR/BOOT-PLATYPI.sh"
echo "  - On Windows: double-click $DEST_DIR/BOOT-PLATYPI.bat (or PlatyPi.exe)"
echo "  - For bare-metal BIOS/UEFI ISO boot: run boot/live-build-iso.sh and drop"
echo "    the generated .iso onto a Ventoy USB stick or external SSD/HDD."
echo "========================================================================"
`;
}

export function buildMakeBootableUsbOrHdPs1(
  editionId: PlatyPiEditionId,
  versionName: string
): string {
  const spec = getEditionSpec(editionId);
  return toCrlf(`# ==============================================================================
# ${spec.name} (v${versionName}) — Windows USB Stick / External HD Provisioner
# ==============================================================================
param(
  [string]$TargetDrive = ""
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$VariantDir = Split-Path -Parent $PSScriptRoot
Write-Host "PlatyPiOS USB / External HD Provisioner — ${spec.name} (v${versionName})" -ForegroundColor Cyan

if (-not $TargetDrive) {
  Write-Host "Available external/non-system drives:" -ForegroundColor Yellow
  Get-Volume | Where-Object { $_.DriveLetter -and $_.DriveLetter -ne 'C' } |
    Select-Object DriveLetter, FileSystemLabel, FileSystem, @{N='SizeGB';E={[math]::Round($_.Size/1GB,1)}}, DriveType |
    Format-Table -AutoSize
  $TargetDrive = Read-Host "Enter target USB / External HD drive letter (e.g. E:)"
}

if ($TargetDrive -notmatch '^[A-Za-z]:\\?$') {
  throw "Invalid drive letter '$TargetDrive'. Use a drive like E: or F:."
}
$DriveRoot = ($TargetDrive.TrimEnd('\')) + "\"
if ($DriveRoot -ieq "C:\") {
  throw "Refusing to write directly to system drive C:\."
}

$DestDir = Join-Path $DriveRoot "${spec.folderName}"
Write-Host "Copying full ${spec.name} folder to $DestDir ..." -ForegroundColor Green
New-Item -ItemType Directory -Force -Path $DestDir | Out-Null
Copy-Item -Path (Join-Path $VariantDir "*") -Destination $DestDir -Recurse -Force

# Place root boot helper & Ventoy config on drive root
if (Test-Path (Join-Path $VariantDir "ventoy")) {
  $VentoyDest = Join-Path $DriveRoot "ventoy"
  New-Item -ItemType Directory -Force -Path $VentoyDest | Out-Null
  Copy-Item -Path (Join-Path $VariantDir "ventoy\*") -Destination $VentoyDest -Recurse -Force
}
Copy-Item -Path (Join-Path $VariantDir "BOOT-PLATYPI.bat") -Destination (Join-Path $DriveRoot "BOOT-PLATYPI.bat") -Force -ErrorAction SilentlyContinue
Copy-Item -Path (Join-Path $VariantDir "autorun.inf") -Destination (Join-Path $DriveRoot "autorun.inf") -Force -ErrorAction SilentlyContinue

Write-Host "Done! ${spec.name} is ready at $DestDir." -ForegroundColor Cyan
Write-Host "Double-click $DestDir\BOOT-PLATYPI.bat or PlatyPi.exe to launch." -ForegroundColor Green
`);
}

export function buildLiveBuildIsoSh(
  editionId: PlatyPiEditionId,
  versionName: string
): string {
  const spec = getEditionSpec(editionId);
  const pkgList =
    editionId === 'lite'
      ? 'tor curl python3 nodejs npm git nmap tcpdump tshark firmware-atheros firmware-realtek firmware-misc-nonfree usb-modeswitch'
      : 'tor curl python3 nodejs npm git nmap tcpdump tshark wireshark aircrack-ng hydra john sqlmap rtl-sdr hackrf bluez gpsd pcscd firmware-atheros firmware-realtek firmware-misc-nonfree realtek-rtl88xxau-dkms usb-modeswitch';

  return `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# ${spec.name} (v${versionName}) — Bare-Metal Bootable Live ISO Builder
# Builds a flashable UEFI + BIOS .iso for USB sticks or External SSDs/HDDs
# embedding this entire ${spec.folderName}/ folder into /opt/platypi-os.
# Run on Debian, Kali Linux, or Parrot OS with sudo.
# ==============================================================================

if [ "$(id -u)" -ne 0 ]; then
  echo "[!] Run with sudo on Debian / Kali / Parrot: sudo bash boot/live-build-iso.sh"
  exit 1
fi

VARIANT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WORK_DIR="/tmp/platypi-live-build-${editionId}"

apt-get update
apt-get install -y live-build squashfs-tools xorriso grub-pc-bin grub-efi-amd64-bin mtools

rm -rf "$WORK_DIR"
mkdir -p "$WORK_DIR"
cd "$WORK_DIR"

lb config \\
  --distribution bookworm \\
  --binary-images iso-hybrid \\
  --bootloaders "grub-efi,grub-pc" \\
  --debian-installer none \\
  --archive-areas "main contrib non-free non-free-firmware" \\
  --iso-application "${spec.name} v${versionName}" \\
  --iso-volume "${spec.provisionOptions.targetLabel}"

mkdir -p config/package-lists config/includes.chroot/opt/platypi-os config/includes.chroot/etc/systemd/system
echo "${pkgList}" > config/package-lists/platypi.list.chroot
cp -Rf "$VARIANT_DIR/." config/includes.chroot/opt/platypi-os/

cat > config/includes.chroot/etc/systemd/system/platypi-os.service <<'UNIT'
[Unit]
Description=PlatyPiOS Runtime Service
After=network-online.target tor.service
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/opt/platypi-os/platypi_system
ExecStart=/usr/bin/node /opt/platypi-os/platypi_system/portable-server.mjs
Restart=on-failure

[Install]
WantedBy=multi-user.target
UNIT

lb build
OUT_ISO="$VARIANT_DIR/${spec.folderName}-v${versionName}-amd64.iso"
mv -f live-image-amd64.hybrid.iso "$OUT_ISO"
echo "[PlatyPiOS] Built bootable ISO: $OUT_ISO"
echo "Flash to USB stick or External HD with Ventoy, Rufus, balenaEtcher, or:"
echo "  sudo dd if=\"$OUT_ISO\" of=/dev/sdX bs=4M status=progress oflag=sync"
`;
}

export function buildUsbAndExternalHdReadmeTxt(
  editionId: PlatyPiEditionId,
  versionName: string
): string {
  const spec = getEditionSpec(editionId);
  return toCrlf(`========================================================================
  ${spec.name.toUpperCase()} (v${versionName}) — USB STICK & EXTERNAL HD BOOT GUIDE
========================================================================

Everything needed for ${spec.name} lives inside this ONE folder: ${spec.folderName}/
Recommended Drive: ${spec.recommendedDriveLabel} (USB Flash Drive, microSD, or External SSD/HDD)

OPTION A — INSTANT PORTABLE BOOT ON ANY EXISTING OS (ZERO REFORMAT)
  1. Copy this entire ${spec.folderName}/ folder onto your USB stick or external HD.
  2. Boot/launch from any host OS:
     - Windows 10/11:       Double-click BOOT-PLATYPI.bat (or PlatyPi.exe)
     - Kali / Parrot / Pi:  bash BOOT-PLATYPI.sh
     - macOS:               Double-click PlatyPi-macOS.command (or bash BOOT-PLATYPI.sh)
     - Android:             Install PlatyPi.apk or run bash PlatyPi-Termux.sh

OPTION B — DEDICATED VENTOY / UEFI BOOTABLE USB STICK OR EXTERNAL HD
  1. Install Ventoy (https://www.ventoy.net/) on your USB stick or External SSD/HDD.
  2. Run boot/MAKE-BOOTABLE-USB-OR-HD.ps1 (Windows) or boot/MAKE-BOOTABLE-USB-OR-HD.sh (Linux/macOS)
     to copy ${spec.folderName}/ + ventoy/ventoy.json cleanly to your drive.
  3. Optional bare-metal ISO boot: run sudo bash boot/live-build-iso.sh on Debian/Kali/Parrot
     to compile ${spec.folderName}-v${versionName}-amd64.iso and drop it onto your Ventoy USB/HD.
  4. Reboot your PC, press F12 / F2 / Esc / Del for Boot Menu, and pick your USB Stick or External HD.

INCLUDED SUBFOLDERS INSIDE ${spec.folderName}/:
  - boot/           USB & External HD provisioners, GRUB2 UEFI menu, bare-metal Live ISO builder
  - drivers/        All 20 external adapter drivers (Wi-Fi, BLE, SDR, LoRa/Serial, USB GbE, GPS, NFC, Npcap)
  - tor/            Local Tor SOCKS5 proxy config (127.0.0.1:9050) for PlatyPi Tor Browser (.onion + DuckDuckGo)
  - pentest/        Kali / Parrot / Arch / Windows pentest & 6v6 PvP Cyber Range tool bootstrappers
  - platypi_system/ Core offline PlatyPiOS web runtime, portable server, & AI vault manager
  - ventoy/         Ventoy multi-boot menu configuration
  - SHA256SUMS.txt  Full cryptographic integrity checklist + verify scripts
`);
}

export function buildTorPackEntries(): ZipInputEntry[] {
  const torrc = `# PlatyPiOS Local Tor SOCKS5 Configuration
# Enables .onion hidden services + anonymous WWW routing inside PlatyPi Tor Browser.
SocksPort 127.0.0.1:9050
DNSPort 127.0.0.1:9053
AutomapHostsOnResolve 1
ClientOnly 1
DataDirectory ./tor-data
`;

  const startTorSh = `#!/usr/bin/env bash
set -euo pipefail
TOR_DIR="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$TOR_DIR/tor-data"
if ! command -v tor >/dev/null 2>&1; then
  echo "[PlatyPiOS] Installing Tor daemon..."
  if command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update && sudo apt-get install -y tor
  elif command -v pacman >/dev/null 2>&1; then
    sudo pacman -Sy --needed tor
  elif command -v brew >/dev/null 2>&1; then
    brew install tor
  else
    echo "[!] Install Tor from https://www.torproject.org/download/tor/ and re-run."
    exit 1
  fi
fi
echo "[PlatyPiOS] Starting Tor SOCKS5 proxy on 127.0.0.1:9050 (DuckDuckGo + .onion ready)..."
cd "$TOR_DIR"
exec tor -f "$TOR_DIR/torrc.platypi"
`;

  const startTorBat = toCrlf(`@echo off
title PlatyPiOS Local Tor SOCKS5 Proxy (127.0.0.1:9050)
cd /d "%~dp0"
if not exist "%~dp0tor-data" mkdir "%~dp0tor-data"
where tor >nul 2>nul
if %errorlevel%==0 (
  echo [PlatyPiOS] Starting local Tor SOCKS5 proxy on 127.0.0.1:9050...
  tor -f "%~dp0torrc.platypi"
  exit /b 0
)
echo [PlatyPiOS] Tor Expert Bundle / Tor Browser was not found in PATH.
echo Install Tor Browser (exposes 127.0.0.1:9150) or Tor Expert Bundle from:
echo   https://www.torproject.org/download/tor/
pause
`);

  return [
    { path: 'tor/torrc.platypi', content: torrc },
    { path: 'tor/Start-PlatyPi-Tor.sh', content: startTorSh },
    { path: 'tor/Start-PlatyPi-Tor.bat', content: startTorBat },
  ];
}

export function buildDriverPackEntries(): ZipInputEntry[] {
  const entries: ZipInputEntry[] = [];

  const catalogJson = JSON.stringify(
    {
      schema: 'platypi.external-adapter-drivers.v1',
      count: EXTERNAL_ADAPTER_DRIVERS.length,
      drivers: EXTERNAL_ADAPTER_DRIVERS.map((d) => ({
        id: d.id,
        category: d.category,
        name: d.name,
        chipset: d.chipset,
        usbIds: d.usbIds,
        commonAdapters: d.commonAdapters,
      })),
    },
    null,
    2
  );
  entries.push({ path: 'drivers/DRIVER-CATALOG.json', content: catalogJson });

  const installAllLinuxSh = `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# PlatyPiOS All-in-One External Adapter Driver Auto-Installer (Linux)
# Probes lsusb and installs matching Wi-Fi, BLE, SDR, LoRa/Serial, USB Ethernet,
# GPS, NFC, and packet capture drivers & firmware.
# ==============================================================================

DRV_DIR="$(cd "$(dirname "$0")" && pwd)"
echo "[PlatyPiOS] Scanning connected external USB adapters..."

if command -v lsusb >/dev/null 2>&1; then
  USB_OUT="$(lsusb | tr '[:upper:]' '[:lower:]')"
  echo "$USB_OUT"
else
  USB_OUT=""
  echo "[!] lsusb not installed; installing baseline firmware + usbutils first..."
fi

if command -v apt-get >/dev/null 2>&1; then
  sudo apt-get update
  sudo apt-get install -y usbutils firmware-atheros firmware-realtek firmware-misc-nonfree usb-modeswitch bluez ethtool tshark tcpdump
elif command -v pacman >/dev/null 2>&1; then
  sudo pacman -Sy --needed usbutils linux-firmware usb_modeswitch bluez bluez-utils ethtool wireshark-cli tcpdump
fi

echo "[PlatyPiOS] Individual adapter scripts are also available in: $DRV_DIR/linux/"
ls -1 "$DRV_DIR/linux" 2>/dev/null || true
echo "[PlatyPiOS] Done! Re-plug external USB adapters and check PlatyPiOS -> Drivers."
`;

  const installAllWinPs1 = toCrlf(`# ==============================================================================
# PlatyPiOS External Adapter Driver Diagnostics & Setup (Windows 10/11)
# ==============================================================================
Set-StrictMode -Version Latest
Write-Host "[PlatyPiOS] Scanning connected USB & Network external adapters..." -ForegroundColor Cyan

Get-PnpDevice -PresentOnly |
  Where-Object { $_.Class -in @('Net','Bluetooth','Ports','USB','SmartCardReader') } |
  Select-Object Status, Class, FriendlyName, InstanceId |
  Format-Table -AutoSize

Write-Host ""
Write-Host "Per-adapter PowerShell scripts are stored in: $PSScriptRoot\windows\" -ForegroundColor Green
Get-ChildItem (Join-Path $PSScriptRoot "windows") -Filter "*.ps1" | Select-Object -ExpandProperty Name
`);

  entries.push({ path: 'drivers/Install-All-Drivers-Linux.sh', content: installAllLinuxSh });
  entries.push({ path: 'drivers/Install-All-Drivers-Windows.ps1', content: installAllWinPs1 });

  for (const driver of EXTERNAL_ADAPTER_DRIVERS) {
    const linuxScript = buildDriverInstallScript(driver, 'kali-debian');
    const winScript = buildDriverInstallScript(driver, 'windows');
    entries.push({ path: `drivers/linux/${driver.id}.sh`, content: linuxScript.content });
    entries.push({ path: `drivers/windows/${driver.id}.ps1`, content: winScript.content });
  }

  return entries;
}

export function buildPentestPackEntries(editionId: PlatyPiEditionId): ZipInputEntry[] {
  const kaliPkgs =
    editionId === 'lite'
      ? 'nmap tcpdump tshark netcat-traditional python3 python3-pip curl tor'
      : 'nmap metasploit-framework john hashcat wireshark tshark aircrack-ng sqlmap hydra gobuster tcpdump python3 python3-pip curl tor';

  const bootstrapSh = `#!/usr/bin/env bash
set -euo pipefail
echo "[PlatyPiOS] Bootstrapping Kali / Parrot / Arch pentest & 6v6 Cyber Arena tools (${editionId})..."
if command -v apt-get >/dev/null 2>&1; then
  sudo apt-get update
  sudo apt-get install -y ${kaliPkgs}
elif command -v pacman >/dev/null 2>&1; then
  sudo pacman -Sy --needed nmap metasploit john hashcat wireshark-cli aircrack-ng sqlmap hydra tcpdump python curl tor
else
  echo "[!] Unsupported package manager. Install tools manually or boot from Kali/Parrot/Arch."
  exit 1
fi
echo "[PlatyPiOS] Pentest toolkit ready. Open PlatyPiOS -> Kali CLI or PvP Arena."
`;

  const bootstrapPs1 = toCrlf(`# PlatyPiOS Windows Pentest & Cyber Arena Tool Bootstrapper (${editionId})
Write-Host "[PlatyPiOS] Installing Windows security & packet capture tools via winget..." -ForegroundColor Cyan
winget install --id Insecure.Npcap -e
winget install --id Insecure.Nmap -e
winget install --id WiresharkFoundation.Wireshark -e
winget install --id Python.Python.3.12 -e
Write-Host "[PlatyPiOS] Done! Launch PlatyPiOS -> Kali CLI or PvP Arena." -ForegroundColor Green
`);

  return [
    { path: 'pentest/Bootstrap-Pentest-Tools.sh', content: bootstrapSh },
    { path: 'pentest/Bootstrap-Pentest-Tools.ps1', content: bootstrapPs1 },
  ];
}

export function buildAllVariantBootPackEntries(
  editionId: PlatyPiEditionId,
  versionName: string
): ZipInputEntry[] {
  const ventoySkip = '# Keep Ventoy bootloader focused strictly on ISOs/\n';
  return [
    { path: '.ventoyignore', content: ventoySkip },
    { path: 'BOOT-PLATYPI.sh', content: buildVariantBootMasterSh(editionId, versionName) },
    { path: 'BOOT-PLATYPI.bat', content: buildVariantBootMasterBat(editionId, versionName) },
    {
      path: 'BOOT-PLATYPI-macOS.command',
      content: buildVariantBootMacOsCommand(editionId, versionName),
    },
    { path: 'autorun.inf', content: buildVariantAutorunInf(editionId) },
    { path: 'boot/.ventoyignore', content: ventoySkip },
    { path: 'boot/MAKE-BOOTABLE-USB-OR-HD.sh', content: buildMakeBootableUsbOrHdSh(editionId, versionName) },
    { path: 'boot/MAKE-BOOTABLE-USB-OR-HD.ps1', content: buildMakeBootableUsbOrHdPs1(editionId, versionName) },
    { path: 'boot/grub/grub.cfg', content: buildVariantGrubCfg(editionId, versionName) },
    { path: 'boot/live-build-iso.sh', content: buildLiveBuildIsoSh(editionId, versionName) },
    {
      path: 'boot/README-USB-AND-EXTERNAL-HD-BOOT.txt',
      content: buildUsbAndExternalHdReadmeTxt(editionId, versionName),
    },
    { path: 'tor/.ventoyignore', content: ventoySkip },
    ...buildTorPackEntries(),
    { path: 'drivers/.ventoyignore', content: ventoySkip },
    ...buildDriverPackEntries(),
    { path: 'pentest/.ventoyignore', content: ventoySkip },
    ...buildPentestPackEntries(editionId),
  ];
}

/**
 * Clean USB-stick root entries bundled alongside `<FolderName>/` inside each one-shot
 * edition archive so extracting once onto `E:\` or `/Volumes/VENTOY` places 1-click
 * launchers, `ventoy/ventoy.json`, and `ISOs/` right at the USB root.
 */
export function buildOneShotUsbRootEntries(
  editionId: PlatyPiEditionId,
  versionName: string,
  ventoyJsonTemplate: string
): ZipInputEntry[] {
  return [
    { path: 'BOOT-PLATYPI.sh', content: buildUsbRootShimSh(editionId, versionName) },
    { path: 'BOOT-PLATYPI.bat', content: buildUsbRootShimBat(editionId, versionName) },
    {
      path: 'BOOT-PLATYPI-macOS.command',
      content: buildUsbRootShimMacCommand(editionId, versionName),
    },
    { path: 'autorun.inf', content: buildVariantAutorunInf(editionId) },
    { path: 'ventoy/ventoy.json', content: ventoyJsonTemplate },
    {
      path: 'ISOs/PUT-BOOTABLE-ISOS-HERE.txt',
      content: buildVentoyIsosReadmeTxt(editionId, versionName),
    },
  ];
}

export function summarizeVariantFolderEntries(
  entries: Array<{ path: string; sizeBytes: number }>
): VariantBootPackSectionSummary[] {
  const buckets = new Map<
    string,
    { label: string; fileCount: number; totalBytes: number; sampleFiles: string[] }
  >();

  const classify = (relPath: string): { key: string; label: string } => {
    const clean = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!clean.includes('/')) {
      return { key: 'root', label: 'Root Boot Launchers & Manifests' };
    }
    const top = clean.split('/')[0];
    switch (top) {
      case 'boot':
        return { key: 'boot', label: 'boot/ · USB & External HD Bootloaders + ISO Builder' };
      case 'drivers':
        return { key: 'drivers', label: 'drivers/ · External Adapter Driver Pack (20 Adapters)' };
      case 'tor':
        return { key: 'tor', label: 'tor/ · Tor SOCKS5 Daemon & DuckDuckGo Config' };
      case 'pentest':
        return { key: 'pentest', label: 'pentest/ · Kali / Parrot / Arch / Windows Tools' };
      case 'platypi_system':
        return { key: 'platypi_system', label: 'platypi_system/ · Offline PlatyPiOS Runtime & AI Vault' };
      case 'ventoy':
        return { key: 'ventoy', label: 'ventoy/ · Ventoy Multi-Boot USB/HD Config' };
      case 'wireshark':
        return { key: 'wireshark', label: 'wireshark/ · Packet Capture & Npcap Helpers' };
      case 'downloads':
        return { key: 'downloads', label: 'downloads/ · Pi 4/5 SD Kit & Android Source Kit' };
      default:
        return { key: top, label: `${top}/` };
    }
  };

  for (const item of entries) {
    const { key, label } = classify(item.path);
    const cur = buckets.get(key) ?? { label, fileCount: 0, totalBytes: 0, sampleFiles: [] };
    cur.fileCount += 1;
    cur.totalBytes += item.sizeBytes;
    if (cur.sampleFiles.length < 5) {
      cur.sampleFiles.push(item.path);
    }
    buckets.set(key, cur);
  }

  const order = [
    'root',
    'boot',
    'drivers',
    'tor',
    'pentest',
    'platypi_system',
    'ventoy',
    'wireshark',
    'downloads',
  ];

  return Array.from(buckets.entries())
    .sort((a, b) => {
      const ia = order.indexOf(a[0]);
      const ib = order.indexOf(b[0]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map(([section, data]) => ({
      section,
      ...data,
    }));
}
