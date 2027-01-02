/**
 * PlatyPi OS — Full Standalone Raspberry Pi 5 (BCM2712 arm64) OS Provisioning Assets
 *
 * Pure browser-safe and Node-safe generators that turn a flashed microSD / USB SSD /
 * PCIe NVMe drive into a complete, free-standing, full-screen PlatyPi OS appliance:
 *  - Two-stage boot splash (attached PlatyPi emblem -> existing animated bootsplash)
 *  - Full-screen standalone Wayland kiosk (cage / labwc / Chromium) + TTY1 autologin
 *  - ALL listed Kali Linux, Parrot Security OS, and Pi 5 tools (zero truncation)
 *  - Nmap, Wireshark, tshark, libpcap/dumpcap non-root capture (+ Windows Npcap ref)
 *  - ALL listed external hardware adapter drivers, modprobe blacklist, autoload & udev rules
 *  - AI Agent stack (llama.cpp ARM64, Ollama, Python AI venv, standby GGUF models, Hybrid Router)
 *  - Verification script and full JSON inventory manifest
 */

import { EXTERNAL_ADAPTER_DRIVERS } from './driverManagerEngine.ts';
import { buildInstallModelsPi5Sh } from './hybridRouterLogic.ts';
import {
  PLATYPI_BOOT_EMBLEM_FILENAME,
  PLATYPI_PLYMOUTH_THEME_NAME,
} from './osBootSplashAssets.ts';
import { PI5_APP_PORT, type Pi5OsBuildConfig, sanitizePi5Hostname } from './pi5ImageBuilderLogic.ts';
import { PLATYPI_TOOL_CATALOG } from './platypiToolsAndA11y.ts';
import {
  INSTALL_WIRESHARK_NPCAP_WIN_BAT,
  INSTALL_WIRESHARK_PI5_SH,
} from './wiresharkNpcapLogic.ts';

const SAFE_APT_PKG_RE = /^[a-z0-9][a-z0-9.+-]+$/i;
const SAFE_KMOD_RE = /^[a-z0-9_-]{2,48}$/i;

export const PLATYPI_CORE_STANDALONE_APT_PACKAGES: readonly string[] = [
  // Full-screen Wayland kiosk & compositor (no desktop shell bloat required)
  'cage',
  'labwc',
  'seatd',
  'xwayland',
  'chromium',
  'fonts-dejavu-core',
  'fonts-jetbrains-mono',
  // Two-stage Plymouth boot splash
  'plymouth',
  'plymouth-themes',
  // Packet capture (Linux native Npcap parity via libpcap + non-root dumpcap) & recon
  'nmap',
  'ncat',
  'wireshark',
  'tshark',
  'tcpdump',
  'libpcap0.8',
  'libpcap-dev',
  // Build toolchain & AI agent runtime dependencies
  'python3',
  'python3-pip',
  'python3-venv',
  'python3-dev',
  'build-essential',
  'cmake',
  'pkg-config',
  'libopenblas-dev',
  'libcurl4-openssl-dev',
  'libusb-1.0-0-dev',
  // Hardware & firmware baseline
  'dkms',
  'raspberrypi-kernel-headers',
  'udev',
  'usbutils',
  'pciutils',
  'ethtool',
  'rfkill',
  'wireless-tools',
  'iw',
  'bluez',
  'bluez-tools',
  'gpsd',
  'gpsd-clients',
  'ubertooth',
  'libbtbb1',
  'avahi-daemon',
  'avahi-utils',
  'network-manager',
  'dnsmasq',
  'ufw',
  'iptables',
  'jq',
  'git',
  'curl',
  'wget',
  'gnupg',
  'ca-certificates',
  'alsa-utils',
];

export const PLATYPI_SAFE_BOOT_AUTOLOAD_MODULES: readonly string[] = [
  'af_packet',
  'btusb',
  'cdc_acm',
  'usbserial',
  'cp210x',
  'ch341',
  'ftdi_sio',
];

export interface Pi5StandaloneToolPackageBundle {
  totalCatalogTools: number;
  kaliWrappedTools: number;
  pi5AptPackages: string[];
  parrotAptPackages: string[];
  coreStandalonePackages: string[];
  allUniquePackages: string[];
}

export interface Pi5HardwareDriverAssetBundle {
  totalAdapters: number;
  packages: string[];
  kernelModules: string[];
  blacklistModules: string[];
  usbIds: string[];
}

export function collectAllPi5StandaloneToolPackages(): Pi5StandaloneToolPackageBundle {
  const pi5Set = new Set<string>();
  const parrotSet = new Set<string>();
  let kaliWrappedTools = 0;

  for (const tool of PLATYPI_TOOL_CATALOG) {
    if (tool.kaliEquivalent) kaliWrappedTools += 1;
    for (const pkg of tool.pi5AptPackages) {
      if (SAFE_APT_PKG_RE.test(pkg)) pi5Set.add(pkg);
    }
    if (Array.isArray(tool.parrotAptPackages)) {
      for (const pkg of tool.parrotAptPackages) {
        if (SAFE_APT_PKG_RE.test(pkg)) parrotSet.add(pkg);
      }
    }
  }

  const pi5AptPackages = Array.from(pi5Set).sort();
  const parrotAptPackages = Array.from(parrotSet).sort();
  const coreStandalonePackages = [...PLATYPI_CORE_STANDALONE_APT_PACKAGES].sort();
  const allSet = new Set<string>([
    ...coreStandalonePackages,
    ...pi5AptPackages,
    ...parrotAptPackages,
  ]);

  return {
    totalCatalogTools: PLATYPI_TOOL_CATALOG.length,
    kaliWrappedTools,
    pi5AptPackages,
    parrotAptPackages,
    coreStandalonePackages,
    allUniquePackages: Array.from(allSet).sort(),
  };
}

export function collectAllHardwareDriverAssets(): Pi5HardwareDriverAssetBundle {
  const pkgSet = new Set<string>();
  const modSet = new Set<string>();
  const blacklistSet = new Set<string>();
  const usbIdSet = new Set<string>();

  for (const driver of EXTERNAL_ADAPTER_DRIVERS) {
    for (const usbId of driver.usbIds) {
      usbIdSet.add(usbId.toLowerCase());
    }
    for (const osKey of ['pi-os', 'kali-debian'] as const) {
      const spec = driver.osSpecs[osKey];
      if (!spec) continue;
      for (const pkg of spec.packages) {
        if (SAFE_APT_PKG_RE.test(pkg)) pkgSet.add(pkg);
      }
      for (const mod of spec.kernelModules) {
        if (SAFE_KMOD_RE.test(mod)) modSet.add(mod);
      }
      for (const bl of spec.blacklistModules ?? []) {
        if (SAFE_KMOD_RE.test(bl)) blacklistSet.add(bl);
      }
    }
  }

  return {
    totalAdapters: EXTERNAL_ADAPTER_DRIVERS.length,
    packages: Array.from(pkgSet).sort(),
    kernelModules: Array.from(modSet).sort(),
    blacklistModules: Array.from(blacklistSet).sort(),
    usbIds: Array.from(usbIdSet).sort(),
  };
}

export function generatePi5HardwareBlacklistConf(): string {
  const { blacklistModules } = collectAllHardwareDriverAssets();
  const lines = [
    '# PlatyPi OS — Hardware Module Blacklist for SDR & NFC/RFID Direct USB Access',
    '# Prevents DVB-T TV and kernel NFC drivers from hijacking RTL-SDR / Proxmark3 devices.',
    '',
    ...blacklistModules.map((mod) => `blacklist ${mod}`),
    '',
  ];
  return lines.join('\n');
}

export function generatePi5HardwareModulesLoadConf(): string {
  return [
    '# PlatyPi OS — Safe Boot-Time Kernel Modules (Packet Capture, BLE, Serial/LoRa)',
    ...PLATYPI_SAFE_BOOT_AUTOLOAD_MODULES,
    '',
  ].join('\n');
}

export function generatePi5HardwareUdevRules(): string {
  return `# PlatyPi OS — Complete Hardware Adapter udev Rules (SDR, RF, BLE, LoRa, Serial, GPS, NFC, JTAG)
# Grants non-root plugdev/dialout access across all listed external hardware adapters.

# RTL-SDR Blog V3/V4 & Realtek RTL2832U / R820T2 / R828D
SUBSYSTEM=="usb", ATTRS{idVendor}=="0bda", ATTRS{idProduct}=="2832", MODE="0666", GROUP="plugdev"
SUBSYSTEM=="usb", ATTRS{idVendor}=="0bda", ATTRS{idProduct}=="2838", MODE="0666", GROUP="plugdev"

# Great Scott Gadgets HackRF One & Yard Stick One / Ubertooth One
SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="6089", MODE="0666", GROUP="plugdev"
SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="6002", MODE="0666", GROUP="plugdev"
SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="605b", MODE="0666", GROUP="plugdev"

# Espressif ESP32-S3 / Heltec Mesh Node T114 (nRF52840) / Adafruit Bootloader
SUBSYSTEM=="usb", ATTRS{idVendor}=="303a", MODE="0666", GROUP="plugdev"
SUBSYSTEM=="usb", ATTRS{idVendor}=="239a", MODE="0666", GROUP="plugdev"
SUBSYSTEM=="tty", ATTRS{idVendor}=="303a", MODE="0660", GROUP="dialout", SYMLINK+="platypi-esp-%n"
SUBSYSTEM=="tty", ATTRS{idVendor}=="239a", MODE="0660", GROUP="dialout", SYMLINK+="platypi-t114-%n"

# USB-to-UART Bridges (Silicon Labs CP210x, WCH CH340/CH341/CH9102, FTDI, Prolific)
SUBSYSTEM=="usb", ATTRS{idVendor}=="10c4", ATTRS{idProduct}=="ea60", MODE="0660", GROUP="dialout"
SUBSYSTEM=="usb", ATTRS{idVendor}=="1a86", MODE="0660", GROUP="dialout"
SUBSYSTEM=="usb", ATTRS{idVendor}=="0403", MODE="0660", GROUP="dialout"
SUBSYSTEM=="usb", ATTRS{idVendor}=="067b", ATTRS{idProduct}=="2303", MODE="0660", GROUP="dialout"

# Proxmark3 Easy / RDV4 & NFC/PC-SC Readers
SUBSYSTEM=="usb", ATTRS{idVendor}=="9ac4", ATTRS{idProduct}=="4b8f", MODE="0666", GROUP="plugdev"
SUBSYSTEM=="usb", ATTRS{idVendor}=="2d2d", ATTRS{idProduct}=="504d", MODE="0666", GROUP="plugdev"
SUBSYSTEM=="usb", ATTRS{idVendor}=="072f", MODE="0666", GROUP="plugdev"

# ST-Link V2/V3 & OpenOCD Debug Probes
SUBSYSTEM=="usb", ATTRS{idVendor}=="0483", MODE="0666", GROUP="plugdev"

# u-blox / GlobalSat USB GPS/GNSS Receivers
SUBSYSTEM=="usb", ATTRS{idVendor}=="1546", MODE="0660", GROUP="dialout"
SUBSYSTEM=="tty", ATTRS{idVendor}=="1546", MODE="0660", GROUP="dialout", SYMLINK+="platypi-gps-%n"
`;
}

export function generatePi5AllToolsInstallSh(): string {
  const bundle = collectAllPi5StandaloneToolPackages();
  const coreList = bundle.coreStandalonePackages.join(' ');
  const pi5List = bundle.pi5AptPackages.join(' ');
  const parrotList = bundle.parrotAptPackages.join(' ');

  return `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# PlatyPi OS — Full Standalone Kali / Parrot / Pi 5 Tools & Capture Installer
# Installs ALL ${bundle.totalCatalogTools} catalog tools (${bundle.pi5AptPackages.length} Pi 5/Kali + ${bundle.parrotAptPackages.length} Parrot packages)
# plus Nmap, Wireshark, tshark, libpcap/dumpcap (Linux native Npcap parity).
# Per-package fallback ensures a single unavailable package never aborts the OS build.
# ==============================================================================
export DEBIAN_FRONTEND=noninteractive
LOG_FILE="\${LOG_FILE:-/var/log/platypi-tools-install.log}"
mkdir -p "$(dirname "$LOG_FILE")" /etc/apt/sources.list.d /etc/apt/preferences.d

configure_pinned_repos() {
  cat > /etc/apt/sources.list.d/platypi-kali.list <<'EOF'
deb http://http.kali.org/kali kali-rolling main contrib non-free non-free-firmware
EOF
  cat > /etc/apt/preferences.d/platypi-kali.pref <<'EOF'
Package: *
Pin: release n=kali-rolling
Pin-Priority: 100
EOF
  cat > /etc/apt/sources.list.d/platypi-parrot.list <<'EOF'
deb https://deb.parrot.sh/parrot lory main contrib non-free non-free-firmware
EOF
  cat > /etc/apt/preferences.d/platypi-parrot.pref <<'EOF'
Package: *
Pin: release n=lory
Pin-Priority: 100
EOF
  # Fetch official signing keys when network is reachable; keep Debian/Pi OS core pinned higher
  if command -v curl >/dev/null 2>&1 && command -v gpg >/dev/null 2>&1; then
    curl -fsSL https://archive.kali.org/archive-key.asc | gpg --dearmor -o /etc/apt/trusted.gpg.d/kali-archive.gpg 2>/dev/null || true
    curl -fsSL https://deb.parrot.sh/parrot/misc/parrotsec.gpg -o /etc/apt/trusted.gpg.d/parrot-archive.gpg 2>/dev/null || true
  fi
}

install_pkg_group() {
  local label="$1"
  shift
  local pkgs=("$@")
  echo "[PlatyPi Tools] Installing $label (\${#pkgs[@]} packages)..." | tee -a "$LOG_FILE"
  if apt-get install -y --no-install-recommends "\${pkgs[@]}" >>"$LOG_FILE" 2>&1; then
    echo "  [OK] $label batch succeeded." | tee -a "$LOG_FILE"
    return 0
  fi
  echo "  [WARN] Batch hit unavailable packages; retrying individually..." | tee -a "$LOG_FILE"
  for pkg in "\${pkgs[@]}"; do
    if ! apt-get install -y --no-install-recommends "$pkg" >>"$LOG_FILE" 2>&1; then
      echo "  [SKIP] $pkg (not available for current arch/repo)" | tee -a "$LOG_FILE"
    fi
  done
}

configure_nonroot_capture() {
  echo "[PlatyPi Capture] Configuring libpcap/dumpcap non-root capture (Npcap parity for Linux ARM64)..." | tee -a "$LOG_FILE"
  echo "wireshark-common wireshark-common/install-setuid boolean true" | debconf-set-selections 2>/dev/null || true
  dpkg-reconfigure -f noninteractive wireshark-common 2>/dev/null || true
  groupadd -f wireshark
  for u in pi platypi "\${PLATYPI_USER:-}"; do
    [ -n "$u" ] && id "$u" >/dev/null 2>&1 && usermod -aG wireshark,dialout,plugdev,bluetooth,netdev,video,input "$u" || true
  done
  if command -v dumpcap >/dev/null 2>&1; then
    DUMPCAP_BIN="$(command -v dumpcap)"
    chgrp wireshark "$DUMPCAP_BIN" || true
    chmod 750 "$DUMPCAP_BIN" || true
    setcap cap_net_raw,cap_net_admin=eip "$DUMPCAP_BIN" || true
  fi
}

configure_pinned_repos
apt-get update -qq || true

CORE_PKGS=(${coreList})
PI5_KALI_PKGS=(${pi5List})
PARROT_PKGS=(${parrotList})

install_pkg_group "Core Standalone OS + Kiosk + Nmap/Wireshark/tshark/libpcap" "\${CORE_PKGS[@]}"
install_pkg_group "All Pi 5 / Kali Arsenal Packages" "\${PI5_KALI_PKGS[@]}"
install_pkg_group "Parrot Security OS Packages" "\${PARROT_PKGS[@]}"
configure_nonroot_capture
apt-get clean || true

echo "[PlatyPi Tools] Complete. Log: $LOG_FILE"
`;
}

export function generatePi5StandaloneDriversInstallSh(): string {
  const bundle = collectAllHardwareDriverAssets();
  const pkgList = bundle.packages.join(' ');
  const modList = bundle.kernelModules.join(' ');

  return `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# PlatyPi OS — Complete External Hardware Driver & Firmware Provisioner
# Covers ALL ${bundle.totalAdapters} listed adapters (${bundle.packages.length} apt pkgs, ${bundle.kernelModules.length} kernel modules, ${bundle.blacklistModules.length} blacklists).
# ==============================================================================
export DEBIAN_FRONTEND=noninteractive
SRC_DIR="/boot/firmware/platypi_os"
[ -d "$SRC_DIR" ] || SRC_DIR="$(cd "$(dirname "$0")" && pwd)"

mkdir -p /etc/modprobe.d /etc/modules-load.d /etc/udev/rules.d
[ -f "$SRC_DIR/platypi-hardware-blacklist.conf" ] && cp -f "$SRC_DIR/platypi-hardware-blacklist.conf" /etc/modprobe.d/platypi-hardware-blacklist.conf
[ -f "$SRC_DIR/platypi-hardware.conf" ] && cp -f "$SRC_DIR/platypi-hardware.conf" /etc/modules-load.d/platypi-hardware.conf
[ -f "$SRC_DIR/99-platypi-hardware.rules" ] && cp -f "$SRC_DIR/99-platypi-hardware.rules" /etc/udev/rules.d/99-platypi-hardware.rules
[ -f "$SRC_DIR/99-platypi-t114.rules" ] && cp -f "$SRC_DIR/99-platypi-t114.rules" /etc/udev/rules.d/99-platypi-t114.rules

DRIVER_PKGS=(${pkgList})
apt-get update -qq || true
if ! apt-get install -y --no-install-recommends "\${DRIVER_PKGS[@]}"; then
  for pkg in "\${DRIVER_PKGS[@]}"; do
    apt-get install -y --no-install-recommends "$pkg" || echo "  [SKIP] driver pkg: $pkg"
  done
fi

for mod in ${modList}; do
  modprobe "$mod" 2>/dev/null || true
done

if command -v udevadm >/dev/null 2>&1; then
  udevadm control --reload-rules 2>/dev/null || true
  udevadm trigger 2>/dev/null || true
fi
echo "[PlatyPi Drivers] Installed firmware, udev rules, blacklist, and kernel module config."
`;
}

export function generatePi5AiAgentsInstallSh(): string {
  return `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# PlatyPi OS — Local AI Agents & Hybrid Router Provisioner (Raspberry Pi 5 ARM64)
# Installs:
#   - Python AI Agent venv (/opt/platypi/ai-venv): httpx, openai, anthropic, google-genai, litellm, scapy
#   - llama.cpp ARM64 (NEON/FP16) server binary (/opt/platypi/bin/llama-server)
#   - Ollama ARM64 local model daemon
#   - Standby GGUF model downloader (/usr/local/bin/platypi-install-models.sh)
#   - platypi_router.py hybrid local/cloud AI router service
# ==============================================================================
export DEBIAN_FRONTEND=noninteractive
OPT_DIR="/opt/platypi"
VENV_DIR="$OPT_DIR/ai-venv"
BIN_DIR="$OPT_DIR/bin"
MODELS_DIR="$OPT_DIR/models"

mkdir -p "$VENV_DIR" "$BIN_DIR" "$MODELS_DIR"

echo "[1/4] Creating Python AI agent virtual environment..."
python3 -m venv "$VENV_DIR" || true
if [ -x "$VENV_DIR/bin/pip" ]; then
  "$VENV_DIR/bin/pip" install --upgrade pip wheel >/dev/null 2>&1 || true
  "$VENV_DIR/bin/pip" install --no-cache-dir \\
    httpx requests numpy pydantic openai anthropic google-genai litellm scapy || true
fi

echo "[2/4] Installing Ollama ARM64 agent runtime (if network available)..."
if ! command -v ollama >/dev/null 2>&1; then
  curl -fsSL https://ollama.com/install.sh | sh || echo "  [WARN] Ollama install skipped (offline or unavailable)."
fi

echo "[3/4] Installing llama.cpp ARM64 (NEON) for local GGUF standby models..."
if [ ! -x "$BIN_DIR/llama-server" ] && command -v git >/dev/null 2>&1 && command -v cmake >/dev/null 2>&1; then
  BUILD_TMP="/tmp/platypi-llama-cpp"
  rm -rf "$BUILD_TMP"
  if git clone --depth 1 https://github.com/ggml-org/llama.cpp.git "$BUILD_TMP"; then
    cmake -S "$BUILD_TMP" -B "$BUILD_TMP/build" -DCMAKE_BUILD_TYPE=Release -DGGML_NATIVE=OFF -DLLAMA_CURL=ON
    cmake --build "$BUILD_TMP/build" --target llama-server -j"$(nproc)" || true
    [ -f "$BUILD_TMP/build/bin/llama-server" ] && cp -f "$BUILD_TMP/build/bin/llama-server" "$BIN_DIR/llama-server"
    rm -rf "$BUILD_TMP"
  fi
fi

echo "[4/4] Staging standby GGUF vault script (Gemma 4 E4B, Qwen 3.5 27B / 14B)..."
if [ -f "/boot/firmware/platypi_os/platypi-install-models.sh" ]; then
  cp -f "/boot/firmware/platypi_os/platypi-install-models.sh" /usr/local/bin/platypi-install-models.sh
  chmod +x /usr/local/bin/platypi-install-models.sh
fi
echo "[PlatyPi AI] AI agent stack ready. Run 'platypi-install-models.sh' when online to pull GGUF weights."
`;
}

export function generatePi5AiRouterService(): string {
  return `[Unit]
Description=PlatyPi OS Hybrid Local/Cloud AI Agent Router (llama.cpp + Ollama)
After=network-online.target platypi.service
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/opt/platypi
Environment=PLATYPI_MODELS_DIR=/opt/platypi/models
Environment=PLATYPI_LLAMA_BIN=/opt/platypi/bin/llama-server
ExecStart=/bin/sh -c 'if [ -f /opt/platypi/platypi_router.py ]; then exec /opt/platypi/ai-venv/bin/python3 /opt/platypi/platypi_router.py; fi; exec /usr/bin/python3 -m http.server 0 --directory /dev/null'
ConditionPathExists=/opt/platypi/platypi_router.py
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
`;
}

export function generatePi5FullscreenKioskService(appPort = PI5_APP_PORT): string {
  return `[Unit]
Description=PlatyPi OS Standalone Full-Screen Wayland Kiosk (Pi 5 Appliance)
After=systemd-user-sessions.service seatd.service platypi.service
Wants=seatd.service platypi.service
Conflicts=getty@tty1.service

[Service]
Type=simple
User=platypi
PAMName=login
TTYPath=/dev/tty1
TTYReset=yes
TTYVHangup=yes
TTYVTDisallocate=yes
StandardInput=tty-force
StandardOutput=journal
StandardError=journal
Environment=XDG_RUNTIME_DIR=/run/user/1000
Environment=PLATYPI_URL=http://127.0.0.1:${appPort}/
ExecStartPre=/bin/sh -c 'mkdir -p /run/user/1000 && chown platypi:platypi /run/user/1000 || true'
ExecStart=/bin/sh -c 'if command -v cage >/dev/null 2>&1; then exec cage -s -- /usr/local/bin/platypi-kiosk.sh; elif command -v labwc >/dev/null 2>&1; then exec labwc -s /usr/local/bin/platypi-kiosk.sh; else exec /usr/local/bin/platypi-kiosk.sh; fi'
Restart=always
RestartSec=2

[Install]
WantedBy=graphical.target
`;
}

export function generatePi5KioskAutologinConf(sshUser = 'platypi'): string {
  return `[Service]
ExecStart=
ExecStart=-/sbin/agetty --autologin ${sshUser} --noclear %I $TERM
`;
}

export function generatePi5OsVerifySh(): string {
  return `#!/usr/bin/env bash
set -uo pipefail
echo "=== PlatyPi OS Standalone Pi 5 Verification ==="
check_bin() {
  if command -v "$1" >/dev/null 2>&1; then echo "  [OK] binary: $1"; else echo "  [MISS] binary: $1"; fi
}
check_file() {
  if [ -e "$1" ]; then echo "  [OK] file: $1"; else echo "  [MISS] file: $1"; fi
}
check_svc() {
  if systemctl is-enabled "$1" >/dev/null 2>&1; then echo "  [OK] service enabled: $1"; else echo "  [WARN] service not enabled: $1"; fi
}

check_file "/usr/share/plymouth/themes/${PLATYPI_PLYMOUTH_THEME_NAME}/${PLATYPI_BOOT_EMBLEM_FILENAME}"
check_file "/boot/firmware/splash.png"
check_file "/etc/modprobe.d/platypi-hardware-blacklist.conf"
check_file "/etc/modules-load.d/platypi-hardware.conf"
check_file "/etc/udev/rules.d/99-platypi-hardware.rules"
check_file "/opt/platypi/ai-venv/bin/python3"
check_svc "platypi.service"
check_svc "platypi-kiosk.service"
check_svc "platypi-ai-router.service"
check_svc "platypi-pi5-network.service"
check_svc "seatd.service"
check_bin "nmap"
check_bin "wireshark"
check_bin "tshark"
check_bin "dumpcap"
check_bin "tcpdump"
check_bin "aircrack-ng"
check_bin "hydra"
check_bin "sqlmap"
check_bin "rtl_433"
check_bin "ollama"
check_bin "cage"
echo "Note: Windows Npcap is Windows-only; on Pi 5 ARM64 Linux, libpcap0.8 + non-root dumpcap provides full capture parity."
`;
}

export function generatePi5StandaloneOsManifestJson(
  config: Pi5OsBuildConfig,
  versionName: string
): string {
  const tools = collectAllPi5StandaloneToolPackages();
  const drivers = collectAllHardwareDriverAssets();
  const host = sanitizePi5Hostname(config.hostname);

  return JSON.stringify(
    {
      name: 'PlatyPi OS Standalone',
      version: versionName,
      target: 'Raspberry Pi 5 (BCM2712 arm64)',
      bootMedia: config.bootMedia,
      hostname: `${host}.local`,
      appPort: PI5_APP_PORT,
      fullscreenKiosk: true,
      bootSequence: [
        {
          stage: 1,
          asset: PLATYPI_BOOT_EMBLEM_FILENAME,
          role: 'Startup PlatyPi hexagonal emblem splash',
        },
        {
          stage: 2,
          asset: 'gotchi-bootsplash.jpg',
          theme: PLATYPI_PLYMOUTH_THEME_NAME,
          role: 'Animated cyber companion bootsplash sequence',
        },
        {
          stage: 3,
          unit: 'platypi-kiosk.service',
          role: 'Full-screen standalone Wayland PlatyPi OS interface',
        },
      ],
      captureLayer: {
        linuxNative: ['libpcap0.8', 'libpcap-dev', 'dumpcap (setcap non-root)', 'wireshark', 'tshark', 'tcpdump', 'nmap'],
        windowsParityRef: 'platypi_os/install_wireshark_npcap_win.bat',
        note: 'Npcap is a Windows-only driver; Pi 5 ARM64 uses libpcap + non-root dumpcap for equivalent live packet capture.',
      },
      tools: {
        catalogCount: tools.totalCatalogTools,
        kaliWrappedCount: tools.kaliWrappedTools,
        pi5AptPackageCount: tools.pi5AptPackages.length,
        parrotAptPackageCount: tools.parrotAptPackages.length,
        totalUniquePackages: tools.allUniquePackages.length,
      },
      hardwareDrivers: {
        adapterCount: drivers.totalAdapters,
        packageCount: drivers.packages.length,
        kernelModuleCount: drivers.kernelModules.length,
        blacklistCount: drivers.blacklistModules.length,
        usbIdCount: drivers.usbIds.length,
      },
      aiAgents: {
        llamaCppArm64: '/opt/platypi/bin/llama-server',
        ollama: true,
        pythonVenv: '/opt/platypi/ai-venv',
        hybridRouterUnit: 'platypi-ai-router.service',
        standbyModelsScript: '/usr/local/bin/platypi-install-models.sh',
      },
    },
    null,
    2
  );
}

export function generatePi5ToolsManifestJson(): string {
  const bundle = collectAllPi5StandaloneToolPackages();
  return JSON.stringify(
    {
      totalTools: bundle.totalCatalogTools,
      kaliWrappedTools: bundle.kaliWrappedTools,
      pi5AptPackages: bundle.pi5AptPackages,
      parrotAptPackages: bundle.parrotAptPackages,
    },
    null,
    2
  );
}

export function getPi5StandaloneReferenceScripts() {
  return {
    installWiresharkPi5Sh: INSTALL_WIRESHARK_PI5_SH,
    installWiresharkNpcapWinBat: INSTALL_WIRESHARK_NPCAP_WIN_BAT,
    installModelsPi5Sh: buildInstallModelsPi5Sh('27b'),
  };
}
