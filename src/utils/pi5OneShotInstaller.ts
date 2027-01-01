/**
 * PlatyPi OS — Raspberry Pi 5 Alongside-Pi-OS One-Shot Installer Engine.
 *
 * Pure browser-safe & Node-safe module that generates:
 *  1) A tiny pipe-safe `curl -fsSL ... | bash` bootstrapper (`GET /api/pi5-os/one-shot-install.sh`)
 *  2) A complete self-contained single-file one-shot installer (`PlatyPi-Pi5-OneShot.sh`)
 *     that safely installs PlatyPi OS into `/opt/platypi` alongside Raspberry Pi OS
 *     (never wiping SD/NVMe partitions, never locking out existing Pi OS users, and
 *      preserving Pi OS Wi-Fi/Desktop by default).
 */

import {
  PI5_APP_PORT,
  sanitizePi5Hostname,
  sanitizePi5Ssid,
} from './pi5ImageBuilderLogic.ts';

export const PI5_ONE_SHOT_FILENAME = 'PlatyPi-Pi5-OneShot.sh';
export const PI5_BUNDLED_FLASH_FILENAME = 'PlatyPi-Pi5-Imager.sh';
export const PI5_BOOTFS_BUNDLE_FILENAME = 'PlatyPi-PiOS-Bootfs-Bundle.zip';
export const PI5_ONE_SHOT_INSTALL_DIR = '/opt/platypi';
export const PI5_RASPIOS_ARM64_DESKTOP_URL =
  'https://downloads.raspberrypi.com/raspios_arm64_latest';
export const PI5_RASPIOS_ARM64_LITE_URL =
  'https://downloads.raspberrypi.com/raspios_lite_arm64_latest';
export const PI5_NODE_ARM64_URL =
  'https://nodejs.org/dist/v22.14.0/node-v22.14.0-linux-arm64.tar.xz';

export type Pi5KaliParrotToolProfile = 'repos-only' | 'essential-rf-net' | 'full-arsenal';

export interface Pi5OneShotConfig {
  /** Keep the Pi's existing hostname (default true when running alongside Pi OS). */
  keepExistingHostname: boolean;
  /** Used only if keepExistingHostname is false. */
  hostname: string;
  /** Port for PlatyPi OS web cockpit (default 3000). */
  appPort: number;
  /** Add PlatyPi OS app menu & Desktop shortcut alongside Pi OS Desktop. */
  installDesktopShortcut: boolean;
  /** Optional full-screen Touch/HDMI Kiosk autostart on Pi OS login (default false). */
  enableAutostartKiosk: boolean;
  /** Install Raspberry Pi Touch Display 2 helper & display_auto_detect=1 safely. */
  configureTouchDisplay2: boolean;
  /** Opt-in built-in Wi-Fi Hotspot + USB-C Ethernet Gadget (default false to keep Pi Wi-Fi untouched). */
  enableHotspotAndUsbGadget: boolean;
  hotspotSsid: string;
  hotspotPassword: string;
  hotspotBand: '5ghz' | '2.4ghz';
  /** Safely redirect TCP port 80 -> appPort ONLY when port 80 is free. */
  enablePort80Redirect: boolean;
  /** Install BlueZ, usbutils, Avahi & passive radio tools via apt when online. */
  installHardwareTools: boolean;
  /** Configure official Kali Linux ARM64 APT repository (pinned at priority 100 for safe coexistence). */
  enableKaliToolRepo: boolean;
  /** Configure official Parrot Security OS ARM64 APT repository (pinned at priority 100 for safe coexistence). */
  enableParrotToolRepo: boolean;
  /** Curated security/RF tool pack to install automatically from Pi OS / Kali / Parrot repos. */
  kaliParrotToolProfile: Pi5KaliParrotToolProfile;
  /** Bundle current workspace snapshot (platypi_usb_snapshot.json). */
  includeWorkspaceSnapshot: boolean;
  /** Bundle current captures folder. */
  includeCapturesFolder: boolean;
}

export const DEFAULT_PI5_ONE_SHOT_CONFIG: Pi5OneShotConfig = {
  keepExistingHostname: true,
  hostname: 'platypi',
  appPort: PI5_APP_PORT,
  installDesktopShortcut: true,
  enableAutostartKiosk: false,
  configureTouchDisplay2: true,
  enableHotspotAndUsbGadget: false,
  hotspotSsid: 'PlatyPi-5G',
  hotspotPassword: 'platypi-field-5',
  hotspotBand: '5ghz',
  enablePort80Redirect: true,
  installHardwareTools: true,
  enableKaliToolRepo: true,
  enableParrotToolRepo: true,
  kaliParrotToolProfile: 'essential-rf-net',
  includeWorkspaceSnapshot: true,
  includeCapturesFolder: true,
};

function clampAppPort(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return PI5_APP_PORT;
  const rounded = Math.round(n);
  if (rounded < 1024 || rounded > 65535) return PI5_APP_PORT;
  return rounded;
}

export function normalizePi5OneShotConfig(
  raw?: Partial<Pi5OneShotConfig> | null
): Pi5OneShotConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const keepExistingHostname =
    src.keepExistingHostname === undefined
      ? DEFAULT_PI5_ONE_SHOT_CONFIG.keepExistingHostname
      : Boolean(src.keepExistingHostname);
  const hostname = sanitizePi5Hostname(
    typeof src.hostname === 'string' && src.hostname.trim()
      ? src.hostname
      : DEFAULT_PI5_ONE_SHOT_CONFIG.hostname
  );
  const hotspotSsid =
    sanitizePi5Ssid(
      typeof src.hotspotSsid === 'string' ? src.hotspotSsid : DEFAULT_PI5_ONE_SHOT_CONFIG.hotspotSsid
    ) || DEFAULT_PI5_ONE_SHOT_CONFIG.hotspotSsid;
  const rawPass =
    typeof src.hotspotPassword === 'string'
      ? src.hotspotPassword.replace(/[\r\n"'`$\\]/g, '')
      : DEFAULT_PI5_ONE_SHOT_CONFIG.hotspotPassword;
  const hotspotPassword =
    rawPass.length >= 8 && rawPass.length <= 63
      ? rawPass
      : DEFAULT_PI5_ONE_SHOT_CONFIG.hotspotPassword;
  const hotspotBand: '5ghz' | '2.4ghz' = src.hotspotBand === '2.4ghz' ? '2.4ghz' : '5ghz';
  const kaliParrotToolProfile: Pi5KaliParrotToolProfile =
    src.kaliParrotToolProfile === 'repos-only'
      ? 'repos-only'
      : src.kaliParrotToolProfile === 'full-arsenal'
        ? 'full-arsenal'
        : 'essential-rf-net';

  return {
    keepExistingHostname,
    hostname,
    appPort: clampAppPort(src.appPort),
    installDesktopShortcut:
      src.installDesktopShortcut === undefined
        ? DEFAULT_PI5_ONE_SHOT_CONFIG.installDesktopShortcut
        : Boolean(src.installDesktopShortcut),
    enableAutostartKiosk:
      src.enableAutostartKiosk === undefined
        ? DEFAULT_PI5_ONE_SHOT_CONFIG.enableAutostartKiosk
        : Boolean(src.enableAutostartKiosk),
    configureTouchDisplay2:
      src.configureTouchDisplay2 === undefined
        ? DEFAULT_PI5_ONE_SHOT_CONFIG.configureTouchDisplay2
        : Boolean(src.configureTouchDisplay2),
    enableHotspotAndUsbGadget:
      src.enableHotspotAndUsbGadget === undefined
        ? DEFAULT_PI5_ONE_SHOT_CONFIG.enableHotspotAndUsbGadget
        : Boolean(src.enableHotspotAndUsbGadget),
    hotspotSsid,
    hotspotPassword,
    hotspotBand,
    enablePort80Redirect:
      src.enablePort80Redirect === undefined
        ? DEFAULT_PI5_ONE_SHOT_CONFIG.enablePort80Redirect
        : Boolean(src.enablePort80Redirect),
    installHardwareTools:
      src.installHardwareTools === undefined
        ? DEFAULT_PI5_ONE_SHOT_CONFIG.installHardwareTools
        : Boolean(src.installHardwareTools),
    enableKaliToolRepo:
      src.enableKaliToolRepo === undefined
        ? DEFAULT_PI5_ONE_SHOT_CONFIG.enableKaliToolRepo
        : Boolean(src.enableKaliToolRepo),
    enableParrotToolRepo:
      src.enableParrotToolRepo === undefined
        ? DEFAULT_PI5_ONE_SHOT_CONFIG.enableParrotToolRepo
        : Boolean(src.enableParrotToolRepo),
    kaliParrotToolProfile,
    includeWorkspaceSnapshot:
      src.includeWorkspaceSnapshot === undefined
        ? DEFAULT_PI5_ONE_SHOT_CONFIG.includeWorkspaceSnapshot
        : Boolean(src.includeWorkspaceSnapshot),
    includeCapturesFolder:
      src.includeCapturesFolder === undefined
        ? DEFAULT_PI5_ONE_SHOT_CONFIG.includeCapturesFolder
        : Boolean(src.includeCapturesFolder),
  };
}

export function buildPi5OneShotQueryString(config: Pi5OneShotConfig): string {
  const cfg = normalizePi5OneShotConfig(config);
  const params = new URLSearchParams();
  if (!cfg.keepExistingHostname) {
    params.set('keepHost', '0');
    params.set('hostname', cfg.hostname);
  }
  if (cfg.appPort !== DEFAULT_PI5_ONE_SHOT_CONFIG.appPort) {
    params.set('port', String(cfg.appPort));
  }
  if (!cfg.installDesktopShortcut) {
    params.set('desktop', '0');
  }
  if (cfg.enableAutostartKiosk) {
    params.set('kiosk', '1');
  }
  if (!cfg.configureTouchDisplay2) {
    params.set('touch2', '0');
  }
  if (cfg.enableHotspotAndUsbGadget) {
    params.set('hotspot', '1');
    if (cfg.hotspotSsid !== DEFAULT_PI5_ONE_SHOT_CONFIG.hotspotSsid) {
      params.set('ssid', cfg.hotspotSsid);
    }
    if (cfg.hotspotBand !== DEFAULT_PI5_ONE_SHOT_CONFIG.hotspotBand) {
      params.set('band', cfg.hotspotBand);
    }
  }
  if (!cfg.enablePort80Redirect) {
    params.set('port80', '0');
  }
  if (!cfg.installHardwareTools) {
    params.set('tools', '0');
  }
  if (!cfg.enableKaliToolRepo) {
    params.set('kali', '0');
  }
  if (!cfg.enableParrotToolRepo) {
    params.set('parrot', '0');
  }
  if (cfg.kaliParrotToolProfile !== DEFAULT_PI5_ONE_SHOT_CONFIG.kaliParrotToolProfile) {
    params.set('toolProfile', cfg.kaliParrotToolProfile);
  }
  return params.toString();
}

/**
 * Parses URL query parameters back into Pi5OneShotConfig overrides.
 */
export function parsePi5OneShotConfigFromQuery(
  query: Record<string, unknown> | undefined | null
): Pi5OneShotConfig {
  const q = query && typeof query === 'object' ? query : {};
  const flag = (key: string, fallback: boolean): boolean => {
    const raw = q[key];
    if (raw === undefined || raw === null || raw === '') return fallback;
    const s = String(raw).trim().toLowerCase();
    if (s === '0' || s === 'false' || s === 'no' || s === 'off') return false;
    if (s === '1' || s === 'true' || s === 'yes' || s === 'on') return true;
    return fallback;
  };
  const rawProfile = typeof q.toolProfile === 'string' ? q.toolProfile.trim() : '';
  const kaliParrotToolProfile: Pi5KaliParrotToolProfile =
    rawProfile === 'repos-only' || rawProfile === 'full-arsenal'
      ? rawProfile
      : DEFAULT_PI5_ONE_SHOT_CONFIG.kaliParrotToolProfile;
  return normalizePi5OneShotConfig({
    keepExistingHostname: flag('keepHost', DEFAULT_PI5_ONE_SHOT_CONFIG.keepExistingHostname),
    hostname: typeof q.hostname === 'string' ? q.hostname : DEFAULT_PI5_ONE_SHOT_CONFIG.hostname,
    appPort: q.port !== undefined ? Number(q.port) : DEFAULT_PI5_ONE_SHOT_CONFIG.appPort,
    installDesktopShortcut: flag('desktop', DEFAULT_PI5_ONE_SHOT_CONFIG.installDesktopShortcut),
    enableAutostartKiosk: flag('kiosk', DEFAULT_PI5_ONE_SHOT_CONFIG.enableAutostartKiosk),
    configureTouchDisplay2: flag('touch2', DEFAULT_PI5_ONE_SHOT_CONFIG.configureTouchDisplay2),
    enableHotspotAndUsbGadget: flag('hotspot', DEFAULT_PI5_ONE_SHOT_CONFIG.enableHotspotAndUsbGadget),
    hotspotSsid: typeof q.ssid === 'string' ? q.ssid : DEFAULT_PI5_ONE_SHOT_CONFIG.hotspotSsid,
    hotspotBand: q.band === '2.4ghz' ? '2.4ghz' : '5ghz',
    enablePort80Redirect: flag('port80', DEFAULT_PI5_ONE_SHOT_CONFIG.enablePort80Redirect),
    installHardwareTools: flag('tools', DEFAULT_PI5_ONE_SHOT_CONFIG.installHardwareTools),
    enableKaliToolRepo: flag('kali', DEFAULT_PI5_ONE_SHOT_CONFIG.enableKaliToolRepo),
    enableParrotToolRepo: flag('parrot', DEFAULT_PI5_ONE_SHOT_CONFIG.enableParrotToolRepo),
    kaliParrotToolProfile,
    includeWorkspaceSnapshot: flag('snapshot', DEFAULT_PI5_ONE_SHOT_CONFIG.includeWorkspaceSnapshot),
    includeCapturesFolder: flag('captures', DEFAULT_PI5_ONE_SHOT_CONFIG.includeCapturesFolder),
  });
}

/**
 * Generates the single copy-pasteable Raspberry Pi 5 terminal command that runs
 * the one-shot installer alongside Raspberry Pi OS cleanly.
 */
export function buildPi5OneShotInstallCommand(
  origin: string,
  config: Pi5OneShotConfig
): string {
  const cleanOrigin = String(origin || 'http://localhost:3000').trim().replace(/\/+$/, '');
  const qs = buildPi5OneShotQueryString(config);
  const url = qs
    ? `${cleanOrigin}/api/pi5-os/one-shot-install.sh?${qs}`
    : `${cleanOrigin}/api/pi5-os/one-shot-install.sh`;
  return `curl -fsSL "${url}" | bash`;
}

/**
 * Generates the lightweight stdin-safe bootstrapper script served at
 * `GET /api/pi5-os/one-shot-install.sh` for `curl ... | bash` execution.
 * Downloads the full self-extracting installer to a temp file before running it
 * so embedded ZIP payloads never fail when piped through stdin (`$0` = bash).
 */
export function generatePi5OneShotBootstrapSh(installerDownloadUrl: string): string {
  const safeUrl = String(installerDownloadUrl || '').replace(/["`$\r\n]/g, '');
  return `#!/usr/bin/env bash
set -euo pipefail

echo "=================================================================="
echo "  PlatyPi OS -> Raspberry Pi 5 One-Shot Installer (Alongside Pi OS)"
echo "=================================================================="

if ! command -v curl >/dev/null 2>&1; then
  echo "[!] curl is required. Run: sudo apt-get update && sudo apt-get install -y curl"
  exit 1
fi

TMP_INSTALLER="$(mktemp /tmp/platypi-pi5-oneshot.XXXXXX.sh)"
cleanup() {
  rm -f "$TMP_INSTALLER"
}
trap cleanup EXIT

echo "[0/6] Downloading full self-contained PlatyPi OS Pi 5 bundle..."
curl -fsSL "${safeUrl}" -o "$TMP_INSTALLER"

if ! head -n1 "$TMP_INSTALLER" | grep -q '^#!'; then
  echo "[!] Downloaded installer payload looks invalid. Verify the PlatyPi server URL and retry."
  exit 1
fi

chmod +x "$TMP_INSTALLER"
if [ "$(id -u)" -ne 0 ]; then
  sudo -E bash "$TMP_INSTALLER" "$@"
else
  bash "$TMP_INSTALLER" "$@"
fi
`;
}

/**
 * Generates the complete, single-file, non-destructive Raspberry Pi 5 One-Shot
 * Installer script (`PlatyPi-Pi5-OneShot.sh`) designed to install and run a
 * fully working PlatyPi OS alongside standard Raspberry Pi OS.
 *
 * Notice: when bundled by `buildPi5OneShotInstallerBufferSync`, the server appends
 * `\n__PLATYPI_PAYLOAD_BEGIN__\n<base64 zip>` right after `exit 0`.
 */
export function generatePi5AlongsideOneShotScript(options: {
  versionName: string;
  config: Pi5OneShotConfig;
  payloadMarker: string;
}): string {
  const cfg = normalizePi5OneShotConfig(options.config);
  const safeVersion = String(options.versionName || '1.1.0').replace(/[^a-zA-Z0-9._-]/g, '');
  const marker = options.payloadMarker;

  return `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# PlatyPi OS (${safeVersion}) — One-Shot Raspberry Pi 5 Installer (Alongside Pi OS)
# Non-destructive: preserves Raspberry Pi OS desktop, Wi-Fi, SSH, and all files.
# Installs runtime to /opt/platypi, enables systemd service on :${cfg.appPort},
# configures Touch Display 2 + T114/SDR udev rules, Desktop shortcut & platypi-ctl.
# ==============================================================================

INSTALL_DIR="${PI5_ONE_SHOT_INSTALL_DIR}"
APP_PORT="${cfg.appPort}"
KEEP_HOST="${cfg.keepExistingHostname ? '1' : '0'}"
CUSTOM_HOST="${cfg.hostname}"
INSTALL_DESKTOP="${cfg.installDesktopShortcut ? '1' : '0'}"
ENABLE_KIOSK="${cfg.enableAutostartKiosk ? '1' : '0'}"
CONFIG_TOUCH2="${cfg.configureTouchDisplay2 ? '1' : '0'}"
ENABLE_HOTSPOT="${cfg.enableHotspotAndUsbGadget ? '1' : '0'}"
ENABLE_PORT80="${cfg.enablePort80Redirect ? '1' : '0'}"
INSTALL_TOOLS="${cfg.installHardwareTools ? '1' : '0'}"
ENABLE_KALI_REPO="${cfg.enableKaliToolRepo ? '1' : '0'}"
ENABLE_PARROT_REPO="${cfg.enableParrotToolRepo ? '1' : '0'}"
TOOL_PROFILE="${cfg.kaliParrotToolProfile}"
PAYLOAD_MARKER="${marker}"

ACTION="install"
FORCE_PLATFORM="0"
for arg in "$@"; do
  case "$arg" in
    --uninstall|uninstall) ACTION="uninstall" ;;
    --status|status) ACTION="status" ;;
    --force|-f) FORCE_PLATFORM="1" ;;
    --help|-h)
      echo "Usage: sudo bash $0 [--status | --uninstall | --force | --help]"
      echo "  Default    : Install / upgrade PlatyPi OS cleanly alongside Raspberry Pi OS"
      echo "  --status   : Show PlatyPi service health & local URLs"
      echo "  --uninstall: Remove PlatyPi OS service & /opt/platypi (keeps Pi OS untouched)"
      exit 0
      ;;
  esac
done

if [ "$ACTION" = "status" ]; then
  if command -v platypi-ctl >/dev/null 2>&1; then
    exec platypi-ctl status
  fi
  echo "PlatyPi OS is not installed yet. Run: sudo bash $0"
  exit 1
fi

# Elevate cleanly with sudo when invoked as normal Raspberry Pi OS user
if [ "$(id -u)" -ne 0 ]; then
  if command -v sudo >/dev/null 2>&1; then
    echo "[PlatyPi] Requesting sudo to install PlatyPi OS into $INSTALL_DIR alongside Pi OS..."
    exec sudo -E bash "$0" "$@"
  else
    echo "[!] Please run as root or install sudo: su -c 'bash $0'"
    exit 1
  fi
fi

# Resolve the non-root Raspberry Pi OS desktop user (never locks out pi or custom users)
resolve_pi_user() {
  if [ -n "\${SUDO_USER:-}" ] && [ "$SUDO_USER" != "root" ] && id "$SUDO_USER" >/dev/null 2>&1; then
    echo "$SUDO_USER"
    return
  fi
  if id pi >/dev/null 2>&1; then
    echo "pi"
    return
  fi
  local first_user
  first_user="$(awk -F: '$3 >= 1000 && $3 < 65000 {print $1; exit}' /etc/passwd || true)"
  if [ -n "$first_user" ] && id "$first_user" >/dev/null 2>&1; then
    echo "$first_user"
    return
  fi
  echo "root"
}

TARGET_USER="$(resolve_pi_user)"
TARGET_HOME="$(getent passwd "$TARGET_USER" | cut -d: -f6 || echo "/home/$TARGET_USER")"
[ -d "$TARGET_HOME" ] || TARGET_HOME="/root"

if [ "$ACTION" = "uninstall" ]; then
  echo "=================================================================="
  echo "  Uninstalling PlatyPi OS (leaving Raspberry Pi OS intact)..."
  echo "=================================================================="
  systemctl stop platypi.service platypi-pi5-network.service platypi-t114-ble.service 2>/dev/null || true
  systemctl disable platypi.service platypi-pi5-network.service platypi-t114-ble.service 2>/dev/null || true
  rm -f /etc/systemd/system/platypi.service /etc/systemd/system/platypi-pi5-network.service /etc/systemd/system/platypi-t114-ble.service
  rm -f /usr/local/bin/platypi-launch.sh /usr/local/bin/platypi-ctl /usr/local/bin/platypi-touch2-setup.sh /usr/local/bin/platypi-kiosk.sh /usr/local/bin/platypi-pi5-network.sh
  rm -f /usr/share/applications/platypi-os.desktop /etc/xdg/autostart/platypi-kiosk.desktop
  rm -f "$TARGET_HOME/Desktop/PlatyPi-OS.desktop" "$TARGET_HOME/.config/autostart/platypi-kiosk.desktop"
  rm -f /etc/udev/rules.d/99-platypi-t114.rules /etc/avahi/services/platypi-web.service
  rm -f /etc/apt/sources.list.d/platypi-kali.list /etc/apt/sources.list.d/platypi-parrot.list /etc/apt/preferences.d/99-platypi-sec-repos
  rm -rf /etc/platypi
  udevadm control --reload-rules 2>/dev/null || true
  systemctl daemon-reload 2>/dev/null || true
  rm -rf "$INSTALL_DIR"
  echo "[PlatyPi] Removed cleanly. Your Raspberry Pi OS setup, Wi-Fi, and user files were untouched."
  exit 0
fi

echo "=================================================================="
echo "  PlatyPi OS (${safeVersion}) — One-Shot Pi 5 Installer"
echo "  Mode: Side-by-side with Raspberry Pi OS (Non-Destructive)"
echo "=================================================================="
echo ""

# [1/6] Preflight check
BOARD_MODEL="Linux Host"
if [ -r /proc/device-tree/model ]; then
  BOARD_MODEL="$(tr -d '\\000' </proc/device-tree/model 2>/dev/null || echo "Raspberry Pi")"
fi
HOST_OS_NAME="Linux"
if [ -r /etc/os-release ]; then
  HOST_OS_NAME="$(. /etc/os-release && echo "\${PRETTY_NAME:-Linux}")"
fi
ARCH="$(uname -m)"

echo "[1/6] Preflight check..."
echo "      Board       : $BOARD_MODEL ($ARCH)"
echo "      Host OS     : $HOST_OS_NAME"
echo "      Pi OS User  : $TARGET_USER ($TARGET_HOME)"
echo "      Install Dir : $INSTALL_DIR"

if [ "$(uname -s)" != "Linux" ] && [ "$FORCE_PLATFORM" != "1" ]; then
  echo "[!] This installer targets Linux / Raspberry Pi OS (pass --force to override)."
  exit 1
fi

ACTIVE_HOST="$(hostname -s 2>/dev/null || echo "${cfg.hostname}")"
if [ "$KEEP_HOST" = "0" ] && [ -n "$CUSTOM_HOST" ] && [ "$CUSTOM_HOST" != "$ACTIVE_HOST" ]; then
  echo "      Setting Pi hostname -> $CUSTOM_HOST.local"
  hostnamectl set-hostname "$CUSTOM_HOST" 2>/dev/null || echo "$CUSTOM_HOST" > /etc/hostname || true
  if ! grep -qE "\\b$CUSTOM_HOST\\b" /etc/hosts 2>/dev/null; then
    printf '127.0.1.1\\t%s %s.local\\n' "$CUSTOM_HOST" "$CUSTOM_HOST" >> /etc/hosts || true
  fi
  ACTIVE_HOST="$CUSTOM_HOST"
fi

# [2/6] Extract or copy PlatyPi OS payload into /opt/platypi
echo "[2/6] Installing PlatyPi OS runtime into $INSTALL_DIR..."
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
STAGE_DIR="$(mktemp -d /tmp/platypi-stage.XXXXXX)"
TMP_ZIP="$(mktemp /tmp/platypi-payload.XXXXXX.zip)"
cleanup_stage() {
  rm -rf "$STAGE_DIR" "$TMP_ZIP"
}
trap cleanup_stage EXIT

if grep -q "^$PAYLOAD_MARKER$" "$0" 2>/dev/null; then
  awk -v m="$PAYLOAD_MARKER" 'found{print} $0==m{found=1}' "$0" | base64 -d > "$TMP_ZIP"
  if command -v unzip >/dev/null 2>&1; then
    unzip -qo "$TMP_ZIP" -d "$STAGE_DIR"
  elif command -v python3 >/dev/null 2>&1; then
    python3 -m zipfile -e "$TMP_ZIP" "$STAGE_DIR"
  else
    echo "      Installing unzip/python3 via apt to unpack PlatyPi payload..."
    apt-get update -qq || true
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq unzip python3 >/dev/null 2>&1 || true
    if command -v unzip >/dev/null 2>&1; then
      unzip -qo "$TMP_ZIP" -d "$STAGE_DIR"
    elif command -v python3 >/dev/null 2>&1; then
      python3 -m zipfile -e "$TMP_ZIP" "$STAGE_DIR"
    else
      echo "[!] Need unzip or python3 to unpack PlatyPi OS payload."
      exit 1
    fi
  fi
elif [ -d "$SCRIPT_DIR/platypi_system" ]; then
  cp -Rf "$SCRIPT_DIR/platypi_system" "$STAGE_DIR/platypi_system"
  [ -d "$SCRIPT_DIR/platypi_os" ] && cp -Rf "$SCRIPT_DIR/platypi_os" "$STAGE_DIR/platypi_os"
else
  echo "[!] Missing embedded PlatyPi OS payload and side-by-side platypi_system/ directory."
  exit 1
fi

if [ ! -f "$STAGE_DIR/platypi_system/portable-server.mjs" ] || [ ! -f "$STAGE_DIR/platypi_system/dist/index.html" ]; then
  echo "[!] Incomplete PlatyPi bundle in payload (missing portable-server.mjs or dist/index.html)."
  exit 1
fi

mkdir -p "$INSTALL_DIR" "$INSTALL_DIR/captures"
# Copy runtime without wiping existing /opt/platypi/captures or /opt/platypi/node
cp -Rf "$STAGE_DIR/platypi_system/." "$INSTALL_DIR/"
[ -d "$STAGE_DIR/platypi_os" ] && mkdir -p "$INSTALL_DIR/platypi_os" && cp -Rf "$STAGE_DIR/platypi_os/." "$INSTALL_DIR/platypi_os/"
chmod -R a+rX "$INSTALL_DIR"

# [3/6] Ensure Node.js >= 20 is available (prefer system Node 20+, fallback to official ARM64 LTS tarball)
echo "[3/6] Checking Node.js runtime (v20+ required)..."
resolve_node_bin() {
  local cand=""
  if [ -x "$INSTALL_DIR/node/bin/node" ]; then
    local mj
    mj="$("$INSTALL_DIR/node/bin/node" -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
    if [ "$mj" -ge 20 ] 2>/dev/null; then
      echo "$INSTALL_DIR/node/bin/node"
      return
    fi
  fi
  cand="$(command -v node 2>/dev/null || true)"
  if [ -n "$cand" ] && [ -x "$cand" ]; then
    local mj
    mj="$("$cand" -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
    if [ "$mj" -ge 20 ] 2>/dev/null; then
      echo "$cand"
      return
    fi
  fi
  echo ""
}

NODE_BIN="$(resolve_node_bin)"
if [ -z "$NODE_BIN" ]; then
  # Prefer any pre-staged offline ARM64 Node.js tarball bundled on bootfs or beside script
  for NODE_TAR in \
    "$SCRIPT_DIR/platypi-node-linux-arm64.tar.xz" \
    "/boot/firmware/platypi-node-linux-arm64.tar.xz" \
    "/boot/platypi-node-linux-arm64.tar.xz"; do
    if [ -f "$NODE_TAR" ] && { [ "$ARCH" = "aarch64" ] || [ "$ARCH" = "arm64" ]; }; then
      echo "      Extracting pre-bundled offline Node.js runtime into $INSTALL_DIR/node..."
      rm -rf "$INSTALL_DIR/node"
      mkdir -p "$INSTALL_DIR/node"
      if tar -xJf "$NODE_TAR" -C "$INSTALL_DIR/node" --strip-components=1 2>/dev/null; then
        NODE_BIN="$INSTALL_DIR/node/bin/node"
        break
      fi
    fi
  done
fi

if [ -z "$NODE_BIN" ]; then
  if command -v apt-get >/dev/null 2>&1; then
    apt-get update -qq || true
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nodejs >/dev/null 2>&1 || true
    NODE_BIN="$(resolve_node_bin)"
  fi
fi

if [ -z "$NODE_BIN" ]; then
  NODE_ARCH="arm64"
  case "$ARCH" in
    aarch64|arm64) NODE_ARCH="arm64" ;;
    armv7l|armv7*) NODE_ARCH="armv7l" ;;
    x86_64|amd64) NODE_ARCH="x64" ;;
  esac
  NODE_VER="v22.14.0"
  echo "      Installing official Node.js $NODE_VER ($NODE_ARCH) into $INSTALL_DIR/node..."
  TMP_NODE_TXZ="$(mktemp /tmp/platypi-node.XXXXXX.tar.xz)"
  if command -v curl >/dev/null 2>&1 && curl -fsSL "https://nodejs.org/dist/\${NODE_VER}/node-\${NODE_VER}-linux-\${NODE_ARCH}.tar.xz" -o "$TMP_NODE_TXZ"; then
    rm -rf "$INSTALL_DIR/node"
    mkdir -p "$INSTALL_DIR/node"
    tar -xJf "$TMP_NODE_TXZ" -C "$INSTALL_DIR/node" --strip-components=1
    NODE_BIN="$INSTALL_DIR/node/bin/node"
  fi
  rm -f "$TMP_NODE_TXZ"
fi

if [ -z "$NODE_BIN" ] || [ ! -x "$NODE_BIN" ]; then
  echo "[!] Could not locate or install Node.js 20+. Install Node.js >= 20 on Raspberry Pi OS and re-run."
  exit 1
fi
echo "      Using Node.js: $NODE_BIN ($("$NODE_BIN" -v 2>/dev/null || echo unknown))"

# [4/6] Install hardware udev rules, Kali Linux + Parrot OS tool repos (safely pinned), & curated packages
echo "[4/6] Configuring udev rules, Kali & Parrot ARM64 tool repos, and radio/security utilities..."
if [ -f "$INSTALL_DIR/platypi_os/99-platypi-t114.rules" ]; then
  mkdir -p /etc/udev/rules.d
  cp -f "$INSTALL_DIR/platypi_os/99-platypi-t114.rules" /etc/udev/rules.d/99-platypi-t114.rules
  udevadm control --reload-rules 2>/dev/null || true
  udevadm trigger 2>/dev/null || true
fi

for u in "$TARGET_USER" pi; do
  if id "$u" >/dev/null 2>&1; then
    for grp in dialout bluetooth plugdev netdev video input wireshark; do
      getent group "$grp" >/dev/null 2>&1 && usermod -aG "$grp" "$u" 2>/dev/null || true
    done
  fi
done

mkdir -p /etc/platypi
cat > /etc/platypi/repos.env <<REPO_ENV_EOF
ENABLE_KALI_REPO=$ENABLE_KALI_REPO
ENABLE_PARROT_REPO=$ENABLE_PARROT_REPO
TOOL_PROFILE=$TOOL_PROFILE
REPO_ENV_EOF

configure_sec_repos() {
  mkdir -p /etc/apt/keyrings /etc/apt/sources.list.d /etc/apt/preferences.d

  # Pin Kali & Parrot tool repos at priority 100 so apt upgrade NEVER replaces Raspberry Pi OS kernel/systemd/libc
  cat > /etc/apt/preferences.d/99-platypi-sec-repos <<'PIN_EOF'
Explanation: Allow installing & updating Kali Linux and Parrot OS tools on-demand without breaking Raspberry Pi OS core
Package: *
Pin: release o=Kali
Pin-Priority: 100

Package: *
Pin: release o=Parrot
Pin-Priority: 100
PIN_EOF

  if [ "$ENABLE_KALI_REPO" = "1" ]; then
    echo "      Configuring official Kali Linux (kali-rolling) ARM64 repository..."
    if command -v curl >/dev/null 2>&1 && curl -fsSL https://archive.kali.org/archive-keyring.gpg -o /etc/apt/keyrings/kali-archive-keyring.gpg.tmp 2>/dev/null && [ -s /etc/apt/keyrings/kali-archive-keyring.gpg.tmp ]; then
      mv -f /etc/apt/keyrings/kali-archive-keyring.gpg.tmp /etc/apt/keyrings/kali-archive-keyring.gpg
      chmod 0644 /etc/apt/keyrings/kali-archive-keyring.gpg
      cat > /etc/apt/sources.list.d/platypi-kali.list <<'KALI_LIST_EOF'
deb [signed-by=/etc/apt/keyrings/kali-archive-keyring.gpg] https://http.kali.org/kali kali-rolling main contrib non-free non-free-firmware
KALI_LIST_EOF
    else
      rm -f /etc/apt/keyrings/kali-archive-keyring.gpg.tmp /etc/apt/sources.list.d/platypi-kali.list
      echo "      [!] Offline/unreachable kali-archive-keyring — run 'sudo platypi-ctl enable-repos' once online."
    fi
  else
    rm -f /etc/apt/sources.list.d/platypi-kali.list
  fi

  if [ "$ENABLE_PARROT_REPO" = "1" ]; then
    echo "      Configuring official Parrot Security OS (lory) ARM64 repository..."
    PARROT_KEY_OK="0"
    if command -v curl >/dev/null 2>&1; then
      for PKEY_URL in \
        https://deb.parrot.sh/parrot/misc/parrotsec.gpg \
        https://archive.parrotsec.org/parrot/misc/parrotsec.gpg; do
        if curl -fsSL "$PKEY_URL" -o /etc/apt/keyrings/parrot-archive-keyring.gpg.tmp 2>/dev/null && [ -s /etc/apt/keyrings/parrot-archive-keyring.gpg.tmp ]; then
          if head -n1 /etc/apt/keyrings/parrot-archive-keyring.gpg.tmp | grep -q "BEGIN PGP" && command -v gpg >/dev/null 2>&1; then
            gpg --dearmor -o /etc/apt/keyrings/parrot-archive-keyring.gpg < /etc/apt/keyrings/parrot-archive-keyring.gpg.tmp 2>/dev/null && PARROT_KEY_OK="1"
            rm -f /etc/apt/keyrings/parrot-archive-keyring.gpg.tmp
          else
            mv -f /etc/apt/keyrings/parrot-archive-keyring.gpg.tmp /etc/apt/keyrings/parrot-archive-keyring.gpg
            PARROT_KEY_OK="1"
          fi
          [ "$PARROT_KEY_OK" = "1" ] && break
        fi
      done
    fi
    if [ "$PARROT_KEY_OK" = "1" ]; then
      chmod 0644 /etc/apt/keyrings/parrot-archive-keyring.gpg
      cat > /etc/apt/sources.list.d/platypi-parrot.list <<'PARROT_LIST_EOF'
deb [signed-by=/etc/apt/keyrings/parrot-archive-keyring.gpg] https://deb.parrot.sh/parrot lory main contrib non-free non-free-firmware
PARROT_LIST_EOF
    else
      rm -f /etc/apt/keyrings/parrot-archive-keyring.gpg.tmp /etc/apt/sources.list.d/platypi-parrot.list
      echo "      [!] Offline/unreachable parrot-archive-keyring — run 'sudo platypi-ctl enable-repos' once online."
    fi
  else
    rm -f /etc/apt/sources.list.d/platypi-parrot.list
  fi
}

if command -v apt-get >/dev/null 2>&1; then
  configure_sec_repos
  if [ "$INSTALL_TOOLS" = "1" ]; then
    apt-get update -qq 2>/dev/null || true
    CORE_PKGS="avahi-daemon avahi-utils bluez usbutils python3 gpg iptables wireless-tools iw wlr-randr squeekboard"
    ESSENTIAL_SEC_PKGS="nmap tshark tcpdump aircrack-ng wifite hcxdumptool hcxtools rtl-sdr hackrf gpsd gpsd-clients macchanger nikto gobuster sqlmap hydra john socat python3-scapy"
    FULL_SEC_PKGS="bettercap kismet reaver bully ffuf masscan netcat-openbsd libimage-exiftool-perl binwalk radare2 proxychains4 python3-impacket nbtscan smbclient dnsrecon whatweb"
    for pkg in $CORE_PKGS; do
      DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "$pkg" >/dev/null 2>&1 || true
    done
    if [ "$TOOL_PROFILE" = "essential-rf-net" ] || [ "$TOOL_PROFILE" = "full-arsenal" ]; then
      echo "      Installing curated Kali/Parrot RF & security tools ($TOOL_PROFILE)..."
      for pkg in $ESSENTIAL_SEC_PKGS; do
        DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "$pkg" >/dev/null 2>&1 || true
      done
    fi
    if [ "$TOOL_PROFILE" = "full-arsenal" ]; then
      for pkg in $FULL_SEC_PKGS; do
        DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "$pkg" >/dev/null 2>&1 || true
      done
    fi
  fi
fi

# [5/6] Install launch wrapper, systemd service, platypi-ctl CLI, Desktop shortcut, Touch 2 & Avahi
echo "[5/6] Installing systemd service, platypi-ctl CLI, and Pi OS desktop integration..."
mkdir -p /usr/local/bin /etc/systemd/system /etc/avahi/services /usr/share/applications

cat > /usr/local/bin/platypi-launch.sh <<'LAUNCH_EOF'
#!/usr/bin/env bash
set -euo pipefail
export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:${'${'}PATH:-}"
export HOST="${'${'}HOST:-0.0.0.0}"
export PORT="${'${'}PORT:-__PLATYPI_PORT__}"
export NO_OPEN=1
export NODE_ENV=production
export PLATYPI_ALONGSIDE_PI_OS=1
if [ "$(id -u)" -eq 0 ]; then
  export PLATYPI_IS_ADMIN=1
fi
for iw_cand in /usr/sbin/iw /sbin/iw /usr/bin/iw /bin/iw; do
  if [ -x "$iw_cand" ]; then
    export PLATYPI_IW_PATH="$iw_cand"
    break
  fi
done

NODE_EXEC=""
if [ -x /opt/platypi/node/bin/node ]; then
  NODE_EXEC="/opt/platypi/node/bin/node"
elif command -v node >/dev/null 2>&1; then
  NODE_EXEC="$(command -v node)"
fi

if [ -z "$NODE_EXEC" ]; then
  echo "[PlatyPi Launch] ERROR: Node.js binary not found." >&2
  exit 1
fi

cd /opt/platypi
exec "$NODE_EXEC" /opt/platypi/portable-server.mjs
LAUNCH_EOF
sed -i "s/__PLATYPI_PORT__/$APP_PORT/g" /usr/local/bin/platypi-launch.sh
chmod +x /usr/local/bin/platypi-launch.sh

cat > /etc/systemd/system/platypi.service <<SERVICE_EOF
[Unit]
Description=PlatyPi OS Companion Service (Alongside Raspberry Pi OS)
After=network-online.target bluetooth.target
Wants=network-online.target bluetooth.target avahi-daemon.service

[Service]
Type=simple
WorkingDirectory=$INSTALL_DIR
Environment=PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
Environment=HOST=0.0.0.0
Environment=PORT=$APP_PORT
Environment=NO_OPEN=1
Environment=NODE_ENV=production
Environment=PLATYPI_ALONGSIDE_PI_OS=1
ExecStart=/usr/local/bin/platypi-launch.sh
Restart=always
RestartSec=3
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
SERVICE_EOF

cat > /etc/avahi/services/platypi-web.service <<AVAHI_EOF
<?xml version="1.0" standalone='no'?>
<!DOCTYPE service-group SYSTEM "avahi-service.dtd">
<service-group>
  <name replace-wildcards="yes">PlatyPi OS on %h</name>
  <service>
    <type>_http._tcp</type>
    <port>$APP_PORT</port>
    <txt-record>path=/</txt-record>
    <txt-record>health=/api/pi5-os/health</txt-record>
    <txt-record>mode=alongside-pi-os</txt-record>
  </service>
  <service>
    <type>_platypi._tcp</type>
    <port>$APP_PORT</port>
    <txt-record>version=${safeVersion}</txt-record>
    <txt-record>health=/api/pi5-os/health</txt-record>
  </service>
</service-group>
AVAHI_EOF

cat > /usr/local/bin/platypi-ctl <<CTL_EOF
#!/usr/bin/env bash
set -euo pipefail

CMD="\${1:-status}"
APP_PORT="$APP_PORT"
HNAME="\$(hostname -s 2>/dev/null || echo 'platypi')"

show_urls() {
  echo "Pi OS Desktop URL : http://localhost:\${APP_PORT}"
  echo "LAN / mDNS URL    : http://\${HNAME}.local:\${APP_PORT}"
  echo "Host IPs          : \$(hostname -I 2>/dev/null || echo 'unavailable')"
}

case "\$CMD" in
  status)
    echo "=== PlatyPi OS (Alongside Raspberry Pi OS) ==="
    show_urls
    echo "Service           : \$(systemctl is-active platypi.service 2>/dev/null || echo 'inactive')"
    echo "CPU Temp          : \$(awk '{printf "%.1fC", \$1/1000}' /sys/class/thermal/thermal_zone0/temp 2>/dev/null || echo 'n/a')"
    ;;
  ips|urls)
    show_urls
    ;;
  open)
    TARGET="http://localhost:\${APP_PORT}"
    if command -v chromium >/dev/null 2>&1; then
      nohup chromium --app="\$TARGET" --noerrdialogs >/dev/null 2>&1 &
    elif command -v chromium-browser >/dev/null 2>&1; then
      nohup chromium-browser --app="\$TARGET" --noerrdialogs >/dev/null 2>&1 &
    elif command -v xdg-open >/dev/null 2>&1; then
      nohup xdg-open "\$TARGET" >/dev/null 2>&1 &
    else
      echo "Open \$TARGET in your browser."
    fi
    ;;
  restart)
    sudo systemctl restart platypi.service
    echo "[PlatyPi] Restarted platypi.service"
    ;;
  logs)
    journalctl -u platypi.service -n 80 --no-pager
    ;;
  doctor)
    curl -sf "http://127.0.0.1:\${APP_PORT}/api/pi5-os/health" && echo "" || echo "[!] Service not responding on :\${APP_PORT}"
    ;;
  kiosk-on)
    sudo tee /etc/xdg/autostart/platypi-kiosk.desktop >/dev/null <<'K_EOF'
[Desktop Entry]
Type=Application
Name=PlatyPi OS Cockpit
Exec=/usr/local/bin/platypi-ctl open
Terminal=false
X-GNOME-Autostart-enabled=true
K_EOF
    echo "[PlatyPi] Enabled Chromium app autostart on login."
    ;;
  kiosk-off)
    sudo rm -f /etc/xdg/autostart/platypi-kiosk.desktop
    echo "[PlatyPi] Disabled login autostart (Pi OS desktop launches normally)."
    ;;
  repos)
    echo "=== PlatyPi OS Kali & Parrot APT Repositories ==="
    if [ -f /etc/apt/sources.list.d/platypi-kali.list ]; then
      echo "Kali Linux (kali-rolling) : ENABLED -> \$(cat /etc/apt/sources.list.d/platypi-kali.list)"
    else
      echo "Kali Linux (kali-rolling) : NOT ACTIVE (run: sudo platypi-ctl enable-repos)"
    fi
    if [ -f /etc/apt/sources.list.d/platypi-parrot.list ]; then
      echo "Parrot OS (lory)          : ENABLED -> \$(cat /etc/apt/sources.list.d/platypi-parrot.list)"
    else
      echo "Parrot OS (lory)          : NOT ACTIVE (run: sudo platypi-ctl enable-repos)"
    fi
    [ -f /etc/apt/preferences.d/99-platypi-sec-repos ] && echo "Safety Pinning            : Priority 100 active (protects Raspberry Pi OS core)"
    ;;
  enable-repos)
    sudo mkdir -p /etc/apt/keyrings /etc/apt/sources.list.d /etc/apt/preferences.d
    sudo tee /etc/apt/preferences.d/99-platypi-sec-repos >/dev/null <<'PIN_EOF'
Package: *
Pin: release o=Kali
Pin-Priority: 100

Package: *
Pin: release o=Parrot
Pin-Priority: 100
PIN_EOF
    if curl -fsSL https://archive.kali.org/archive-keyring.gpg | sudo tee /etc/apt/keyrings/kali-archive-keyring.gpg >/dev/null; then
      echo "deb [signed-by=/etc/apt/keyrings/kali-archive-keyring.gpg] https://http.kali.org/kali kali-rolling main contrib non-free non-free-firmware" | sudo tee /etc/apt/sources.list.d/platypi-kali.list >/dev/null
    fi
    if curl -fsSL https://deb.parrot.sh/parrot/misc/parrotsec.gpg -o /tmp/parrotsec.gpg.tmp 2>/dev/null || curl -fsSL https://archive.parrotsec.org/parrot/misc/parrotsec.gpg -o /tmp/parrotsec.gpg.tmp 2>/dev/null; then
      if head -n1 /tmp/parrotsec.gpg.tmp | grep -q "BEGIN PGP" && command -v gpg >/dev/null 2>&1; then
        gpg --dearmor < /tmp/parrotsec.gpg.tmp | sudo tee /etc/apt/keyrings/parrot-archive-keyring.gpg >/dev/null
      else
        sudo cp -f /tmp/parrotsec.gpg.tmp /etc/apt/keyrings/parrot-archive-keyring.gpg
      fi
      rm -f /tmp/parrotsec.gpg.tmp
      echo "deb [signed-by=/etc/apt/keyrings/parrot-archive-keyring.gpg] https://deb.parrot.sh/parrot lory main contrib non-free non-free-firmware" | sudo tee /etc/apt/sources.list.d/platypi-parrot.list >/dev/null
    fi
    sudo apt-get update
    echo "[PlatyPi] Kali Linux + Parrot OS ARM64 repositories synced and safely pinned."
    ;;
  install-tool)
    PKG="\${2:-}"
    if ! [[ "\$PKG" =~ ^[a-z0-9][a-z0-9.+_-]+$ ]]; then
      echo "Usage: sudo platypi-ctl install-tool <apt-package-name>"
      exit 1
    fi
    sudo apt-get update -qq || true
    sudo DEBIAN_FRONTEND=noninteractive apt-get install -y "\$PKG"
    ;;
  install-kali-tools)
    sudo apt-get update -qq || true
    for pkg in nmap tshark aircrack-ng wifite hcxdumptool hcxtools bettercap kismet reaver bully ffuf gobuster nikto sqlmap hydra john masscan macchanger python3-scapy; do
      sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "\$pkg" || true
    done
    echo "[PlatyPi] Kali tool pack installation finished."
    ;;
  install-parrot-tools)
    sudo apt-get update -qq || true
    for pkg in tor torsocks proxychains4 libimage-exiftool-perl binwalk radare2 tcpdump netcat-openbsd socat dnsrecon whatweb nbtscan smbclient rtl-sdr hackrf; do
      sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "\$pkg" || true
    done
    echo "[PlatyPi] Parrot OS tool pack installation finished."
    ;;
  uninstall)
    sudo systemctl stop platypi.service platypi-pi5-network.service 2>/dev/null || true
    sudo systemctl disable platypi.service platypi-pi5-network.service 2>/dev/null || true
    sudo rm -f /etc/systemd/system/platypi.service /etc/systemd/system/platypi-pi5-network.service
    sudo rm -f /usr/local/bin/platypi-launch.sh /usr/local/bin/platypi-ctl /usr/local/bin/platypi-touch2-setup.sh /usr/local/bin/platypi-pi5-network.sh
    sudo rm -f /usr/share/applications/platypi-os.desktop /etc/xdg/autostart/platypi-kiosk.desktop /etc/avahi/services/platypi-web.service
    sudo rm -f /etc/udev/rules.d/99-platypi-t114.rules /etc/apt/sources.list.d/platypi-kali.list /etc/apt/sources.list.d/platypi-parrot.list /etc/apt/preferences.d/99-platypi-sec-repos
    sudo rm -rf /etc/platypi
    sudo systemctl daemon-reload 2>/dev/null || true
    sudo rm -rf "$INSTALL_DIR"
    echo "[PlatyPi] Uninstalled cleanly. Raspberry Pi OS remains intact."
    ;;
  *)
    echo "Usage: platypi-ctl {status|urls|open|restart|logs|doctor|repos|enable-repos|install-tool|install-kali-tools|install-parrot-tools|kiosk-on|kiosk-off|uninstall}"
    exit 1
    ;;
esac
CTL_EOF
chmod +x /usr/local/bin/platypi-ctl

# Touch Display 2 helper (non-destructive)
if [ "$CONFIG_TOUCH2" = "1" ]; then
  [ -f "$INSTALL_DIR/platypi_os/platypi-touch2-setup.sh" ] && cp -f "$INSTALL_DIR/platypi_os/platypi-touch2-setup.sh" /usr/local/bin/platypi-touch2-setup.sh && chmod +x /usr/local/bin/platypi-touch2-setup.sh
  [ -f "$INSTALL_DIR/platypi_os/touch2.conf" ] && cp -f "$INSTALL_DIR/platypi_os/touch2.conf" "$INSTALL_DIR/touch2.conf"
  CFG_TXT="/boot/firmware/config.txt"
  [ -f "$CFG_TXT" ] || CFG_TXT="/boot/config.txt"
  if [ -f "$CFG_TXT" ] && ! grep -q '^display_auto_detect=1' "$CFG_TXT"; then
    [ -f "\${CFG_TXT}.platypi-bak" ] || cp -f "$CFG_TXT" "\${CFG_TXT}.platypi-bak" || true
    printf '\\n# PlatyPi OS Touch Display 2 Auto-Detect\\ndisplay_auto_detect=1\\n' >> "$CFG_TXT" || true
  fi
fi

# Install desktop icon into hicolor + Application Menu + Pi OS Desktop
ICON_SRC=""
for cand in "$INSTALL_DIR/public/pwa-512x512.png" "$INSTALL_DIR/dist/pwa-512x512.png" "$INSTALL_DIR/platypi-icon.png"; do
  if [ -f "$cand" ]; then ICON_SRC="$cand"; break; fi
done
ICON_NAME="utilities-terminal"
if [ -n "$ICON_SRC" ]; then
  mkdir -p /usr/share/icons/hicolor/512x512/apps
  cp -f "$ICON_SRC" /usr/share/icons/hicolor/512x512/apps/platypi.png
  ICON_NAME="/usr/share/icons/hicolor/512x512/apps/platypi.png"
  gtk-update-icon-cache -q -t /usr/share/icons/hicolor 2>/dev/null || true
fi

if [ "$INSTALL_DESKTOP" = "1" ]; then
  cat > /usr/share/applications/platypi-os.desktop <<DESKTOP_EOF
[Desktop Entry]
Type=Application
Name=PlatyPi OS
GenericName=Defensive Sensor & Gotchi Cockpit
Comment=Launch PlatyPi OS running alongside Raspberry Pi OS
Exec=/usr/local/bin/platypi-ctl open
Icon=$ICON_NAME
Terminal=false
Categories=Utility;Network;Security;
StartupNotify=true
DESKTOP_EOF
  chmod 0644 /usr/share/applications/platypi-os.desktop
  update-desktop-database -q /usr/share/applications 2>/dev/null || true

  mkdir -p /etc/skel/Desktop
  cp -f /usr/share/applications/platypi-os.desktop /etc/skel/Desktop/PlatyPi-OS.desktop 2>/dev/null || true
  chmod +x /etc/skel/Desktop/PlatyPi-OS.desktop 2>/dev/null || true

  for HOME_CANDIDATE in "$TARGET_HOME" /home/*; do
    if [ -d "$HOME_CANDIDATE/Desktop" ]; then
      CAND_USER="$(basename "$HOME_CANDIDATE")"
      cp -f /usr/share/applications/platypi-os.desktop "$HOME_CANDIDATE/Desktop/PlatyPi-OS.desktop" 2>/dev/null || true
      if id "$CAND_USER" >/dev/null 2>&1; then
        chown "$CAND_USER:$CAND_USER" "$HOME_CANDIDATE/Desktop/PlatyPi-OS.desktop" 2>/dev/null || true
      fi
      chmod +x "$HOME_CANDIDATE/Desktop/PlatyPi-OS.desktop" 2>/dev/null || true
      if command -v gio >/dev/null 2>&1 && id "$CAND_USER" >/dev/null 2>&1; then
        su - "$CAND_USER" -c "gio set '$HOME_CANDIDATE/Desktop/PlatyPi-OS.desktop' metadata::trusted true" 2>/dev/null || true
      fi
    fi
  done
fi

# Optional Kiosk autostart (only if opted in — preserves standard Pi OS desktop otherwise)
if [ "$ENABLE_KIOSK" = "1" ]; then
  mkdir -p /etc/xdg/autostart
  cat > /etc/xdg/autostart/platypi-kiosk.desktop <<KIOSK_EOF
[Desktop Entry]
Type=Application
Name=PlatyPi OS Cockpit
Exec=/bin/bash -c "sleep 3 && [ -x /usr/local/bin/platypi-touch2-setup.sh ] && /usr/local/bin/platypi-touch2-setup.sh || true; exec /usr/local/bin/platypi-ctl open"
Terminal=false
X-GNOME-Autostart-enabled=true
KIOSK_EOF
else
  rm -f /etc/xdg/autostart/platypi-kiosk.desktop
fi

# Optional Hotspot + USB-C Gadget service (opt-in so Pi OS Wi-Fi stays intact by default)
if [ "$ENABLE_HOTSPOT" = "1" ] && [ -f "$INSTALL_DIR/platypi_os/platypi-pi5-network.sh" ]; then
  cp -f "$INSTALL_DIR/platypi_os/platypi-pi5-network.sh" /usr/local/bin/platypi-pi5-network.sh
  chmod +x /usr/local/bin/platypi-pi5-network.sh
  if [ -f "$INSTALL_DIR/platypi_os/platypi-pi5-network.service" ]; then
    cp -f "$INSTALL_DIR/platypi_os/platypi-pi5-network.service" /etc/systemd/system/platypi-pi5-network.service
  fi
fi

# Optional non-conflicting Port 80 -> APP_PORT redirect (only when nothing is already using port 80)
if [ "$ENABLE_PORT80" = "1" ] && command -v iptables >/dev/null 2>&1; then
  if ! ss -tln 2>/dev/null | grep -qE '[:.]80\\b'; then
    iptables -t nat -C PREROUTING -p tcp --dport 80 -j REDIRECT --to-port "$APP_PORT" 2>/dev/null || \
      iptables -t nat -A PREROUTING -p tcp --dport 80 -j REDIRECT --to-port "$APP_PORT" || true
    iptables -t nat -C OUTPUT -o lo -p tcp --dport 80 -j REDIRECT --to-port "$APP_PORT" 2>/dev/null || \
      iptables -t nat -A OUTPUT -o lo -p tcp --dport 80 -j REDIRECT --to-port "$APP_PORT" || true
  else
    echo "      Port 80 is already used by another Pi OS web service; keeping PlatyPi on :$APP_PORT."
  fi
fi

# [6/6] Enable and start PlatyPi OS systemd service + verify health
echo "[6/6] Starting platypi.service alongside Raspberry Pi OS..."
systemctl daemon-reload
systemctl enable avahi-daemon.service bluetooth.service platypi.service 2>/dev/null || true
if [ "$ENABLE_HOTSPOT" = "1" ] && [ -f /etc/systemd/system/platypi-pi5-network.service ]; then
  systemctl enable --now platypi-pi5-network.service 2>/dev/null || true
fi
systemctl restart avahi-daemon.service 2>/dev/null || true
systemctl restart platypi.service

HEALTH_OK="0"
for _ in $(seq 1 40); do
  if command -v curl >/dev/null 2>&1 && curl -fsS "http://127.0.0.1:\${APP_PORT}/api/health" >/dev/null 2>&1; then
    HEALTH_OK="1"
    break
  elif "$NODE_BIN" -e "fetch('http://127.0.0.1:\${APP_PORT}/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    HEALTH_OK="1"
    break
  fi
  sleep 0.25
done

echo ""
echo "=================================================================="
if [ "$HEALTH_OK" = "1" ]; then
  echo "  PlatyPi OS is LIVE alongside Raspberry Pi OS!"
else
  echo "  PlatyPi OS installed (check logs with: platypi-ctl logs)"
fi
echo "=================================================================="
echo "  Open on this Pi 5  : http://localhost:\${APP_PORT}"
echo "  Open over Wi-Fi/LAN: http://\${ACTIVE_HOST}.local:\${APP_PORT}"
FIRST_LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
if [ -n "$FIRST_LAN_IP" ]; then
  echo "  Direct IP URL      : http://\${FIRST_LAN_IP}:\${APP_PORT}"
fi
echo "  Pi OS Desktop App  : PlatyPi OS icon added to Menu & Desktop"
echo "  Kali & Parrot Repos: platypi-ctl repos | install-kali-tools | install-parrot-tools"
echo "  CLI Management     : platypi-ctl status | open | logs | kiosk-on | install-tool <pkg>"
echo "  Uninstall anytime  : sudo platypi-ctl uninstall"
echo "=================================================================="
exit 0
`;
}

/**
 * Systemd oneshot unit installed on rootfs during initial Raspberry Pi OS flash
 * so PlatyPi OS installs cleanly on first boot once local filesystems & networking
 * are initialized — without interfering with Raspberry Pi OS Desktop or Wi-Fi.
 */
export function generatePi5FirstBootServiceUnit(): string {
  return `[Unit]
Description=PlatyPi OS First-Boot Installer (Alongside Raspberry Pi OS)
ConditionPathExists=/boot/firmware/PlatyPi-Pi5-OneShot.sh
ConditionPathExists=!/var/lib/platypi-os-provisioned
After=local-fs.target network-online.target NetworkManager.service
Wants=network-online.target

[Service]
Type=oneshot
RemainAfterExit=no
StandardOutput=journal+console
StandardError=journal+console
ExecStart=/bin/bash -c '/bin/bash /boot/firmware/PlatyPi-Pi5-OneShot.sh --force >> /var/log/platypi-firstrun.log 2>&1 && mkdir -p /var/lib && date -u +"%%Y-%%m-%%dT%%H:%%M:%%SZ" > /var/lib/platypi-os-provisioned && systemctl disable platypi-firstboot-install.service 2>/dev/null || true'

[Install]
WantedBy=multi-user.target
`;
}

/**
 * Non-destructive bootfs first-boot hook (`platypi-firstrun.sh`).
 * Invoked once via `cmdline.txt` `systemd.run=/boot/firmware/platypi-firstrun.sh`
 * when the user injects PlatyPi onto a freshly flashed Raspberry Pi OS `bootfs`
 * partition (microSD / USB SSD / NVMe):
 *   1) Runs any existing Raspberry Pi Imager `/boot/firmware/firstrun.sh` first so user/Wi-Fi/SSH choices stay intact.
 *   2) Stages `platypi-firstboot-install.service` onto rootfs so PlatyPi OS installs on normal boot with networking ready.
 *   3) Strips `systemd.run=` hooks from `/boot/firmware/cmdline.txt` cleanly.
 */
export function generatePi5BootfsFirstrunWrapperSh(config: Pi5OneShotConfig): string {
  const cfg = normalizePi5OneShotConfig(config);
  const serviceUnit = generatePi5FirstBootServiceUnit().trimEnd();
  return `#!/usr/bin/env bash
set -euo pipefail

# PlatyPi OS — Non-Destructive Raspberry Pi OS First-Boot Hook
# Preserves Pi Imager firstrun.sh & arms normal-boot platypi-firstboot-install.service.

BOOT_DIR="/boot/firmware"
[ -d "$BOOT_DIR" ] || BOOT_DIR="/boot"

mount -o remount,rw / 2>/dev/null || true
mount -o remount,rw "$BOOT_DIR" 2>/dev/null || true

mkdir -p /var/log /var/lib /etc/systemd/system /etc/systemd/system/multi-user.target.wants
exec > >(tee -a /var/log/platypi-firstrun-stage.log) 2>&1

# Preserve & run Raspberry Pi Imager's firstrun.sh first if present
if [ -f "$BOOT_DIR/firstrun.sh" ] && [ -s "$BOOT_DIR/firstrun.sh" ]; then
  echo "[PlatyPi FirstBoot] Applying Raspberry Pi Imager firstrun.sh..."
  /bin/bash "$BOOT_DIR/firstrun.sh" || true
fi

if [ ! -f /var/lib/platypi-os-provisioned ] && [ -f "$BOOT_DIR/PlatyPi-Pi5-OneShot.sh" ]; then
  cat > /etc/systemd/system/platypi-firstboot-install.service <<'PLATYPI_SVC_EOF'
${serviceUnit}
PLATYPI_SVC_EOF
  ln -sf /etc/systemd/system/platypi-firstboot-install.service \
    /etc/systemd/system/multi-user.target.wants/platypi-firstboot-install.service
  echo "[PlatyPi FirstBoot] Armed platypi-firstboot-install.service (port ${cfg.appPort})."
fi

if [ -f "$BOOT_DIR/cmdline.txt" ]; then
  sed -i -E 's/\\s*systemd\\.run=[^ ]+//g; s/\\s*systemd\\.run_success_action=[^ ]+//g; s/\\s*systemd\\.unit=kernel-command-line\\.target//g' "$BOOT_DIR/cmdline.txt" || true
fi

exit 0
`;
}

/**
 * Generates helper script included in `PlatyPi-PiOS-Bootfs-Bundle.zip` for macOS/Linux
 * users who flashed Raspberry Pi OS via Raspberry Pi Imager and want a 1-command
 * injection onto the mounted `bootfs` partition without wiping Imager customisations.
 */
export function generatePi5BootfsBundleInjectSh(): string {
  return `#!/usr/bin/env bash
set -euo pipefail

# Installs PlatyPi OS first-boot payload onto a freshly flashed Raspberry Pi OS bootfs partition.
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET="\${1:-}"

if [ -z "$TARGET" ]; then
  for cand in /Volumes/bootfs "/media/$USER/bootfs" "/run/media/$USER/bootfs" /mnt/bootfs; do
    if [ -d "$cand" ] && [ -f "$cand/cmdline.txt" ]; then
      TARGET="$cand"
      break
    fi
  done
fi

if [ -z "$TARGET" ] || [ ! -d "$TARGET" ]; then
  echo "Usage: bash ./inject-bootfs.sh /path/to/bootfs"
  echo "Example (macOS): bash ./inject-bootfs.sh /Volumes/bootfs"
  echo "Example (Linux): bash ./inject-bootfs.sh /media/$USER/bootfs"
  exit 1
fi

echo "[PlatyPi] Bundling PlatyPi OS onto Raspberry Pi OS bootfs: $TARGET"
cp -f "$SCRIPT_DIR/PlatyPi-Pi5-OneShot.sh" "$TARGET/PlatyPi-Pi5-OneShot.sh"
cp -f "$SCRIPT_DIR/platypi-firstrun.sh" "$TARGET/platypi-firstrun.sh"
chmod +x "$TARGET/PlatyPi-Pi5-OneShot.sh" "$TARGET/platypi-firstrun.sh" 2>/dev/null || true

if [ -f "$TARGET/config.txt" ] && ! grep -q '^display_auto_detect=1' "$TARGET/config.txt"; then
  [ -f "$TARGET/config.txt.platypi-bak" ] || cp -f "$TARGET/config.txt" "$TARGET/config.txt.platypi-bak"
  printf '\\n# PlatyPi OS Touch Display 2 Auto-Detect\\ndisplay_auto_detect=1\\n' >> "$TARGET/config.txt"
fi

if [ -f "$TARGET/cmdline.txt" ]; then
  [ -f "$TARGET/cmdline.txt.platypi-bak" ] || cp -f "$TARGET/cmdline.txt" "$TARGET/cmdline.txt.platypi-bak"
  CUR="$(tr -d '\\r\\n' < "$TARGET/cmdline.txt")"
  CLEAN="$(printf '%s' "$CUR" | sed -E 's/[[:space:]]*systemd\\.run=[^ ]+//g; s/[[:space:]]*systemd\\.run_success_action=[^ ]+//g; s/[[:space:]]*systemd\\.unit=kernel-command-line\\.target//g')"
  printf '%s systemd.run=/boot/firmware/platypi-firstrun.sh systemd.run_success_action=reboot systemd.unit=kernel-command-line.target\\n' "$CLEAN" > "$TARGET/cmdline.txt"
fi

sync || true
echo "[PlatyPi] Done! Eject your drive, insert it into your Pi 5, and power on."
echo "          Raspberry Pi OS will boot and automatically start PlatyPi OS on :3000."
`;
}

/**
 * Windows PowerShell helper included in `PlatyPi-PiOS-Bootfs-Bundle.zip` so Windows users
 * who flash Raspberry Pi OS in Raspberry Pi Imager can arm `bootfs` (e.g. E:\\) in 1 command.
 */
export function generatePi5BootfsBundleInjectPs1(): string {
  return `# Installs PlatyPi OS onto a freshly flashed Raspberry Pi OS bootfs drive (e.g. E:\\)
param(
  [string]$DrivePath = ""
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not $DrivePath) {
  $cand = Get-Volume | Where-Object { $_.FileSystemLabel -eq "bootfs" -and $_.DriveLetter } | Select-Object -First 1
  if ($cand) {
    $DrivePath = "$($cand.DriveLetter):\\"
  }
}

if (-not $DrivePath -or -not (Test-Path $DrivePath)) {
  Write-Host "Could not auto-detect 'bootfs' drive. Pass it manually: .\\inject-bootfs.ps1 -DrivePath E:\\" -ForegroundColor Yellow
  exit 1
}

Write-Host "[PlatyPi] Bundling PlatyPi OS onto Raspberry Pi OS bootfs at $DrivePath..." -ForegroundColor Cyan
Copy-Item -Force (Join-Path $ScriptDir "PlatyPi-Pi5-OneShot.sh") (Join-Path $DrivePath "PlatyPi-Pi5-OneShot.sh")
Copy-Item -Force (Join-Path $ScriptDir "platypi-firstrun.sh") (Join-Path $DrivePath "platypi-firstrun.sh")

$cfgPath = Join-Path $DrivePath "config.txt"
if (Test-Path $cfgPath) {
  $cfg = Get-Content -Raw $cfgPath
  if ($cfg -notmatch "(?m)^display_auto_detect=1") {
    $bak = "$cfgPath.platypi-bak"
    if (-not (Test-Path $bak)) { Copy-Item $cfgPath $bak }
    [System.IO.File]::WriteAllText($cfgPath, ($cfg.TrimEnd() + "\`n\`n# PlatyPi OS Touch Display 2 Auto-Detect\`ndisplay_auto_detect=1\`n"))
  }
}

$cmdPath = Join-Path $DrivePath "cmdline.txt"
if (Test-Path $cmdPath) {
  $bakCmd = "$cmdPath.platypi-bak"
  if (-not (Test-Path $bakCmd)) { Copy-Item $cmdPath $bakCmd }
  $rawCmd = (Get-Content -Raw $cmdPath).Trim()
  $cleanCmd = ($rawCmd -replace "\\s*systemd\\.run=\\S+", "" -replace "\\s*systemd\\.run_success_action=\\S+", "" -replace "\\s*systemd\\.unit=kernel-command-line\\.target", "").Trim()
  $nextCmd = "$cleanCmd systemd.run=/boot/firmware/platypi-firstrun.sh systemd.run_success_action=reboot systemd.unit=kernel-command-line.target\`n"
  [System.IO.File]::WriteAllText($cmdPath, $nextCmd)
}

Write-Host "[PlatyPi] Done! Safely eject $DrivePath, insert into Pi 5, and power on." -ForegroundColor Green
`;
}

/**
 * Generates the single-file Custom Raspberry Pi 5 OS Imager (`PlatyPi-Pi5-Imager.sh`)
 * carrying the complete PlatyPi OS ZIP payload + Kali Linux & Parrot OS APT repo integration.
 *
 * No separate bare-metal bake is needed for full usage:
 *   1) Downloads official 64-bit Raspberry Pi OS (Desktop by default, or `--lite` for headless),
 *   2) Stages the official ARM64 Node.js 22 runtime tarball for offline-capable first boot,
 *   3) Mounts `bootfs` + `rootfs` via `losetup` and embeds `PlatyPi-Pi5-OneShot.sh` (which also
 *      safely pins & activates Kali `kali-rolling` + Parrot `lory` ARM64 tool repos) +
 *      `platypi-firstboot-install.service`,
 *   4) Outputs `./out/PlatyPi-Custom-Pi5-arm64.img.xz` for Raspberry Pi Imager
 *      OR flashes straight to `--flash=/dev/sdX` so first boot launches Pi OS + PlatyPi OS + repos live!
 */
export function generatePi5BundledRaspiosFlashScript(options: {
  versionName: string;
  config: Pi5OneShotConfig;
  payloadMarker: string;
}): string {
  const cfg = normalizePi5OneShotConfig(options.config);
  const safeVersion = String(options.versionName || '1.1.0').replace(/[^a-zA-Z0-9._-]/g, '');
  const marker = options.payloadMarker;
  const oneShotHeader = generatePi5AlongsideOneShotScript({
    versionName: safeVersion,
    config: cfg,
    payloadMarker: marker,
  }).trimEnd();
  const serviceUnit = generatePi5FirstBootServiceUnit().trimEnd();

  return `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# PlatyPi OS (${safeVersion}) — Custom Raspberry Pi 5 OS Imager (arm64)
# Backed by official Raspberry Pi OS (64-bit) + PlatyPi OS + safely pinned
# Kali Linux (kali-rolling) & Parrot OS (lory) ARM64 security tool repos.
# Full PlatyPi OS usage out-of-the-box — NO separate bare-metal bake needed!
# ==============================================================================

PAYLOAD_MARKER="${marker}"
RASPIOS_VARIANT="desktop"
TARGET_DEV=""
OUT_DIR="$(pwd)/out"
APP_PORT="${cfg.appPort}"
CONFIG_TOUCH2="${cfg.configureTouchDisplay2 ? '1' : '0'}"
ENABLE_KALI_REPO="${cfg.enableKaliToolRepo ? '1' : '0'}"
ENABLE_PARROT_REPO="${cfg.enableParrotToolRepo ? '1' : '0'}"
TOOL_PROFILE="${cfg.kaliParrotToolProfile}"
SKIP_NODE_STAGE="0"

for arg in "$@"; do
  case "$arg" in
    --lite) RASPIOS_VARIANT="lite" ;;
    --desktop) RASPIOS_VARIANT="desktop" ;;
    --skip-node-cache) SKIP_NODE_STAGE="1" ;;
    --flash=*) TARGET_DEV="\${arg#--flash=}" ;;
    --out=*) OUT_DIR="\${arg#--out=}" ;;
    --help|-h)
      echo "PlatyPi Custom Raspberry Pi 5 OS Imager (${safeVersion})"
      echo "Usage: sudo bash $0 [--desktop | --lite] [--flash=/dev/sdX] [--out=./out]"
      echo "  --desktop       : Official Raspberry Pi OS 64-bit Desktop + PlatyPi OS + Kali/Parrot repos (default)"
      echo "  --lite          : Official Raspberry Pi OS Lite 64-bit + PlatyPi OS + Kali/Parrot repos"
      echo "  --flash=/dev/.. : Write custom OS image directly to microSD/USB SSD/NVMe (with prompt)"
      echo "  --out=DIR       : Output directory for PlatyPi-Custom-Pi5-*.img.xz (default: ./out)"
      exit 0
      ;;
  esac
done

if [ "$(uname -s)" != "Linux" ]; then
  echo "[!] Building/mounting ARM64 Raspberry Pi OS images requires Linux or Windows WSL2."
  echo "    On macOS/Windows without WSL2, flash Raspberry Pi OS in Raspberry Pi Imager then use 'Bootfs Bundle (.zip)'."
  exit 1
fi

if [ "$(id -u)" -ne 0 ]; then
  if command -v sudo >/dev/null 2>&1; then
    exec sudo -E bash "$0" "$@"
  fi
  echo "[!] Run as root: sudo bash $0"
  exit 1
fi

for req in curl xz losetup mount umount; do
  if ! command -v "$req" >/dev/null 2>&1; then
    echo "[PlatyPi] Installing prerequisite tools via apt..."
    apt-get update -qq || true
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq curl xz-utils util-linux parted e2fsprogs dosfstools || true
    break
  fi
done

if [ "$RASPIOS_VARIANT" = "lite" ]; then
  RASPIOS_URL="${PI5_RASPIOS_ARM64_LITE_URL}"
  OUT_NAME="PlatyPi-Custom-Pi5-Lite-arm64.img.xz"
else
  RASPIOS_URL="${PI5_RASPIOS_ARM64_DESKTOP_URL}"
  OUT_NAME="PlatyPi-Custom-Pi5-Desktop-arm64.img.xz"
fi

WORK_DIR="$(mktemp -d /tmp/platypi-pi5-imager.XXXXXX)"
BOOT_MNT="$WORK_DIR/mnt_boot"
ROOT_MNT="$WORK_DIR/mnt_root"
LOOP_DEV=""

cleanup() {
  set +e
  sync || true
  mountpoint -q "$BOOT_MNT" && umount "$BOOT_MNT"
  mountpoint -q "$ROOT_MNT" && umount "$ROOT_MNT"
  [ -n "$LOOP_DEV" ] && losetup -d "$LOOP_DEV" >/dev/null 2>&1
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

mkdir -p "$BOOT_MNT" "$ROOT_MNT" "$OUT_DIR"

echo "=================================================================="
echo "  PlatyPi Custom Pi 5 Imager (${safeVersion}) — Variant: $RASPIOS_VARIANT arm64"
echo "  Repos: Kali=$ENABLE_KALI_REPO | Parrot=$ENABLE_PARROT_REPO | Pack=$TOOL_PROFILE"
echo "=================================================================="

# 1. Reconstruct standalone PlatyPi-Pi5-OneShot.sh directly from embedded ZIP payload
ONESHOT_OUT="$WORK_DIR/${PI5_ONE_SHOT_FILENAME}"
cat > "$ONESHOT_OUT" <<'PLATYPI_ONESHOT_HEADER_EOF'
${oneShotHeader}
PLATYPI_ONESHOT_HEADER_EOF

if grep -q "^$PAYLOAD_MARKER$" "$0" 2>/dev/null; then
  printf '\\n%s\\n' "$PAYLOAD_MARKER" >> "$ONESHOT_OUT"
  awk -v m="$PAYLOAD_MARKER" 'found{print} $0==m{found=1}' "$0" >> "$ONESHOT_OUT"
else
  echo "[!] Missing embedded PlatyPi payload in $0."
  exit 1
fi
chmod +x "$ONESHOT_OUT"

# 2. Download official Raspberry Pi OS 64-bit .img.xz
RASPIOS_XZ="$WORK_DIR/raspios.img.xz"
RASPIOS_IMG="$WORK_DIR/raspios.img"
echo "[1/5] Downloading official Raspberry Pi OS 64-bit ($RASPIOS_VARIANT)..."
curl -fL --progress-bar "$RASPIOS_URL" -o "$RASPIOS_XZ"

echo "[2/5] Decompressing Raspberry Pi OS image..."
xz -d -T0 -c "$RASPIOS_XZ" > "$RASPIOS_IMG"
rm -f "$RASPIOS_XZ"

# 3. Stage offline Node.js 22 ARM64 tarball so even offline first boots start PlatyPi OS
NODE_TAR="$WORK_DIR/platypi-node-linux-arm64.tar.xz"
if [ "$SKIP_NODE_STAGE" != "1" ]; then
  echo "[3/5] Pre-staging ARM64 Node.js runtime for offline-capable first boot..."
  curl -fsSL "${PI5_NODE_ARM64_URL}" -o "$NODE_TAR" || rm -f "$NODE_TAR"
fi

# 4. Mount Pi OS bootfs (p1) + rootfs (p2) and install PlatyPi OS + Kali/Parrot first-boot setup
echo "[4/5] Injecting PlatyPi OS runtime & Kali/Parrot repo setup into Pi 5 image..."
LOOP_DEV="$(losetup --find --show --partscan "$RASPIOS_IMG")"
partprobe "$LOOP_DEV" 2>/dev/null || sleep 1

P1="\${LOOP_DEV}p1"
P2="\${LOOP_DEV}p2"
[ -b "$P1" ] || { sleep 1; partx -a "$LOOP_DEV" 2>/dev/null || true; }

mount "$P1" "$BOOT_MNT"
mount "$P2" "$ROOT_MNT"

cp -f "$ONESHOT_OUT" "$BOOT_MNT/${PI5_ONE_SHOT_FILENAME}"
chmod +x "$BOOT_MNT/${PI5_ONE_SHOT_FILENAME}" 2>/dev/null || true
if [ -f "$NODE_TAR" ]; then
  cp -f "$NODE_TAR" "$BOOT_MNT/platypi-node-linux-arm64.tar.xz"
fi

if [ "$CONFIG_TOUCH2" = "1" ] && [ -f "$BOOT_MNT/config.txt" ] && ! grep -q '^display_auto_detect=1' "$BOOT_MNT/config.txt"; then
  printf '\\n# PlatyPi OS Touch Display 2 Auto-Detect\\ndisplay_auto_detect=1\\n' >> "$BOOT_MNT/config.txt"
fi

mkdir -p "$ROOT_MNT/etc/systemd/system" "$ROOT_MNT/etc/systemd/system/multi-user.target.wants"
cat > "$ROOT_MNT/etc/systemd/system/platypi-firstboot-install.service" <<'PLATYPI_BOOTSVC_EOF'
${serviceUnit}
PLATYPI_BOOTSVC_EOF
ln -sf /etc/systemd/system/platypi-firstboot-install.service \
  "$ROOT_MNT/etc/systemd/system/multi-user.target.wants/platypi-firstboot-install.service"

sync
umount "$BOOT_MNT"
umount "$ROOT_MNT"
losetup -d "$LOOP_DEV"
LOOP_DEV=""

# 5. Either flash straight to the chosen drive OR write compressed .img.xz for Raspberry Pi Imager
if [ -n "$TARGET_DEV" ]; then
  if [ ! -b "$TARGET_DEV" ]; then
    echo "[!] Target device not found or not a block device: $TARGET_DEV"
    exit 1
  fi
  echo ""
  echo "WARNING: About to overwrite ALL data on $TARGET_DEV with PlatyPi Custom Pi 5 OS!"
  lsblk -o NAME,SIZE,MODEL,TRAN "$TARGET_DEV" || true
  read -r -p "Type FLASH to confirm writing to $TARGET_DEV: " CONFIRM
  if [ "$CONFIRM" != "FLASH" ]; then
    echo "Cancelled. Keeping uncompressed image at $OUT_DIR/PlatyPi-Custom-Pi5-arm64.img"
    mv -f "$RASPIOS_IMG" "$OUT_DIR/PlatyPi-Custom-Pi5-arm64.img"
    exit 0
  fi
  echo "[5/5] Writing PlatyPi Custom Pi 5 OS directly to $TARGET_DEV..."
  for p in "\${TARGET_DEV}"*; do
    [ "$p" != "$TARGET_DEV" ] && umount "$p" 2>/dev/null || true
  done
  dd if="$RASPIOS_IMG" of="$TARGET_DEV" bs=4M status=progress conv=fsync
  sync
  echo ""
  echo "=================================================================="
  echo "  Flash complete! Insert drive into Raspberry Pi 5 and power on."
  echo "  PlatyPi OS + Kali/Parrot repos auto-start at http://localhost:${cfg.appPort}"
  echo "=================================================================="
else
  FINAL_XZ="$OUT_DIR/$OUT_NAME"
  echo "[5/5] Compressing Custom Pi 5 OS image to $FINAL_XZ..."
  xz -T0 -3 -c "$RASPIOS_IMG" > "$FINAL_XZ"
  echo ""
  echo "=================================================================="
  echo "  Custom Pi 5 OS image ready: $FINAL_XZ"
  echo "  Flash in Raspberry Pi Imager -> Choose OS -> Use custom -> select $OUT_NAME"
  echo "  First boot starts PlatyPi OS + pinned Kali & Parrot tool repos on :${cfg.appPort}!"
  echo "=================================================================="
fi
exit 0
`;
}

