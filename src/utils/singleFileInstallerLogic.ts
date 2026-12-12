import { buildNativeWindowsExe } from './winPeBuilder.ts';
import { DEFAULT_ANDROID_SHARED_URL } from './androidPackagingLogic.ts';

export type BaseInstallerOs =
  | 'windows'
  | 'macos'
  | 'kali'
  | 'parrot'
  | 'pios'
  | 'android';

export interface InstallerOsDescriptor {
  id: BaseInstallerOs;
  name: string;
  shortLabel: string;
  subtitle: string;
  filename: string;
  buttonLabel: string;
  flashLaunchCommand: string;
  runHint: string;
  badge: string;
}

export const PAYLOAD_MARKER = '__PLATYPI_PAYLOAD_BEGIN__';

export const INSTALLER_OS_CATALOG: InstallerOsDescriptor[] = [
  {
    id: 'windows',
    name: 'Windows 11',
    shortLabel: 'Windows 11',
    subtitle: 'Single native PlatyPi.exe binary (no .bat or ZIP extraction)',
    filename: 'PlatyPi.exe',
    buttonLabel: 'Download PlatyPi.exe',
    flashLaunchCommand:
      "powershell -NoP -C \"(@(Get-PSDrive -PSProvider FileSystem | Select -Expand Root | Join-Path -ChildPath 'PlatyPi*.exe') + @(Get-PSDrive -PSProvider FileSystem | Select -Expand Root | Join-Path -ChildPath 'PlatyPi\\PlatyPi*.exe') + @('~\\Downloads\\PlatyPi*.exe')) | Get-Item -EA 0 | Select -First 1 | Tee -Var f | Out-Null; if(Get-Variable f -ValueOnly -EA 0){ Unblock-File -LiteralPath (@(Get-Variable f -ValueOnly)[0].FullName) -EA 0; & (@(Get-Variable f -ValueOnly)[0].FullName) }else{ Write-Host 'PlatyPi.exe not found on USB or Downloads. Click Download PlatyPi.exe in your browser first, then re-run.' -ForegroundColor Yellow }\"",
    runHint:
      'Step 1: Click Download PlatyPi.exe (or copy it onto your USB drive). Step 2: Double-click PlatyPi.exe, or run the command below in PowerShell, CMD, or Win+R.',
    badge: 'Win11 / Win10 x64',
  },
  {
    id: 'macos',
    name: 'Apple macOS',
    shortLabel: 'macOS',
    subtitle: 'Single launcher for Intel & Apple Silicon (M1–M4)',
    filename: 'PlatyPi-macOS.command',
    buttonLabel: 'Download PlatyPi-macOS.command',
    flashLaunchCommand:
      'f=$(ls /Volumes/*/PlatyPi-macOS*.command /Volumes/*/PlatyPi/PlatyPi-macOS*.command ~/Downloads/PlatyPi-macOS*.command /Volumes/*/1-START-PLATYPI-MACOS.command 2>/dev/null | head -n1); [ -n "$f" ] && bash "$f" || echo "Place PlatyPi-macOS.command on your USB drive or in Downloads and re-run."',
    runHint:
      'Copy PlatyPi-macOS.command onto your flash drive and double-click it, or paste the one-line command below in Terminal.',
    badge: 'Intel & Apple Silicon',
  },
  {
    id: 'kali',
    name: 'Kali Linux',
    shortLabel: 'Kali Linux',
    subtitle: 'Runs straight off USB over Live Kali or installed Kali',
    filename: 'PlatyPi-Kali.run',
    buttonLabel: 'Download PlatyPi-Kali.run',
    flashLaunchCommand:
      'f=$(find /media /run/media /mnt ~/Downloads -maxdepth 4 -type f \\( -name \'PlatyPi-Kali*.run\' -o -name \'PlatyPi*.run\' -o -name \'1-START-PLATYPI-LINUX.sh\' \\) 2>/dev/null | head -n1); [ -n "$f" ] && bash "$f" || echo "Place PlatyPi-Kali.run on your USB drive or in Downloads and re-run."',
    runHint:
      'Drop PlatyPi-Kali.run on your USB drive and paste the command below in Kali Terminal to launch over the OS.',
    badge: 'Kali x64 / ARM64',
  },
  {
    id: 'parrot',
    name: 'Parrot OS',
    shortLabel: 'Parrot OS',
    subtitle: 'Runs straight off USB on Parrot Security & Home',
    filename: 'PlatyPi-Parrot.run',
    buttonLabel: 'Download PlatyPi-Parrot.run',
    flashLaunchCommand:
      'f=$(find /media /run/media /mnt ~/Downloads -maxdepth 4 -type f \\( -name \'PlatyPi-Parrot*.run\' -o -name \'PlatyPi*.run\' -o -name \'1-START-PLATYPI-LINUX.sh\' \\) 2>/dev/null | head -n1); [ -n "$f" ] && bash "$f" || echo "Place PlatyPi-Parrot.run on your USB drive or in Downloads and re-run."',
    runHint:
      'Drop PlatyPi-Parrot.run on your USB drive and paste the command below in Parrot Terminal to launch immediately.',
    badge: 'Parrot x64 / ARM64',
  },
  {
    id: 'pios',
    name: 'Raspberry Pi OS',
    shortLabel: 'Pi OS',
    subtitle: 'Native ARM64 & ARMv7 launcher for Pi 5 / Pi 4 / Pi 400',
    filename: 'PlatyPi-PiOS.run',
    buttonLabel: 'Download PlatyPi-PiOS.run',
    flashLaunchCommand:
      'f=$(find /media /run/media /mnt ~/Downloads -maxdepth 4 -type f \\( -name \'PlatyPi-PiOS*.run\' -o -name \'PlatyPi*.run\' -o -name \'1-START-PLATYPI-LINUX.sh\' \\) 2>/dev/null | head -n1); [ -n "$f" ] && bash "$f" || echo "Place PlatyPi-PiOS.run on your USB drive or in Downloads and re-run."',
    runHint:
      'Plug your flash drive into your Raspberry Pi and run the single command below in Terminal.',
    badge: 'ARM64 / ARMv7',
  },
  {
    id: 'android',
    name: 'Android (Termux)',
    shortLabel: 'Android',
    subtitle: 'One-step Termux installer + local app launcher',
    filename: 'PlatyPi-Termux.sh',
    buttonLabel: 'Download PlatyPi-Termux.sh',
    flashLaunchCommand: buildAndroidFlashLaunchCommand(DEFAULT_ANDROID_SHARED_URL),
    runHint:
      'Open Termux (F-Droid / GitHub) and paste this single command — it fetches the latest launcher when online or runs straight off your Downloads/USB drive offline.',
    badge: 'Termux & WebAPK',
  },
];

export function buildAndroidFlashLaunchCommand(primaryOrigin?: string): string {
  const candidates: string[] = [];
  const cleanPrimary = String(primaryOrigin ?? '').trim().replace(/\/+$/, '');
  if (cleanPrimary && /^https?:\/\//i.test(cleanPrimary) && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanPrimary)) {
    candidates.push(`${cleanPrimary}/api/installer/android`);
  }
  const sharedEndpoint = `${DEFAULT_ANDROID_SHARED_URL}/api/installer/android`;
  if (!candidates.includes(sharedEndpoint)) {
    candidates.push(sharedEndpoint);
  }
  const urlList = candidates.map((u) => `'${u.replace(/'/g, '')}'`).join(' ');
  return `s=""; if command -v curl >/dev/null 2>&1; then for u in ${urlList}; do curl -fsSL --connect-timeout 8 "$u" -o "$HOME/PlatyPi-Termux.sh" 2>/dev/null && head -n1 "$HOME/PlatyPi-Termux.sh" 2>/dev/null | grep -q '^#!' && s="$HOME/PlatyPi-Termux.sh" && break; done; [ -n "$s" ] || rm -f "$HOME/PlatyPi-Termux.sh"; fi; if [ -z "$s" ]; then [ -d ~/storage/downloads ] || termux-setup-storage; s=$(find ~/storage/downloads ~/storage/shared/Download /sdcard/Download /storage/emulated/0/Download "$HOME" -maxdepth 3 -type f \\( -name 'PlatyPi-Termux*.sh*' -o -name 'PlatyPi-Installer-Android*.sh*' -o -name 'start-platypi-termux.sh' \\) 2>/dev/null | head -n1); [ -n "$s" ] || s=$(ls /storage/*/PlatyPi-Termux*.sh* /storage/*/PlatyPi/PlatyPi-Termux*.sh* 2>/dev/null | head -n1); fi; [ -n "$s" ] && bash "$s" || echo "Download PlatyPi-Termux.sh in Chrome or allow Termux Storage for Downloads/USB, then re-run."`;
}

export function detectVisitorBaseOs(userAgent = '', platform = ''): BaseInstallerOs {
  const ua = `${userAgent} ${platform}`.toLowerCase();
  if (/android/.test(ua)) return 'android';
  if (/win32|win64|windows|wow64/.test(ua)) return 'windows';
  if (/macintosh|mac os x|macintel|darwin/.test(ua) && !/iphone|ipad|ipod/.test(ua)) {
    return 'macos';
  }
  if (/kali/.test(ua)) return 'kali';
  if (/parrot/.test(ua)) return 'parrot';
  if (/raspbian|raspberry|armv7l|aarch64.*linux/.test(ua)) return 'pios';
  if (/linux|x11|ubuntu|debian/.test(ua)) return 'kali';
  return 'windows';
}

export function normalizeInstallerOs(raw: string | undefined): BaseInstallerOs | null {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v === 'win' || v === 'win11' || v === 'windows' || v === 'exe' || v === 'bat') {
    return 'windows';
  }
  if (v === 'mac' || v === 'macos' || v === 'apple' || v === 'darwin' || v === 'command') {
    return 'macos';
  }
  if (v === 'kali' || v === 'linux' || v === 'run') return 'kali';
  if (v === 'parrot' || v === 'parrotos') return 'parrot';
  if (v === 'pi' || v === 'pios' || v === 'raspberry' || v === 'rpi' || v === 'pi5') {
    return 'pios';
  }
  if (v === 'android' || v === 'termux' || v === 'apk') return 'android';
  return null;
}

export function chunkBase64(data: Uint8Array, eol: '\n' | '\r\n' = '\n', lineWidth = 76): string {
  const b64 = Buffer.from(data).toString('base64');
  if (!b64) return '';
  const chunks: string[] = [];
  for (let i = 0; i < b64.length; i += lineWidth) {
    chunks.push(b64.slice(i, i + lineWidth));
  }
  return chunks.join(eol);
}

const MACOS_USB_STUB = `#!/usr/bin/env bash
set -euo pipefail

echo "=============================================================="
echo "  PLATYPI - macOS FLASH DRIVE LAUNCHER"
echo "=============================================================="
echo ""

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
HOME_DIR="$HOME/Library/Application Support/PlatyPi"
NODE_DIR="$HOME_DIR/node"
APP_BUNDLE="$HOME/Applications/PlatyPi.app"

if [ -f "$SCRIPT_DIR/platypi_system/portable-server.mjs" ] && [ -f "$SCRIPT_DIR/platypi_system/dist/index.html" ]; then
  SYS_DIR="$SCRIPT_DIR/platypi_system"
else
  if touch "$SCRIPT_DIR/.platypi_write_test" 2>/dev/null; then
    rm -f "$SCRIPT_DIR/.platypi_write_test"
    INSTALL_DIR="$SCRIPT_DIR"
  else
    INSTALL_DIR="$HOME_DIR"
  fi
  SYS_DIR="$INSTALL_DIR/platypi_system"
  mkdir -p "$INSTALL_DIR"
  if ! grep -q "^${PAYLOAD_MARKER}$" "$0" 2>/dev/null; then
    echo "[!] Missing platypi_system folder next to $0 and no embedded bundle."
    exit 1
  fi
  echo "[1/3] Extracting PlatyPi onto $INSTALL_DIR..."
  TMP_ZIP="$(mktemp /tmp/platypi_pkg.XXXXXX.zip)"
  trap 'rm -f "$TMP_ZIP"' EXIT
  awk -v m="${PAYLOAD_MARKER}" 'found{print} $0==m{found=1}' "$0" | (base64 -D 2>/dev/null || base64 --decode) > "$TMP_ZIP"
  unzip -qo "$TMP_ZIP" -d "$INSTALL_DIR"
fi

echo "[2/3] Checking Node.js runtime..."
NODE_BIN="$(command -v node 2>/dev/null || true)"
NODE_MAJOR=0
if [ -n "$NODE_BIN" ]; then
  NODE_MAJOR="$("$NODE_BIN" -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
fi
if [ "$NODE_MAJOR" -lt 18 ]; then
  if [ -x "$NODE_DIR/bin/node" ]; then
    NODE_BIN="$NODE_DIR/bin/node"
  else
    ARCH_RAW="$(uname -m)"
    NODE_ARCH="x64"
    if [ "$ARCH_RAW" = "arm64" ]; then NODE_ARCH="arm64"; fi
    echo "      Downloading portable Node.js v22.14.0 ($NODE_ARCH) for macOS..."
    TMP_TGZ="$(mktemp /tmp/platypi_node.XXXXXX.tar.gz)"
    curl -fsSL "https://nodejs.org/dist/v22.14.0/node-v22.14.0-darwin-\${NODE_ARCH}.tar.gz" -o "$TMP_TGZ"
    rm -rf "$NODE_DIR"
    mkdir -p "$NODE_DIR"
    tar -xzf "$TMP_TGZ" -C "$NODE_DIR" --strip-components=1
    rm -f "$TMP_TGZ"
    NODE_BIN="$NODE_DIR/bin/node"
  fi
fi

mkdir -p "$HOME/Applications" "$APP_BUNDLE/Contents/MacOS" "$APP_BUNDLE/Contents/Resources"
ICON_ICNS=""
for cand in "$SYS_DIR/platypi.icns" "$SYS_DIR/dist/platypi.icns" "$SYS_DIR/public/platypi.icns"; do
  if [ -f "$cand" ]; then
    ICON_ICNS="$cand"
    break
  fi
done
if [ -n "$ICON_ICNS" ]; then
  cp -f "$ICON_ICNS" "$APP_BUNDLE/Contents/Resources/PlatyPi.icns"
fi

cat > "$APP_BUNDLE/Contents/Info.plist" << 'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>PlatyPi</string>
  <key>CFBundleDisplayName</key><string>PlatyPi</string>
  <key>CFBundleIdentifier</key><string>app.platypi.companion</string>
  <key>CFBundleVersion</key><string>1.0.0</string>
  <key>CFBundleExecutable</key><string>PlatyPi</string>
  <key>CFBundleIconFile</key><string>PlatyPi.icns</string>
  <key>CFBundlePackageType</key><string>APPL</string>
</dict>
</plist>
PLIST

cat > "$APP_BUNDLE/Contents/MacOS/PlatyPi" << LAUNCHER
#!/usr/bin/env bash
export PATH="$NODE_DIR/bin:/usr/local/bin:/opt/homebrew/bin:\$PATH"
cd "$SYS_DIR"
if ! curl -fsS "http://127.0.0.1:3000/api/health" >/dev/null 2>&1; then
  PORT=3000 NO_OPEN=1 "$NODE_BIN" "$SYS_DIR/portable-server.mjs" >/tmp/platypi.log 2>&1 &
  for _ in \$(seq 1 40); do
    if curl -fsS "http://127.0.0.1:3000/api/health" >/dev/null 2>&1; then break; fi
    sleep 0.2
  done
fi
open "http://localhost:3000"
LAUNCHER
chmod +x "$APP_BUNDLE/Contents/MacOS/PlatyPi"
touch "$APP_BUNDLE" 2>/dev/null || true

echo "[3/3] Launching PlatyPi at http://localhost:3000..."
"$APP_BUNDLE/Contents/MacOS/PlatyPi"
exit 0
`;

function buildLinuxFlashStub(distroLabel: string): string {
  return `#!/usr/bin/env bash
set -euo pipefail

echo "=============================================================="
echo "  PLATYPI - ${distroLabel} FLASH DRIVE LAUNCHER"
echo "=============================================================="
echo ""

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
HOME_BASE="$HOME/.local/share/PlatyPi"
NODE_DIR="$HOME_BASE/node"
BIN_DIR="$HOME/.local/bin"
APPS_DIR="$HOME/.local/share/applications"

mkdir -p "$HOME_BASE" "$BIN_DIR" "$APPS_DIR"

if [ -f "$SCRIPT_DIR/platypi_system/portable-server.mjs" ] && [ -f "$SCRIPT_DIR/platypi_system/dist/index.html" ]; then
  SYS_DIR="$SCRIPT_DIR/platypi_system"
else
  if touch "$SCRIPT_DIR/.platypi_write_test" 2>/dev/null; then
    rm -f "$SCRIPT_DIR/.platypi_write_test"
    INSTALL_DIR="$SCRIPT_DIR"
  else
    INSTALL_DIR="$HOME_BASE"
  fi
  SYS_DIR="$INSTALL_DIR/platypi_system"
  if ! grep -q "^${PAYLOAD_MARKER}$" "$0" 2>/dev/null; then
    echo "[!] Missing platypi_system folder next to $0 and no embedded bundle."
    exit 1
  fi
  echo "[1/3] Extracting PlatyPi onto $INSTALL_DIR..."
  TMP_ZIP="$(mktemp /tmp/platypi_pkg.XXXXXX.zip)"
  trap 'rm -f "$TMP_ZIP"' EXIT
  awk -v m="${PAYLOAD_MARKER}" 'found{print} $0==m{found=1}' "$0" | base64 -d > "$TMP_ZIP"
  if command -v unzip >/dev/null 2>&1; then
    unzip -qo "$TMP_ZIP" -d "$INSTALL_DIR"
  elif command -v python3 >/dev/null 2>&1; then
    python3 -m zipfile -e "$TMP_ZIP" "$INSTALL_DIR"
  else
    echo "[!] Needs 'unzip' or 'python3' to unpack payload."
    exit 1
  fi
fi

echo "[2/3] Checking Node.js runtime..."
NODE_BIN="$(command -v node 2>/dev/null || true)"
NODE_MAJOR=0
if [ -n "$NODE_BIN" ]; then
  NODE_MAJOR="$("$NODE_BIN" -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
fi
if [ "$NODE_MAJOR" -lt 18 ]; then
  if [ -x "$NODE_DIR/bin/node" ]; then
    NODE_BIN="$NODE_DIR/bin/node"
  else
    ARCH_RAW="$(uname -m)"
    NODE_ARCH="x64"
    case "$ARCH_RAW" in
      aarch64|arm64) NODE_ARCH="arm64" ;;
      armv7l|armv7*) NODE_ARCH="armv7l" ;;
    esac
    echo "      Downloading portable Node.js v22.14.0 ($NODE_ARCH)..."
    TMP_TXZ="$(mktemp /tmp/platypi_node.XXXXXX.tar.xz)"
    curl -fsSL "https://nodejs.org/dist/v22.14.0/node-v22.14.0-linux-\${NODE_ARCH}.tar.xz" -o "$TMP_TXZ"
    rm -rf "$NODE_DIR"
    mkdir -p "$NODE_DIR"
    tar -xJf "$TMP_TXZ" -C "$NODE_DIR" --strip-components=1
    rm -f "$TMP_TXZ"
    NODE_BIN="$NODE_DIR/bin/node"
  fi
fi

cat > "$BIN_DIR/platypi" << LAUNCHER
#!/usr/bin/env bash
export PATH="$NODE_DIR/bin:\$PATH"
cd "$SYS_DIR"
if ! curl -fsS "http://127.0.0.1:3000/api/health" >/dev/null 2>&1; then
  PORT=3000 NO_OPEN=1 nohup "$NODE_BIN" "$SYS_DIR/portable-server.mjs" >/tmp/platypi.log 2>&1 &
  for _ in \$(seq 1 40); do
    if curl -fsS "http://127.0.0.1:3000/api/health" >/dev/null 2>&1; then break; fi
    sleep 0.2
  done
fi
if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "http://localhost:3000" >/dev/null 2>&1 &
fi
echo "PlatyPi running on http://localhost:3000 (folder: $SYS_DIR)"
LAUNCHER
chmod +x "$BIN_DIR/platypi"

ICON_512=""
for cand in "$SYS_DIR/platypi-icon.png" "$SYS_DIR/dist/pwa-512x512.png" "$SYS_DIR/public/pwa-512x512.png"; do
  if [ -f "$cand" ]; then ICON_512="$cand"; break; fi
done
ICON_192=""
for cand in "$SYS_DIR/platypi-icon-192.png" "$SYS_DIR/dist/pwa-192x192.png" "$SYS_DIR/public/pwa-192x192.png"; do
  if [ -f "$cand" ]; then ICON_192="$cand"; break; fi
done
ICON_SVG=""
for cand in "$SYS_DIR/dist/icon.svg" "$SYS_DIR/public/icon.svg"; do
  if [ -f "$cand" ]; then ICON_SVG="$cand"; break; fi
done

HICOLOR_DIR="$HOME/.local/share/icons/hicolor"
mkdir -p "$HICOLOR_DIR/512x512/apps" "$HICOLOR_DIR/192x192/apps" "$HICOLOR_DIR/scalable/apps"
ICON_PATH=""
if [ -n "$ICON_512" ]; then
  cp -f "$ICON_512" "$HICOLOR_DIR/512x512/apps/platypi.png"
  ICON_PATH="$HICOLOR_DIR/512x512/apps/platypi.png"
fi
if [ -n "$ICON_192" ]; then
  cp -f "$ICON_192" "$HICOLOR_DIR/192x192/apps/platypi.png"
  if [ -z "$ICON_PATH" ]; then ICON_PATH="$HICOLOR_DIR/192x192/apps/platypi.png"; fi
fi
if [ -n "$ICON_SVG" ]; then
  cp -f "$ICON_SVG" "$HICOLOR_DIR/scalable/apps/platypi.svg"
fi
if [ -z "$ICON_PATH" ]; then ICON_PATH="platypi"; fi

cat > "$APPS_DIR/platypi.desktop" << DESKTOP
[Desktop Entry]
Name=PlatyPi
Comment=Portable Defensive Companion Workspace
Exec=$BIN_DIR/platypi
Icon=$ICON_PATH
Terminal=false
Type=Application
Categories=Utility;Security;Education;
StartupWMClass=platypi
DESKTOP

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -q -t "$HICOLOR_DIR" 2>/dev/null || true
fi
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database -q "$APPS_DIR" 2>/dev/null || true
fi

echo "[3/3] Launching PlatyPi..."
"$BIN_DIR/platypi"
exit 0
`;
}

const ANDROID_TERMUX_SELF_EXTRACT_STUB = `#!/usr/bin/env bash
set -euo pipefail

echo "=============================================================="
echo "  PLATYPI - ANDROID TERMUX INSTALLER & LAUNCHER"
echo "=============================================================="
echo ""

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
HOME_INSTALL="$HOME/PlatyPi"
TERMUX_PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
if [ -d "$TERMUX_PREFIX/lib" ]; then
  export LD_LIBRARY_PATH="$TERMUX_PREFIX/lib\${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi

is_bin_runnable() {
  local bin_name="$1"
  command -v "$bin_name" >/dev/null 2>&1 || return 1
  case "$bin_name" in
    node) "$bin_name" -e "process.exit(0)" >/dev/null 2>&1 ;;
    unzip) "$bin_name" -v >/dev/null 2>&1 ;;
    *) "$bin_name" --version >/dev/null 2>&1 ;;
  esac
}

repair_termux_mirrors() {
  local prefix="$TERMUX_PREFIX"
  local mirror_url="$1"
  mkdir -p "$prefix/etc/apt/sources.list.d" "$prefix/etc/termux" 2>/dev/null || true
  if [ -e "$prefix/etc/apt/sources.list" ] && [ ! -f "$prefix/etc/apt/sources.list.platypi.bak" ]; then
    cp -L "$prefix/etc/apt/sources.list" "$prefix/etc/apt/sources.list.platypi.bak" 2>/dev/null || true
  fi
  rm -f "$prefix/etc/apt/sources.list" "$prefix/etc/apt/sources.list.d"/*.list 2>/dev/null || true
  printf 'deb %s stable main\n' "$mirror_url" > "$prefix/etc/apt/sources.list" 2>/dev/null || true
  if [ -d "$prefix/etc/termux/mirrors/default" ]; then
    rm -rf "$prefix/etc/termux/chosen_mirrors" 2>/dev/null || true
    ln -s "$prefix/etc/termux/mirrors/default" "$prefix/etc/termux/chosen_mirrors" 2>/dev/null || true
  fi
}

apt_update_run() {
  local allow_insecure="\${1:-0}"
  if [ "$allow_insecure" = "1" ]; then
    apt-get -o Acquire::AllowInsecureRepositories=true -o Acquire::AllowDowngradeToInsecureRepositories=true update -y >/dev/null 2>&1 || true
  else
    apt-get update -y >/dev/null 2>&1 || true
  fi
}

apt_pkg_install() {
  local pkg_name="$1"
  local allow_insecure="\${2:-0}"
  local reinstall="\${3:-0}"
  local extra_flags=""
  [ "$allow_insecure" = "1" ] && extra_flags="$extra_flags --allow-unauthenticated"
  [ "$reinstall" = "1" ] && extra_flags="$extra_flags --reinstall"
  DEBIAN_FRONTEND=noninteractive dpkg --configure -a >/dev/null 2>&1 || true
  DEBIAN_FRONTEND=noninteractive apt-get -f install -y $extra_flags -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold" >/dev/null 2>&1 || true
  DEBIAN_FRONTEND=noninteractive apt-get install -y $extra_flags -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold" "$pkg_name" >/dev/null 2>&1 || true
}

repair_node_shared_libs() {
  local allow_insecure="\${1:-0}"
  local auth_flag=""
  [ "$allow_insecure" = "1" ] && auth_flag="--allow-unauthenticated"
  local link_err=""
  if command -v node >/dev/null 2>&1; then
    link_err="$(node -e "process.exit(0)" 2>&1 || true)"
  fi
  echo "      Syncing Termux shared libraries (libicu, libc++, openssl, sqlite)..."
  DEBIAN_FRONTEND=noninteractive dpkg --configure -a >/dev/null 2>&1 || true
  apt_update_run "$allow_insecure"
  DEBIAN_FRONTEND=noninteractive apt-get upgrade -y $auth_flag -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold" >/dev/null 2>&1 || true
  DEBIAN_FRONTEND=noninteractive apt-get dist-upgrade -y $auth_flag -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold" >/dev/null 2>&1 || true

  local target_libs="libicu libc++ openssl zlib c-ares libuv libsqlite libnghttp2 libnghttp3 brotli ada simdjson simdutf zstd"
  case "$link_err" in
    *libicu*) target_libs="libicu $target_libs" ;;
    *libc++*) target_libs="libc++ $target_libs" ;;
    *libcares*) target_libs="c-ares $target_libs" ;;
    *libsqlite*) target_libs="libsqlite $target_libs" ;;
    *libuv*) target_libs="libuv $target_libs" ;;
    *libssl*|*libcrypto*) target_libs="openssl $target_libs" ;;
    *libnghttp2*) target_libs="libnghttp2 $target_libs" ;;
    *libnghttp3*) target_libs="libnghttp3 $target_libs" ;;
  esac
  for lib_pkg in $target_libs; do
    apt_pkg_install "$lib_pkg" "$allow_insecure" 1
  done
}

try_apt_install() {
  local bin_name="$1"
  local pkg_name="$2"
  local allow_insecure="\${3:-0}"
  apt_update_run "$allow_insecure"
  apt_pkg_install "$pkg_name" "$allow_insecure" 0
  if is_bin_runnable "$bin_name"; then
    return 0
  fi
  if [ "$bin_name" = "node" ]; then
    repair_node_shared_libs "$allow_insecure"
    apt_pkg_install "$pkg_name" "$allow_insecure" 1
    is_bin_runnable "$bin_name" && return 0
  fi
  return 1
}

install_termux_pkg() {
  local bin_name="$1"
  shift
  local pkg_candidates=("$@")
  if is_bin_runnable "$bin_name"; then
    return 0
  fi
  if ! command -v apt-get >/dev/null 2>&1; then
    return 1
  fi

  # If binary already exists but fails dynamic linking (e.g. CANNOT LINK EXECUTABLE "node": library "..." not found), sync libs first
  if [ "$bin_name" = "node" ] && command -v node >/dev/null 2>&1; then
    echo "      Detected broken Termux Node library link; repairing shared libraries..."
    repair_node_shared_libs 0
    is_bin_runnable node && return 0
  fi

  # Never invoke Termux's broken \`pkg\` mirror-checker ("null is unreachable"); use apt-get directly across verified mirrors
  for pkg_name in "\${pkg_candidates[@]}"; do
    echo "      Installing $pkg_name via apt-get..."
    try_apt_install "$bin_name" "$pkg_name" 0 && return 0
  done

  for mirror_url in \
    "https://packages-cf.termux.dev/apt/termux-main" \
    "https://packages.termux.dev/apt/termux-main" \
    "https://grimler.se/termux/termux-main"; do
    echo "      Switching Termux APT mirror to $mirror_url..."
    repair_termux_mirrors "$mirror_url"
    for pkg_name in "\${pkg_candidates[@]}"; do
      try_apt_install "$bin_name" "$pkg_name" 0 && return 0
    done
  done

  # Final fallback for expired bootstrap keyrings on older Termux APKs
  repair_termux_mirrors "https://packages-cf.termux.dev/apt/termux-main"
  for pkg_name in "\${pkg_candidates[@]}"; do
    try_apt_install "$bin_name" "$pkg_name" 1 && return 0
  done
  return 1
}

echo "[1/3] Checking Termux runtime (node, unzip/python)..."
install_termux_pkg node nodejs-lts nodejs || true

if ! is_bin_runnable unzip && ! is_bin_runnable python3 && ! is_bin_runnable python; then
  install_termux_pkg unzip unzip || true
fi
if ! is_bin_runnable unzip && ! is_bin_runnable python3 && ! is_bin_runnable python; then
  install_termux_pkg python3 python || true
fi

if ! is_bin_runnable node; then
  echo ""
  echo "[!] Termux Node.js could not run cleanly."
  echo "    Link/Runtime check:"
  node -e "process.exit(0)" 2>&1 | tail -n 8 || true
  echo "    APT check:"
  apt-get update 2>&1 | tail -n 8 || true
  echo ""
  echo "    Fix: Run 'apt-get update && apt-get dist-upgrade -y && apt-get install -y --reinstall libicu libc++ nodejs-lts'"
  echo "    Or install current Termux from GitHub Releases / F-Droid (com.termux), then re-run."
  exit 1
fi

if [ -f "$SCRIPT_DIR/platypi_system/portable-server.mjs" ] && [ -f "$SCRIPT_DIR/platypi_system/dist/index.html" ]; then
  SYS_DIR="$SCRIPT_DIR/platypi_system"
else
  INSTALL_DIR="$HOME_INSTALL"
  SYS_DIR="$INSTALL_DIR/platypi_system"
  mkdir -p "$INSTALL_DIR"
  if ! grep -q "^${PAYLOAD_MARKER}" "$0" 2>/dev/null; then
    echo "[!] Missing platypi_system folder next to $0 and no embedded bundle."
    exit 1
  fi
  echo "[2/3] Extracting PlatyPi to $INSTALL_DIR..."
  TMP_ZIP="$(mktemp "$HOME/platypi_pkg.XXXXXX.zip" 2>/dev/null || mktemp /tmp/platypi_pkg.XXXXXX.zip)"
  awk -v m="${PAYLOAD_MARKER}" '{sub(/\r$/,"")} found{if(NF)print; next} $0==m{found=1}' "$0" | base64 -d > "$TMP_ZIP"
  if command -v unzip >/dev/null 2>&1; then
    unzip -qo "$TMP_ZIP" -d "$INSTALL_DIR"
  elif command -v python3 >/dev/null 2>&1; then
    python3 -m zipfile -e "$TMP_ZIP" "$INSTALL_DIR"
  elif command -v python >/dev/null 2>&1; then
    python -m zipfile -e "$TMP_ZIP" "$INSTALL_DIR"
  else
    rm -f "$TMP_ZIP"
    echo "[!] Needs 'unzip' or 'python3' to unpack PlatyPi."
    exit 1
  fi
  rm -f "$TMP_ZIP"
fi

mkdir -p "$HOME_INSTALL"
TERMUX_ICON=""
for cand in "$SYS_DIR/platypi-icon.png" "$SYS_DIR/dist/pwa-512x512.png" "$SYS_DIR/public/pwa-512x512.png"; do
  if [ -f "$cand" ]; then TERMUX_ICON="$cand"; break; fi
done
if [ -n "$TERMUX_ICON" ]; then
  cp -f "$TERMUX_ICON" "$HOME_INSTALL/platypi-icon.png" 2>/dev/null || true
  if [ -d "$HOME/.shortcuts" ]; then
    mkdir -p "$HOME/.shortcuts/icons"
    cp -f "$TERMUX_ICON" "$HOME/.shortcuts/icons/PlatyPi.png" 2>/dev/null || true
  fi
fi

echo "[3/3] Starting PlatyPi on http://127.0.0.1:3000 ..."
cd "$SYS_DIR"
PORT=3000 NO_OPEN=1 node "$SYS_DIR/portable-server.mjs" &
SRV_PID=$!
trap 'kill "$SRV_PID" 2>/dev/null || true' EXIT

for _ in $(seq 1 40); do
  if node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    break
  fi
  sleep 0.25
done

if command -v termux-open-url >/dev/null 2>&1; then
  termux-open-url "http://127.0.0.1:3000" >/dev/null 2>&1 || true
else
  echo "Open Chrome on Android and visit http://127.0.0.1:3000 (tap Install App for home-screen icon)."
fi
wait "$SRV_PID"
`;

/**
 * Generates either a standalone single-file self-extracting OS executable (when zipPayload is provided)
 * OR a thin USB-root launcher (when zipPayload is omitted, sitting right next to `platypi_system/` on the flash drive).
 */
export function buildSingleFileOsInstaller(
  osId: BaseInstallerOs,
  zipPayload?: Uint8Array
): {
  filename: string;
  contentType: string;
  buffer: Buffer;
} {
  if (osId === 'windows') {
    const exeBuf = buildNativeWindowsExe(zipPayload);
    return {
      filename: 'PlatyPi.exe',
      contentType: 'application/vnd.microsoft.portable-executable',
      buffer: exeBuf,
    };
  }

  const stubMap: Record<Exclude<BaseInstallerOs, 'windows'>, { stub: string; filename: string }> = {
    macos: {
      stub: MACOS_USB_STUB,
      filename: 'PlatyPi-macOS.command',
    },
    kali: {
      stub: buildLinuxFlashStub('KALI LINUX'),
      filename: 'PlatyPi-Kali.run',
    },
    parrot: {
      stub: buildLinuxFlashStub('PARROT OS'),
      filename: 'PlatyPi-Parrot.run',
    },
    pios: {
      stub: buildLinuxFlashStub('RASPBERRY PI OS'),
      filename: 'PlatyPi-PiOS.run',
    },
    android: {
      stub: ANDROID_TERMUX_SELF_EXTRACT_STUB,
      filename: 'PlatyPi-Termux.sh',
    },
  };

  const selected = stubMap[osId];
  const lfStub = selected.stub.replace(/\r\n/g, '\n');
  if (!zipPayload || zipPayload.length === 0) {
    return {
      filename: selected.filename,
      contentType: 'text/x-shellscript; charset=utf-8',
      buffer: Buffer.from(lfStub, 'utf8'),
    };
  }
  const b64 = chunkBase64(zipPayload, '\n');
  const body = `${lfStub}\n${PAYLOAD_MARKER}\n${b64}\n`;
  return {
    filename: selected.filename,
    contentType: 'text/x-shellscript; charset=utf-8',
    buffer: Buffer.from(body, 'utf8'),
  };
}
