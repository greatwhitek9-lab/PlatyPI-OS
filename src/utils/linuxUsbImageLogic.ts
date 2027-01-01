/**
 * PlatyPi OS — Writable USB Drive Image Logic (Runs on Top of Kali Linux & Parrot OS)
 *
 * Pure browser-safe TypeScript shared by the UI Studio, Express server routes,
 * disk image builder, and unit test suite.
 *
 * IMPORTANT: This does NOT build or replace Kali Linux or Parrot OS images.
 * It builds a single writable PlatyPi OS USB drive image that plugs into an
 * existing Kali Linux or Parrot OS machine and runs either in Live View (straight
 * from the USB drive with zero host OS changes) or installs PlatyPi OS cleanly
 * on top of the host machine at /opt/platypi.
 */

export type LinuxDistroTarget = 'dual' | 'kali' | 'parrot';
export type LinuxBootDefaultMode = 'live' | 'install' | 'live-persistent';
export type LinuxArchTarget = 'amd64' | 'arm64' | 'universal';

export interface LinuxUsbBuildConfig {
  /** Retained for backward compatibility; always targets overlay on existing Kali & Parrot hosts. */
  distroTarget: LinuxDistroTarget;
  defaultBootMode: LinuxBootDefaultMode;
  archTarget: LinuxArchTarget;
  volumeLabel: string;
  installPath: string;
  appPort: number;
  enablePersistence: boolean;
  persistenceSizeGb: number;
  enableRfUdevRules: boolean;
  enableSystemdAutostart: boolean;
  enableDesktopShortcut: boolean;
  enableTorRouting: boolean;
  installAptPackages: boolean;
  enableKioskAutolaunch: boolean;
  includeWorkspaceSnapshot: boolean;
  includeCapturesFolder: boolean;
  includeLiveIsoBaker: boolean;
}

export interface HostCompatibilitySpec {
  id: 'kali' | 'parrot';
  label: string;
  detectionId: string;
  notes: string;
  optionalPackages: string[];
}

export const SUPPORTED_HOST_SYSTEMS: HostCompatibilitySpec[] = [
  {
    id: 'kali',
    label: 'Existing Kali Linux machine',
    detectionId: 'kali',
    notes: 'Leaves Kali rolling, kernel, and desktop untouched. Runs PlatyPi OS in Live View from USB or installs into /opt/platypi.',
    optionalPackages: ['nodejs', 'npm', 'curl', 'usbutils', 'bluez', 'tshark', 'gpsd', 'ubertooth', 'tor'],
  },
  {
    id: 'parrot',
    label: 'Existing Parrot OS machine',
    detectionId: 'parrot',
    notes: 'Leaves Parrot Security / Home, AnonSurf, and MATE/KDE untouched. Runs PlatyPi OS in Live View from USB or installs into /opt/platypi.',
    optionalPackages: ['nodejs', 'npm', 'curl', 'usbutils', 'bluez', 'tshark', 'gpsd', 'ubertooth', 'tor'],
  },
];

export const PLATYPI_HOST_OPTIONAL_PACKAGES = [
  'nodejs',
  'npm',
  'curl',
  'usbutils',
  'bluez',
  'tshark',
  'tcpdump',
  'gpsd',
  'gpsd-clients',
  'ubertooth',
  'libbtbb1',
  'tor',
];

export const DEFAULT_LINUX_USB_CONFIG: LinuxUsbBuildConfig = {
  distroTarget: 'dual',
  defaultBootMode: 'live-persistent',
  archTarget: 'universal',
  volumeLabel: 'PLATYPI_OS',
  installPath: '/opt/platypi',
  appPort: 3000,
  enablePersistence: true,
  persistenceSizeGb: 4,
  enableRfUdevRules: true,
  enableSystemdAutostart: true,
  enableDesktopShortcut: true,
  enableTorRouting: true,
  installAptPackages: true,
  enableKioskAutolaunch: false,
  includeWorkspaceSnapshot: true,
  includeCapturesFolder: true,
  includeLiveIsoBaker: false,
};

export function sanitizeLinuxVolumeLabel(raw: string): string {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 11);
  return cleaned || 'PLATYPI_OS';
}

export function sanitizeLinuxInstallPath(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed.startsWith('/opt/') && !trimmed.startsWith('/usr/local/')) {
    return '/opt/platypi';
  }
  const safe = trimmed.replace(/\.\./g, '').replace(/[^a-zA-Z0-9/_-]/g, '').replace(/\/+/g, '/');
  return safe.length > 5 ? safe.replace(/\/+$/, '') : '/opt/platypi';
}

export function normalizeLinuxUsbConfig(
  raw?: Partial<LinuxUsbBuildConfig> | null
): LinuxUsbBuildConfig {
  const src = raw ?? {};
  const defaultBootMode: LinuxBootDefaultMode =
    src.defaultBootMode === 'live' ||
    src.defaultBootMode === 'install' ||
    src.defaultBootMode === 'live-persistent'
      ? src.defaultBootMode
      : DEFAULT_LINUX_USB_CONFIG.defaultBootMode;
  const archTarget: LinuxArchTarget =
    src.archTarget === 'amd64' || src.archTarget === 'arm64' || src.archTarget === 'universal'
      ? src.archTarget
      : DEFAULT_LINUX_USB_CONFIG.archTarget;
  const rawPort = Number(src.appPort);
  const appPort =
    Number.isInteger(rawPort) && rawPort >= 1024 && rawPort <= 65535
      ? rawPort
      : DEFAULT_LINUX_USB_CONFIG.appPort;
  const rawPersist = Number(src.persistenceSizeGb);
  const persistenceSizeGb =
    Number.isFinite(rawPersist) && rawPersist >= 1 && rawPersist <= 64
      ? Math.round(rawPersist)
      : DEFAULT_LINUX_USB_CONFIG.persistenceSizeGb;

  return {
    distroTarget: 'dual',
    defaultBootMode,
    archTarget,
    volumeLabel: sanitizeLinuxVolumeLabel(src.volumeLabel ?? DEFAULT_LINUX_USB_CONFIG.volumeLabel),
    installPath: sanitizeLinuxInstallPath(src.installPath ?? DEFAULT_LINUX_USB_CONFIG.installPath),
    appPort,
    enablePersistence:
      typeof src.enablePersistence === 'boolean'
        ? src.enablePersistence
        : DEFAULT_LINUX_USB_CONFIG.enablePersistence,
    persistenceSizeGb,
    enableRfUdevRules:
      typeof src.enableRfUdevRules === 'boolean'
        ? src.enableRfUdevRules
        : DEFAULT_LINUX_USB_CONFIG.enableRfUdevRules,
    enableSystemdAutostart:
      typeof src.enableSystemdAutostart === 'boolean'
        ? src.enableSystemdAutostart
        : DEFAULT_LINUX_USB_CONFIG.enableSystemdAutostart,
    enableDesktopShortcut:
      typeof src.enableDesktopShortcut === 'boolean'
        ? src.enableDesktopShortcut
        : DEFAULT_LINUX_USB_CONFIG.enableDesktopShortcut,
    enableTorRouting:
      typeof src.enableTorRouting === 'boolean'
        ? src.enableTorRouting
        : DEFAULT_LINUX_USB_CONFIG.enableTorRouting,
    installAptPackages:
      typeof src.installAptPackages === 'boolean'
        ? src.installAptPackages
        : DEFAULT_LINUX_USB_CONFIG.installAptPackages,
    enableKioskAutolaunch:
      typeof src.enableKioskAutolaunch === 'boolean'
        ? src.enableKioskAutolaunch
        : DEFAULT_LINUX_USB_CONFIG.enableKioskAutolaunch,
    includeWorkspaceSnapshot:
      typeof src.includeWorkspaceSnapshot === 'boolean'
        ? src.includeWorkspaceSnapshot
        : DEFAULT_LINUX_USB_CONFIG.includeWorkspaceSnapshot,
    includeCapturesFolder:
      typeof src.includeCapturesFolder === 'boolean'
        ? src.includeCapturesFolder
        : DEFAULT_LINUX_USB_CONFIG.includeCapturesFolder,
    includeLiveIsoBaker: false,
  };
}

export function validateLinuxUsbConfig(config: LinuxUsbBuildConfig): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!/^[A-Z0-9_]{1,11}$/.test(config.volumeLabel)) {
    errors.push('USB volume label must be 1-11 uppercase letters, digits, or underscores.');
  }
  if (!config.installPath.startsWith('/opt/') && !config.installPath.startsWith('/usr/local/')) {
    errors.push('Install directory must live under /opt/ or /usr/local/.');
  }
  if (config.appPort < 1024 || config.appPort > 65535) {
    errors.push('Port must be between 1024 and 65535.');
  }
  if (config.enablePersistence && (config.persistenceSizeGb < 1 || config.persistenceSizeGb > 64)) {
    errors.push('Writable storage space must be between 1 GB and 64 GB.');
  }
  return { valid: errors.length === 0, errors };
}

export function formatLinuxUsbImageFilename(config: LinuxUsbBuildConfig): string {
  const arch = config.archTarget === 'universal' ? 'amd64-arm64' : config.archTarget;
  return `PlatyPi-OS-Writable-USB-${arch}.img.gz`;
}

export function formatLinuxUsbKitFilename(_config?: LinuxUsbBuildConfig): string {
  return 'PlatyPi-OS-Writable-USB-Kit.zip';
}

export function formatLinuxUsbRunnerFilename(_config?: LinuxUsbBuildConfig): string {
  return 'PlatyPi-OS-LiveInstall.sh';
}

export interface LinuxUsbStoragePlan {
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

export function computeLinuxUsbStoragePlan(
  config: LinuxUsbBuildConfig,
  capturesCount = 0
): LinuxUsbStoragePlan {
  const rawImageMb = 69;
  const baseCompressedMb = 3 + Math.min(8, Math.ceil(capturesCount * 0.08));
  const persistenceGb = config.enablePersistence ? config.persistenceSizeGb : 0;
  const recommendedUsbGb = persistenceGb >= 16 ? 32 : persistenceGb >= 8 ? 16 : 8;
  const installDiskMb = 180 + Math.ceil(capturesCount * 0.25);

  const partitionLayout = [
    {
      number: 1,
      label: config.volumeLabel,
      fsType: 'FAT32 (Writable + Boot Flag)',
      sizeLabel: '64 MiB',
      purpose: 'PlatyPi OS runtime, Live View & Install launchers, RF udev rules, and writable config.',
    },
    {
      number: 2,
      label: config.enablePersistence ? 'PLATYPI_DATA' : 'PLATYPI_RES',
      fsType: 'ext4 (Linux 0x83)',
      sizeLabel: config.enablePersistence
        ? `4 MiB base → expands to ${persistenceGb} GB`
        : '4 MiB base (auto-expandable)',
      purpose: config.enablePersistence
        ? 'Writable USB storage for captures, companion XP, workspace snapshots, and session logs.'
        : 'Reserved writable Linux partition for optional USB data expansion.',
    },
  ];

  return {
    rawImageMb,
    compressedEstimateMb: baseCompressedMb,
    persistenceGb,
    recommendedUsbGb,
    installDiskMb,
    partitionLayout,
  };
}

export interface OverlayLaunchEntry {
  index: number;
  id: string;
  title: string;
  shortTitle: string;
  mode: 'live' | 'install' | 'live-persistent' | 'recovery';
  description: string;
  command: string;
  kernelFlags: string;
}

export function getLinuxBootMenuEntries(
  config: LinuxUsbBuildConfig,
  versionName = '1.1.0'
): OverlayLaunchEntry[] {
  return [
    {
      index: 0,
      id: 'live-persistent',
      title: `PlatyPi OS v${versionName} — Live View + Writable USB Storage`,
      shortTitle: 'Live View + USB Save',
      mode: 'live-persistent',
      description: 'Runs PlatyPi OS straight from USB on top of your existing Kali or Parrot OS, saving progress back to the USB drive.',
      command: `bash RUN-PLATYPI-LIVE.sh --persistent --port=${config.appPort}`,
      kernelFlags: `platypi.mode=live platypi.persist=1 platypi.port=${config.appPort}`,
    },
    {
      index: 1,
      id: 'live-ram',
      title: `PlatyPi OS v${versionName} — Live View (RAM Only · Zero Writes)`,
      shortTitle: 'Live View (RAM Only)',
      mode: 'live',
      description: 'Opens PlatyPi OS in memory with zero writes to either your Kali/Parrot drive or the USB stick.',
      command: `bash RUN-PLATYPI-LIVE.sh --ram --port=${config.appPort}`,
      kernelFlags: `platypi.mode=live platypi.ram=1 platypi.port=${config.appPort}`,
    },
    {
      index: 2,
      id: 'install-machine',
      title: `PlatyPi OS v${versionName} — Install on Top of Kali / Parrot`,
      shortTitle: 'Install PlatyPi OS',
      mode: 'install',
      description: `Copies PlatyPi OS into ${config.installPath} on your existing Kali or Parrot OS, keeping your OS completely intact.`,
      command: `sudo bash INSTALL-PLATYPI-OS.sh --prefix=${config.installPath} --port=${config.appPort}`,
      kernelFlags: `platypi.mode=install platypi.prefix=${config.installPath}`,
    },
    {
      index: 3,
      id: 'diagnostics',
      title: `PlatyPi OS v${versionName} — Host Compatibility Check`,
      shortTitle: 'Host Check & Repair',
      mode: 'recovery',
      description: 'Verifies Node.js, Kali/Parrot OS detection, USB read/write permissions, and connected RF adapters.',
      command: 'bash RUN-PLATYPI-LIVE.sh --check',
      kernelFlags: 'platypi.mode=check',
    },
  ];
}

export function generateLinuxUsbGrubCfg(
  config: LinuxUsbBuildConfig,
  versionName: string
): string {
  const entries = getLinuxBootMenuEntries(config, versionName);
  const defaultIdx =
    config.defaultBootMode === 'install'
      ? 2
      : config.defaultBootMode === 'live'
        ? 1
        : 0;
  const label = config.volumeLabel;

  const menuBlocks = entries
    .map(
      (entry) => `menuentry "${entry.title}" {
    search --no-floppy --set=root --label ${label}
    echo "PlatyPi OS v${versionName} is an overlay image designed to run ON TOP of an"
    echo "existing Kali Linux or Parrot OS installation — your host OS stays intact."
    echo ""
    echo "1. Boot into your existing Kali Linux or Parrot OS desktop."
    echo "2. Plug in this writable USB drive (label: ${label})."
    echo "3. Run:"
    echo "     ${entry.command}"
    sleep 15
}`
    )
    .join('\n\n');

  return `# PlatyPi OS v${versionName} — Writable USB Menu (Overlay for Kali & Parrot Hosts)
# Notice: This is NOT a Kali or Parrot OS replacement image.
# It runs PlatyPi OS on top of your existing Kali Linux or Parrot OS machine.
set timeout=10
set default=${defaultIdx}
set color_normal=light-gray/black
set color_highlight=black/cyan

${menuBlocks}
`;
}

export function generateLinuxUsbSyslinuxCfg(
  config: LinuxUsbBuildConfig,
  versionName: string
): string {
  const entries = getLinuxBootMenuEntries(config, versionName);
  const defaultId =
    config.defaultBootMode === 'install'
      ? 'install-machine'
      : config.defaultBootMode === 'live'
        ? 'live-ram'
        : 'live-persistent';

  const blocks = entries
    .map(
      (entry) => `LABEL ${entry.id}
  MENU LABEL ${entry.shortTitle}
  SAY PlatyPi OS v${versionName} — Run on existing Kali or Parrot desktop: ${entry.command}`
    )
    .join('\n\n');

  return `UI menu.c32
PROMPT 0
TIMEOUT 100
DEFAULT ${defaultId}
MENU TITLE PlatyPi OS v${versionName} — Writable USB (For Kali & Parrot Hosts)

${blocks}
`;
}

export function generateKaliParrotProfileEnv(
  config: LinuxUsbBuildConfig,
  versionName: string
): string {
  return [
    '# PlatyPi OS — Writable USB Overlay Profile (Existing Kali & Parrot Hosts)',
    `PLATYPI_VERSION="${versionName}"`,
    'PLATYPI_IMAGE_TYPE="overlay-writable-usb"',
    `PLATYPI_DEFAULT_MODE="${config.defaultBootMode}"`,
    `PLATYPI_ARCH_TARGET="${config.archTarget}"`,
    `PLATYPI_VOLUME_LABEL="${config.volumeLabel}"`,
    `PLATYPI_INSTALL_PATH="${config.installPath}"`,
    `PLATYPI_PORT="${config.appPort}"`,
    `PLATYPI_PERSISTENCE="${config.enablePersistence ? '1' : '0'}"`,
    `PLATYPI_PERSISTENCE_GB="${config.persistenceSizeGb}"`,
    `PLATYPI_RF_UDEV="${config.enableRfUdevRules ? '1' : '0'}"`,
    `PLATYPI_SYSTEMD_AUTOSTART="${config.enableSystemdAutostart ? '1' : '0'}"`,
    `PLATYPI_DESKTOP_SHORTCUT="${config.enableDesktopShortcut ? '1' : '0'}"`,
    `PLATYPI_TOR_ROUTING="${config.enableTorRouting ? '1' : '0'}"`,
    `PLATYPI_APT_PACKAGES="${config.installAptPackages ? '1' : '0'}"`,
    `PLATYPI_KIOSK_AUTOLAUNCH="${config.enableKioskAutolaunch ? '1' : '0'}"`,
    '',
  ].join('\n');
}

export function generateLinuxLiveViewLauncherSh(
  config: LinuxUsbBuildConfig,
  versionName: string
): string {
  return `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# PlatyPi OS (v${versionName}) — Live View Launcher (Runs on Top of Kali / Parrot)
# Leaves your existing Kali Linux or Parrot OS installation completely untouched.
#   --persistent   Save captures & Gotchi state onto this writable USB drive
#   --ram          Run strictly in memory (zero writes to USB or host disk)
#   --check        Inspect host OS, Node.js, and USB write permissions only
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
if [ -f "$SCRIPT_DIR/platypi_system/portable-server.mjs" ]; then
  USB_ROOT="$SCRIPT_DIR"
else
  USB_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
fi

SERVER_MJS="$USB_ROOT/platypi_system/portable-server.mjs"
DIST_INDEX="$USB_ROOT/platypi_system/dist/index.html"

# Resolve Node.js even when launched from a minimal desktop menu or Live USB shell
NODE_BIN="$(command -v node || true)"
if [ -z "$NODE_BIN" ]; then
  for cand in /usr/bin/node /usr/local/bin/node "$HOME"/.nvm/versions/node/*/bin/node; do
    if [ -x "$cand" ]; then
      NODE_BIN="$cand"
      break
    fi
  done
fi

export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$PATH"

PERSIST="${config.enablePersistence ? '1' : '0'}"
PORT="${config.appPort}"
OPEN_KIOSK="${config.enableKioskAutolaunch ? '1' : '0'}"
CHECK_ONLY=0
NO_ROOT=0
ELEVATED_ATTEMPT=0

for arg in "$@"; do
  case "$arg" in
    --persistent) PERSIST="1" ;;
    --ram|--ephemeral) PERSIST="0" ;;
    --kiosk) OPEN_KIOSK="1" ;;
    --check) CHECK_ONLY=1 ;;
    --no-root) NO_ROOT=1 ;;
    --elevated-attempt) ELEVATED_ATTEMPT=1 ;;
    --port=*) PORT="\${arg#*=}" ;;
  esac
done

# Auto-elevate via sudo so portable-server.mjs can switch USB Wi-Fi modes (monitor / managed / promiscuous)
if [ "$(id -u)" -ne 0 ] && [ "$CHECK_ONLY" -eq 0 ] && [ "$NO_ROOT" -eq 0 ] && [ "$ELEVATED_ATTEMPT" -eq 0 ]; then
  if command -v sudo >/dev/null 2>&1; then
    echo "[PlatyPi] Requesting sudo privileges for USB Wi-Fi adapter control..."
    if sudo -E bash "$0" "$@" --elevated-attempt; then
      exit 0
    fi
    echo "[!] sudo prompt was cancelled or unavailable — continuing without root (Wi-Fi mode switching may be blocked)."
  fi
fi

IW_BIN="$(command -v iw || true)"
if [ -z "$IW_BIN" ]; then
  for cand in /usr/sbin/iw /sbin/iw /usr/bin/iw /bin/iw; do
    if [ -x "$cand" ]; then
      IW_BIN="$cand"
      break
    fi
  done
fi
if [ -n "$IW_BIN" ]; then
  export PLATYPI_IW_PATH="$IW_BIN"
fi
TSHARK_BIN="$(command -v tshark || true)"
IS_ROOT=0
[ "$(id -u)" -eq 0 ] && IS_ROOT=1

DETECTED_OS="linux"
DETECTED_PRETTY="Linux"
if [ -f /etc/os-release ]; then
  # shellcheck disable=SC1091
  . /etc/os-release
  DETECTED_OS="\${ID:-linux}"
  DETECTED_PRETTY="\${PRETTY_NAME:-Linux}"
fi

USB_WRITABLE=0
if [ -w "$USB_ROOT" ]; then
  PROBE_FILE="$USB_ROOT/.platypi-write-test.$$"
  if ( : > "$PROBE_FILE" ) 2>/dev/null; then
    rm -f "$PROBE_FILE" 2>/dev/null || true
    USB_WRITABLE=1
  fi
fi

echo "========================================================================"
echo "  PlatyPi OS v${versionName} — Live View Overlay"
echo "  Host Machine : $DETECTED_PRETTY ($DETECTED_OS / $(uname -m))"
echo "  Storage Mode : $([ "$PERSIST" = "1" ] && [ "$USB_WRITABLE" = "1" ] && echo "Writable USB Drive ($USB_ROOT/platypi-data)" || echo "RAM Only (Zero Disk Writes)")"
echo "  Browser URL  : http://127.0.0.1:$PORT"
echo "  Root Access  : $([ "$IS_ROOT" -eq 1 ] && echo 'YES (USB Wi-Fi mode switching enabled)' || echo 'NO (re-run with sudo or without --no-root to switch modes)')"
echo "  Wi-Fi Tool   : $([ -n "$IW_BIN" ] && echo "READY ($IW_BIN)" || echo 'NOT FOUND (sudo apt-get install -y iw)')"
echo "  Packet Cap   : $([ -n "$TSHARK_BIN" ] && echo "READY ($TSHARK_BIN)" || echo 'OPTIONAL (sudo apt-get install -y tshark)')"
echo "========================================================================"

if [ "$CHECK_ONLY" -eq 1 ]; then
  echo "Node.js : $([ -n "$NODE_BIN" ] && "$NODE_BIN" -v || echo 'NOT INSTALLED (sudo apt-get install -y nodejs)')"
  echo "Runtime : $([ -f "$SERVER_MJS" ] && echo 'OK (portable-server.mjs)' || echo 'MISSING portable-server.mjs')"
  echo "Web UI  : $([ -f "$DIST_INDEX" ] && echo 'OK (dist/index.html)' || echo 'MISSING dist/index.html')"
  echo "USB Dir : $([ "$USB_WRITABLE" = "1" ] && echo 'Writable' || echo 'Read-only mount (will auto-use RAM workspace)')"
  echo "Root    : $([ "$IS_ROOT" -eq 1 ] && echo 'OK (root)' || echo 'Standard user (use sudo for monitor/promiscuous mode switching)')"
  echo "iw      : $([ -n "$IW_BIN" ] && echo "OK ($IW_BIN)" || echo 'MISSING (install iw)')"
  echo "tshark  : $([ -n "$TSHARK_BIN" ] && echo "OK ($TSHARK_BIN)" || echo 'OPTIONAL (install tshark for live Packet Viewer)')"
  echo "Wireless Interfaces:"
  if [ -n "$IW_BIN" ]; then
    "$IW_BIN" dev 2>/dev/null || echo "  (none reported by iw dev)"
  else
    ls -d /sys/class/net/*/wireless 2>/dev/null || echo "  (none detected)"
  fi
  echo "Status  : Compatible overlay check finished."
  if [ ! -f "$SERVER_MJS" ] || [ ! -f "$DIST_INDEX" ]; then
    exit 1
  fi
  exit 0
fi

if [ ! -f "$SERVER_MJS" ] || [ ! -f "$DIST_INDEX" ]; then
  echo "[!] Incomplete PlatyPi OS USB bundle: missing platypi_system/portable-server.mjs or dist/index.html."
  echo "    Re-download or re-flash the PlatyPi OS USB kit and try again."
  exit 1
fi

if [ -z "$NODE_BIN" ]; then
  echo "[!] Node.js is needed on your host to launch PlatyPi OS Live View."
  if command -v apt-get >/dev/null 2>&1; then
    echo "    Run: sudo apt-get update && sudo apt-get install -y nodejs"
  fi
  exit 1
fi

IS_TEMP_DATA=0
if [ "$PERSIST" = "1" ] && [ "$USB_WRITABLE" = "1" ]; then
  DATA_DIR="$USB_ROOT/platypi-data"
  mkdir -p "$DATA_DIR"
  echo "[PlatyPi] Writable USB storage active: $DATA_DIR"
else
  DATA_DIR="$(mktemp -d /tmp/platypi-live.XXXXXX)"
  IS_TEMP_DATA=1
  echo "[PlatyPi] Ephemeral RAM workspace active: $DATA_DIR (cleaned on exit)"
fi

export PORT="$PORT"
export HOST="127.0.0.1"
export PLATYPI_MODE="live"
export PLATYPI_HOST_OS="$DETECTED_OS"
export PLATYPI_DATA_DIR="$DATA_DIR"
export PLATYPI_USB_ROOT="$USB_ROOT"
export PLATYPI_IS_ADMIN="$IS_ROOT"

if [ "$OPEN_KIOSK" = "1" ]; then
  # Avoid double-opening a browser tab; wait cleanly until the local server answers
  export NO_OPEN="1"
  (
    for _ in $(seq 1 50); do
      if command -v curl >/dev/null 2>&1 && curl -sf "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
        break
      fi
      sleep 0.3
    done
    if command -v chromium >/dev/null 2>&1; then
      chromium --app="http://127.0.0.1:$PORT" --noerrdialogs --disable-infobars >/dev/null 2>&1 &
    elif command -v chromium-browser >/dev/null 2>&1; then
      chromium-browser --app="http://127.0.0.1:$PORT" --noerrdialogs --disable-infobars >/dev/null 2>&1 &
    elif command -v xdg-open >/dev/null 2>&1; then
      xdg-open "http://127.0.0.1:$PORT" >/dev/null 2>&1 || true
    fi
  ) &
else
  # Let portable-server.mjs open the exact bound URL (even if port auto-increments on EADDRINUSE)
  export NO_OPEN="0"
fi

SERVER_PID=""
cleanup() {
  if [ -n "$SERVER_PID" ] && kill -0 "$SERVER_PID" 2>/dev/null; then
    kill "$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
  fi
  if [ "$IS_TEMP_DATA" -eq 1 ] && [ -n "$DATA_DIR" ]; then
    rm -rf "$DATA_DIR" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

cd "$USB_ROOT/platypi_system"
"$NODE_BIN" "$SERVER_MJS" &
SERVER_PID=$!
wait "$SERVER_PID"
`;
}

export function generateLinuxInstallerSh(
  config: LinuxUsbBuildConfig,
  versionName: string
): string {
  const pkgList = PLATYPI_HOST_OPTIONAL_PACKAGES.join(' ');
  return `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# PlatyPi OS (v${versionName}) — Overlay Installer for Existing Kali & Parrot OS
# Installs PlatyPi OS ON TOP OF your current Kali Linux or Parrot OS machine at
# ${config.installPath} without overwriting your OS, files, or desktop.
#
# Usage:
#   sudo bash INSTALL-PLATYPI-OS.sh                 # Interactive install
#   sudo bash INSTALL-PLATYPI-OS.sh --yes           # Unattended install
#   sudo bash INSTALL-PLATYPI-OS.sh --skip-apt      # 100% offline install
#   sudo bash INSTALL-PLATYPI-OS.sh --uninstall     # Cleanly remove PlatyPi OS
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
if [ -f "$SCRIPT_DIR/platypi_system/portable-server.mjs" ]; then
  USB_ROOT="$SCRIPT_DIR"
else
  USB_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
fi

INSTALL_DIR="${config.installPath}"
PORT="${config.appPort}"
AUTO_YES=0
SKIP_APT="${config.installAptPackages ? '0' : '1'}"
UNINSTALL=0
ENABLE_UDEV="${config.enableRfUdevRules ? '1' : '0'}"
ENABLE_SYSTEMD="${config.enableSystemdAutostart ? '1' : '0'}"
ENABLE_DESKTOP="${config.enableDesktopShortcut ? '1' : '0'}"
ENABLE_TOR="${config.enableTorRouting ? '1' : '0'}"

for arg in "$@"; do
  case "$arg" in
    --yes|-y) AUTO_YES=1 ;;
    --skip-apt|--offline) SKIP_APT=1 ;;
    --uninstall) UNINSTALL=1 ;;
    --prefix=*) INSTALL_DIR="\${arg#*=}" ;;
    --port=*) PORT="\${arg#*=}" ;;
  esac
done

if [ "$(id -u)" -ne 0 ]; then
  echo "[!] Please run as root: sudo bash $0 $*"
  exit 1
fi

if [ "$UNINSTALL" -eq 1 ]; then
  echo "[PlatyPi] Removing PlatyPi OS overlay (your Kali / Parrot OS stays intact)..."
  systemctl disable --now platypi.service 2>/dev/null || true
  rm -f /etc/systemd/system/platypi.service
  rm -f /etc/udev/rules.d/99-platypi-rf.rules
  rm -f /usr/local/bin/platypi-os
  rm -f /usr/share/applications/platypi-os.desktop
  rm -rf "$INSTALL_DIR"
  systemctl daemon-reload 2>/dev/null || true
  udevadm control --reload-rules 2>/dev/null || true
  echo "[PlatyPi] Cleanly uninstalled."
  exit 0
fi

OS_ID="debian"
OS_PRETTY="Linux"
if [ -f /etc/os-release ]; then
  # shellcheck disable=SC1091
  . /etc/os-release
  OS_ID="\${ID:-debian}"
  OS_PRETTY="\${PRETTY_NAME:-Linux}"
fi
HOST_ARCH="$(uname -m)"

echo "========================================================================"
echo "  PlatyPi OS v${versionName} — Overlay Installer"
echo "  Existing Host OS : $OS_PRETTY ($OS_ID / $HOST_ARCH)"
echo "  Install Location : $INSTALL_DIR (host OS stays untouched)"
echo "  Local URL        : http://127.0.0.1:$PORT"
echo "========================================================================"

if [ "$OS_ID" != "kali" ] && [ "$OS_ID" != "parrot" ]; then
  echo "[!] Note: Detected '$OS_ID'. This overlay is tuned for Kali Linux & Parrot OS machines."
fi

if [ "$AUTO_YES" -ne 1 ]; then
  read -r -p "Install PlatyPi OS on top of $OS_PRETTY? [Y/n]: " CONFIRM
  case "\${CONFIRM:-Y}" in
    [nN]*) echo "Cancelled — no changes made."; exit 0 ;;
  esac
fi

if [ "$SKIP_APT" != "1" ] && command -v apt-get >/dev/null 2>&1; then
  echo "[1/5] Checking host runtime dependencies on $OS_ID..."
  apt-get update -qq || true
  apt-get install -y -qq ${pkgList} || true
else
  echo "[1/5] Offline mode (--skip-apt) — skipping apt-get."
fi

if [ ! -f "$USB_ROOT/platypi_system/portable-server.mjs" ] || [ ! -f "$USB_ROOT/platypi_system/dist/index.html" ]; then
  echo "[!] Incomplete PlatyPi OS USB bundle: missing platypi_system/portable-server.mjs or dist/index.html."
  exit 1
fi

echo "[2/5] Copying PlatyPi OS runtime & USB data to $INSTALL_DIR..."
mkdir -p "$INSTALL_DIR"
cp -Rf "$USB_ROOT/platypi_system/." "$INSTALL_DIR/"
if [ -f "$USB_ROOT/platypi_usb_snapshot.json" ]; then
  cp -f "$USB_ROOT/platypi_usb_snapshot.json" "$INSTALL_DIR/platypi_usb_snapshot.json"
fi
if [ -d "$USB_ROOT/platypi-data" ]; then
  mkdir -p "$INSTALL_DIR/platypi-data"
  cp -Rf "$USB_ROOT/platypi-data/." "$INSTALL_DIR/platypi-data/"
fi
if [ -d "$USB_ROOT/captures" ]; then
  mkdir -p "$INSTALL_DIR/captures"
  cp -Rf "$USB_ROOT/captures/." "$INSTALL_DIR/captures/"
fi
chmod -R a+rX "$INSTALL_DIR"

NODE_BIN="$(command -v node || true)"
if [ -z "$NODE_BIN" ]; then
  for cand in /usr/bin/node /usr/local/bin/node; do
    if [ -x "$cand" ]; then
      NODE_BIN="$cand"
      break
    fi
  done
fi
if [ -z "$NODE_BIN" ]; then
  echo "[!] Node.js was not found on this system. Install Node.js 18+ (sudo apt-get install -y nodejs) and re-run."
  exit 1
fi

if [ "$ENABLE_UDEV" = "1" ] && [ -f "$USB_ROOT/platypi_os/99-platypi-rf.rules" ]; then
  echo "[3/5] Installing passive RF / BLE / SDR udev rules..."
  cp -f "$USB_ROOT/platypi_os/99-platypi-rf.rules" /etc/udev/rules.d/99-platypi-rf.rules
  udevadm control --reload-rules 2>/dev/null || true
  udevadm trigger 2>/dev/null || true
else
  echo "[3/5] Skipping RF udev rules."
fi

REAL_USER="\${SUDO_USER:-}"
if [ -n "$REAL_USER" ] && id "$REAL_USER" >/dev/null 2>&1; then
  for grp in dialout bluetooth plugdev wireshark netdev; do
    getent group "$grp" >/dev/null 2>&1 && usermod -aG "$grp" "$REAL_USER" || true
  done
fi

echo "[4/5] Creating 'platypi-os' command and systemd service..."
cat > /usr/local/bin/platypi-os <<EOF
#!/usr/bin/env bash
export PORT="$PORT"
export HOST="127.0.0.1"
export NODE_ENV="production"
export PLATYPI_HOST_OS="$OS_ID"
cd "$INSTALL_DIR"
exec "$NODE_BIN" "$INSTALL_DIR/portable-server.mjs"
EOF
chmod +x /usr/local/bin/platypi-os

if [ "$ENABLE_SYSTEMD" = "1" ] && command -v systemctl >/dev/null 2>&1; then
  cat > /etc/systemd/system/platypi.service <<EOF
[Unit]
Description=PlatyPi OS Overlay Service ($OS_PRETTY)
After=network-online.target bluetooth.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=$INSTALL_DIR
Environment=HOST=127.0.0.1
Environment=PORT=$PORT
Environment=NO_OPEN=1
Environment=NODE_ENV=production
Environment=PLATYPI_HOST_OS=$OS_ID
Environment=PLATYPI_TOR=$ENABLE_TOR
ExecStart=$NODE_BIN $INSTALL_DIR/portable-server.mjs
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload 2>/dev/null || true
  systemctl enable --now platypi.service 2>/dev/null || true
fi

if [ "$ENABLE_DESKTOP" = "1" ]; then
  echo "[5/5] Adding PlatyPi OS icon to desktop & Applications menu..."
  mkdir -p /usr/share/applications
  cat > /usr/share/applications/platypi-os.desktop <<EOF
[Desktop Entry]
Type=Application
Name=PlatyPi OS
Comment=Defensive Security & RF Companion Overlay running on $OS_PRETTY
Exec=sh -c "xdg-open http://127.0.0.1:$PORT"
Terminal=false
Categories=Network;Security;System;
EOF
  if [ -n "$REAL_USER" ] && [ -d "/home/$REAL_USER/Desktop" ]; then
    cp -f /usr/share/applications/platypi-os.desktop "/home/$REAL_USER/Desktop/PlatyPi-OS.desktop"
    chown "$REAL_USER:$REAL_USER" "/home/$REAL_USER/Desktop/PlatyPi-OS.desktop"
    chmod +x "/home/$REAL_USER/Desktop/PlatyPi-OS.desktop"
  fi
  if [ "${config.enableKioskAutolaunch ? '1' : '0'}" = "1" ] && [ -n "$REAL_USER" ] && [ -d "/home/$REAL_USER" ]; then
    mkdir -p "/home/$REAL_USER/.config/autostart"
    cp -f /usr/share/applications/platypi-os.desktop "/home/$REAL_USER/.config/autostart/platypi-os.desktop"
    chown -R "$REAL_USER:$REAL_USER" "/home/$REAL_USER/.config/autostart"
  fi
fi

echo ""
echo "========================================================================"
echo "  DONE! PlatyPi OS v${versionName} is now running on top of $OS_PRETTY"
echo "  Open in browser : http://127.0.0.1:$PORT"
echo "  CLI launcher    : platypi-os"
echo "  Service status  : sudo systemctl status platypi"
echo "  Uninstall       : sudo bash $0 --uninstall"
echo "========================================================================"
`;
}

export function generateLinuxWriteUsbSh(
  config: LinuxUsbBuildConfig,
  versionName: string
): string {
  const imgFile = formatLinuxUsbImageFilename(config);
  return `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# PlatyPi OS (v${versionName}) — Safe Writable USB Drive Writer (Linux / macOS)
# Writes ${imgFile} onto a target USB stick so you can plug it into any
# existing Kali Linux or Parrot OS machine.
# ==============================================================================

IMG_PATH="\${1:-$imgFile}"
TARGET_DEV="\${2:-}"

if [ "$(id -u)" -ne 0 ]; then
  echo "[!] Run with sudo: sudo bash $0 <image.img.gz> /dev/sdX"
  exit 1
fi

if [ ! -f "$IMG_PATH" ]; then
  echo "[!] Image file not found: $IMG_PATH"
  exit 1
fi

if [ -z "$TARGET_DEV" ]; then
  echo "Detected USB block devices:"
  if command -v lsblk >/dev/null 2>&1; then
    lsblk -o NAME,SIZE,TRAN,RM,TYPE,MODEL,MOUNTPOINT | grep -E "NAME|usb|disk" || true
  fi
  read -r -p "Enter target USB device (e.g. /dev/sdb — NEVER your OS disk!): " TARGET_DEV
fi

if [ ! -b "$TARGET_DEV" ]; then
  echo "[!] Not a valid block device: $TARGET_DEV"
  exit 1
fi

ROOT_SRC="$(findmnt -n -o SOURCE / 2>/dev/null || true)"
if [ -n "$ROOT_SRC" ] && [[ "$ROOT_SRC" == "$TARGET_DEV"* ]]; then
  echo "[!] SAFETY ABORT: $TARGET_DEV hosts your root filesystem ($ROOT_SRC)."
  exit 1
fi

echo "WARNING: This will ERASE all data on $TARGET_DEV and write $IMG_PATH."
read -r -p "Type ERASE to continue: " CONFIRM
if [ "$CONFIRM" != "ERASE" ]; then
  echo "Cancelled."
  exit 0
fi

umount "\${TARGET_DEV}"?* 2>/dev/null || true

if [[ "$IMG_PATH" == *.gz ]]; then
  echo "[PlatyPi] Decompressing and writing PlatyPi OS image to $TARGET_DEV..."
  gzip -dc "$IMG_PATH" | dd of="$TARGET_DEV" bs=4M status=progress conv=fsync
else
  echo "[PlatyPi] Writing raw PlatyPi OS image to $TARGET_DEV..."
  dd if="$IMG_PATH" of="$TARGET_DEV" bs=4M status=progress conv=fsync
fi

sync
echo "[PlatyPi] Done! Unplug safely and insert into your Kali Linux or Parrot OS machine."
echo "  Live View : bash RUN-PLATYPI-LIVE.sh --persistent"
echo "  Install   : sudo bash INSTALL-PLATYPI-OS.sh"
`;
}

export function generateLinuxWriteUsbPs1(
  config: LinuxUsbBuildConfig,
  versionName: string
): string {
  const imgFile = formatLinuxUsbImageFilename(config);
  return `# PlatyPi OS (v${versionName}) — Windows Helper to Write Writable USB Drive
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "  PlatyPi OS Writable USB Writer Helper" -ForegroundColor Cyan
Write-Host "  Image: ${imgFile} (for existing Kali & Parrot machines)" -ForegroundColor Gray
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Detected USB drives:" -ForegroundColor Green
Get-Disk | Where-Object { $_.BusType -eq 'USB' } | Format-Table Number, FriendlyName, @{N='SizeGB';E={[math]::Round($_.Size/1GB,1)}}, PartitionStyle -AutoSize
Write-Host ""
Write-Host "Write ${imgFile} to your USB drive using:" -ForegroundColor Yellow
Write-Host "  1. Rufus          -> Select ${imgFile} -> Pick USB -> START"
Write-Host "  2. balenaEtcher   -> Flash from file -> ${imgFile} -> Pick USB -> Flash!"
Write-Host "  3. RPi Imager     -> Choose OS -> Use custom -> ${imgFile} -> Write"
Write-Host ""
Write-Host "Then plug the USB drive into your existing Kali Linux or Parrot OS machine:"
Write-Host "  - Live View : bash RUN-PLATYPI-LIVE.sh --persistent"
Write-Host "  - Install   : sudo bash INSTALL-PLATYPI-OS.sh"
`;
}

export function generateLinuxUsbReadmeTxt(
  config: LinuxUsbBuildConfig,
  versionName: string
): string {
  const imgFile = formatLinuxUsbImageFilename(config);
  return `===============================================================================
  PlatyPi OS (v${versionName}) — Writable USB Drive Image
  Runs on top of existing Kali Linux & Parrot OS machines (no OS replacement!)
===============================================================================

Image File          : ${imgFile}
Volume Label        : ${config.volumeLabel}
Architecture        : ${config.archTarget}
Default Launch Mode : ${config.defaultBootMode === 'install' ? 'Install PlatyPi OS' : config.defaultBootMode === 'live' ? 'Live View (RAM Only)' : 'Live View + Writable USB Storage'}
Install Destination : ${config.installPath}

STEP 1 — WRITE THIS IMAGE TO A USB DRIVE (8 GB+)
  - GUI (Windows / macOS / Linux):
      Use Rufus, balenaEtcher, or Raspberry Pi Imager -> select ${imgFile}
      -> choose your USB drive -> Write.
  - Terminal (Linux / macOS):
      sudo bash platypi_os/write-platypi-usb.sh ${imgFile} /dev/sdX

STEP 2 — PLUG INTO YOUR EXISTING KALI LINUX OR PARROT OS MACHINE
  Your Kali or Parrot OS stays completely intact. Open a terminal on the USB drive:

  OPTION A — LIVE VIEW (Run straight from USB, no host OS changes)
      bash RUN-PLATYPI-LIVE.sh --persistent    # Saves progress back to USB
      bash RUN-PLATYPI-LIVE.sh --ram           # Zero writes anywhere

  OPTION B — INSTALL ON TOP OF YOUR KALI / PARROT MACHINE
      sudo bash INSTALL-PLATYPI-OS.sh          # Installs into ${config.installPath}
      sudo bash INSTALL-PLATYPI-OS.sh --skip-apt   # 100% offline install
      sudo bash INSTALL-PLATYPI-OS.sh --uninstall  # Clean removal anytime
`;
}

export interface LiveDesktopAppItem {
  id: string;
  title: string;
  category: string;
  command: string;
  description: string;
  sampleOutput: string[];
}

export const LIVE_VIEW_DESKTOP_APPS: LiveDesktopAppItem[] = [
  {
    id: 'cockpit',
    title: 'PlatyPi OS Live View',
    category: 'USB Overlay',
    command: 'bash RUN-PLATYPI-LIVE.sh --persistent',
    description: 'Launches PlatyPi OS straight from the USB stick on top of your Kali or Parrot desktop.',
    sampleOutput: [
      'Host detected: Existing Kali Linux / Parrot OS desktop (untouched)',
      'Writable USB storage mounted: PLATYPI_OS/platypi-data',
      'Serving PlatyPi OS workspace on http://127.0.0.1:3000',
      'Unplug safely anytime — your host OS files remain unchanged.',
    ],
  },
  {
    id: 'installer',
    title: 'Install PlatyPi OS',
    category: 'Overlay Setup',
    command: 'sudo bash INSTALL-PLATYPI-OS.sh',
    description: 'Copies PlatyPi OS into /opt/platypi with systemd autostart, desktop icon, and RF rules.',
    sampleOutput: [
      'Host OS verified — installing PlatyPi OS overlay alongside your existing OS',
      'Copying runtime & USB saves into /opt/platypi',
      'Installing passive RF/BLE/SDR udev rules (99-platypi-rf.rules)',
      'Enabled platypi.service -> open http://127.0.0.1:3000 anytime',
    ],
  },
  {
    id: 'rf-probe',
    title: 'RF & USB Device Check',
    category: 'Hardware',
    command: 'bash RUN-PLATYPI-LIVE.sh --check',
    description: 'Checks Node.js, USB write access, and connected RF/BLE/SDR adapters on the host.',
    sampleOutput: [
      'Host check: Debian-family OS (Kali / Parrot) compatible',
      'USB volume PLATYPI_OS: Read/Write ready',
      'Checking /dev/platypi-t114, /dev/platypi-biscuit, /dev/platypi-ubertooth rules',
    ],
  },
  {
    id: 'ram-only',
    title: 'RAM-Only Session',
    category: 'Zero Writes',
    command: 'bash RUN-PLATYPI-LIVE.sh --ram',
    description: 'Starts PlatyPi OS purely in temporary RAM with zero writes to the host or USB drive.',
    sampleOutput: [
      'Created ephemeral workspace /tmp/platypi-live.XXXXXX',
      '0 bytes written to host SSD · 0 bytes written to USB',
      'Workspace auto-cleans immediately when closed.',
    ],
  },
];
