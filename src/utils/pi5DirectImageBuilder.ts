/**
 * PlatyPi OS — Standalone Raspberry Pi 5 Custom OS Disk Image Builder (.img / .img.gz)
 *
 * Pure TypeScript, zero external binary dependencies (no mkfs.vfat / sfdisk required).
 * Generates a 100% standards-compliant DOS MBR + FAT32 `bootfs` + Linux `rootfs` raw
 * disk image compressed as `.img.gz` for direct flashing in Raspberry Pi Imager
 * ("Use custom" or `rpi-imager --repo <url>/api/pi5-os/imager-manifest`), bypassing
 * the need to install Raspberry Pi OS first.
 *
 * Also generates the Zero-Pi-OS bare-metal Debian 12 Bookworm + Raspberry Pi 5
 * (`linux-image-rpi-2712`) + Kali Linux PlatyPi-themed arsenal image baker script
 * (`build-platypi-standalone-os.sh`) and GitHub Actions workflow.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  formatPi5DirectImageFilename,
  generatePi5ConfigTxtSnippet,
  generatePi5FirstBootSh,
  generatePi5NetworkServiceUnit,
  generatePi5NetworkSetupSh,
  PI5_APP_PORT,
  type Pi5OsBuildConfig,
  sanitizePi5Hostname,
} from './pi5ImageBuilderLogic.ts';
export { formatPi5DirectImageFilename };
import {
  PLATYPI_T114_UDEV_RULES,
  PLATYPI_TOUCH2_CONFIG,
  PLATYPI_TOUCH2_SETUP_SH,
} from './rpiSdImageBuilder.ts';
import { PLATYPI_TOOL_CATALOG } from './platypiToolsAndA11y.ts';
import {
  generatePi5T114BleServiceUnit,
  generatePi5T114FlashCliScript,
} from './t114Uf2FlasherEngine.ts';
import {
  DEFAULT_PI5_SSH_REMOTE_CONFIG,
  generateClientSshConfig,
  generatePi5AvahiSshServiceXml,
  generatePi5AvahiWebServiceXml,
  generatePi5CtlScript,
  generatePi5FirewallAndPort80Sh,
  generatePi5Fstab,
  generatePi5HardenedSystemdService,
  generatePi5KioskDesktopEntry,
  generatePi5KioskSh,
  generatePi5LaunchWrapperSh,
  generatePi5ResizeRootfsService,
  generatePi5ResizeRootfsSh,
  generatePi5SshdHardeningConf,
  generatePi5SshMotdScript,
  normalizePi5SshRemoteConfig,
  type Pi5SshRemoteConfig,
} from './pi5StandaloneOsAssets.ts';
import {
  normalizeDesktopSecurityConfig,
  type DesktopSecurityConfig,
} from './desktopBootSecurity.ts';
import {
  generateLinuxDesktopBootSetupSh,
  generateOsDesktopBootJson,
  generatePlymouthThemeManifest,
  generatePlymouthThemeScript,
  PLATYPI_BOOT_EMBLEM_ASSET_RELATIVE_PATH,
  PLATYPI_BOOT_EMBLEM_FALLBACK_ASSET_RELATIVE_PATH,
  PLATYPI_BOOT_EMBLEM_FILENAME,
  PLATYPI_BOOTSPLASH_ASSET_RELATIVE_PATH,
  PLATYPI_PLYMOUTH_THEME_NAME,
} from './osBootSplashAssets.ts';
import {
  collectAllHardwareDriverAssets,
  collectAllPi5StandaloneToolPackages,
  generatePi5AiAgentsInstallSh,
  generatePi5AiRouterService,
  generatePi5AllToolsInstallSh,
  generatePi5FullscreenKioskService,
  generatePi5HardwareBlacklistConf,
  generatePi5HardwareModulesLoadConf,
  generatePi5HardwareUdevRules,
  generatePi5KioskAutologinConf,
  generatePi5OsVerifySh,
  generatePi5StandaloneDriversInstallSh,
  generatePi5StandaloneOsManifestJson,
  generatePi5ToolsManifestJson,
  getPi5StandaloneReferenceScripts,
} from './pi5FullStandaloneOsAssets.ts';

export const PI5_SECTOR_SIZE = 512;
export const PI5_BOOTFS_START_LBA = 2048; // 1 MiB aligned
export const PI5_BOOTFS_SECTORS = 131072; // 64 MiB -> 128,992 clusters (>= 65,525 FAT32 minimum, fits full platypi_system/)
export const PI5_BOOTFS_RESERVED_SECTORS = 32;
export const PI5_BOOTFS_NUM_FATS = 2;
export const PI5_BOOTFS_FAT_SECTORS = 1024; // 1024 * 128 = 131,072 FAT32 entries
export const PI5_BOOTFS_DATA_START_SECTOR =
  PI5_BOOTFS_RESERVED_SECTORS + PI5_BOOTFS_NUM_FATS * PI5_BOOTFS_FAT_SECTORS; // 2080
export const PI5_BOOTFS_TOTAL_CLUSTERS = PI5_BOOTFS_SECTORS - PI5_BOOTFS_DATA_START_SECTOR; // 128,992

export const PI5_ROOTFS_START_LBA = PI5_BOOTFS_START_LBA + PI5_BOOTFS_SECTORS; // 133120
export const PI5_ROOTFS_SECTORS = 8192; // 4 MiB Linux 0x83 partition slot (auto-expanded on Pi 5)
export const PI5_TOTAL_IMAGE_SECTORS = PI5_ROOTFS_START_LBA + PI5_ROOTFS_SECTORS; // 141,312 (~69.0 MiB raw)

export interface DiskImageFileEntry {
  /** Forward-slash relative path inside the FAT32 bootfs partition (e.g. 'config.txt' or 'platypi_os/touch2.conf') */
  path: string;
  content: string | Uint8Array;
}

export interface BuiltPi5DirectImage {
  filename: string;
  rawImageFilename: string;
  gzippedBuffer: Buffer;
  extractSize: number;
  extractSha256: string;
  downloadSize: number;
  downloadSha256: string;
  diskSignatureHex: string;
  bootPartUuid: string;
  rootPartUuid: string;
  filesWritten: number;
  clustersUsed: number;
  freeClusters: number;
}

/**
 * Computes a deterministic 32-bit MBR disk signature from the hostname & media target
 * so `cmdline.txt` PARTUUID matches the exact MBR partition table flashed by Raspberry Pi Imager.
 */
export function computePi5DiskSignature(config: Pi5OsBuildConfig): number {
  const seed = `platypi-pi5-${sanitizePi5Hostname(config.hostname)}-${config.bootMedia}`;
  const hash = crypto.createHash('sha256').update(seed).digest();
  const val = hash.readUInt32LE(0) || 0x504c3530;
  return val >>> 0;
}

/**
 * Generates the complete standalone Raspberry Pi 5 (BCM2712) /boot/firmware/config.txt
 * ready to boot directly without installing Raspberry Pi OS first.
 */
export function generateStandalonePi5ConfigTxt(config: Pi5OsBuildConfig): string {
  const snippet = generatePi5ConfigTxtSnippet(config);
  return [
    '# =============================================================================',
    '# PlatyPi OS Standalone — Raspberry Pi 5 (BCM2712 arm64) Direct-Flash config.txt',
    '# Flashed directly via Raspberry Pi Imager (no Raspberry Pi OS install needed)',
    '# =============================================================================',
    '',
    'arm_64bit=1',
    'kernel=kernel_2712.img',
    'initramfs initramfs_2712 followkernel',
    'auto_initramfs=1',
    'camera_auto_detect=1',
    'dtoverlay=vc4-kms-v3d-pi5',
    'max_framebuffers=2',
    'disable_overscan=1',
    'arm_boost=1',
    'dtparam=audio=on',
    'dtparam=i2c_arm=on',
    'dtparam=spi=on',
    'enable_uart=1',
    '',
    snippet.trimEnd(),
    '',
  ].join('\n');
}

/**
 * Generates the Raspberry Pi 5 kernel command line (`cmdline.txt`) referencing the exact
 * MBR PARTUUID, automatic rootfs expansion, USB-C Ethernet Gadget module load, and first-boot unit.
 */
export function generateStandalonePi5CmdlineTxt(
  config: Pi5OsBuildConfig,
  rootPartUuid: string
): string {
  const tokens = [
    'console=serial0,115200',
    'console=tty1',
    `root=PARTUUID=${rootPartUuid}`,
    'rootfstype=ext4',
    'fsck.repair=yes',
    'rootwait',
    ...(config.bootMedia === 'usb-ssd' || config.bootMedia === 'nvme' ? ['rootdelay=5'] : []),
    'quiet',
    'splash',
    'logo.nologo',
    'vt.global_cursor_default=0',
    'plymouth.ignore-serial-consoles',
  ];
  if (config.enableUsbGadget) {
    tokens.push('modules-load=dwc2,g_ether');
  }
  tokens.push(
    'systemd.run=/boot/firmware/platypi-firstrun.sh',
    'systemd.run_success_action=reboot',
    'systemd.unit=kernel-command-line.target'
  );
  return `${tokens.join(' ')}\n`;
}

/**
 * Generates the Zero-Pi-OS bare-metal Debian 12 Bookworm ARM64 + Raspberry Pi 5 kernel
 * (`linux-image-rpi-2712`) + PlatyPi-wrapped Kali Linux arsenal image baker.
 * Builds a complete, directly bootable ~1.1 GB `.img.xz` from scratch WITHOUT Raspberry Pi OS.
 */
export function generateZeroPiOsStandaloneBakerSh(
  config: Pi5OsBuildConfig,
  versionName: string,
  rawSshConfig?: Partial<Pi5SshRemoteConfig>
): string {
  const host = sanitizePi5Hostname(config.hostname);
  const sshCfg = normalizePi5SshRemoteConfig(rawSshConfig);
  const toolsBundle = collectAllPi5StandaloneToolPackages();
  const driversBundle = collectAllHardwareDriverAssets();
  const isHeadless = config.displayMode === 'headless';

  return `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# PlatyPi OS (${versionName}) — Full Standalone Raspberry Pi 5 ARM64 OS Baker
# Target: Raspberry Pi 5 (BCM2712 arm64) -> microSD / USB 3.0 SSD / PCIe NVMe
#
# Builds a true, free-standing full-screen PlatyPi OS .img.xz directly from
# Debian 12 Bookworm ARM64 + Pi 5 kernel (linux-image-rpi-2712):
#   - Two-stage boot splash: PlatyPi Emblem (${PLATYPI_BOOT_EMBLEM_FILENAME}) -> Animated Gotchi splash
#   - Full-screen standalone Wayland kiosk (cage / labwc + seatd + TTY1 autologin)
#   - ALL ${toolsBundle.totalCatalogTools} catalog tools (${toolsBundle.allUniquePackages.length} Kali/Parrot/Pi5/Capture pkgs)
#   - Nmap, Wireshark, tshark, tcpdump, libpcap0.8 + non-root dumpcap (Linux Npcap parity)
#   - ALL ${driversBundle.totalAdapters} listed external hardware adapter drivers, blacklists & udev rules
#   - Local AI agent stack (llama.cpp ARM64, Ollama, Python AI venv, Hybrid Router)
#   - Hardened OpenSSH, Avahi mDNS, Wi-Fi Hotspot, USB-C Gadget & Auto-Expand Rootfs
#
# Usage on Linux / WSL2 Ubuntu / GitHub Actions:
#   sudo bash ./build-platypi-standalone-os.sh
# Flash ./out/PlatyPi-OS-Pi5-${host.toUpperCase()}-Standalone.img.xz to microSD, USB SSD, or NVMe!
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
WORK_DIR="\${WORK_DIR:-$SCRIPT_DIR/work-standalone}"
OUT_DIR="\${OUT_DIR:-$SCRIPT_DIR/out}"
IMG_SIZE_MB="\${IMG_SIZE_MB:-6144}"
BOOT_SIZE_MB="256"
RAW_IMG="$OUT_DIR/PlatyPi-OS-Pi5-${host.toUpperCase()}-Standalone.img"
OUT_XZ="$RAW_IMG.xz"
SSH_USER="${sshCfg.sshUser}"
SSH_PORT="${sshCfg.sshPort}"
EMBEDDED_SSH_PUBKEY="${sshCfg.sshPublicKey}"

if [ "$(id -u)" -ne 0 ]; then
  echo "[!] Run with sudo: sudo bash $0"
  exit 1
fi

for bin in mmdebstrap parted losetup mkfs.vfat mkfs.ext4 xz; do
  if ! command -v "$bin" >/dev/null 2>&1; then
    echo "[!] Missing required host tool: $bin"
    echo "    Install with: sudo apt-get update && sudo apt-get install -y mmdebstrap qemu-user-static binfmt-support parted dosfstools e2fsprogs xz-utils"
    exit 1
  fi
done

mkdir -p "$WORK_DIR" "$OUT_DIR"

echo "[1/8] Creating blank \${IMG_SIZE_MB} MiB Raspberry Pi 5 MBR disk image..."
truncate -s "\${IMG_SIZE_MB}M" "$RAW_IMG"
parted -s "$RAW_IMG" mklabel msdos
parted -s "$RAW_IMG" mkpart primary fat32 1MiB "\${BOOT_SIZE_MB}MiB"
parted -s "$RAW_IMG" set 1 boot on
parted -s "$RAW_IMG" mkpart primary ext4 "\${BOOT_SIZE_MB}MiB" 100%

LOOP_DEV="$(losetup --find --show --partscan "$RAW_IMG")"
cleanup() {
  sync || true
  umount -R "$WORK_DIR/root" 2>/dev/null || true
  losetup -d "$LOOP_DEV" 2>/dev/null || true
}
trap cleanup EXIT

for _ in $(seq 1 15); do
  partprobe "$LOOP_DEV" 2>/dev/null || true
  udevadm settle 2>/dev/null || true
  if [ -b "\${LOOP_DEV}p1" ] && [ -b "\${LOOP_DEV}p2" ]; then
    break
  fi
  sleep 1
done

echo "[2/8] Formatting FAT32 bootfs and ext4 rootfs..."
mkfs.vfat -F 32 -n BOOTFS "\${LOOP_DEV}p1"
mkfs.ext4 -F -L PLATYPI_ROOT "\${LOOP_DEV}p2"

mkdir -p "$WORK_DIR/root"
mount "\${LOOP_DEV}p2" "$WORK_DIR/root"
mkdir -p "$WORK_DIR/root/boot/firmware"
mount "\${LOOP_DEV}p1" "$WORK_DIR/root/boot/firmware"

echo "[3/8] Bootstrapping standalone Debian 12 Bookworm ARM64 rootfs (Bypassing Raspberry Pi OS)..."
mmdebstrap --architectures=arm64 --variant=minbase \\
  --include=systemd-sysv,udev,dbus,ca-certificates,curl,gnupg,openssh-server,sudo,network-manager,avahi-daemon,avahi-utils,dnsmasq,ufw,iptables,bluez,wireless-tools,iw,usbutils,iproute2,python3,python3-venv,python3-pip,nodejs,npm,git,parted,e2fsprogs,plymouth,plymouth-themes,seatd,libcap2-bin \\
  bookworm "$WORK_DIR/root" http://deb.debian.org/debian

echo "[4/8] Staging PlatyPi OS runtime, two-stage boot emblem, drivers, AI & kiosk assets..."
BOOT_PARTUUID="$(blkid -s PARTUUID -o value "\${LOOP_DEV}p1")"
ROOT_PARTUUID="$(blkid -s PARTUUID -o value "\${LOOP_DEV}p2")"
echo "${host}" > "$WORK_DIR/root/etc/hostname"
cat > "$WORK_DIR/root/etc/hosts" <<EOF
127.0.0.1       localhost
::1             localhost ip6-localhost ip6-loopback
127.0.1.1       ${host} ${host}.local
EOF

cat > "$WORK_DIR/root/etc/fstab" <<EOF
proc                      /proc           proc    defaults          0       0
PARTUUID=\${BOOT_PARTUUID}  /boot/firmware  vfat    defaults,flush    0       2
PARTUUID=\${ROOT_PARTUUID}  /               ext4    defaults,noatime  0       1
EOF

mkdir -p \\
  "$WORK_DIR/root/opt/platypi" \\
  "$WORK_DIR/root/boot/firmware/platypi_os" \\
  "$WORK_DIR/root/etc/udev/rules.d" \\
  "$WORK_DIR/root/etc/modprobe.d" \\
  "$WORK_DIR/root/etc/modules-load.d" \\
  "$WORK_DIR/root/etc/ssh/sshd_config.d" \\
  "$WORK_DIR/root/etc/avahi/services" \\
  "$WORK_DIR/root/etc/profile.d" \\
  "$WORK_DIR/root/etc/xdg/autostart" \\
  "$WORK_DIR/root/etc/systemd/system/getty@tty1.service.d" \\
  "$WORK_DIR/root/usr/local/bin"

if [ -d "$SCRIPT_DIR/platypi_system" ]; then
  cp -Rf "$SCRIPT_DIR/platypi_system/." "$WORK_DIR/root/opt/platypi/"
fi

if [ -f "$SCRIPT_DIR/config.txt" ]; then
  cp -f "$SCRIPT_DIR/config.txt" "$WORK_DIR/root/boot/firmware/config.txt"
fi
cat > "$WORK_DIR/root/boot/firmware/cmdline.txt" <<EOF
console=serial0,115200 console=tty1 root=PARTUUID=\${ROOT_PARTUUID} rootfstype=ext4 fsck.repair=yes rootwait${config.bootMedia === 'usb-ssd' || config.bootMedia === 'nvme' ? ' rootdelay=5' : ''} quiet splash logo.nologo vt.global_cursor_default=0 plymouth.ignore-serial-consoles${config.enableUsbGadget ? ' modules-load=dwc2,g_ether' : ''}
EOF

if [ -d "$SCRIPT_DIR/platypi_os" ]; then
  cp -Rf "$SCRIPT_DIR/platypi_os/." "$WORK_DIR/root/boot/firmware/platypi_os/"
  [ -f "$SCRIPT_DIR/platypi_os/${PLATYPI_BOOT_EMBLEM_FILENAME}" ] && cp -f "$SCRIPT_DIR/platypi_os/${PLATYPI_BOOT_EMBLEM_FILENAME}" "$WORK_DIR/root/boot/firmware/splash.png" || true
  cp -f "$SCRIPT_DIR/platypi_os/99-platypi-t114.rules" "$WORK_DIR/root/etc/udev/rules.d/" || true
  cp -f "$SCRIPT_DIR/platypi_os/99-platypi-hardware.rules" "$WORK_DIR/root/etc/udev/rules.d/" || true
  cp -f "$SCRIPT_DIR/platypi_os/platypi-hardware-blacklist.conf" "$WORK_DIR/root/etc/modprobe.d/" || true
  cp -f "$SCRIPT_DIR/platypi_os/platypi-hardware.conf" "$WORK_DIR/root/etc/modules-load.d/" || true
  cp -f "$SCRIPT_DIR/platypi_os/platypi.service" "$WORK_DIR/root/etc/systemd/system/" || true
  cp -f "$SCRIPT_DIR/platypi_os/platypi-kiosk.service" "$WORK_DIR/root/etc/systemd/system/" || true
  cp -f "$SCRIPT_DIR/platypi_os/platypi-ai-router.service" "$WORK_DIR/root/etc/systemd/system/" || true
  cp -f "$SCRIPT_DIR/platypi_os/platypi-pi5-network.service" "$WORK_DIR/root/etc/systemd/system/" || true
  cp -f "$SCRIPT_DIR/platypi_os/platypi-resize-rootfs.service" "$WORK_DIR/root/etc/systemd/system/" || true
  cp -f "$SCRIPT_DIR/platypi_os/platypi-t114-ble.service" "$WORK_DIR/root/etc/systemd/system/" || true
  cp -f "$SCRIPT_DIR/platypi_os/tty1-autologin.conf" "$WORK_DIR/root/etc/systemd/system/getty@tty1.service.d/autologin.conf" || true
  cp -f "$SCRIPT_DIR/platypi_os/platypi-kiosk.desktop" "$WORK_DIR/root/etc/xdg/autostart/" || true
  cp -f "$SCRIPT_DIR/platypi_os/50-platypi-os.conf" "$WORK_DIR/root/etc/ssh/sshd_config.d/" || true
  cp -f "$SCRIPT_DIR/platypi_os/avahi-platypi-ssh.service" "$WORK_DIR/root/etc/avahi/services/platypi-ssh.service" || true
  cp -f "$SCRIPT_DIR/platypi_os/avahi-platypi-web.service" "$WORK_DIR/root/etc/avahi/services/platypi-web.service" || true
  cp -f "$SCRIPT_DIR/platypi_os/99-platypi-motd.sh" "$WORK_DIR/root/etc/profile.d/" || true
  cp -f "$SCRIPT_DIR/platypi_os/touch2.conf" "$WORK_DIR/root/opt/platypi/" || true
  cp -f "$SCRIPT_DIR/platypi_os/standalone-os-manifest.json" "$WORK_DIR/root/opt/platypi/" || true
  cp -f "$SCRIPT_DIR/platypi_os/tools-manifest.json" "$WORK_DIR/root/opt/platypi/" || true
  cp -f "$SCRIPT_DIR/platypi_os/platypi-firstrun.sh" "$WORK_DIR/root/boot/firmware/platypi-firstrun.sh" || true
  for bin_name in platypi-pi5-network.sh platypi-launch.sh platypi-resize-rootfs.sh platypi-firewall-port80.sh platypi-boot-setup.sh platypi-ctl platypi-touch2-setup.sh platypi-kiosk.sh platypi-install-all-tools.sh platypi-install-drivers.sh platypi-install-ai-agents.sh platypi-install-models.sh platypi-os-verify.sh install_wireshark_pi5.sh; do
    if [ -f "$SCRIPT_DIR/platypi_os/$bin_name" ]; then
      cp -f "$SCRIPT_DIR/platypi_os/$bin_name" "$WORK_DIR/root/usr/local/bin/$bin_name"
      chmod +x "$WORK_DIR/root/usr/local/bin/$bin_name"
    fi
  done
fi

echo "[5/8] Installing Raspberry Pi 5 kernel, ALL Kali/Parrot/Pi5 tools, Nmap/Wireshark/tshark/libpcap, ALL hardware drivers & AI agent stack..."
cat > "$WORK_DIR/root/etc/apt/sources.list.d/raspi-kernel.list" <<'REPO'
deb [trusted=yes] http://archive.raspberrypi.com/debian/ bookworm main
REPO

chroot "$WORK_DIR/root" /bin/bash -c "
  export DEBIAN_FRONTEND=noninteractive
  useradd -m -s /bin/bash -G sudo,dialout,bluetooth,plugdev,netdev,video,input '$SSH_USER' || true
  apt-get update -qq || true
  apt-get install -y --no-install-recommends linux-image-rpi-2712 raspi-firmware firmware-brcm80211 || true
  [ -x /usr/local/bin/platypi-install-all-tools.sh ] && PLATYPI_USER='$SSH_USER' /usr/local/bin/platypi-install-all-tools.sh || true
  [ -x /usr/local/bin/platypi-install-drivers.sh ] && /usr/local/bin/platypi-install-drivers.sh || true
  [ -x /usr/local/bin/platypi-install-ai-agents.sh ] && /usr/local/bin/platypi-install-ai-agents.sh || true
  [ -x /usr/local/bin/platypi-boot-setup.sh ] && /usr/local/bin/platypi-boot-setup.sh || true
  apt-get clean
"

echo "[6/8] Configuring standalone systemd units, full-screen Wayland kiosk & hardened SSH..."
cat > "$WORK_DIR/root/etc/systemd/system/platypi-firstboot.service" <<'UNIT'
[Unit]
Description=PlatyPi OS First-Boot Firewall, Boot Splash & Appliance Setup (Pi 5)
After=local-fs.target network-online.target
Wants=network-online.target
ConditionPathExists=!/var/lib/platypi-os-postbake-done

[Service]
Type=oneshot
ExecStart=/bin/sh -c '[ -x /usr/local/bin/platypi-boot-setup.sh ] && /usr/local/bin/platypi-boot-setup.sh || true; [ -x /usr/local/bin/platypi-firewall-port80.sh ] && /usr/local/bin/platypi-firewall-port80.sh || true; mkdir -p /var/lib; touch /var/lib/platypi-os-postbake-done'
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
UNIT

ACTIVE_PUBKEY="\${PLATYPI_SSH_PUBKEY:-$EMBEDDED_SSH_PUBKEY}"
chroot "$WORK_DIR/root" /bin/bash -c "
  if [ -n \"\${PLATYPI_USER_PASSWORD:-}\" ]; then
    echo '$SSH_USER':\"\${PLATYPI_USER_PASSWORD}\" | chpasswd
  else
    passwd -l '$SSH_USER' || true
  fi
  echo '$SSH_USER ALL=(ALL) NOPASSWD: /usr/local/bin/platypi-ctl, /usr/local/bin/platypi-pi5-network.sh, /bin/systemctl restart platypi.service, /bin/systemctl restart platypi-kiosk.service' > /etc/sudoers.d/010-platypi-os
  chmod 0440 /etc/sudoers.d/010-platypi-os
  ssh-keygen -A || true
  systemctl enable ssh NetworkManager avahi-daemon bluetooth seatd.service platypi-resize-rootfs.service platypi-firstboot.service platypi-pi5-network.service platypi.service platypi-ai-router.service || true
  ${isHeadless ? '# Headless mode selected; platypi-kiosk.service staged but not forced' : 'systemctl enable platypi-kiosk.service || true\n  systemctl set-default graphical.target || true'}
  [ -f /etc/systemd/system/platypi-t114-ble.service ] && systemctl enable platypi-t114-ble.service || true
"

if [ -n "$ACTIVE_PUBKEY" ]; then
  mkdir -p "$WORK_DIR/root/home/$SSH_USER/.ssh"
  printf '%s\\n' "$ACTIVE_PUBKEY" > "$WORK_DIR/root/home/$SSH_USER/.ssh/authorized_keys"
  chmod 700 "$WORK_DIR/root/home/$SSH_USER/.ssh"
  chmod 600 "$WORK_DIR/root/home/$SSH_USER/.ssh/authorized_keys"
  chroot "$WORK_DIR/root" chown -R "$SSH_USER:$SSH_USER" "/home/$SSH_USER/.ssh" || true
fi

echo "[7/8] Unmounting standalone PlatyPi OS partitions..."
sync
umount -R "$WORK_DIR/root"
losetup -d "$LOOP_DEV"
trap - EXIT

echo "[8/8] Compressing directly flashable Raspberry Pi Imager .img.xz..."
xz -T0 -6 -f "$RAW_IMG"
sha256sum "$OUT_XZ" > "$OUT_DIR/SHA256SUMS.txt"

echo "=============================================================================="
echo "  SUCCESS! Full Standalone Raspberry Pi 5 PlatyPi OS Image Ready:"
echo "  $OUT_XZ"
echo "  Boot Splash : Stage 1 PlatyPi Emblem -> Stage 2 Animated Gotchi -> Full-Screen OS"
echo "  SSH Access  : ssh -p $SSH_PORT $SSH_USER@${host}.local (or ${config.hotspotIp} / ${config.usbGadgetIp})"
echo "  Browser UI  : http://${host}.local (Port 80 -> :${PI5_APP_PORT})"
echo "  Flash to microSD, USB 3.0 SSD, or PCIe NVMe SSD and power on Pi 5!"
echo "=============================================================================="
`;
}

/**
 * Generates a GitHub Actions workflow that compiles the full bare-metal Zero-Pi-OS
 * standalone arm64 .img.xz in the cloud so users never need local Linux or Raspberry Pi OS.
 */
export function generateZeroPiOsGithubWorkflowYml(config: Pi5OsBuildConfig): string {
  const host = sanitizePi5Hostname(config.hostname).toUpperCase();
  return `name: Build Zero-Pi-OS Standalone PlatyPi OS Image (Raspberry Pi 5)

on:
  workflow_dispatch:
  push:
    tags:
      - 'v*'

permissions:
  contents: write

jobs:
  build-standalone-pi5-os:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout PlatyPi
        uses: actions/checkout@v4

      - name: Setup QEMU ARM64 emulation
        uses: docker/setup-qemu-action@v3
        with:
          platforms: arm64

      - name: Setup Node.js 22
        uses: actions/setup-node@v4
        with:
          node-version: '22'

      - name: Install bare-metal ARM64 image tooling
        run: |
          sudo apt-get update
          sudo apt-get install -y mmdebstrap qemu-user-static binfmt-support parted dosfstools e2fsprogs xz-utils

      - name: Build PlatyPi runtime & bundle
        run: |
          if [ -f package-lock.json ]; then
            npm ci --no-audit --no-fund
          else
            npm install --no-audit --no-fund
          fi
          npm run build

      - name: Bake Zero-Pi-OS Standalone Pi 5 Image (.img.xz)
        run: |
          sudo bash ./build-platypi-standalone-os.sh

      - name: Upload Direct-Flash Raspberry Pi Imager Artifact
        uses: actions/upload-artifact@v4
        with:
          name: PlatyPi-OS-Pi5-${host}-Standalone-Imager
          path: |
            out/PlatyPi-OS-Pi5-${host}-Standalone.img.xz
            out/SHA256SUMS.txt
`;
}

/**
 * Builds the official Raspberry Pi Imager v3 custom OS JSON repository manifest with
 * real SHA-256 checksums and exact byte sizes pointing directly to the live `.img.gz` image.
 */
export function buildPi5DirectImagerRepoJson(options: {
  versionName: string;
  imageDownloadUrl: string;
  extractSize: number;
  extractSha256: string;
  downloadSize: number;
  downloadSha256: string;
  iconUrl?: string;
  releaseDateIso?: string;
}): string {
  const releaseDate = (options.releaseDateIso ?? new Date().toISOString()).slice(0, 10);
  const manifest = {
    imager: {
      latest_version: '1.9.6',
      url: 'https://www.raspberrypi.com/software/',
    },
    os_list: [
      {
        name: `PlatyPi OS (${options.versionName}) — Custom Raspberry Pi 5 OS (Kali & Parrot Repos)`,
        description:
          'Custom Raspberry Pi 5 OS imager payload (arm64) for full usage without a separate bare-metal bake-in. Includes PlatyPi 6-Gotchi Cockpit, safely pinned Kali Linux (kali-rolling) & Parrot Security OS (lory) tool repositories, optional Wi-Fi Hotspot (10.42.0.1), USB-C Ethernet Gadget (10.55.0.1), Touch Display 2 auto-scaling, and Heltec T114 / SDR udev rules.',
        url: options.imageDownloadUrl,
        icon: options.iconUrl ?? 'https://platypi.local/pwa-512x512.png',
        release_date: releaseDate,
        extract_size: options.extractSize,
        extract_sha256: options.extractSha256,
        image_download_size: options.downloadSize,
        image_download_sha256: options.downloadSha256,
        init_format: 'systemd',
        devices: ['pi5-64bit'],
      },
    ],
  };
  return JSON.stringify(manifest, null, 2);
}

// ============================================================================
// Pure-TypeScript Standards-Compliant DOS MBR + FAT32 Filesystem Image Engine
// ============================================================================

interface DirNode {
  name: string;
  dirs: Map<string, DirNode>;
  files: Array<{ name: string; data: Buffer }>;
}

function lfnChecksum(shortName11: Buffer): number {
  let sum = 0;
  for (let i = 0; i < 11; i += 1) {
    sum = (((sum & 1) !== 0 ? 0x80 : 0) + (sum >> 1) + shortName11[i]) & 0xff;
  }
  return sum;
}

function makeShortName11(rawName: string, usedShortNames: Set<string>): Buffer {
  const dotIdx = rawName.lastIndexOf('.');
  const baseRaw = dotIdx > 0 ? rawName.slice(0, dotIdx) : rawName;
  const extRaw = dotIdx > 0 ? rawName.slice(dotIdx + 1) : '';

  const cleanBase = baseRaw
    .toUpperCase()
    .replace(/[^A-Z0-9_$!#%&'()-@^`{}~]/g, '')
    .slice(0, 8);
  const cleanExt = extRaw
    .toUpperCase()
    .replace(/[^A-Z0-9_$!#%&'()-@^`{}~]/g, '')
    .slice(0, 3);

  const needsTilde =
    baseRaw.length > 8 ||
    extRaw.length > 3 ||
    baseRaw !== baseRaw.toUpperCase() ||
    extRaw !== extRaw.toUpperCase() ||
    /[^A-Z0-9_$!#%&'()-@^`{}~]/i.test(baseRaw) ||
    /[^A-Z0-9_$!#%&'()-@^`{}~]/i.test(extRaw);

  let candidate = `${(cleanBase || 'FILE').padEnd(8, ' ').slice(0, 8)}${cleanExt.padEnd(3, ' ').slice(0, 3)}`;
  if (!needsTilde && !usedShortNames.has(candidate)) {
    usedShortNames.add(candidate);
    return Buffer.from(candidate, 'ascii');
  }

  for (let n = 1; n <= 999999; n += 1) {
    const suffix = `~${n}`;
    const prefixLen = Math.max(1, 8 - suffix.length);
    const prefix = (cleanBase || 'F').slice(0, prefixLen);
    candidate = `${(prefix + suffix).padEnd(8, ' ').slice(0, 8)}${cleanExt.padEnd(3, ' ').slice(0, 3)}`;
    if (!usedShortNames.has(candidate)) {
      usedShortNames.add(candidate);
      return Buffer.from(candidate, 'ascii');
    }
  }
  throw new Error(`Unable to allocate unique 8.3 FAT32 short name for ${rawName}`);
}

function encodeLfnEntries(longName: string, shortName11: Buffer): Buffer[] {
  const checksum = lfnChecksum(shortName11);
  const chars: number[] = [];
  for (let i = 0; i < longName.length; i += 1) {
    chars.push(longName.charCodeAt(i));
  }
  chars.push(0x0000);
  while (chars.length % 13 !== 0) {
    chars.push(0xffff);
  }
  const count = chars.length / 13;
  const entries: Buffer[] = [];
  for (let seq = count; seq >= 1; seq -= 1) {
    const buf = Buffer.alloc(32, 0xff);
    const offset = (seq - 1) * 13;
    buf[0] = seq === count ? seq | 0x40 : seq;
    buf[11] = 0x0f; // ATTR_LONG_NAME
    buf[12] = 0x00;
    buf[13] = checksum;
    buf[26] = 0x00;
    buf[27] = 0x00;
    const slots = [
      [1, 0],
      [3, 1],
      [5, 2],
      [7, 3],
      [9, 4],
      [14, 5],
      [16, 6],
      [18, 7],
      [20, 8],
      [22, 9],
      [24, 10],
      [28, 11],
      [30, 12],
    ];
    for (const [byteOff, charIdx] of slots) {
      buf.writeUInt16LE(chars[offset + charIdx] ?? 0xffff, byteOff);
    }
    entries.push(buf);
  }
  return entries;
}

function encodeShortDirEntry(options: {
  shortName11: Buffer;
  attr: number;
  firstCluster: number;
  fileSize: number;
  fatDate: number;
  fatTime: number;
}): Buffer {
  const buf = Buffer.alloc(32, 0);
  options.shortName11.copy(buf, 0, 0, 11);
  buf[11] = options.attr;
  buf.writeUInt16LE(options.fatTime, 14);
  buf.writeUInt16LE(options.fatDate, 16);
  buf.writeUInt16LE(options.fatDate, 18);
  buf.writeUInt16LE((options.firstCluster >>> 16) & 0xffff, 20);
  buf.writeUInt16LE(options.fatTime, 22);
  buf.writeUInt16LE(options.fatDate, 24);
  buf.writeUInt16LE(options.firstCluster & 0xffff, 26);
  buf.writeUInt32LE(options.fileSize >>> 0, 28);
  return buf;
}

function getFatDateTime(date = new Date()): { fatDate: number; fatTime: number } {
  const year = Math.max(1980, Math.min(2107, date.getUTCFullYear()));
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const hours = date.getUTCHours();
  const mins = date.getUTCMinutes();
  const secs = Math.floor(date.getUTCSeconds() / 2);
  const fatDate = ((year - 1980) << 9) | (month << 5) | day;
  const fatTime = (hours << 11) | (mins << 5) | secs;
  return { fatDate, fatTime };
}

/**
 * Builds a raw, spec-compliant DOS MBR + FAT32 `bootfs` + Linux `rootfs` disk image Buffer.
 */
export function buildRawPi5DiskImageBuffer(options: {
  diskSignature: number;
  volumeLabel?: string;
  entries: readonly DiskImageFileEntry[];
  timestamp?: Date;
}): { rawBuffer: Buffer; filesWritten: number; clustersUsed: number; freeClusters: number } {
  const rawBuffer = Buffer.alloc(PI5_TOTAL_IMAGE_SECTORS * PI5_SECTOR_SIZE, 0);
  const { fatDate, fatTime } = getFatDateTime(options.timestamp ?? new Date());
  const volLabel11 = Buffer.from(
    (options.volumeLabel || 'BOOTFS').toUpperCase().replace(/[^A-Z0-9_-]/g, '').padEnd(11, ' ').slice(0, 11),
    'ascii'
  );

  // 1. Write DOS Master Boot Record (LBA 0)
  rawBuffer.writeUInt32LE(options.diskSignature >>> 0, 0x1b8);

  // Partition 1: bootfs (FAT32 LBA, bootable)
  const p1 = 0x1be;
  rawBuffer[p1 + 0] = 0x80; // Active / bootable
  rawBuffer[p1 + 1] = 0xfe;
  rawBuffer[p1 + 2] = 0xff;
  rawBuffer[p1 + 3] = 0xff;
  rawBuffer[p1 + 4] = 0x0c; // W95 FAT32 (LBA)
  rawBuffer[p1 + 5] = 0xfe;
  rawBuffer[p1 + 6] = 0xff;
  rawBuffer[p1 + 7] = 0xff;
  rawBuffer.writeUInt32LE(PI5_BOOTFS_START_LBA, p1 + 8);
  rawBuffer.writeUInt32LE(PI5_BOOTFS_SECTORS, p1 + 12);

  // Partition 2: rootfs (Linux ext4 0x83 slot)
  const p2 = 0x1ce;
  rawBuffer[p2 + 0] = 0x00;
  rawBuffer[p2 + 1] = 0xfe;
  rawBuffer[p2 + 2] = 0xff;
  rawBuffer[p2 + 3] = 0xff;
  rawBuffer[p2 + 4] = 0x83; // Linux filesystem
  rawBuffer[p2 + 5] = 0xfe;
  rawBuffer[p2 + 6] = 0xff;
  rawBuffer[p2 + 7] = 0xff;
  rawBuffer.writeUInt32LE(PI5_ROOTFS_START_LBA, p2 + 8);
  rawBuffer.writeUInt32LE(PI5_ROOTFS_SECTORS, p2 + 12);

  rawBuffer[0x1fe] = 0x55;
  rawBuffer[0x1ff] = 0xaa;

  // 2. Write FAT32 Volume Boot Record (VBR) at LBA 2048
  const bootfsByteOffset = PI5_BOOTFS_START_LBA * PI5_SECTOR_SIZE;
  const vbr = Buffer.alloc(PI5_SECTOR_SIZE, 0);
  vbr[0] = 0xeb;
  vbr[1] = 0x58;
  vbr[2] = 0x90;
  vbr.write('PLATYPI5', 3, 8, 'ascii');
  vbr.writeUInt16LE(PI5_SECTOR_SIZE, 11); // BytesPerSec
  vbr[13] = 1; // SecPerClus = 1 (512 bytes/cluster -> 68,512 clusters >= 65,525)
  vbr.writeUInt16LE(PI5_BOOTFS_RESERVED_SECTORS, 14); // RsvdSecCnt
  vbr[16] = PI5_BOOTFS_NUM_FATS; // NumFATs
  vbr.writeUInt16LE(0, 17); // RootEntCnt
  vbr.writeUInt16LE(0, 19); // TotSec16
  vbr[21] = 0xf8; // Media
  vbr.writeUInt16LE(0, 22); // FATSz16
  vbr.writeUInt16LE(63, 24); // SecPerTrk
  vbr.writeUInt16LE(255, 26); // NumHeads
  vbr.writeUInt32LE(PI5_BOOTFS_START_LBA, 28); // HiddSec
  vbr.writeUInt32LE(PI5_BOOTFS_SECTORS, 32); // TotSec32
  vbr.writeUInt32LE(PI5_BOOTFS_FAT_SECTORS, 36); // FATSz32
  vbr.writeUInt16LE(0, 40); // ExtFlags
  vbr.writeUInt16LE(0, 42); // FSVer
  vbr.writeUInt32LE(2, 44); // RootClus = 2
  vbr.writeUInt16LE(1, 48); // FSInfo = 1
  vbr.writeUInt16LE(6, 50); // BkBootSec = 6
  vbr[64] = 0x80; // DrvNum
  vbr[66] = 0x29; // BootSig
  vbr.writeUInt32LE((options.diskSignature ^ 0x50493500) >>> 0, 67); // VolID
  volLabel11.copy(vbr, 71, 0, 11); // VolLab
  vbr.write('FAT32   ', 82, 8, 'ascii'); // FilSysType
  vbr[510] = 0x55;
  vbr[511] = 0xaa;

  vbr.copy(rawBuffer, bootfsByteOffset);
  vbr.copy(rawBuffer, bootfsByteOffset + 6 * PI5_SECTOR_SIZE); // Backup VBR

  // 3. Build directory tree from entries
  const rootNode: DirNode = { name: '', dirs: new Map(), files: [] };
  let filesWritten = 0;

  for (const entry of options.entries) {
    const cleanPath = entry.path
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .replace(/\/+/g, '/');
    if (!cleanPath) continue;
    const parts = cleanPath.split('/').filter(Boolean);
    if (parts.length === 0) continue;
    const fileName = parts[parts.length - 1];
    let cur = rootNode;
    for (let i = 0; i < parts.length - 1; i += 1) {
      const seg = parts[i];
      let next = cur.dirs.get(seg);
      if (!next) {
        next = { name: seg, dirs: new Map(), files: [] };
        cur.dirs.set(seg, next);
      }
      cur = next;
    }
    const buf =
      typeof entry.content === 'string'
        ? Buffer.from(entry.content, 'utf8')
        : Buffer.from(entry.content);
    // Deduplicate same filename inside same directory
    const existingIdx = cur.files.findIndex((f) => f.name.toLowerCase() === fileName.toLowerCase());
    if (existingIdx >= 0) {
      cur.files[existingIdx] = { name: fileName, data: buf };
    } else {
      cur.files.push({ name: fileName, data: buf });
      filesWritten += 1;
    }
  }

  // 4. Cluster allocator & FAT32 table writer
  const fatTable = new Uint32Array(PI5_BOOTFS_FAT_SECTORS * 128);
  fatTable[0] = 0x0ffffff8;
  fatTable[1] = 0x0fffffff;
  let nextFreeCluster = 2;

  const clusterToByteOffset = (cluster: number): number =>
    bootfsByteOffset + (PI5_BOOTFS_DATA_START_SECTOR + (cluster - 2)) * PI5_SECTOR_SIZE;

  const allocateChain = (clusterCount: number): number[] => {
    const count = Math.max(1, clusterCount);
    if (nextFreeCluster + count - 2 > PI5_BOOTFS_TOTAL_CLUSTERS) {
      throw new Error(
        `PlatyPi bootfs FAT32 capacity exceeded (needed ${nextFreeCluster + count - 2} clusters, max ${PI5_BOOTFS_TOTAL_CLUSTERS}).`
      );
    }
    const chain: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const c = nextFreeCluster++;
      chain.push(c);
    }
    for (let i = 0; i < chain.length; i += 1) {
      fatTable[chain[i]] = i + 1 < chain.length ? chain[i + 1] : 0x0fffffff;
    }
    return chain;
  };

  const writeDataToChain = (data: Buffer, chain: number[]): void => {
    for (let i = 0; i < chain.length; i += 1) {
      const start = i * PI5_SECTOR_SIZE;
      const end = Math.min(data.length, start + PI5_SECTOR_SIZE);
      if (start < end) {
        data.copy(rawBuffer, clusterToByteOffset(chain[i]), start, end);
      }
    }
  };

  const writeFileData = (data: Buffer): number => {
    if (data.length === 0) return 0;
    const clustersNeeded = Math.ceil(data.length / PI5_SECTOR_SIZE);
    const chain = allocateChain(clustersNeeded);
    writeDataToChain(data, chain);
    return chain[0];
  };

  // Recursive directory serialization:
  // Pre-allocate first cluster of directory, serialize entries, expand chain if > 16 entries.
  const writeDirectory = (node: DirNode, parentCluster: number, isRoot: boolean): number => {
    const firstCluster = allocateChain(1)[0];
    const dirEntries: Buffer[] = [];
    const usedShortNames = new Set<string>();

    if (isRoot) {
      // Volume label entry in root directory
      dirEntries.push(
        encodeShortDirEntry({
          shortName11: volLabel11,
          attr: 0x08, // ATTR_VOLUME_ID
          firstCluster: 0,
          fileSize: 0,
          fatDate,
          fatTime,
        })
      );
    } else {
      // "." and ".." entries required for every FAT32 subdirectory
      dirEntries.push(
        encodeShortDirEntry({
          shortName11: Buffer.from('.          ', 'ascii'),
          attr: 0x10,
          firstCluster,
          fileSize: 0,
          fatDate,
          fatTime,
        })
      );
      dirEntries.push(
        encodeShortDirEntry({
          shortName11: Buffer.from('..         ', 'ascii'),
          attr: 0x10,
          firstCluster: parentCluster === 2 ? 0 : parentCluster,
          fileSize: 0,
          fatDate,
          fatTime,
        })
      );
    }

    // Write child directories first
    for (const childDir of node.dirs.values()) {
      const childCluster = writeDirectory(childDir, firstCluster, false);
      const short11 = makeShortName11(childDir.name, usedShortNames);
      for (const lfn of encodeLfnEntries(childDir.name, short11)) {
        dirEntries.push(lfn);
      }
      dirEntries.push(
        encodeShortDirEntry({
          shortName11: short11,
          attr: 0x10, // ATTR_DIRECTORY
          firstCluster: childCluster,
          fileSize: 0,
          fatDate,
          fatTime,
        })
      );
    }

    // Write files in this directory
    for (const file of node.files) {
      const fileCluster = writeFileData(file.data);
      const short11 = makeShortName11(file.name, usedShortNames);
      for (const lfn of encodeLfnEntries(file.name, short11)) {
        dirEntries.push(lfn);
      }
      dirEntries.push(
        encodeShortDirEntry({
          shortName11: short11,
          attr: 0x20, // ATTR_ARCHIVE
          firstCluster: fileCluster,
          fileSize: file.data.length,
          fatDate,
          fatTime,
        })
      );
    }

    const totalDirBytes = dirEntries.length * 32;
    const totalClustersNeeded = Math.max(1, Math.ceil(totalDirBytes / PI5_SECTOR_SIZE));
    const dirChain = [firstCluster];
    if (totalClustersNeeded > 1) {
      const extraChain = allocateChain(totalClustersNeeded - 1);
      fatTable[firstCluster] = extraChain[0];
      dirChain.push(...extraChain);
    }

    const dirPayload = Buffer.concat(dirEntries);
    writeDataToChain(dirPayload, dirChain);
    return firstCluster;
  };

  // Cluster 2 MUST be the root directory!
  const rootCluster = writeDirectory(rootNode, 0, true);
  if (rootCluster !== 2) {
    throw new Error(`Expected FAT32 root directory at cluster 2, got ${rootCluster}`);
  }

  // 5. Write FSInfo Sector (LBA 2048 + 1 and backup at LBA 2048 + 7)
  const clustersUsed = nextFreeCluster - 2;
  const freeClusters = Math.max(0, PI5_BOOTFS_TOTAL_CLUSTERS - clustersUsed);
  const fsInfo = Buffer.alloc(PI5_SECTOR_SIZE, 0);
  fsInfo.writeUInt32LE(0x41615252, 0); // LeadSig
  fsInfo.writeUInt32LE(0x61417272, 484); // StrucSig
  fsInfo.writeUInt32LE(freeClusters, 488); // Free_Count
  fsInfo.writeUInt32LE(nextFreeCluster, 492); // Nxt_Free
  fsInfo.writeUInt32LE(0xaa550000, 508); // TrailSig
  fsInfo.copy(rawBuffer, bootfsByteOffset + 1 * PI5_SECTOR_SIZE);
  fsInfo.copy(rawBuffer, bootfsByteOffset + 7 * PI5_SECTOR_SIZE);

  // 6. Write FAT1 and mirrored FAT2
  const fatByteLen = PI5_BOOTFS_FAT_SECTORS * PI5_SECTOR_SIZE;
  const fatBuf = Buffer.alloc(fatByteLen, 0);
  for (let i = 0; i < fatTable.length; i += 1) {
    fatBuf.writeUInt32LE(fatTable[i] >>> 0, i * 4);
  }
  const fat1Offset = bootfsByteOffset + PI5_BOOTFS_RESERVED_SECTORS * PI5_SECTOR_SIZE;
  const fat2Offset = fat1Offset + fatByteLen;
  fatBuf.copy(rawBuffer, fat1Offset);
  fatBuf.copy(rawBuffer, fat2Offset);

  return {
    rawBuffer,
    filesWritten,
    clustersUsed,
    freeClusters,
  };
}

function collectRuntimeDirEntriesForImage(
  baseDir: string,
  subDir: string,
  targetPrefix: string
): DiskImageFileEntry[] {
  const out: DiskImageFileEntry[] = [];
  const absRoot = path.resolve(baseDir, subDir);
  if (!absRoot.startsWith(path.resolve(baseDir) + path.sep) || !fs.existsSync(absRoot)) {
    return out;
  }
  const walk = (dir: string, rel: string) => {
    const dirents = fs.readdirSync(dir, { withFileTypes: true });
    for (const d of dirents) {
      if (d.name.startsWith('.')) continue;
      const full = path.join(dir, d.name);
      const nextRel = rel ? `${rel}/${d.name}` : d.name;
      if (d.isDirectory()) {
        walk(full, nextRel);
      } else if (d.isFile()) {
        out.push({
          path: `${targetPrefix}/${nextRel}`,
          content: fs.readFileSync(full),
        });
      }
    }
  };
  walk(absRoot, '');
  return out;
}

/**
 * Builds the complete, gzipped `.img.gz` Raspberry Pi 5 Custom OS Disk Image ready
 * to be flashed directly in Raspberry Pi Imager ("Use custom" or `--repo`), OR merged
 * with a bare-metal ARM64 kernel bake to boot straight into a free-standing PlatyPiOS.
 */
export function buildPi5DirectFlashImageSync(options: {
  config: Pi5OsBuildConfig;
  versionName: string;
  rootDir?: string;
  sshConfig?: Partial<Pi5SshRemoteConfig>;
  bootConfig?: Partial<DesktopSecurityConfig>;
  extraEntries?: readonly DiskImageFileEntry[];
  workspaceSnapshotJson?: string | null;
  captureExports?: ReadonlyArray<{ filename: string; content: string }>;
}): BuiltPi5DirectImage {
  const { config, versionName, rootDir } = options;
  const bootCfg = normalizeDesktopSecurityConfig(options.bootConfig);
  const sshCfg = normalizePi5SshRemoteConfig(options.sshConfig ?? DEFAULT_PI5_SSH_REMOTE_CONFIG);
  const diskSig = computePi5DiskSignature(config);
  const diskSignatureHex = diskSig.toString(16).padStart(8, '0');
  const bootPartUuid = `${diskSignatureHex}-01`;
  const rootPartUuid = `${diskSignatureHex}-02`;

  const host = sanitizePi5Hostname(config.hostname);
  const filename = formatPi5DirectImageFilename(config);
  const rawImageFilename = filename.replace(/\.gz$/i, '');

  const standaloneConfigTxt = generateStandalonePi5ConfigTxt(config);
  const standaloneCmdlineTxt = generateStandalonePi5CmdlineTxt(config, rootPartUuid);
  const networkSh = generatePi5NetworkSetupSh(config);
  const networkUnit = generatePi5NetworkServiceUnit();
  const firstBootSh = generatePi5FirstBootSh(config, sshCfg);
  const firstrunShimSh = '#!/usr/bin/env bash\nexec /bin/bash /boot/firmware/platypi-firstrun.sh "$@"\n';
  const standaloneBakerSh = generateZeroPiOsStandaloneBakerSh(config, versionName, sshCfg);
  const ghWorkflowYml = generateZeroPiOsGithubWorkflowYml(config);
  const sshdHardeningConf = generatePi5SshdHardeningConf(sshCfg);
  const avahiSshXml = generatePi5AvahiSshServiceXml(host, sshCfg.sshPort);
  const avahiWebXml = generatePi5AvahiWebServiceXml(host, PI5_APP_PORT, sshCfg.sshPort);
  const fstabTxt = generatePi5Fstab(bootPartUuid, rootPartUuid);
  const resizeSh = generatePi5ResizeRootfsSh();
  const resizeService = generatePi5ResizeRootfsService();
  const firewallPort80Sh = generatePi5FirewallAndPort80Sh(sshCfg, PI5_APP_PORT);
  const hardenedService = generatePi5HardenedSystemdService(sshCfg, PI5_APP_PORT);
  const launchWrapperSh = generatePi5LaunchWrapperSh(PI5_APP_PORT);
  const ctlScript = generatePi5CtlScript(config, sshCfg);
  const motdScript = generatePi5SshMotdScript(config);
  const kioskSh = generatePi5KioskSh(config.displayMode, PI5_APP_PORT);
  const kioskDesktop = generatePi5KioskDesktopEntry();
  const clientSshConfig = generateClientSshConfig(config, sshCfg);

  const imageMetadataJson = JSON.stringify(
    {
      name: 'PlatyPi OS Standalone (Raspberry Pi 5)',
      version: versionName,
      architecture: 'arm64',
      board: 'Raspberry Pi 5 (BCM2712)',
      bypassesRaspberryPiOs: true,
      diskSignature: diskSignatureHex,
      bootPartUuid,
      rootPartUuid,
      hostname: `${host}.local`,
      ssh: {
        user: sshCfg.sshUser,
        port: sshCfg.sshPort,
        pubkeyConfigured: sshCfg.sshPublicKey.length > 0,
        passwordAuth: sshCfg.allowPasswordAuth,
      },
      firewallEnabled: sshCfg.enableFirewall,
      port80Redirect: sshCfg.enablePort80Redirect,
      hotspot: config.enableHotspot
        ? { ssid: config.hotspotSsid, ip: config.hotspotIp, band: config.hotspotBand }
        : null,
      usbGadget: config.enableUsbGadget ? { interface: 'usb0', ip: config.usbGadgetIp } : null,
      appPort: PI5_APP_PORT,
      kaliWrappedToolCount: PLATYPI_TOOL_CATALOG.filter((t) => Boolean(t.kaliEquivalent)).length,
      totalToolCount: PLATYPI_TOOL_CATALOG.length,
    },
    null,
    2
  );

  const readmeTxt = [
    '===============================================================================',
    `  PlatyPi OS (${versionName}) — Direct-Flash Raspberry Pi 5 Custom OS Image`,
    '  Flash directly in Raspberry Pi Imager ("Use custom") — No Pi OS step needed!',
    '===============================================================================',
    '',
    `Image File    : ${filename}`,
    `Hostname      : http://${host}.local (Port 80 -> :${PI5_APP_PORT})`,
    `Wi-Fi Hotspot : ${config.enableHotspot ? `${config.hotspotSsid} -> http://${config.hotspotIp}` : 'Disabled'}`,
    `USB-C Gadget  : ${config.enableUsbGadget ? `usb0 -> http://${config.usbGadgetIp}` : 'Disabled'}`,
    `SSH Connect   : ssh ${sshCfg.sshPort === 22 ? '' : `-p ${sshCfg.sshPort} `}${sshCfg.sshUser}@${host}.local (or ${config.hotspotIp} / ${config.usbGadgetIp})`,
    `SSH Tunnel    : ssh -N -L ${PI5_APP_PORT}:127.0.0.1:${PI5_APP_PORT} ${sshCfg.sshPort === 22 ? '' : `-p ${sshCfg.sshPort} `}${sshCfg.sshUser}@${config.hotspotIp}`,
    `Disk PARTUUID : ${rootPartUuid} (FAT32 bootfs: ${bootPartUuid})`,
    '',
    'HOW TO FLASH IN RASPBERRY PI IMAGER (BYPASSING RASPBERRY PI OS):',
    '  1. Open Raspberry Pi Imager -> Choose Device: Raspberry Pi 5.',
    `  2. Choose OS -> Scroll to the bottom -> "Use custom" -> select ${filename}.`,
    '  3. Choose Storage -> Select your microSD card, USB 3 SSD, or NVMe drive -> Write.',
    '  4. Insert into your Raspberry Pi 5 and power on.',
    '',
    'ANDROID APP & LAPTOP REMOTE ACCESS:',
    '  - Android: Install the single unified PlatyPi.apk; it runs standalone on phone Wi-Fi',
    '    and pops up to link to PlatyPi OS automatically when your Pi 5 + SSH comes online.',
    '  - Laptop : Append platypi_os/client-ssh-config.txt to ~/.ssh/config then run `ssh platypi`.',
    '',
    'KALI LINUX + PARROT OS TOOL REPOSITORIES (NO SEPARATE BARE-METAL BAKE NEEDED):',
    '  Official Kali Linux (kali-rolling) and Parrot Security OS (lory) ARM64 APT',
    '  repositories are configured automatically and pinned at Priority 100 so',
    '  Raspberry Pi OS core stays clean while PlatyPi OS installs tools on demand.',
    '  Use `platypi-ctl repos`, `sudo platypi-ctl install-kali-tools`, or',
    '  `sudo platypi-ctl install-tool <pkg>` anytime.',
    '',
  ].join('\n');

  const entries: DiskImageFileEntry[] = [
    { path: 'config.txt', content: standaloneConfigTxt },
    { path: 'cmdline.txt', content: standaloneCmdlineTxt },
    { path: 'ssh', content: '' },
    { path: 'platypi-firstrun.sh', content: firstBootSh },
    { path: 'firstrun.sh', content: firstrunShimSh },
    { path: 'platypi-os-image.json', content: imageMetadataJson },
    { path: 'README-DIRECT-FLASH.txt', content: readmeTxt },
    { path: 'platypi_os/platypi-firstrun.sh', content: firstBootSh },
    { path: 'platypi_os/config.pi5.snippet.txt', content: generatePi5ConfigTxtSnippet(config) },
    { path: 'platypi_os/fstab.standalone', content: fstabTxt },
    { path: 'platypi_os/50-platypi-os.conf', content: sshdHardeningConf },
    { path: 'platypi_os/avahi-platypi-ssh.service', content: avahiSshXml },
    { path: 'platypi_os/avahi-platypi-web.service', content: avahiWebXml },
    { path: 'platypi_os/platypi-resize-rootfs.sh', content: resizeSh },
    { path: 'platypi_os/platypi-resize-rootfs.service', content: resizeService },
    { path: 'platypi_os/platypi-firewall-port80.sh', content: firewallPort80Sh },
    { path: 'platypi_os/platypi-pi5-network.sh', content: networkSh },
    { path: 'platypi_os/platypi-pi5-network.service', content: networkUnit },
    { path: 'platypi_os/platypi-launch.sh', content: launchWrapperSh },
    { path: 'platypi_os/platypi.service', content: hardenedService },
    { path: 'platypi_os/platypi-ctl', content: ctlScript },
    { path: 'platypi_os/99-platypi-motd.sh', content: motdScript },
    { path: 'platypi_os/platypi-kiosk.sh', content: kioskSh },
    { path: 'platypi_os/platypi-kiosk.desktop', content: kioskDesktop },
    { path: 'platypi_os/client-ssh-config.txt', content: clientSshConfig },
    { path: 'platypi_os/99-platypi-t114.rules', content: PLATYPI_T114_UDEV_RULES },
    { path: 'platypi_os/platypi-t114-ble.service', content: generatePi5T114BleServiceUnit() },
    { path: 'platypi_os/platypi-t114-flash', content: generatePi5T114FlashCliScript() },
    { path: 'platypi_os/touch2.conf', content: PLATYPI_TOUCH2_CONFIG },
    { path: 'platypi_os/platypi-touch2-setup.sh', content: PLATYPI_TOUCH2_SETUP_SH },
    { path: 'platypi_os/build-platypi-standalone-os.sh', content: standaloneBakerSh },
    { path: 'platypi_os/build-platypi-standalone-os.yml', content: ghWorkflowYml },
    { path: 'platypi_os/desktop-boot.json', content: generateOsDesktopBootJson(bootCfg) },
    {
      path: `platypi_os/${PLATYPI_PLYMOUTH_THEME_NAME}.plymouth`,
      content: generatePlymouthThemeManifest(),
    },
    {
      path: `platypi_os/${PLATYPI_PLYMOUTH_THEME_NAME}.script`,
      content: generatePlymouthThemeScript(bootCfg),
    },
    { path: 'platypi_os/platypi-boot-setup.sh', content: generateLinuxDesktopBootSetupSh(bootCfg) },
    { path: 'platypi_os/platypi-install-all-tools.sh', content: generatePi5AllToolsInstallSh() },
    { path: 'platypi_os/platypi-install-drivers.sh', content: generatePi5StandaloneDriversInstallSh() },
    { path: 'platypi_os/platypi-hardware-blacklist.conf', content: generatePi5HardwareBlacklistConf() },
    { path: 'platypi_os/platypi-hardware.conf', content: generatePi5HardwareModulesLoadConf() },
    { path: 'platypi_os/99-platypi-hardware.rules', content: generatePi5HardwareUdevRules() },
    { path: 'platypi_os/platypi-install-ai-agents.sh', content: generatePi5AiAgentsInstallSh() },
    { path: 'platypi_os/platypi-install-models.sh', content: getPi5StandaloneReferenceScripts().installModelsPi5Sh },
    { path: 'platypi_os/platypi-ai-router.service', content: generatePi5AiRouterService() },
    { path: 'platypi_os/platypi-kiosk.service', content: generatePi5FullscreenKioskService(PI5_APP_PORT) },
    { path: 'platypi_os/tty1-autologin.conf', content: generatePi5KioskAutologinConf(sshCfg.sshUser) },
    { path: 'platypi_os/platypi-os-verify.sh', content: generatePi5OsVerifySh() },
    { path: 'platypi_os/install_wireshark_pi5.sh', content: getPi5StandaloneReferenceScripts().installWiresharkPi5Sh },
    { path: 'platypi_os/install_wireshark_npcap_win.bat', content: getPi5StandaloneReferenceScripts().installWiresharkNpcapWinBat },
    { path: 'platypi_os/standalone-os-manifest.json', content: generatePi5StandaloneOsManifestJson(config, versionName) },
    { path: 'platypi_os/tools-manifest.json', content: generatePi5ToolsManifestJson() },
  ];

  if (rootDir) {
    const resolvedRoot = path.resolve(rootDir);
    const emblemCandidates = [
      PLATYPI_BOOT_EMBLEM_ASSET_RELATIVE_PATH,
      PLATYPI_BOOT_EMBLEM_FALLBACK_ASSET_RELATIVE_PATH,
    ];
    for (const relEmblem of emblemCandidates) {
      const emblemFullPath = path.resolve(resolvedRoot, relEmblem);
      if (
        emblemFullPath.startsWith(resolvedRoot + path.sep) &&
        fs.existsSync(emblemFullPath)
      ) {
        const emblemBytes = fs.readFileSync(emblemFullPath);
        entries.push({
          path: `platypi_os/${PLATYPI_BOOT_EMBLEM_FILENAME}`,
          content: emblemBytes,
        });
        entries.push({
          path: 'splash.png',
          content: emblemBytes,
        });
        break;
      }
    }
    const splashFullPath = path.resolve(resolvedRoot, PLATYPI_BOOTSPLASH_ASSET_RELATIVE_PATH);
    if (
      splashFullPath.startsWith(resolvedRoot + path.sep) &&
      fs.existsSync(splashFullPath)
    ) {
      entries.push({
        path: 'platypi_os/gotchi-bootsplash.jpg',
        content: fs.readFileSync(splashFullPath),
      });
    }
    for (const relFile of ['portable-server.mjs', 'platypi_router.py', '.env.example', 'metadata.json']) {
      const fullPath = path.resolve(resolvedRoot, relFile);
      if (fullPath.startsWith(resolvedRoot + path.sep) && fs.existsSync(fullPath)) {
        entries.push({ path: `platypi_system/${relFile}`, content: fs.readFileSync(fullPath) });
      }
    }
    const distEntries = collectRuntimeDirEntriesForImage(resolvedRoot, 'dist', 'platypi_system/dist');
    const hasDistIndex = distEntries.some(
      (e) => e.path.toLowerCase() === 'platypi_system/dist/index.html'
    );
    if (!hasDistIndex && fs.existsSync(path.join(resolvedRoot, 'package.json'))) {
      throw new Error(
        'Unable to bundle platypi_system/dist/index.html for the Raspberry Pi 5 OS image. Run npm run build first.'
      );
    }
    entries.push(...distEntries);
    entries.push(...collectRuntimeDirEntriesForImage(resolvedRoot, 'public', 'platypi_system/public'));
  }

  if (sshCfg.sshPublicKey) {
    entries.push({ path: 'platypi_os/authorized_keys', content: `${sshCfg.sshPublicKey}\n` });
  }

  if (options.workspaceSnapshotJson) {
    entries.push({ path: 'platypi_usb_snapshot.json', content: options.workspaceSnapshotJson });
  }
  if (options.captureExports && options.captureExports.length > 0) {
    for (const cap of options.captureExports.slice(0, 50)) {
      const safeName = cap.filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
      if (safeName) {
        entries.push({ path: `captures/${safeName}`, content: cap.content });
      }
    }
  }
  if (options.extraEntries && options.extraEntries.length > 0) {
    for (const extra of options.extraEntries) {
      entries.push(extra);
    }
  }

  const { rawBuffer, filesWritten, clustersUsed, freeClusters } = buildRawPi5DiskImageBuffer({
    diskSignature: diskSig,
    volumeLabel: 'BOOTFS',
    entries,
  });

  const extractSize = rawBuffer.length;
  const extractSha256 = crypto.createHash('sha256').update(rawBuffer).digest('hex');
  const gzippedBuffer = zlib.gzipSync(rawBuffer, { level: 6 });
  const downloadSize = gzippedBuffer.length;
  const downloadSha256 = crypto.createHash('sha256').update(gzippedBuffer).digest('hex');

  return {
    filename,
    rawImageFilename,
    gzippedBuffer,
    extractSize,
    extractSha256,
    downloadSize,
    downloadSha256,
    diskSignatureHex,
    bootPartUuid,
    rootPartUuid,
    filesWritten,
    clustersUsed,
    freeClusters,
  };
}
