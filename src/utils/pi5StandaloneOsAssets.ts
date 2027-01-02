/**
 * PlatyPi OS — Standalone Raspberry Pi 5 System Services, Hardened OpenSSH,
 * Avahi mDNS Discovery, Auto-Resize Rootfs, Firewall/Port-80 Redirect, SSH CLI,
 * Kiosk Autostart & Multi-Device (Android / Windows / macOS / Linux) Client Pack.
 *
 * Pure browser-safe and Node-safe TypeScript module.
 */

import {
  PI5_APP_PORT,
  PI5_DEFAULT_HOTSPOT_IP,
  PI5_DEFAULT_USB_GADGET_IP,
  sanitizePi5Hostname,
  type Pi5DisplayMode,
  type Pi5OsBuildConfig,
} from './pi5ImageBuilderLogic.ts';
import { clampPort, sanitizeSshUsername } from './pi5SshLinkEngine.ts';

export interface Pi5SshRemoteConfig {
  sshUser: string;
  sshPort: number;
  sshPublicKey: string;
  allowPasswordAuth: boolean;
  enablePort80Redirect: boolean;
  enableFirewall: boolean;
  enableSshMotd: boolean;
}

export const DEFAULT_PI5_SSH_REMOTE_CONFIG: Pi5SshRemoteConfig = {
  sshUser: 'platypi',
  sshPort: 22,
  sshPublicKey: '',
  allowPasswordAuth: true,
  enablePort80Redirect: true,
  enableFirewall: true,
  enableSshMotd: true,
};

export const PLATYPI_PI5_REMOTE_CFG_STORAGE_KEY = 'platypi_pi5_remote_ssh_cfg_v1';

const SSH_PUBKEY_RE =
  /^(ssh-(?:ed25519|rsa)|ecdsa-sha2-nistp(?:256|384|521)|sk-ssh-ed25519@openssh\.com)\s+[A-Za-z0-9+/=]{32,1200}(?:\s+[A-Za-z0-9._@+-]{1,80})?$/;

/**
 * Validates and sanitizes an OpenSSH public key line (prevents newlines, shell metacharacters, or options injection).
 */
export function sanitizeSshPublicKey(raw: string): string {
  const singleLine = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!singleLine) return '';
  if (!SSH_PUBKEY_RE.test(singleLine)) return '';
  return singleLine;
}

export function isValidSshPublicKey(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return true; // optional field
  return sanitizeSshPublicKey(trimmed).length > 0;
}

export function normalizePi5SshRemoteConfig(raw?: Partial<Pi5SshRemoteConfig> | null): Pi5SshRemoteConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const sshUser = sanitizeSshUsername(src.sshUser ?? DEFAULT_PI5_SSH_REMOTE_CONFIG.sshUser);
  const sshPort = clampPort(src.sshPort, DEFAULT_PI5_SSH_REMOTE_CONFIG.sshPort);
  const sshPublicKey = sanitizeSshPublicKey(src.sshPublicKey ?? '');
  // Never lock the user out: if no SSH public key is supplied, keep password auth enabled
  const allowPasswordAuth =
    sshPublicKey.length > 0
      ? typeof src.allowPasswordAuth === 'boolean'
        ? src.allowPasswordAuth
        : true
      : true;
  return {
    sshUser,
    sshPort,
    sshPublicKey,
    allowPasswordAuth,
    enablePort80Redirect:
      typeof src.enablePort80Redirect === 'boolean'
        ? src.enablePort80Redirect
        : DEFAULT_PI5_SSH_REMOTE_CONFIG.enablePort80Redirect,
    enableFirewall:
      typeof src.enableFirewall === 'boolean'
        ? src.enableFirewall
        : DEFAULT_PI5_SSH_REMOTE_CONFIG.enableFirewall,
    enableSshMotd:
      typeof src.enableSshMotd === 'boolean'
        ? src.enableSshMotd
        : DEFAULT_PI5_SSH_REMOTE_CONFIG.enableSshMotd,
  };
}

/**
 * Hardened OpenSSH drop-in configuration (/etc/ssh/sshd_config.d/50-platypi-os.conf).
 * Disables root login, enables pubkey auth + TCP port forwarding (for `ssh -L 3000:...` tunnels).
 */
export function generatePi5SshdHardeningConf(sshCfg: Pi5SshRemoteConfig): string {
  const cfg = normalizePi5SshRemoteConfig(sshCfg);
  return `# PlatyPi OS — Hardened OpenSSH Server Configuration (Raspberry Pi 5)
# Installed at /etc/ssh/sshd_config.d/50-platypi-os.conf
Port ${cfg.sshPort}
Protocol 2
PermitRootLogin no
PubkeyAuthentication yes
AuthorizedKeysFile .ssh/authorized_keys
PasswordAuthentication ${cfg.allowPasswordAuth ? 'yes' : 'no'}
KbdInteractiveAuthentication no
PermitEmptyPasswords no
AllowUsers ${cfg.sshUser}
X11Forwarding no
AllowTcpForwarding yes
GatewayPorts no
ClientAliveInterval 30
ClientAliveCountMax 3
MaxAuthTries 4
`;
}

/**
 * Avahi mDNS advertisement for OpenSSH (`_ssh._tcp` & `_sftp-ssh._tcp`) so macOS,
 * Linux, Windows Bonjour, and Android apps auto-discover the Pi 5 SSH endpoint.
 */
export function generatePi5AvahiSshServiceXml(hostname: string, sshPort = 22): string {
  const host = sanitizePi5Hostname(hostname);
  const port = clampPort(sshPort, 22);
  return `<?xml version="1.0" standalone='no'?>
<!DOCTYPE service-group SYSTEM "avahi-service.dtd">
<service-group>
  <name replace-wildcards="yes">PlatyPi OS SSH on %h (${host})</name>
  <service>
    <type>_ssh._tcp</type>
    <port>${port}</port>
    <txt-record>os=platypi</txt-record>
    <txt-record>board=pi5</txt-record>
  </service>
  <service>
    <type>_sftp-ssh._tcp</type>
    <port>${port}</port>
  </service>
</service-group>
`;
}

/**
 * Avahi mDNS advertisement for the PlatyPi Web & Android Discovery API (`_http._tcp` + `_platypi._tcp`).
 */
export function generatePi5AvahiWebServiceXml(
  hostname: string,
  appPort = PI5_APP_PORT,
  sshPort = 22
): string {
  const host = sanitizePi5Hostname(hostname);
  const safeAppPort = clampPort(appPort, PI5_APP_PORT);
  const safeSshPort = clampPort(sshPort, 22);
  return `<?xml version="1.0" standalone='no'?>
<!DOCTYPE service-group SYSTEM "avahi-service.dtd">
<service-group>
  <name replace-wildcards="yes">PlatyPi OS Cockpit on %h (${host})</name>
  <service>
    <type>_http._tcp</type>
    <port>${safeAppPort}</port>
    <txt-record>path=/</txt-record>
    <txt-record>health=/api/pi5-os/health</txt-record>
    <txt-record>os=platypi</txt-record>
    <txt-record>board=pi5</txt-record>
    <txt-record>ssh_port=${safeSshPort}</txt-record>
  </service>
  <service>
    <type>_platypi._tcp</type>
    <port>${safeAppPort}</port>
    <txt-record>version=1.1</txt-record>
    <txt-record>ssh_port=${safeSshPort}</txt-record>
    <txt-record>health=/api/pi5-os/health</txt-record>
  </service>
</service-group>
`;
}

/**
 * Generates /etc/fstab for the standalone Debian 12 Bookworm ARM64 Raspberry Pi 5 rootfs.
 */
export function generatePi5Fstab(bootPartUuid: string, rootPartUuid: string): string {
  const cleanBoot = bootPartUuid.replace(/[^a-fA-F0-9-]/g, '') || '504c3530-01';
  const cleanRoot = rootPartUuid.replace(/[^a-fA-F0-9-]/g, '') || '504c3530-02';
  return `# PlatyPi OS Standalone (Raspberry Pi 5) — /etc/fstab
proc            /proc           proc    defaults          0       0
PARTUUID=${cleanBoot}  /boot/firmware  vfat    defaults,flush    0       2
PARTUUID=${cleanRoot}  /               ext4    defaults,noatime  0       1
`;
}

/**
 * First-boot rootfs auto-expander script & systemd unit so a compact 3.5 GB image
 * automatically expands to 100% of any 32/64/128/256 GB microSD, USB SSD, or NVMe drive.
 */
export function generatePi5ResizeRootfsSh(): string {
  return `#!/usr/bin/env bash
set -euo pipefail

# PlatyPi OS — One-Shot First-Boot Root Partition Auto-Expander (microSD / USB 3 SSD / NVMe)
RAW_ROOT_SRC="$(findmnt -n -o SOURCE / || true)"
if [ -z "$RAW_ROOT_SRC" ]; then
  exit 0
fi
ROOT_SRC="$(readlink -f "$RAW_ROOT_SRC" 2>/dev/null || echo "$RAW_ROOT_SRC")"

# Resolve parent block device (handles /dev/mmcblk0p2, /dev/nvme0n1p2, /dev/sda2)
PARENT_DISK="$(lsblk -no pkname "$ROOT_SRC" 2>/dev/null | tr -d '[:space:]' | head -n1 || true)"
PART_NUM="$(cat "/sys/class/block/$(basename "$ROOT_SRC")/partition" 2>/dev/null || echo "2")"

if [ -n "$PARENT_DISK" ] && [ -b "/dev/$PARENT_DISK" ]; then
  DISK_DEV="/dev/$PARENT_DISK"
  echo "[PlatyPi Resize] Expanding $DISK_DEV partition $PART_NUM ($ROOT_SRC) to 100%..."
  # Relocate backup GPT header to end of SSD/NVMe before resizing partition table
  if command -v sgdisk >/dev/null 2>&1 && parted -s "$DISK_DEV" print 2>/dev/null | grep -qi "Partition Table: gpt"; then
    sgdisk -e "$DISK_DEV" >/dev/null 2>&1 || true
  fi
  parted -s "$DISK_DEV" ---pretend-input-tty resizepart "$PART_NUM" 100% 2>/dev/null || parted -s "$DISK_DEV" resizepart "$PART_NUM" 100% 2>/dev/null || true
  partprobe "$DISK_DEV" 2>/dev/null || true
  udevadm settle 2>/dev/null || true
  if command -v resize2fs >/dev/null 2>&1; then
    resize2fs "$ROOT_SRC" >/dev/null 2>&1 || true
  fi
fi

mkdir -p /var/lib
systemctl disable platypi-resize-rootfs.service 2>/dev/null || true
touch /var/lib/platypi-rootfs-resized
`;
}

export function generatePi5ResizeRootfsService(): string {
  return `[Unit]
Description=PlatyPi OS First-Boot Root Filesystem Auto-Expander
DefaultDependencies=no
After=local-fs.target systemd-udevd.service
ConditionPathExists=!/var/lib/platypi-rootfs-resized

[Service]
Type=oneshot
ExecStart=/usr/local/bin/platypi-resize-rootfs.sh
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
`;
}

/**
 * Firewall (UFW) + transparent TCP Port 80 -> 3000 redirect script so phones and laptops
 * can connect via http://platypi.local, http://10.42.0.1, or http://10.55.0.1 without `:3000`.
 */
export function generatePi5FirewallAndPort80Sh(
  sshCfg: Pi5SshRemoteConfig,
  appPort = PI5_APP_PORT
): string {
  const cfg = normalizePi5SshRemoteConfig(sshCfg);
  const safeAppPort = clampPort(appPort, PI5_APP_PORT);

  return `#!/usr/bin/env bash
set -euo pipefail

# PlatyPi OS — Host Firewall (UFW) & Port 80 -> ${safeAppPort} Appliance Redirect
SSH_PORT="${cfg.sshPort}"
APP_PORT="${safeAppPort}"
ENABLE_FW="${cfg.enableFirewall ? '1' : '0'}"
ENABLE_PORT80="${cfg.enablePort80Redirect ? '1' : '0'}"

if [ "$ENABLE_FW" = "1" ] && command -v ufw >/dev/null 2>&1; then
  ufw --force default deny incoming || true
  ufw --force default allow outgoing || true
  ufw allow "\${SSH_PORT}/tcp" comment "PlatyPi OpenSSH" || true
  ufw allow "\${APP_PORT}/tcp" comment "PlatyPi OS Cockpit & API" || true
  ufw allow 80/tcp comment "PlatyPi OS Port 80 Redirect" || true
  ufw allow 5353/udp comment "Avahi mDNS Discovery" || true
  ufw allow 67/udp comment "Hotspot & USB-C DHCP" || true
  ufw allow 53 comment "Hotspot & USB-C Local DNS" || true
  ufw --force enable || true
  echo "[PlatyPi Firewall] UFW active (SSH:\${SSH_PORT}, Cockpit:\${APP_PORT}, HTTP:80, mDNS:5353)."
fi

if [ "$ENABLE_PORT80" = "1" ] && command -v iptables >/dev/null 2>&1; then
  if ! iptables -t nat -C PREROUTING -p tcp --dport 80 -j REDIRECT --to-port "$APP_PORT" 2>/dev/null; then
    iptables -t nat -A PREROUTING -p tcp --dport 80 -j REDIRECT --to-port "$APP_PORT" || true
  fi
  if ! iptables -t nat -C OUTPUT -o lo -p tcp --dport 80 -j REDIRECT --to-port "$APP_PORT" 2>/dev/null; then
    iptables -t nat -A OUTPUT -o lo -p tcp --dport 80 -j REDIRECT --to-port "$APP_PORT" || true
  fi
  echo "[PlatyPi Net] Transparent HTTP redirect active: :80 -> :\${APP_PORT}"
fi
`;
}

/**
 * Hardened systemd unit for PlatyPi OS on Raspberry Pi 5.
 * Binds 0.0.0.0:3000 for LAN/Hotspot/USB-C access and launches either the standalone
 * ARM64 binary (/opt/platypi/platypi-pi5) or portable-server.mjs cleanly.
 */
export function generatePi5HardenedSystemdService(
  sshCfg: Pi5SshRemoteConfig,
  appPort = PI5_APP_PORT
): string {
  const cfg = normalizePi5SshRemoteConfig(sshCfg);
  const safeAppPort = clampPort(appPort, PI5_APP_PORT);
  return `[Unit]
Description=PlatyPi OS Standalone Defensive Companion & Sensor Fusion Runtime (Pi 5)
After=network-online.target bluetooth.target platypi-pi5-network.service
Wants=network-online.target bluetooth.target avahi-daemon.service ssh.service

[Service]
Type=simple
WorkingDirectory=/opt/platypi
Environment=HOST=0.0.0.0
Environment=PORT=${safeAppPort}
Environment=NO_OPEN=1
Environment=NODE_ENV=production
Environment=PLATYPI_STANDALONE_OS=1
Environment=PLATYPI_SSH_USER=${cfg.sshUser}
Environment=PLATYPI_SSH_PORT=${cfg.sshPort}
ExecStart=/usr/local/bin/platypi-launch.sh
Restart=always
RestartSec=3
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
`;
}

export function generatePi5LaunchWrapperSh(appPort = PI5_APP_PORT): string {
  const safeAppPort = clampPort(appPort, PI5_APP_PORT);
  return `#!/usr/bin/env bash
set -euo pipefail
export HOST="\${HOST:-0.0.0.0}"
export PORT="\${PORT:-${safeAppPort}}"
export NO_OPEN=1
export NODE_ENV=production

NODE_BIN="$(command -v node || true)"
if [ -z "$NODE_BIN" ]; then
  for cand in /usr/bin/node /usr/local/bin/node; do
    if [ -x "$cand" ]; then
      NODE_BIN="$cand"
      break
    fi
  done
fi

if [ -x /opt/platypi/platypi-pi5 ]; then
  exec /opt/platypi/platypi-pi5 --host "$HOST" --port "$PORT"
elif [ -f /opt/platypi/portable-server.mjs ] && [ -n "$NODE_BIN" ]; then
  exec "$NODE_BIN" /opt/platypi/portable-server.mjs
else
  echo "[PlatyPi Launch] ERROR: Neither /opt/platypi/platypi-pi5 nor Node.js + /opt/platypi/portable-server.mjs found." >&2
  exit 1
fi
`;
}

/**
 * Interactive SSH operator CLI (`/usr/local/bin/platypi-ctl`) for managing the Pi 5
 * from Android Termux, macOS Terminal, Windows PowerShell, or Linux SSH sessions.
 */
export function generatePi5CtlScript(
  config: Pi5OsBuildConfig,
  sshCfg: Pi5SshRemoteConfig
): string {
  const host = sanitizePi5Hostname(config.hostname);
  const cfg = normalizePi5SshRemoteConfig(sshCfg);
  const apIp = config.hotspotIp || PI5_DEFAULT_HOTSPOT_IP;
  const usbIp = config.usbGadgetIp || PI5_DEFAULT_USB_GADGET_IP;

  return `#!/usr/bin/env bash
set -euo pipefail

# PlatyPi OS — Raspberry Pi 5 SSH Control CLI (/usr/local/bin/platypi-ctl)
CMD="\${1:-status}"

show_ips() {
  echo "Hostname    : ${host}.local"
  echo "Wi-Fi AP    : http://${apIp}:${PI5_APP_PORT}  (also http://${apIp})"
  echo "USB-C Link  : http://${usbIp}:${PI5_APP_PORT}  (also http://${usbIp})"
  echo "Active IPs  : $(hostname -I 2>/dev/null || echo 'unavailable')"
  echo "SSH Access  : ssh ${cfg.sshPort === 22 ? '' : `-p ${cfg.sshPort} `}${cfg.sshUser}@${host}.local"
  echo "SSH Tunnel  : ssh -N -L ${PI5_APP_PORT}:127.0.0.1:${PI5_APP_PORT} ${cfg.sshPort === 22 ? '' : `-p ${cfg.sshPort} `}${cfg.sshUser}@${apIp}"
}

case "$CMD" in
  status)
    echo "=== PlatyPi OS (Raspberry Pi 5) Status ==="
    show_ips
    echo "CPU Temp    : $(awk '{printf \"%.1f°C\", $1/1000}' /sys/class/thermal/thermal_zone0/temp 2>/dev/null || echo 'n/a')"
    echo "PlatyPi Svc : $(systemctl is-active platypi.service 2>/dev/null || echo 'unknown')"
    echo "SSH Daemon  : $(systemctl is-active ssh.service 2>/dev/null || systemctl is-active sshd.service 2>/dev/null || echo 'unknown')"
    echo "Avahi mDNS  : $(systemctl is-active avahi-daemon.service 2>/dev/null || echo 'unknown')"
    echo "Network AP  : $(systemctl is-active platypi-pi5-network.service 2>/dev/null || echo 'unknown')"
    ;;
  ips)
    show_ips
    ;;
  restart)
    sudo systemctl restart platypi-pi5-network.service platypi.service
    echo "[PlatyPi] Restarted network & cockpit services."
    ;;
  logs)
    journalctl -u platypi.service -u platypi-pi5-network.service -n 80 --no-pager
    ;;
  hotspot-up)
    sudo /usr/local/bin/platypi-pi5-network.sh
    ;;
  wifi-join)
    SSID="\${2:-}"
    PASS="\${3:-}"
    if [ -z "$SSID" ]; then
      echo "Usage: platypi-ctl wifi-join <SSID> [PASSWORD]"
      exit 1
    fi
    if [ -n "$PASS" ]; then
      sudo nmcli device wifi connect "$SSID" password "$PASS"
    else
      sudo nmcli device wifi connect "$SSID"
    fi
    ;;
  ssh-key-add)
    KEY="\${2:-}"
    if [ -z "$KEY" ]; then
      echo "Usage: platypi-ctl ssh-key-add 'ssh-ed25519 AAAA...'"
      exit 1
    fi
    mkdir -p "$HOME/.ssh" && chmod 700 "$HOME/.ssh"
    printf '%s\\n' "$KEY" >> "$HOME/.ssh/authorized_keys"
    chmod 600 "$HOME/.ssh/authorized_keys"
    echo "[PlatyPi] Added SSH public key to $HOME/.ssh/authorized_keys"
    ;;
  doctor)
    echo "=== PlatyPi OS Diagnostics ==="
    curl -sf "http://127.0.0.1:${PI5_APP_PORT}/api/pi5-os/health" && echo "" || echo "[!] Local PlatyPi API not responding on :${PI5_APP_PORT}"
    ss -tlnp 2>/dev/null | grep -E ":(22|${cfg.sshPort}|80|${PI5_APP_PORT})\\b" || true
    ;;
  verify)
    if [ -x /usr/local/bin/platypi-os-verify.sh ]; then
      /usr/local/bin/platypi-os-verify.sh
    else
      echo "[PlatyPi] platypi-os-verify.sh not installed."
    fi
    ;;
  install-all-tools)
    sudo /usr/local/bin/platypi-install-all-tools.sh
    ;;
  install-drivers)
    sudo /usr/local/bin/platypi-install-drivers.sh
    ;;
  install-ai)
    sudo /usr/local/bin/platypi-install-ai-agents.sh
    ;;
  kiosk-restart)
    sudo systemctl restart platypi-kiosk.service
    echo "[PlatyPi] Restarted standalone full-screen Wayland kiosk."
    ;;
  *)
    echo "Usage: platypi-ctl {status|ips|restart|logs|hotspot-up|wifi-join|ssh-key-add|doctor|verify|install-all-tools|install-drivers|install-ai|kiosk-restart}"
    exit 1
    ;;
esac
`;
}

/**
 * SSH Login MOTD script (`/etc/profile.d/99-platypi-motd.sh`) printed automatically
 * whenever a user SSHes in from a laptop or Android Termux.
 */
export function generatePi5SshMotdScript(config: Pi5OsBuildConfig): string {
  const host = sanitizePi5Hostname(config.hostname);
  const apIp = config.hotspotIp || PI5_DEFAULT_HOTSPOT_IP;
  const usbIp = config.usbGadgetIp || PI5_DEFAULT_USB_GADGET_IP;
  return `#!/usr/bin/env bash
# PlatyPi OS SSH Welcome Banner (/etc/profile.d/99-platypi-motd.sh)
case "$-" in *i*) ;; *) return ;; esac
PLATYPI_TEMP="$(awk '{printf "%.1f°C", $1/1000}' /sys/class/thermal/thermal_zone0/temp 2>/dev/null || echo "n/a")"
PLATYPI_SVC="$(systemctl is-active platypi.service 2>/dev/null || echo "starting")"
echo ""
echo "  PlatyPi OS Standalone — Raspberry Pi 5 (${host}.local)"
echo "  Cockpit : http://${host}.local  |  Hotspot: http://${apIp}  |  USB-C: http://${usbIp}"
echo "  Status  : platypi.service=\${PLATYPI_SVC}  |  CPU Temp=\${PLATYPI_TEMP}"
echo "  CLI     : run 'platypi-ctl status' | 'platypi-ctl logs' | 'platypi-ctl doctor'"
echo ""
`;
}

/**
 * HDMI / Pi Touch Display 2 Chromium Kiosk autostart launcher (`/usr/local/bin/platypi-kiosk.sh`
 * & `/etc/xdg/autostart/platypi-kiosk.desktop`).
 */
export function generatePi5KioskSh(displayMode: Pi5DisplayMode, appPort = PI5_APP_PORT): string {
  const safeAppPort = clampPort(appPort, PI5_APP_PORT);
  const touchQuery =
    displayMode === 'touch2-5'
      ? '?touch=pi2-5'
      : displayMode === 'touch2-7'
        ? '?touch=pi2-7'
        : displayMode === 'touch2-auto'
          ? '?touch=auto'
          : '';
  return `#!/usr/bin/env bash
set -euo pipefail

# Wait for local PlatyPi OS server to become ready
for _ in $(seq 1 40); do
  if curl -sf "http://127.0.0.1:${safeAppPort}/api/pi5-os/health" >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

[ -x /usr/local/bin/platypi-touch2-setup.sh ] && /usr/local/bin/platypi-touch2-setup.sh || true
TARGET_URL="http://127.0.0.1:${safeAppPort}/${touchQuery}"
SCALE_FLAG=""
if [ -f /tmp/platypi-touch2.env ]; then
  # shellcheck disable=SC1091
  source /tmp/platypi-touch2.env || true
  [ -n "\${PLATYPI_TOUCH_URL:-}" ] && TARGET_URL="$PLATYPI_TOUCH_URL"
  [ -n "\${PLATYPI_CHROMIUM_SCALE_FLAG:-}" ] && SCALE_FLAG="$PLATYPI_CHROMIUM_SCALE_FLAG"
fi

BROWSER="$(command -v chromium || command -v chromium-browser || true)"
if [ -n "$BROWSER" ]; then
  exec "$BROWSER" \\
    --ozone-platform-hint=auto \\
    --start-fullscreen \\
    --kiosk \\
    --no-first-run \\
    --noerrdialogs \\
    --disable-infobars \\
    --disable-session-crashed-bubble \\
    --disable-features=TranslateUI \\
    --check-for-update-interval=31536000 \\
    $SCALE_FLAG "$TARGET_URL"
fi
`;
}

export function generatePi5KioskDesktopEntry(): string {
  return `[Desktop Entry]
Type=Application
Name=PlatyPi OS Cockpit Kiosk
Comment=Auto-launch PlatyPi OS standalone interface on Pi Touch Display 2 / HDMI
Exec=/usr/local/bin/platypi-kiosk.sh
Terminal=false
X-GNOME-Autostart-enabled=true
`;
}

/**
 * Generates a ready-to-use OpenSSH client config (`~/.ssh/config` drop-in) for
 * macOS, Linux, Windows 10/11 OpenSSH, and Android Termux so users can type:
 *   `ssh platypi`  /  `ssh platypi-wifi`  /  `ssh platypi-usbc`  /  `ssh -N platypi-tunnel`
 */
export function generateClientSshConfig(
  config: Pi5OsBuildConfig,
  sshCfg: Pi5SshRemoteConfig
): string {
  const host = sanitizePi5Hostname(config.hostname);
  const cfg = normalizePi5SshRemoteConfig(sshCfg);
  const apIp = config.hotspotIp || PI5_DEFAULT_HOTSPOT_IP;
  const usbIp = config.usbGadgetIp || PI5_DEFAULT_USB_GADGET_IP;

  return `# =============================================================================
# PlatyPi OS (Raspberry Pi 5) — Multi-Device OpenSSH Client Config
# Append to ~/.ssh/config on macOS, Linux, Windows (%USERPROFILE%\\.ssh\\config),
# or Android Termux (~/.ssh/config).
#
# Quick commands:
#   ssh platypi          -> Connect via mDNS (${host}.local)
#   ssh platypi-wifi     -> Connect over Pi 5 Wi-Fi Hotspot (${apIp})
#   ssh platypi-usbc     -> Connect over Pi 5 USB-C Ethernet Gadget (${usbIp})
#   ssh -N platypi-tunnel -> Encrypted SSH tunnel (open http://localhost:${PI5_APP_PORT})
# =============================================================================

Host platypi
  HostName ${host}.local
  User ${cfg.sshUser}
  Port ${cfg.sshPort}
  ServerAliveInterval 30
  ServerAliveCountMax 3

Host platypi-wifi
  HostName ${apIp}
  User ${cfg.sshUser}
  Port ${cfg.sshPort}
  ServerAliveInterval 30
  ServerAliveCountMax 3

Host platypi-usbc
  HostName ${usbIp}
  User ${cfg.sshUser}
  Port ${cfg.sshPort}
  ServerAliveInterval 30
  ServerAliveCountMax 3

Host platypi-tunnel
  HostName ${apIp}
  User ${cfg.sshUser}
  Port ${cfg.sshPort}
  LocalForward ${PI5_APP_PORT} 127.0.0.1:${PI5_APP_PORT}
  ServerAliveInterval 30
  ServerAliveCountMax 3
`;
}

export type ClientPlatformId = 'android' | 'windows' | 'macos' | 'linux';

export interface MultiDeviceConnectProfile {
  id: ClientPlatformId;
  label: string;
  headline: string;
  browserUrls: string[];
  directSshCommand: string;
  usbcSshCommand: string;
  sshTunnelCommand: string;
  steps: string[];
}

export function generateMultiDeviceConnectProfiles(
  config: Pi5OsBuildConfig,
  sshCfg: Pi5SshRemoteConfig
): MultiDeviceConnectProfile[] {
  const host = sanitizePi5Hostname(config.hostname);
  const cfg = normalizePi5SshRemoteConfig(sshCfg);
  const apIp = config.hotspotIp || PI5_DEFAULT_HOTSPOT_IP;
  const usbIp = config.usbGadgetIp || PI5_DEFAULT_USB_GADGET_IP;
  const portFlag = cfg.sshPort === 22 ? '' : `-p ${cfg.sshPort} `;

  const sshWifi = `ssh ${portFlag}${cfg.sshUser}@${apIp}`;
  const sshMdns = `ssh ${portFlag}${cfg.sshUser}@${host}.local`;
  const sshUsbc = `ssh ${portFlag}${cfg.sshUser}@${usbIp}`;
  const sshTunnelWifi = `ssh -N -L ${PI5_APP_PORT}:127.0.0.1:${PI5_APP_PORT} ${portFlag}${cfg.sshUser}@${apIp}`;
  const sshTunnelMdns = `ssh -N -L ${PI5_APP_PORT}:127.0.0.1:${PI5_APP_PORT} ${portFlag}${cfg.sshUser}@${host}.local`;

  return [
    {
      id: 'android',
      label: 'Android App',
      headline: 'Single Unified PlatyPi.apk (Standalone Phone Wi-Fi + Auto Pi 5 SSH Pop-Up)',
      browserUrls: [`http://${apIp}`, `http://${apIp}:${PI5_APP_PORT}`, `http://${usbIp}`],
      directSshCommand: sshWifi,
      usbcSshCommand: sshUsbc,
      sshTunnelCommand: sshTunnelWifi,
      steps: [
        'Install the single unified PlatyPi.apk — works 100% standalone using your phone Wi-Fi whenever needed.',
        `When your Pi 5 powers on, join Wi-Fi "${config.hotspotSsid}" (or plug in a USB-C data cable).`,
        'PlatyPi detects the Pi 5 SSH link automatically and opens the "Link to PlatyPi OS" pop-up.',
        `Optional raw SSH shell on Android (Termux / JuiceSSH): run "${sshWifi}" then "platypi-ctl status".`,
      ],
    },
    {
      id: 'windows',
      label: 'Windows Laptop',
      headline: 'Built-in Windows 10/11 OpenSSH + Browser over Wi-Fi Hotspot or USB-C Cable',
      browserUrls: [`http://${host}.local`, `http://${apIp}`, `http://${usbIp}`],
      directSshCommand: sshMdns,
      usbcSshCommand: sshUsbc,
      sshTunnelCommand: sshTunnelMdns,
      steps: [
        `Join Wi-Fi "${config.hotspotSsid}" OR connect one USB-C data cable to the Pi 5 USB-C port.`,
        `Open Edge/Chrome to http://${host}.local (or http://${apIp} / http://${usbIp}) — Port 80 redirects automatically.`,
        `Open PowerShell and run "${sshMdns}" (or "${sshWifi}") for full shell + "platypi-ctl status".`,
        `For encrypted SSH tunneling on locked-down networks, run "${sshTunnelMdns}" and open http://localhost:${PI5_APP_PORT}.`,
      ],
    },
    {
      id: 'macos',
      label: 'macOS Laptop',
      headline: 'Zero-Config Bonjour (.local) Discovery + Native Terminal SSH & USB-C Ethernet',
      browserUrls: [`http://${host}.local`, `http://${apIp}`, `http://${usbIp}`],
      directSshCommand: sshMdns,
      usbcSshCommand: sshUsbc,
      sshTunnelCommand: sshTunnelMdns,
      steps: [
        `Join Wi-Fi "${config.hotspotSsid}" OR plug a USB-C cable directly into the Pi 5 (macOS recognizes usb0 automatically).`,
        `Open Safari/Chrome to http://${host}.local — Avahi advertises PlatyPi OS via Bonjour automatically.`,
        `Open Terminal and run "${sshMdns}" (or append the downloaded ~/.ssh/config to use "ssh platypi").`,
        `Run "${sshTunnelMdns}" whenever you want all cockpit traffic encrypted through SSH.`,
      ],
    },
    {
      id: 'linux',
      label: 'Linux Laptop',
      headline: 'Native Avahi mDNS, OpenSSH & USB-C Gadget Networking Out of the Box',
      browserUrls: [`http://${host}.local`, `http://${apIp}`, `http://${usbIp}`],
      directSshCommand: sshMdns,
      usbcSshCommand: sshUsbc,
      sshTunnelCommand: sshTunnelMdns,
      steps: [
        `Join Wi-Fi "${config.hotspotSsid}" OR plug in USB-C (NetworkManager auto-acquires DHCP on usb0).`,
        `Discover services anytime with "avahi-browse -rt _platypi._tcp" or open http://${host}.local.`,
        `Run "${sshMdns}" (or append ~/.ssh/config and run "ssh platypi" / "ssh -N platypi-tunnel").`,
        'Manage the Pi 5 headlessly over SSH with "platypi-ctl status | logs | wifi-join | doctor".',
      ],
    },
  ];
}

export interface StandaloneReadinessItem {
  id: string;
  label: string;
  detail: string;
  ready: boolean;
}

export function buildStandalonePi5ReadinessChecklist(
  config: Pi5OsBuildConfig,
  sshCfg: Pi5SshRemoteConfig
): StandaloneReadinessItem[] {
  const cfg = normalizePi5SshRemoteConfig(sshCfg);
  const host = sanitizePi5Hostname(config.hostname);
  return [
    {
      id: 'boot-kernel',
      label: 'Zero-Pi-OS ARM64 Kernel & MBR/FAT32 Bootfs',
      detail: 'Direct-flash .img.gz + Debian 12 linux-image-rpi-2712 baker (no Pi OS needed).',
      ready: true,
    },
    {
      id: 'fstab-resize',
      label: '/etc/fstab + Auto-Expand Rootfs on First Boot',
      detail: 'Mounts PARTUUID boot/root cleanly and expands ext4 to 100% of SD / SSD / NVMe.',
      ready: true,
    },
    {
      id: 'openssh-hardened',
      label: `Hardened OpenSSH Server (:${cfg.sshPort} · ${cfg.sshUser})`,
      detail: cfg.sshPublicKey
        ? `Root login disabled, SSH public key pre-authorized, TCP tunneling enabled.`
        : `Root login disabled, TCP tunneling enabled, user "${cfg.sshUser}" configured.`,
      ready: true,
    },
    {
      id: 'avahi-mdns',
      label: `Avahi mDNS Auto-Discovery (${host}.local)`,
      detail: 'Publishes _ssh._tcp, _http._tcp & _platypi._tcp for Android, macOS, Windows & Linux.',
      ready: true,
    },
    {
      id: 'dual-access',
      label: 'Wi-Fi Hotspot + USB-C Ethernet Gadget',
      detail: `${config.enableHotspot ? `${config.hotspotSsid} (${config.hotspotIp})` : 'Hotspot off'} · ${config.enableUsbGadget ? `usb0 (${config.usbGadgetIp})` : 'USB-C off'}`,
      ready: config.enableHotspot || config.enableUsbGadget,
    },
    {
      id: 'firewall-port80',
      label: 'UFW Firewall + Port 80 Appliance Redirect',
      detail: `${cfg.enableFirewall ? 'UFW active (22/80/3000/5353)' : 'UFW bypassed'} · ${cfg.enablePort80Redirect ? `http://${host}.local -> :${PI5_APP_PORT}` : `Direct :${PI5_APP_PORT}`}`,
      ready: true,
    },
    {
      id: 'systemd-runtime',
      label: 'Boot-Time Cockpit Daemon (0.0.0.0:3000)',
      detail: 'platypi.service launches platypi-pi5 or Node runtime automatically on boot.',
      ready: true,
    },
    {
      id: 'cli-motd-kiosk',
      label: 'Full-Screen Standalone Wayland Kiosk & CLI',
      detail: 'Boots straight into cage/labwc full-screen PlatyPi OS on HDMI / Touch Display 2 + platypi-ctl.',
      ready: true,
    },
    {
      id: 'two-stage-bootsplash',
      label: 'Two-Stage Startup Emblem + Animated Bootsplash',
      detail: 'Displays PlatyPi hexagonal emblem on power-on, then cross-fades into animated cyber companion splash.',
      ready: true,
    },
    {
      id: 'full-arsenal-capture',
      label: 'All Kali / Parrot / Pi 5 Tools + Nmap / Wireshark / tshark / libpcap',
      detail: 'Full zero-truncation tool catalog with non-root dumpcap capture (Linux ARM64 Npcap parity).',
      ready: true,
    },
    {
      id: 'hardware-drivers-udev',
      label: 'All Listed Hardware Drivers, Blacklists & udev Rules',
      detail: 'Pre-loads RTL-SDR, HackRF, Ubertooth, Heltec T114, ESP32, UART, Proxmark3/NFC & GNSS rules.',
      ready: true,
    },
    {
      id: 'local-ai-agents',
      label: 'Local AI Agents & Hybrid Router Stack',
      detail: 'Installs Python AI venv, llama.cpp ARM64 NEON, Ollama, GGUF vault script & platypi-ai-router.service.',
      ready: true,
    },
  ];
}
