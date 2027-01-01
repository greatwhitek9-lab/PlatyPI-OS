import { toWindowsCrlf, type ZipInputEntry } from './zipBuilder.ts';

export const PLATYPI_RPI_IMAGE_FILENAME = 'PlatyPi-OS-RPi4-RPi5-arm64.img.xz';
export const PLATYPI_RPI_SD_KIT_FILENAME = 'PlatyPi-Pi4-Pi5-SD-Kit.zip';
export const PLATYPI_RPI_IMAGER_MANIFEST_FILENAME = 'platypi-rpi-imager.json';

/**
 * Linux udev rules giving non-root access + persistent /dev/platypi-t114 symlink
 * for Heltec Mesh Node T114 v2 (Platypus & NaughtyPlatypusCompanion), external USB
 * BLE dongles, HackRF One, and RTL-SDR adapters on Raspberry Pi 5 & Pi 4.
 */
export const PLATYPI_T114_UDEV_RULES = `# PlatyPi OS — Heltec T114 v2 (Platypus / NaughtyPlatypusCompanion) & External RF Adapter Rules
# Heltec / Adafruit nRF52840 USB-C CDC (Platypus & NaughtyPlatypusCompanion)
SUBSYSTEM=="tty", ATTRS{idVendor}=="239a", MODE="0666", GROUP="dialout", SYMLINK+="platypi-t114"
SUBSYSTEM=="usb", ATTRS{idVendor}=="239a", MODE="0666", GROUP="plugdev"

# Nordic Semiconductor nRF52840 / nRF Sniffer
SUBSYSTEM=="tty", ATTRS{idVendor}=="1915", MODE="0666", GROUP="dialout", SYMLINK+="platypi-t114-nrf"
SUBSYSTEM=="usb", ATTRS{idVendor}=="1915", MODE="0666", GROUP="plugdev"

# Zephyr RTOS USB HCI External BLE Controller (hci1+)
SUBSYSTEM=="usb", ATTRS{idVendor}=="2fe3", MODE="0666", GROUP="bluetooth"

# Silicon Labs CP210x USB-UART Bridge
SUBSYSTEM=="tty", ATTRS{idVendor}=="10c4", MODE="0666", GROUP="dialout"

# Great Scott Gadgets Ubertooth One (operational 1d50:6002, DFU 1d50:6003, legacy 6000/6001)
SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="6002", MODE="0666", GROUP="plugdev", SYMLINK+="platypi-ubertooth"
SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="6003", MODE="0666", GROUP="plugdev"
SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="6000", MODE="0666", GROUP="plugdev"
SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="6001", MODE="0666", GROUP="plugdev"

# Biscuit & Biscuit Pro Wardriver Boards (Espressif ESP32-S3 USB-C & WCH/SiLabs Bridges)
SUBSYSTEM=="tty", ATTRS{idVendor}=="303a", ATTRS{idProduct}=="1001", MODE="0666", GROUP="dialout", SYMLINK+="platypi-biscuit"
SUBSYSTEM=="tty", ATTRS{idVendor}=="303a", ATTRS{idProduct}=="0002", MODE="0666", GROUP="dialout", SYMLINK+="platypi-biscuit"
SUBSYSTEM=="tty", ATTRS{idVendor}=="303a", ATTRS{idProduct}=="80c2", MODE="0666", GROUP="dialout", SYMLINK+="platypi-biscuit"
SUBSYSTEM=="usb", ATTRS{idVendor}=="303a", MODE="0666", GROUP="plugdev"
SUBSYSTEM=="tty", ATTRS{idVendor}=="1a86", MODE="0666", GROUP="dialout"

# Great Scott Gadgets HackRF One & RTL-SDR Dongles
SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="6089", MODE="0666", GROUP="plugdev"
SUBSYSTEM=="usb", ATTRS{idVendor}=="0bda", ATTRS{idProduct}=="2838", MODE="0666", GROUP="plugdev"
`;

/**
 * Systemd unit running the zero-dependency PlatyPi portable server automatically at boot
 * on Raspberry Pi 5 & Raspberry Pi 4 SD cards.
 */
export const PLATYPI_SYSTEMD_SERVICE = `[Unit]
Description=PlatyPi Defensive Companion & Multi-Source Sensor Fusion OS
After=network-online.target bluetooth.target
Wants=network-online.target bluetooth.target

[Service]
Type=simple
WorkingDirectory=/opt/platypi
Environment=PORT=3000
Environment=NO_OPEN=1
Environment=NODE_ENV=production
ExecStart=/bin/sh -c 'NODE_BIN=$(command -v node || echo /usr/bin/node); exec "$NODE_BIN" /opt/platypi/portable-server.mjs'
Restart=always
RestartSec=3
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
`;

/**
 * Editable Raspberry Pi Touch Display 2 (both 5" and 7" 720x1280 DSI) boot configuration.
 * Placed on the FAT32 bootfs partition (/boot/firmware/platypi_os/touch2.conf) so
 * operators can adjust panel size, scaling, or rotation from any PC before booting.
 */
export const PLATYPI_TOUCH2_CONFIG = `# PlatyPi OS — Raspberry Pi Touch Display 2 (5" & 7" 720x1280 DSI) Configuration
# PANEL_SIZE:
#   auto -> auto-detects physical DSI panel width (<=75mm = 5" panel, >75mm = 7" panel)
#   5    -> 5-inch Pi Touch Display 2 (294 PPI, applies 1.35x HiDPI scale + compact 5" Touch UI)
#   7    -> 7-inch Pi Touch Display 2 (210 PPI, native 1.0x scale + 7" Touch UI)
PANEL_SIZE=auto

# Optional explicit HiDPI scale override (leave blank for automatic: 1.35 on 5", 1.0 on 7")
DISPLAY_SCALE=

# Native panel is 720x1280 portrait. Use 270 (or 90) for landscape mounting,
# or 0 / 180 for portrait mounting.
ROTATION=270

# Auto-launch Wayland on-screen keyboard (squeekboard) alongside PlatyPi's built-in Touch OSK
ENABLE_OSK=1

# Optional explicit Kiosk URL override (leave blank to auto-select ?touch=pi2-5 or ?touch=pi2-7)
TOUCH_URL=
`;

/**
 * Runtime setup script for Raspberry Pi Touch Display 2 (5" & 7") on Pi 5 & Pi 4.
 * Detects physical panel size (5" vs 7"), rotates DSI-1 / DSI-2 from native 720x1280 portrait
 * to landscape, applies crisp HiDPI scaling on the 5" 294 PPI panel under Wayland (wlr-randr)
 * or X11 (xrandr + Chromium scale factor + touch matrix), and writes /run/platypi-touch2.env.
 */
export const PLATYPI_TOUCH2_SETUP_SH = `#!/usr/bin/env bash
set -euo pipefail

CONF_FILE="/boot/firmware/platypi_os/touch2.conf"
[ -f "$CONF_FILE" ] || CONF_FILE="/boot/platypi_os/touch2.conf"
[ -f "$CONF_FILE" ] || CONF_FILE="/opt/platypi/touch2.conf"

PANEL_SIZE="auto"
DISPLAY_SCALE=""
ROTATION="270"
ENABLE_OSK="1"
TOUCH_URL=""
if [ -f "$CONF_FILE" ]; then
  # shellcheck disable=SC1090
  source "$CONF_FILE" || true
fi

# Auto-detect 5" (~62x110mm) vs 7" (~88x155mm) Raspberry Pi Touch Display 2 physical size
DETECTED_PANEL="7"
if [ "$PANEL_SIZE" = "5" ] || [ "$PANEL_SIZE" = "5in" ]; then
  DETECTED_PANEL="5"
elif [ "$PANEL_SIZE" = "7" ] || [ "$PANEL_SIZE" = "7in" ]; then
  DETECTED_PANEL="7"
else
  PHYS_MM=""
  if [ -n "\${WAYLAND_DISPLAY:-}" ] && command -v wlr-randr >/dev/null 2>&1; then
    PHYS_MM="$(wlr-randr 2>/dev/null | awk '/^DSI-[0-9]+/{f=1} f && /Physical size:/{print $3; exit}' | cut -dx -f1 || true)"
  elif [ -n "\${DISPLAY:-}" ] && command -v xrandr >/dev/null 2>&1; then
    PHYS_MM="$(xrandr --query 2>/dev/null | awk '/^DSI-[0-9]+ connected/{for(i=1;i<=NF;i++) if($i ~ /^[0-9]+mm$/){gsub(/mm/,"",$i); print $i; exit}}' || true)"
  fi
  if [ -n "$PHYS_MM" ] && [ "$PHYS_MM" -gt 0 ] 2>/dev/null && [ "$PHYS_MM" -le 75 ] 2>/dev/null; then
    DETECTED_PANEL="5"
  fi
fi

SCALE="$DISPLAY_SCALE"
if [ -z "$SCALE" ]; then
  if [ "$DETECTED_PANEL" = "5" ]; then
    SCALE="1.35"
  else
    SCALE="1.0"
  fi
fi

RESOLVED_URL="$TOUCH_URL"
if [ -z "$RESOLVED_URL" ]; then
  if [ "$DETECTED_PANEL" = "5" ]; then
    RESOLVED_URL="http://localhost:3000/?touch=pi2-5"
  else
    RESOLVED_URL="http://localhost:3000/?touch=pi2-7"
  fi
fi

# 1. Wayland (Raspberry Pi OS Bookworm labwc / wayfire default on Pi 5 & Pi 4)
CHROMIUM_SCALE_FLAG=""
if [ -n "\${WAYLAND_DISPLAY:-}" ] && command -v wlr-randr >/dev/null 2>&1; then
  DSI_OUT="$(wlr-randr 2>/dev/null | awk '/^DSI-[0-9]+/ {print $1; exit}')"
  if [ -n "$DSI_OUT" ]; then
    wlr-randr --output "$DSI_OUT" --transform "$ROTATION" --scale "$SCALE" || wlr-randr --output "$DSI_OUT" --transform "$ROTATION" || true
  fi
fi

# 2. X11 fallback (rotates output + aligns Goodix capacitive touch matrix + passes scale to Chromium)
if [ -n "\${DISPLAY:-}" ] && [ -z "\${WAYLAND_DISPLAY:-}" ] && command -v xrandr >/dev/null 2>&1; then
  CHROMIUM_SCALE_FLAG="--force-device-scale-factor=$SCALE"
  DSI_OUT="$(xrandr --query 2>/dev/null | awk '/^DSI-[0-9]+ connected/ {print $1; exit}')"
  if [ -n "$DSI_OUT" ]; then
    XR_ROT="left"
    CTM="0 -1 1 1 0 0 0 0 1"
    case "$ROTATION" in
      90)  XR_ROT="right";    CTM="0 1 0 -1 0 1 0 0 1" ;;
      180) XR_ROT="inverted"; CTM="-1 0 1 0 -1 1 0 0 1" ;;
      0)   XR_ROT="normal";   CTM="1 0 0 0 1 0 0 0 1" ;;
      *)   XR_ROT="left";     CTM="0 -1 1 1 0 0 0 0 1" ;;
    esac
    xrandr --output "$DSI_OUT" --rotate "$XR_ROT" || true
    if command -v xinput >/dev/null 2>&1; then
      while IFS= read -r tid; do
        [ -n "$tid" ] && xinput set-prop "$tid" "Coordinate Transformation Matrix" $CTM || true
      done < <(xinput list --id-only 2>/dev/null | while read -r id; do
        xinput list --name-only "$id" 2>/dev/null | grep -Eiq "touch|goodix|ft5406|ilitek" && echo "$id"
      done)
    fi
  fi
fi

# Export resolved URL & scale flag for Chromium kiosk autostart
ENV_OUT="/tmp/platypi-touch2.env"
cat > "$ENV_OUT" <<EOF
PLATYPI_PANEL_SIZE="$DETECTED_PANEL"
PLATYPI_TOUCH_URL="$RESOLVED_URL"
PLATYPI_CHROMIUM_SCALE_FLAG="$CHROMIUM_SCALE_FLAG"
EOF

# 3. Optional system On-Screen Keyboard (PlatyPi also provides its own built-in Touch OSK)
if [ "$ENABLE_OSK" = "1" ] && command -v squeekboard >/dev/null 2>&1; then
  pgrep -x squeekboard >/dev/null 2>&1 || (nohup squeekboard >/dev/null 2>&1 &)
fi
`;

/**
 * First-boot provisioning script executed automatically when the flashed SD card
 * boots inside a Raspberry Pi 5 or Raspberry Pi 4.
 */
export const PLATYPI_FIRSTRUN_SH = `#!/usr/bin/env bash
set -euo pipefail

LOG="/var/log/platypi-firstrun.log"
mkdir -p /var/log
if [ -d /dev/fd ]; then
  exec > >(tee -a "$LOG") 2>&1
else
  exec >>"$LOG" 2>&1
fi

echo "[PlatyPi OS] Starting first-boot provisioning for Raspberry Pi 5 / Pi 4..."

BOOT_DIR="/boot/firmware"
[ -d "$BOOT_DIR/platypi_system" ] || BOOT_DIR="/boot"

if [ -d "$BOOT_DIR/platypi_system" ]; then
  mkdir -p /opt/platypi
  cp -Rf "$BOOT_DIR/platypi_system/." /opt/platypi/
  chmod -R a+rX /opt/platypi
  echo "[PlatyPi OS] Installed pre-built PlatyPi runtime to /opt/platypi"
fi

# Install udev rules for Heltec T114 v2 (Platypus / NaughtyPlatypusCompanion), BLE dongles & SDR
if [ -f "$BOOT_DIR/platypi_os/99-platypi-t114.rules" ]; then
  cp -f "$BOOT_DIR/platypi_os/99-platypi-t114.rules" /etc/udev/rules.d/99-platypi-t114.rules
  udevadm control --reload-rules || true
  udevadm trigger || true
fi

# Install systemd service
if [ -f "$BOOT_DIR/platypi_os/platypi.service" ]; then
  cp -f "$BOOT_DIR/platypi_os/platypi.service" /etc/systemd/system/platypi.service
fi

# Configure Raspberry Pi Touch Display 2 (7" DSI) auto-detect, rotation & touch matrix helper
if [ -f "$BOOT_DIR/config.txt" ] && ! grep -q "^display_auto_detect=1" "$BOOT_DIR/config.txt"; then
  printf '\n# PlatyPi OS — Enable Raspberry Pi Touch Display 2 (7" DSI + Goodix touch)\ndisplay_auto_detect=1\n' >> "$BOOT_DIR/config.txt"
fi
if [ -f "$BOOT_DIR/platypi_os/platypi-touch2-setup.sh" ]; then
  cp -f "$BOOT_DIR/platypi_os/platypi-touch2-setup.sh" /usr/local/bin/platypi-touch2-setup.sh
  chmod +x /usr/local/bin/platypi-touch2-setup.sh
fi
if [ -f "$BOOT_DIR/platypi_os/touch2.conf" ]; then
  mkdir -p /opt/platypi
  cp -f "$BOOT_DIR/platypi_os/touch2.conf" /opt/platypi/touch2.conf
fi

# Ensure Node.js, BlueZ, Ubertooth, gpsd, NetworkManager, touch utilities (wlr-randr/squeekboard), and passive tools are present (if online)
if ! command -v node >/dev/null 2>&1 || ! command -v wlr-randr >/dev/null 2>&1 || ! command -v ubertooth-util >/dev/null 2>&1; then
  echo "[PlatyPi OS] Installing Node.js, BlueZ, Ubertooth, gpsd, and Pi Touch Display 2 utilities..."
  apt-get update -qq || true
  apt-get install -y -qq nodejs npm bluez ubertooth libbtbb1 gpsd gpsd-clients usbutils wireless-tools network-manager tshark wlr-randr squeekboard || true
fi

# Add default user to dialout, bluetooth, plugdev, wireshark, input groups for non-root hardware & touch access
for u in pi platypi $(awk -F: '$3 >= 1000 && $3 < 65000 {print $1}' /etc/passwd); do
  if id "$u" >/dev/null 2>&1; then
    for grp in dialout bluetooth plugdev netdev wireshark input video; do
      getent group "$grp" >/dev/null 2>&1 && usermod -aG "$grp" "$u" || true
    done
    # Desktop shortcut & Chromium Touch Kiosk autostart (configured for Pi Touch Display 2 on Pi 5 / Pi 4)
    HOME_DIR="$(eval echo ~"$u")"
    if [ -d "$HOME_DIR" ]; then
      mkdir -p "$HOME_DIR/.config/autostart" "$HOME_DIR/Desktop"
      cat > "$HOME_DIR/.config/autostart/platypi-kiosk.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=PlatyPi OS Touch Cockpit
Exec=/bin/bash -c "sleep 3 && /usr/local/bin/platypi-touch2-setup.sh || true; [ -f /tmp/platypi-touch2.env ] && source /tmp/platypi-touch2.env; KURL=\"\${PLATYPI_TOUCH_URL:-http://localhost:3000/?touch=1}\"; SFLAG=\"\${PLATYPI_CHROMIUM_SCALE_FLAG:-}\"; (chromium-browser --kiosk --app=\"$KURL\" $SFLAG --touch-events=enabled --enable-pinch --overscroll-history-navigation=0 --noerrdialogs --disable-infobars || chromium --kiosk --app=\"$KURL\" $SFLAG --touch-events=enabled --enable-pinch --overscroll-history-navigation=0 --noerrdialogs --disable-infobars)"
X-GNOME-Autostart-enabled=true
EOF
      cp -f "$HOME_DIR/.config/autostart/platypi-kiosk.desktop" "$HOME_DIR/Desktop/PlatyPi-OS.desktop" || true
      chown -R "$u:$u" "$HOME_DIR/.config" "$HOME_DIR/Desktop" || true
    fi
  fi
done

systemctl daemon-reload
systemctl enable bluetooth.service || true
systemctl enable platypi.service || true
systemctl restart platypi.service || true

echo "[PlatyPi OS] First-boot setup complete! PlatyPi Touch Cockpit is live on http://localhost:3000/?touch=1"
`;

/**
 * Official Raspberry Pi Imager (Pi Flasher) v3 Custom OS Repository JSON.
 * Can be loaded directly via `rpi-imager --repo <url-to-platypi-rpi-imager.json>`
 * or paired with `Use custom` -> `PlatyPi-OS-RPi4-RPi5-arm64.img.xz`.
 */
export function buildRpiImagerManifestJson(options: {
  versionName: string;
  releaseDateIso?: string;
  imageDownloadUrl?: string;
  iconUrl?: string;
}): string {
  const releaseDate = (options.releaseDateIso ?? new Date().toISOString()).slice(0, 10);
  const imageUrl =
    options.imageDownloadUrl ??
    `https://github.com/YOUR-ORG/PlatyPi/releases/latest/download/${PLATYPI_RPI_IMAGE_FILENAME}`;
  const iconUrl = options.iconUrl ?? 'https://platypi.local/pwa-512x512.png';

  const manifest = {
    imager: {
      latest_version: '1.9.6',
      url: 'https://www.raspberrypi.com/software/',
    },
    os_list: [
      {
        name: `PlatyPi OS (${options.versionName}) — Pi 5 & Pi 4 (64-bit · 5" & 7" Pi Touch 2 Ready)`,
        description:
          'Bootable SD Card OS image for Raspberry Pi 5 and Raspberry Pi 4 (arm64). Pre-loaded with PlatyPi 6-Gotchi Cockpit, automatic 5-inch & 7-inch Raspberry Pi Touch Display 2 (DSI) rotation + HiDPI scaling + Touch Dock + On-Screen Keyboard, Multi-Source Sensor Fusion (Wi-Fi/BLE/GPS + Heltec T114 v2 Platypus & NaughtyPlatypusCompanion), and auto-start service on port 3000.',
        url: imageUrl,
        icon: iconUrl,
        release_date: releaseDate,
        extract_size: 3221225472,
        image_download_size: 734003200,
        init_format: 'systemd',
        devices: ['pi5-64bit', 'pi4-64bit'],
      },
    ],
  };

  return JSON.stringify(manifest, null, 2);
}

/**
 * Real Linux / WSL2 / GitHub Actions image builder script that takes official
 * Raspberry Pi OS (64-bit arm64 Bookworm — boots natively on BOTH Pi 5 & Pi 4),
 * mounts the boot + rootfs partitions, embeds the pre-built PlatyPi OS + udev rules +
 * systemd auto-boot service, and outputs PlatyPi-OS-RPi4-RPi5-arm64.img.xz
 * ready to flash directly in Raspberry Pi Imager ("Use custom").
 */
export function buildRpiImageGeneratorSh(versionName: string): string {
  return `#!/usr/bin/env bash
set -euo pipefail

# PlatyPi Bootable SD Card Image Builder for Raspberry Pi 5 & Raspberry Pi 4 (64-bit arm64)
# Output: ${PLATYPI_RPI_IMAGE_FILENAME} -> Flash directly in Raspberry Pi Imager ("Use custom")!
# Requirements (Linux / WSL2 Ubuntu / GitHub Actions): curl, xz-utils, parted, losetup, e2fsprogs, gdisk, kpartx

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
WORK_DIR="\${WORK_DIR:-$SCRIPT_DIR/work}"
OUT_DIR="\${OUT_DIR:-$SCRIPT_DIR/out}"
BASE_URL="\${RPI_OS_BASE_URL:-https://downloads.raspberrypi.com/raspios_lite_arm64_latest}"
OUT_IMG="$OUT_DIR/PlatyPi-OS-RPi4-RPi5-arm64.img"
OUT_XZ="$OUT_DIR/${PLATYPI_RPI_IMAGE_FILENAME}"
KEEP_BASE_CACHE="\${KEEP_BASE_CACHE:-0}"
EXPAND_MB="\${EXPAND_MB:-768}"

if [ "$(id -u)" -ne 0 ]; then
  echo "[!] Run with sudo: sudo bash build-platypi-rpi-image.sh"
  exit 1
fi

for req_bin in curl xz parted losetup e2fsck resize2fs mount umount sha256sum; do
  if ! command -v "$req_bin" >/dev/null 2>&1; then
    echo "[!] Missing required tool: $req_bin"
    exit 1
  fi
done

if [ ! -d "$SCRIPT_DIR/platypi_system" ]; then
  echo "[!] Missing $SCRIPT_DIR/platypi_system — extract the full ${PLATYPI_RPI_SD_KIT_FILENAME} first."
  exit 1
fi

mkdir -p "$WORK_DIR" "$OUT_DIR"

echo "[1/6] Downloading official Raspberry Pi OS 64-bit (Pi 5 + Pi 4 unified arm64 kernel)..."
if [ ! -f "$WORK_DIR/raspios-base.img.xz" ]; then
  curl -fL --retry 5 --retry-delay 5 --retry-all-errors --connect-timeout 30 "$BASE_URL" -o "$WORK_DIR/raspios-base.img.xz"
fi
echo "      Verifying base image archive integrity..."
xz -t "$WORK_DIR/raspios-base.img.xz"

echo "[2/6] Decompressing base image & expanding rootfs (+\${EXPAND_MB} MB for PlatyPi + tools)..."
rm -f "$WORK_DIR/raspios-base.img" "$OUT_IMG"
if [ "$KEEP_BASE_CACHE" = "1" ]; then
  xz -dkf "$WORK_DIR/raspios-base.img.xz"
else
  xz -df "$WORK_DIR/raspios-base.img.xz"
fi
mv -f "$WORK_DIR/raspios-base.img" "$OUT_IMG"
truncate -s +"$EXPAND_MB"M "$OUT_IMG"

if command -v sgdisk >/dev/null 2>&1 && parted -s "$OUT_IMG" print 2>/dev/null | grep -qi "Partition Table: gpt"; then
  echo "      GPT table detected — relocating backup header to end of image..."
  sgdisk -e "$OUT_IMG" || true
fi

if ! parted -s "$OUT_IMG" resizepart 2 100%; then
  echo "      parted resizepart failed; attempting sfdisk fallback..."
  if command -v sfdisk >/dev/null 2>&1; then
    echo ", +" | sfdisk --no-reread -N 2 "$OUT_IMG"
  else
    exit 1
  fi
fi

parted -s "$OUT_IMG" unit MiB print || true

LOOP_DEV=""
BOOT_PART=""
ROOT_PART=""
USED_KPARTX=0

cleanup() {
  sync || true
  umount "$WORK_DIR/mnt/boot" 2>/dev/null || true
  umount "$WORK_DIR/mnt/root" 2>/dev/null || true
  if [ "$USED_KPARTX" = "1" ] && [ -n "$LOOP_DEV" ] && command -v kpartx >/dev/null 2>&1; then
    kpartx -d "$LOOP_DEV" 2>/dev/null || true
  fi
  if [ -n "$LOOP_DEV" ]; then
    losetup -d "$LOOP_DEV" 2>/dev/null || true
  fi
}
trap cleanup EXIT

LOOP_DEV="$(losetup --find --show --partscan "$OUT_IMG")"
for i in $(seq 1 15); do
  partprobe "$LOOP_DEV" 2>/dev/null || true
  partx -u "$LOOP_DEV" 2>/dev/null || true
  udevadm settle 2>/dev/null || true
  if [ -b "\${LOOP_DEV}p1" ] && [ -b "\${LOOP_DEV}p2" ]; then
    BOOT_PART="\${LOOP_DEV}p1"
    ROOT_PART="\${LOOP_DEV}p2"
    break
  fi
  sleep 1
done

if [ -z "$ROOT_PART" ] && command -v kpartx >/dev/null 2>&1; then
  echo "      Loop partition nodes absent — falling back to kpartx..."
  kpartx -av "$LOOP_DEV"
  USED_KPARTX=1
  LOOP_NAME="$(basename "$LOOP_DEV")"
  for i in $(seq 1 10); do
    if [ -b "/dev/mapper/\${LOOP_NAME}p1" ] && [ -b "/dev/mapper/\${LOOP_NAME}p2" ]; then
      BOOT_PART="/dev/mapper/\${LOOP_NAME}p1"
      ROOT_PART="/dev/mapper/\${LOOP_NAME}p2"
      break
    fi
    sleep 1
  done
fi

if [ -z "$BOOT_PART" ] || [ -z "$ROOT_PART" ]; then
  echo "[!] Could not detect boot/root partitions on $LOOP_DEV."
  ls -la /dev/loop* /dev/mapper 2>/dev/null || true
  exit 1
fi

FSCK_RC=0
e2fsck -fy "$ROOT_PART" || FSCK_RC=$?
if [ "$FSCK_RC" -ge 4 ]; then
  echo "[!] e2fsck reported unrecoverable errors (exit code $FSCK_RC) on $ROOT_PART."
  exit "$FSCK_RC"
fi
resize2fs "$ROOT_PART"

mkdir -p "$WORK_DIR/mnt/boot" "$WORK_DIR/mnt/root"
mount "$BOOT_PART" "$WORK_DIR/mnt/boot"
mount "$ROOT_PART" "$WORK_DIR/mnt/root"

echo "[3/6] Injecting pre-built PlatyPi OS (${versionName}) into /opt/platypi..."
mkdir -p "$WORK_DIR/mnt/root/opt/platypi"
cp -Rf "$SCRIPT_DIR/platypi_system/." "$WORK_DIR/mnt/root/opt/platypi/"
chmod -R a+rX "$WORK_DIR/mnt/root/opt/platypi"

echo "[4/6] Installing Heltec T114 v2 udev rules, systemd auto-boot & first-boot provisioner..."
mkdir -p "$WORK_DIR/mnt/root/etc/udev/rules.d" "$WORK_DIR/mnt/root/etc/systemd/system/multi-user.target.wants"
cp -f "$SCRIPT_DIR/platypi_os/99-platypi-t114.rules" "$WORK_DIR/mnt/root/etc/udev/rules.d/99-platypi-t114.rules"
cp -f "$SCRIPT_DIR/platypi_os/platypi.service" "$WORK_DIR/mnt/root/etc/systemd/system/platypi.service"
ln -sf /etc/systemd/system/platypi.service "$WORK_DIR/mnt/root/etc/systemd/system/multi-user.target.wants/platypi.service"

mkdir -p "$WORK_DIR/mnt/boot/platypi_os" "$WORK_DIR/mnt/root/usr/local/bin"
cp -f "$SCRIPT_DIR/platypi_os/platypi-firstrun.sh" "$WORK_DIR/mnt/boot/platypi-firstrun.sh"
cp -f "$SCRIPT_DIR/platypi_os/99-platypi-t114.rules" "$WORK_DIR/mnt/boot/platypi_os/"
cp -f "$SCRIPT_DIR/platypi_os/platypi.service" "$WORK_DIR/mnt/boot/platypi_os/"
cp -f "$SCRIPT_DIR/platypi_os/touch2.conf" "$WORK_DIR/mnt/boot/platypi_os/"
cp -f "$SCRIPT_DIR/platypi_os/platypi-touch2-setup.sh" "$WORK_DIR/mnt/boot/platypi_os/"
cp -f "$SCRIPT_DIR/platypi_os/platypi-touch2-setup.sh" "$WORK_DIR/mnt/root/usr/local/bin/platypi-touch2-setup.sh"
chmod +x "$WORK_DIR/mnt/boot/platypi-firstrun.sh" "$WORK_DIR/mnt/root/usr/local/bin/platypi-touch2-setup.sh"

# Enable automatic Pi Touch Display 2 (5" & 7" DSI) hardware probe in config.txt
if [ -f "$WORK_DIR/mnt/boot/config.txt" ] && ! grep -q "^display_auto_detect=1" "$WORK_DIR/mnt/boot/config.txt"; then
  printf '\n# PlatyPi OS — Enable Raspberry Pi Touch Display 2 (5" & 7" DSI)\ndisplay_auto_detect=1\n' >> "$WORK_DIR/mnt/boot/config.txt"
fi

# Create one-shot first-boot systemd unit so Node.js, BlueZ & kiosk finish automatically on Pi 5 / Pi 4 boot
cat > "$WORK_DIR/mnt/root/etc/systemd/system/platypi-firstboot.service" <<'UNIT'
[Unit]
Description=PlatyPi OS First-Boot Provisioner (Pi 5 / Pi 4)
After=network-online.target
Wants=network-online.target
ConditionPathExists=!/opt/platypi/.firstboot-done

[Service]
Type=oneshot
ExecStart=/bin/sh -c 'if [ -f /boot/firmware/platypi-firstrun.sh ]; then exec /bin/bash /boot/firmware/platypi-firstrun.sh; elif [ -f /boot/platypi-firstrun.sh ]; then exec /bin/bash /boot/platypi-firstrun.sh; fi'
ExecStartPost=/usr/bin/touch /opt/platypi/.firstboot-done
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
UNIT
ln -sf /etc/systemd/system/platypi-firstboot.service "$WORK_DIR/mnt/root/etc/systemd/system/multi-user.target.wants/platypi-firstboot.service"

# Enable SSH cleanly on Pi 5 & Pi 4 boot partition
touch "$WORK_DIR/mnt/boot/ssh"

echo "[5/6] Unmounting image partitions..."
sync
umount "$WORK_DIR/mnt/boot"
umount "$WORK_DIR/mnt/root"
if [ "$USED_KPARTX" = "1" ] && command -v kpartx >/dev/null 2>&1; then
  kpartx -d "$LOOP_DEV" || true
fi
losetup -d "$LOOP_DEV"
LOOP_DEV=""
trap - EXIT

echo "[6/6] Compressing bootable image to $OUT_XZ for Raspberry Pi Imager..."
xz -T0 -6 --memlimit-compress=75% -f "$OUT_IMG"
(cd "$OUT_DIR" && sha256sum "$(basename "$OUT_XZ")") > "$OUT_DIR/SHA256SUMS.txt"
chmod -R a+rX "$OUT_DIR"

echo "============================================================"
echo "  SUCCESS! Bootable Pi 5 / Pi 4 SD Card Image ready:"
echo "  $OUT_XZ"
echo "  Open Raspberry Pi Imager -> Choose OS -> Use custom -> select this .img.xz!"
echo "============================================================"
`;
}

/**
 * Zero-Wait Windows PowerShell SD Card Overlay Injector:
 * Run immediately after flashing Raspberry Pi OS (64-bit) in Raspberry Pi Imager.
 * Copies PlatyPi + first-boot auto-installer straight onto the mounted bootfs SD card!
 */
export function buildRpiSdOverlayPs1(versionName: string): string {
  return `# PlatyPi Zero-Wait SD Card Injector for Raspberry Pi 5 & Pi 4 (Windows)
# Run right after flashing Raspberry Pi OS (64-bit) in Raspberry Pi Imager!
param(
  [string]$SdDrive = ""
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not $SdDrive) {
  $bootVol = Get-Volume | Where-Object { $_.FileSystemLabel -match "^bootfs$|^boot$" -and $_.DriveLetter } | Select-Object -First 1
  if ($bootVol) {
    $SdDrive = "$($bootVol.DriveLetter):"
  } else {
    $SdDrive = Read-Host "Enter the drive letter of your Raspberry Pi SD card (bootfs), e.g. E:"
  }
}
$SdDrive = $SdDrive.TrimEnd('\\')

if (-not (Test-Path "$SdDrive\\config.txt")) {
  Write-Error "Could not find config.txt on $SdDrive. Make sure you flashed Raspberry Pi OS (64-bit) in Raspberry Pi Imager first and re-inserted the SD card."
  exit 1
}

Write-Host "[PlatyPi OS] Injecting PlatyPi (${versionName}) onto Raspberry Pi SD card ($SdDrive)..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path "$SdDrive\\platypi_system", "$SdDrive\\platypi_os" | Out-Null
Copy-Item -Recurse -Force "$ScriptDir\\platypi_system\\*" "$SdDrive\\platypi_system\\"
Copy-Item -Force "$ScriptDir\\platypi_os\\99-platypi-t114.rules" "$SdDrive\\platypi_os\\"
Copy-Item -Force "$ScriptDir\\platypi_os\\platypi.service" "$SdDrive\\platypi_os\\"
Copy-Item -Force "$ScriptDir\\platypi_os\\touch2.conf" "$SdDrive\\platypi_os\\"
Copy-Item -Force "$ScriptDir\\platypi_os\\platypi-touch2-setup.sh" "$SdDrive\\platypi_os\\"
Copy-Item -Force "$ScriptDir\\platypi_os\\platypi-firstrun.sh" "$SdDrive\\platypi-firstrun.sh"

# Wire Raspberry Pi OS first-boot runner via firstrun.sh if absent
if (-not (Test-Path "$SdDrive\\firstrun.sh")) {
  Copy-Item -Force "$ScriptDir\\platypi_os\\platypi-firstrun.sh" "$SdDrive\\firstrun.sh"
  $cmdlinePath = "$SdDrive\\cmdline.txt"
  if (Test-Path $cmdlinePath) {
    $cmd = (Get-Content $cmdlinePath -Raw).Trim()
    if ($cmd -notmatch "systemd\\.run=/boot/firmware/firstrun\\.sh") {
      "$cmd systemd.run=/boot/firmware/firstrun.sh systemd.run_success_action=reboot systemd.unit=kernel-command-line.target" | Set-Content -NoNewline -Encoding Ascii $cmdlinePath
    }
  }
}

Write-Host ""
Write-Host "SUCCESS! Safely eject $SdDrive and insert the SD card into your Raspberry Pi 5 or Pi 4." -ForegroundColor Green
Write-Host "On first boot, PlatyPi OS will auto-install to /opt/platypi, configure Heltec T114 v2 udev rules, and start on http://localhost:3000!" -ForegroundColor Green
`;
}

/**
 * Zero-Wait Linux / macOS SD Card Overlay Injector for Raspberry Pi 5 & Pi 4.
 */
export function buildRpiSdOverlaySh(versionName: string): string {
  return `#!/usr/bin/env bash
set -euo pipefail

# PlatyPi Zero-Wait SD Card Injector for Raspberry Pi 5 & Pi 4 (Linux / macOS)
# Run right after flashing Raspberry Pi OS (64-bit) in Raspberry Pi Imager!

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BOOT_MNT="\${1:-}"

if [ -z "$BOOT_MNT" ]; then
  for cand in "/Volumes/bootfs" "/Volumes/boot" "/media/$USER/bootfs" "/media/$USER/boot" "/run/media/$USER/bootfs"; do
    if [ -f "$cand/config.txt" ]; then
      BOOT_MNT="$cand"
      break
    fi
  done
fi

if [ -z "$BOOT_MNT" ] || [ ! -f "$BOOT_MNT/config.txt" ]; then
  echo "Usage: bash flash-sd-overlay.sh /path/to/bootfs"
  echo "[!] Could not auto-locate Raspberry Pi SD card bootfs partition (missing config.txt)."
  exit 1
fi

echo "[PlatyPi OS] Injecting PlatyPi (${versionName}) onto $BOOT_MNT..."
mkdir -p "$BOOT_MNT/platypi_system" "$BOOT_MNT/platypi_os"
cp -Rf "$SCRIPT_DIR/platypi_system/." "$BOOT_MNT/platypi_system/"
cp -f "$SCRIPT_DIR/platypi_os/99-platypi-t114.rules" "$BOOT_MNT/platypi_os/"
cp -f "$SCRIPT_DIR/platypi_os/platypi.service" "$BOOT_MNT/platypi_os/"
cp -f "$SCRIPT_DIR/platypi_os/touch2.conf" "$BOOT_MNT/platypi_os/"
cp -f "$SCRIPT_DIR/platypi_os/platypi-touch2-setup.sh" "$BOOT_MNT/platypi_os/"
cp -f "$SCRIPT_DIR/platypi_os/platypi-firstrun.sh" "$BOOT_MNT/platypi-firstrun.sh"

if [ ! -f "$BOOT_MNT/firstrun.sh" ]; then
  cp -f "$SCRIPT_DIR/platypi_os/platypi-firstrun.sh" "$BOOT_MNT/firstrun.sh"
  if [ -f "$BOOT_MNT/cmdline.txt" ] && ! grep -q "firstrun.sh" "$BOOT_MNT/cmdline.txt"; then
    CMD="$(tr -d '\\r\\n' < "$BOOT_MNT/cmdline.txt")"
    printf '%s systemd.run=/boot/firmware/firstrun.sh systemd.run_success_action=reboot systemd.unit=kernel-command-line.target\\n' "$CMD" > "$BOOT_MNT/cmdline.txt"
  fi
fi

sync
echo "SUCCESS! Safely eject $BOOT_MNT and insert the SD card into your Raspberry Pi 5 or Pi 4."
`;
}

/**
 * GitHub Actions workflow that automatically builds the standalone bootable
 * PlatyPi-OS-RPi4-RPi5-arm64.img.xz image + Raspberry Pi Imager manifest on every release.
 */
export function buildRpiGithubWorkflowYml(): string {
  return `name: Build PlatyPi Bootable SD Card OS Image (Pi 5 & Pi 4)

on:
  workflow_dispatch:
  push:
    branches:
      - main
      - master
    tags:
      - 'v*'

permissions:
  contents: write

jobs:
  build-rpi-image:
    runs-on: ubuntu-latest
    timeout-minutes: 45
    env:
      NODE_OPTIONS: --max-old-space-size=4096
    steps:
      - name: Checkout PlatyPi
        uses: actions/checkout@v4

      - name: Setup Node.js 22
        uses: actions/setup-node@v4
        with:
          node-version: '22'

      - name: Check available runner disk space
        run: df -h

      - name: Install dependencies & build PlatyPi release bundle
        run: |
          if [ -f package-lock.json ]; then
            npm ci --no-audit --no-fund
          else
            npm install --no-audit --no-fund
          fi
          npm run build
          test -f releases/${PLATYPI_RPI_SD_KIT_FILENAME}
          ls -lh releases/

      - name: Install Raspberry Pi OS image tooling
        run: |
          sudo apt-get update
          sudo apt-get install -y --no-install-recommends curl xz-utils parted e2fsprogs unzip gdisk kpartx

      - name: Build bootable PlatyPi-OS-RPi4-RPi5-arm64.img.xz
        run: |
          sudo rm -rf /tmp/platypi-sd-kit
          mkdir -p /tmp/platypi-sd-kit
          unzip -oq releases/${PLATYPI_RPI_SD_KIT_FILENAME} -d /tmp/platypi-sd-kit
          sudo bash /tmp/platypi-sd-kit/build-platypi-rpi-image.sh
          sudo rm -rf /tmp/platypi-sd-kit/work
          sudo chmod -R a+rX /tmp/platypi-sd-kit/out
          ls -lh /tmp/platypi-sd-kit/out/

      - name: Upload Bootable Pi 5 / Pi 4 SD Card Image & Synchronized OS Releases
        uses: actions/upload-artifact@v4
        with:
          name: PlatyPi-OS-RPi4-RPi5-arm64-SD-Image
          if-no-files-found: error
          compression-level: 0
          retention-days: 14
          path: |
            /tmp/platypi-sd-kit/out/${PLATYPI_RPI_IMAGE_FILENAME}
            /tmp/platypi-sd-kit/out/SHA256SUMS.txt
            releases/*
`;
}

export function buildRpiSdCardReadmeTxt(versionName: string): string {
  return `===============================================================================
  PlatyPi OS (${versionName}) — Raspberry Pi 5 & Raspberry Pi 4 Bootable SD Card Kit
===============================================================================

Supports BOTH Raspberry Pi 5 (BCM2712) and Raspberry Pi 4 (BCM2711) using a
unified 64-bit arm64 Raspberry Pi OS Bookworm boot image!

Pre-configured out of the box on SD card boot:
  - PlatyPi 6-Gotchi Defensive Cockpit auto-starts on boot (http://localhost:3000/?touch=1)
  - Raspberry Pi Touch Display 2 (BOTH 5" & 7" 720x1280 DSI) ready: display_auto_detect=1,
    automatic landscape rotation, automatic 1.35x HiDPI scaling for the denser 5" panel
    (1.0x crisp native on 7"), editable platypi_os/touch2.conf (PANEL_SIZE=auto|5|7),
    thumb-sized bottom Touch Control Dock, swipe tab switching, and built-in On-Screen Keyboard
  - Multi-Source Sensor Fusion (Pi internal Wi-Fi/BLE + USB Wi-Fi/BLE dongles + Heltec T114 v2)
  - udev rules (/etc/udev/rules.d/99-platypi-t114.rules) binding Heltec T114 v2
    (Platypus & NaughtyPlatypusCompanion firmware) to /dev/platypi-t114
  - Full-screen Chromium Touch Kiosk autostart (--touch-events=enabled --enable-pinch)

-------------------------------------------------------------------------------
METHOD A — INSTANT FLASH WITH RASPBERRY PI IMAGER (Works today on Win/Mac/Linux)
-------------------------------------------------------------------------------
1. Open Raspberry Pi Imager ("Pi Flasher"):
   - Choose Device: Raspberry Pi 5 or Raspberry Pi 4
   - Choose OS: Raspberry Pi OS (64-bit) or Raspberry Pi OS Lite (64-bit)
   - Choose Storage: Your microSD card -> Click Next & configure Wi-Fi/user -> Flash!
2. Re-insert the flashed microSD card into your PC (it appears as "bootfs").
3. Inject PlatyPi OS directly onto the SD card:
   - Windows (PowerShell):  powershell -ExecutionPolicy Bypass -File .\\flash-sd-overlay.ps1
   - Linux / macOS:         bash ./flash-sd-overlay.sh
4. Safely eject the SD card, insert it into your Raspberry Pi 5 or Pi 4, and power on!
   PlatyPi OS installs itself to /opt/platypi on first boot and starts automatically.

-------------------------------------------------------------------------------
METHOD B — BUILD STANDALONE .img.xz FOR RASPBERRY PI IMAGER ("Use custom")
-------------------------------------------------------------------------------
Want a single self-contained "${PLATYPI_RPI_IMAGE_FILENAME}" file you can select
directly inside Raspberry Pi Imager -> Choose OS -> Use custom?

  Option 1 (Linux / WSL2 Ubuntu):
    sudo bash ./build-platypi-rpi-image.sh
    -> Outputs: ./out/${PLATYPI_RPI_IMAGE_FILENAME}

  Option 2 (Zero local Linux needed — GitHub Actions):
    Push this repo to GitHub -> Actions -> "Build PlatyPi Bootable SD Card OS Image"
    -> Download ${PLATYPI_RPI_IMAGE_FILENAME} from the workflow artifact!

Then open Raspberry Pi Imager -> Choose OS -> Use custom -> pick
${PLATYPI_RPI_IMAGE_FILENAME} -> Write to SD Card -> insert into Pi 5 or Pi 4!
`;
}

export function buildRpiSdKitEntries(
  versionName: string,
  portableSystemEntries: readonly ZipInputEntry[]
): ZipInputEntry[] {
  return [
    { path: 'README-PI4-PI5-SD-IMAGE.txt', content: toWindowsCrlf(buildRpiSdCardReadmeTxt(versionName)) },
    { path: PLATYPI_RPI_IMAGER_MANIFEST_FILENAME, content: buildRpiImagerManifestJson({ versionName }) },
    { path: 'build-platypi-rpi-image.sh', content: buildRpiImageGeneratorSh(versionName) },
    { path: 'flash-sd-overlay.sh', content: buildRpiSdOverlaySh(versionName) },
    { path: 'flash-sd-overlay.ps1', content: toWindowsCrlf(buildRpiSdOverlayPs1(versionName)) },
    { path: 'platypi_os/99-platypi-t114.rules', content: PLATYPI_T114_UDEV_RULES },
    { path: 'platypi_os/platypi.service', content: PLATYPI_SYSTEMD_SERVICE },
    { path: 'platypi_os/touch2.conf', content: PLATYPI_TOUCH2_CONFIG },
    { path: 'platypi_os/platypi-touch2-setup.sh', content: PLATYPI_TOUCH2_SETUP_SH },
    { path: 'platypi_os/platypi-firstrun.sh', content: PLATYPI_FIRSTRUN_SH },
    { path: 'github-workflow/build-rpi-sd-image.yml', content: buildRpiGithubWorkflowYml() },
    ...portableSystemEntries,
  ];
}
