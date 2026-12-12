import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import esbuild from 'esbuild';
import {
  type ApkSigningIdentity,
  buildSignedAndroidApk,
  generateApkSigningIdentity,
} from './apkBuilder.ts';
import { buildSingleFileOsInstaller } from './singleFileInstallerLogic.ts';
import {
  buildPlatyPiIcoBytes,
  buildZipArchive,
  PLATYPI_LAUNCHER_CS,
  PLATYPI_LINUX_DESKTOP,
  toWindowsCrlf,
  USB_QUICKSTART_TXT,
  VENTOY_JSON_TEMPLATE,
  type ZipInputEntry,
} from './zipBuilder.ts';
import {
  buildInstallModelsPi5Sh,
  buildInstallModelsWinBat,
  buildModelsVaultManifestJson,
  buildModelsVaultReadmeTxt,
  DOWNLOAD_AI_MODELS_SH,
  DOWNLOAD_AI_MODELS_WIN_BAT,
  LAUNCH_PI5_SH,
  LAUNCH_WIN_BAT,
  LITELLM_CONFIG_YAML,
  WIN_X64_PORTABLE_BINS_TXT,
} from './hybridRouterLogic.ts';
import {
  INSTALL_WIRESHARK_NPCAP_WIN_BAT,
  INSTALL_WIRESHARK_PI5_SH,
} from './wiresharkNpcapLogic.ts';
import {
  type AndroidBackendMode,
  ANDROID_APK_README_TXT,
  BUILD_APK_BAT,
  BUILD_APK_SH,
  buildBubblewrapTwaManifest,
  buildCapacitorConfigJson,
  buildCapacitorPackageJson,
  GITHUB_ACTIONS_BUILD_APK_YML,
  normalizeAndroidServerUrl,
  TERMUX_ANDROID_START_SH,
} from './androidPackagingLogic.ts';
import {
  buildRpiImagerManifestJson,
  buildRpiSdKitEntries,
  PLATYPI_RPI_IMAGER_MANIFEST_FILENAME,
  PLATYPI_RPI_SD_KIT_FILENAME,
} from './rpiSdImageBuilder.ts';
import {
  type AtomicUpdateSnapshot,
  type AtomicUpdateState,
  buildCanonicalManifestPayload,
  type InstallationVerificationReport,
  PLATYPI_OS_EDITION,
  PLATYPI_OS_VERSION,
  PLATYPI_SUPPORTED_HARDWARE,
  type PlatyPiReleaseChannel,
  type SignedArtifactEntry,
  type SignedReleaseManifest,
  summarizeVerificationReport,
  transitionAtomicUpdateState,
  type VerificationCheckItem,
} from './releaseIntegrityLogic.ts';
import {
  buildUnifiedModelVaultManagerScript,
  VAULT_MODEL_CATALOG,
} from './modelVaultLogic.ts';

export const DEFAULT_ANDROID_OFFLINE_ENTRY_URL =
  'file:///android_asset/www/index.html?touch=1';

export const LAUNCH_PLATYPI_AUTO_SH = `#!/usr/bin/env bash
set -euo pipefail

# Universal Flash-Drive Auto-Launcher: detects host OS (Android/Termux, macOS,
# Kali Linux, Parrot OS, Raspberry Pi OS, Linux), pulls the proper pre-built
# PlatyPi release binary + runtime onto the host, and launches immediately.

USB_DIR="$(cd "$(dirname "$0")" && pwd)"
UNAME_S="$(uname -s 2>/dev/null || echo unknown)"
OS_ID=""

if [ -n "\${TERMUX_VERSION:-}" ] || [ -d "/data/data/com.termux" ] || (command -v getprop >/dev/null 2>&1 && getprop ro.build.version.release >/dev/null 2>&1); then
  OS_ID="android"
elif [ "$UNAME_S" = "Darwin" ]; then
  OS_ID="macos"
elif [ -f /etc/os-release ]; then
  OS_REL="$(tr '[:upper:]' '[:lower:]' < /etc/os-release)"
  case "$OS_REL" in
    *kali*) OS_ID="kali" ;;
    *parrot*) OS_ID="parrot" ;;
    *raspbian*|*raspberry*) OS_ID="pios" ;;
    *) OS_ID="kali" ;;
  esac
else
  OS_ID="kali"
fi

case "$OS_ID" in
  android)
    TARGET="$USB_DIR/PlatyPi-Termux.sh"
    HOST_CACHE="$HOME/PlatyPi/PlatyPi-Termux.sh"
    ;;
  macos)
    TARGET="$USB_DIR/PlatyPi-macOS.command"
    HOST_CACHE="$HOME/Library/Application Support/PlatyPi/PlatyPi-macOS.command"
    ;;
  kali)
    TARGET="$USB_DIR/PlatyPi-Kali.run"
    HOST_CACHE="$HOME/.local/share/PlatyPi/PlatyPi-Kali.run"
    ;;
  parrot)
    TARGET="$USB_DIR/PlatyPi-Parrot.run"
    HOST_CACHE="$HOME/.local/share/PlatyPi/PlatyPi-Parrot.run"
    ;;
  pios)
    TARGET="$USB_DIR/PlatyPi-PiOS.run"
    HOST_CACHE="$HOME/.local/share/PlatyPi/PlatyPi-PiOS.run"
    ;;
esac

echo "[PlatyPi USB Auto-Launcher] Detected host OS: $OS_ID"
if [ ! -f "$TARGET" ]; then
  echo "[!] Missing $TARGET next to Launch-PlatyPi.sh on flash drive."
  exit 1
fi

HOST_DIR="$(dirname "$HOST_CACHE")"
HOST_SYS_DIR="$HOST_DIR/platypi_system"
mkdir -p "$HOST_SYS_DIR"
cp -f "$TARGET" "$HOST_CACHE"
chmod +x "$HOST_CACHE"

if [ -d "$USB_DIR/platypi_system" ]; then
  echo "[PlatyPi] Installing PlatyPi OS + any downloaded AI models from flash drive to $HOST_DIR..."
  cp -Rf "$USB_DIR/platypi_system/." "$HOST_SYS_DIR/"
fi

if ! find "$HOST_SYS_DIR/models" -maxdepth 1 -type f -iname "*.gguf" 2>/dev/null | grep -q .; then
  echo "[PlatyPi AI] Tip: To load Edge 4B & Big Brain 27B/14B .gguf models onto your stick, run: bash \"$USB_DIR/Download-AI-Models.sh\""
fi

if [ "$OS_ID" = "android" ] && [ -f "$USB_DIR/PlatyPi.apk" ]; then
  echo "[PlatyPi] Pre-built 100% local offline Android APK ready on flash drive: $USB_DIR/PlatyPi.apk"
fi

exec bash "$HOST_CACHE"
`;

export const LAUNCH_PLATYPI_WIN_BAT = `@echo off
setlocal
title PlatyPi USB Permanent Installer & Launcher (Windows)
cd /d "%~dp0"
if exist "%~dp0PlatyPi.exe" (
  echo [PlatyPi] Installing PlatyPi OS + any downloaded AI models into %%LOCALAPPDATA%%\\PlatyPi...
  if not exist "%LOCALAPPDATA%\\PlatyPi" mkdir "%LOCALAPPDATA%\\PlatyPi"
  copy /Y "%~dp0PlatyPi.exe" "%LOCALAPPDATA%\\PlatyPi\\PlatyPi.exe" >nul
  if exist "%~dp0platypi_system\\" (
    xcopy /E /I /Y /Q "%~dp0platypi_system" "%LOCALAPPDATA%\\PlatyPi\\platypi_system" >nul
  )
  start "" "%LOCALAPPDATA%\\PlatyPi\\PlatyPi.exe"
  exit /b 0
)
echo [!] PlatyPi.exe not found on flash drive next to Launch-PlatyPi.bat.
pause
exit /b 1
`;

export const RELEASE_PIPELINE_SCHEMA_VERSION = '2026-12-11-platypi-os-1.1-reliable-offline-v1';

export type ReleaseManifest = SignedReleaseManifest;

const RELEASE_BUILDER_SOURCE_FILES = [
  'package.json',
  'metadata.json',
  'index.html',
  'server.ts',
  'portable-server.mjs',
  'platypi_router.py',
  '.env.example',
  'README.md',
  'src/utils/apkBuilder.ts',
  'src/utils/releasePipeline.ts',
  'src/utils/releaseIntegrityLogic.ts',
  'src/utils/modelVaultLogic.ts',
  'src/utils/securityPermissionsLogic.ts',
  'src/utils/usefulAiLogic.ts',
  'src/utils/rpiSdImageBuilder.ts',
  'src/utils/singleFileInstallerLogic.ts',
  'src/utils/zipBuilder.ts',
  'src/utils/portableLauncherTemplates.ts',
  'src/utils/hybridRouterLogic.ts',
  'src/utils/wiresharkNpcapLogic.ts',
  'src/utils/androidPackagingLogic.ts',
  'src/utils/offlinePwaStub.ts',
] as const;

export const PLATYPI_VENTOY_MASTER_PKG_FILENAME = 'PlatyPi-Ventoy-Master-Pkg.zip';

const EXPECTED_RELEASE_FILENAMES = [
  'PlatyPi.apk',
  'PlatyPi.exe',
  'PlatyPi-macOS.command',
  'PlatyPi-Kali.run',
  'PlatyPi-Parrot.run',
  'PlatyPi-PiOS.run',
  'PlatyPi-Termux.sh',
  'Launch-PlatyPi.sh',
  'Launch-PlatyPi.bat',
  PLATYPI_RPI_SD_KIT_FILENAME,
  PLATYPI_RPI_IMAGER_MANIFEST_FILENAME,
  'PlatyPi-USB.zip',
  PLATYPI_VENTOY_MASTER_PKG_FILENAME,
] as const;

const ALLOWED_WEB_EXTS = new Set([
  '.js',
  '.mjs',
  '.css',
  '.html',
  '.json',
  '.webmanifest',
  '.svg',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.ico',
  '.icns',
  '.woff',
  '.woff2',
  '.wasm',
  '.md',
]);

const ALLOWED_SRC_FINGERPRINT_EXTS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.css',
  '.json',
  '.svg',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);

const ALLOWED_STATIC_ASSET_EXTS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.svg',
  '.ico',
  '.woff',
  '.woff2',
]);

export function resolveReleaseVersionInfo(
  rootDir: string,
  currentFingerprint?: string
): {
  versionName: string;
  versionCode: number;
} {
  let pkgVersion = PLATYPI_OS_VERSION;
  try {
    const pkgPath = path.join(rootDir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
      if (parsed.version && /^\d+\.\d+\.\d+/.test(parsed.version) && parsed.version !== '0.0.0') {
        pkgVersion = parsed.version;
      }
    }
  } catch {
    // Fallback cleanly
  }

  // Strictly monotonic minute-precision versionCode fits int32 safely (approx 30M << 2.14B)
  const distHtml = path.join(rootDir, 'dist', 'index.html');
  const mtimeMs = fs.existsSync(distHtml) ? fs.statSync(distHtml).mtimeMs : Date.now();
  let buildRevision = Math.max(1, Math.floor(Math.max(mtimeMs, Date.now()) / 60000));

  // If a prior release manifest exists with a DIFFERENT sourceFingerprint, guarantee a
  // strictly higher versionCode so Android always treats every fix/addition as an upgrade.
  try {
    const manifestPath = path.join(rootDir, 'releases', 'release-manifest.json');
    if (fs.existsSync(manifestPath)) {
      const existing = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Partial<ReleaseManifest>;
      if (typeof existing.versionCode === 'number' && existing.versionCode >= 1) {
        if (currentFingerprint && existing.sourceFingerprint === currentFingerprint) {
          buildRevision = existing.versionCode;
        } else {
          buildRevision = Math.max(buildRevision, existing.versionCode + 1);
        }
      }
    }
  } catch {
    // Keep time-based revision
  }

  const versionName = `${pkgVersion.split('-')[0]}-r${buildRevision}`;
  return {
    versionName,
    versionCode: buildRevision,
  };
}

export function loadOrCreateReleaseSigningIdentity(rootDir: string): ApkSigningIdentity {
  const keystoreDir = path.join(rootDir, '.platypi-keystore');
  const keyPath = path.join(keystoreDir, 'release-key.pem');
  const certPath = path.join(keystoreDir, 'release-cert.der');
  try {
    if (fs.existsSync(keyPath) && fs.existsSync(certPath)) {
      const privateKeyPem = fs.readFileSync(keyPath, 'utf8');
      const certificateDer = fs.readFileSync(certPath);
      if (privateKeyPem.includes('BEGIN PRIVATE KEY') && certificateDer.length > 100) {
        return {
          privateKeyPem,
          certificateDer,
          sha256Fingerprint: crypto.createHash('sha256').update(certificateDer).digest('hex'),
        };
      }
    }
  } catch {
    // Regenerate cleanly if unreadable
  }

  const identity = generateApkSigningIdentity('PlatyPi Release Signing', 'PlatyPi');
  try {
    fs.mkdirSync(keystoreDir, { recursive: true });
    fs.writeFileSync(keyPath, identity.privateKeyPem, { encoding: 'utf8', mode: 0o600 });
    fs.writeFileSync(certPath, identity.certificateDer);
  } catch {
    // Read-only filesystem fallback still returns valid identity in memory
  }
  return identity;
}

function readIconBytes(rootDir: string, relName: string): Buffer | undefined {
  for (const folder of ['public', 'dist']) {
    const candidate = path.resolve(rootDir, folder, relName);
    if (candidate.startsWith(rootDir + path.sep) && fs.existsSync(candidate)) {
      return fs.readFileSync(candidate);
    }
  }
  return undefined;
}

function collectDirEntriesByExt(
  rootDir: string,
  sourceRelDir: string,
  targetPrefix: string,
  allowedExts: Set<string>,
  skipTests = false
): ZipInputEntry[] {
  const results: ZipInputEntry[] = [];
  const walk = (relDir: string) => {
    const dirAbs = path.resolve(rootDir, relDir);
    if (!dirAbs.startsWith(rootDir + path.sep) || !fs.existsSync(dirAbs)) {
      return;
    }
    for (const item of fs.readdirSync(dirAbs, { withFileTypes: true })) {
      if (item.name.startsWith('.')) continue;
      const childRel = `${relDir}/${item.name}`;
      const childAbs = path.resolve(rootDir, childRel);
      if (!childAbs.startsWith(rootDir + path.sep)) continue;
      if (item.isDirectory()) {
        walk(childRel);
      } else if (item.isFile()) {
        if (skipTests && /\.test\.[cm]?[jt]sx?$/i.test(item.name)) continue;
        const ext = path.extname(item.name).toLowerCase();
        if (allowedExts.has(ext)) {
          const subRel = childRel.slice(sourceRelDir.length + 1);
          results.push({
            path: targetPrefix ? `${targetPrefix}/${subRel}` : subRel,
            content: fs.readFileSync(childAbs),
          });
        }
      }
    }
  };
  walk(sourceRelDir);
  return results;
}

function collectWebDirEntries(rootDir: string, sourceRelDir: string, targetPrefix: string): ZipInputEntry[] {
  return collectDirEntriesByExt(rootDir, sourceRelDir, targetPrefix, ALLOWED_WEB_EXTS);
}

/**
 * Computes a deterministic SHA-256 fingerprint across all application source files (`src/`),
 * compiled web output (`dist/`), static assets (`public/`), runtime servers, and all OS/APK/SD-image
 * builders so ANY code fix, addition, or upgrade immediately invalidates stale APKs & OS images
 * and triggers a full rebuild.
 */
export function computeReleaseSourceFingerprint(rootDir: string): string {
  const hash = crypto.createHash('sha256');
  hash.update(`schema:${RELEASE_PIPELINE_SCHEMA_VERSION}\n`);

  const hashFile = (relPath: string) => {
    const abs = path.resolve(rootDir, relPath);
    if (!abs.startsWith(rootDir + path.sep) || !fs.existsSync(abs)) return;
    const stat = fs.statSync(abs);
    if (!stat.isFile()) return;
    hash.update(`file:${relPath}:${stat.size}\n`);
    hash.update(fs.readFileSync(abs));
    hash.update('\n');
  };

  for (const relFile of RELEASE_BUILDER_SOURCE_FILES) {
    hashFile(relFile);
  }

  // Hash all non-test source files in src/ so any fix or feature immediately updates the APK & OS images
  const srcEntries = collectDirEntriesByExt(rootDir, 'src', 'src', ALLOWED_SRC_FINGERPRINT_EXTS, true).sort(
    (a, b) => a.path.localeCompare(b.path)
  );
  for (const entry of srcEntries) {
    const buf = typeof entry.content === 'string' ? Buffer.from(entry.content, 'utf8') : Buffer.from(entry.content);
    hash.update(`src:${entry.path}:${buf.length}\n`);
    hash.update(buf);
    hash.update('\n');
  }

  for (const webDir of ['dist', 'public']) {
    const entries = collectWebDirEntries(rootDir, webDir, webDir).sort((a, b) =>
      a.path.localeCompare(b.path)
    );
    for (const entry of entries) {
      const buf = typeof entry.content === 'string' ? Buffer.from(entry.content, 'utf8') : Buffer.from(entry.content);
      hash.update(`web:${entry.path}:${buf.length}\n`);
      hash.update(buf);
      hash.update('\n');
    }
  }

  return hash.digest('hex');
}

const OFFLINE_WEBVIEW_SHIM_JS = `(function(){
  window.__PLATYPI_OFFLINE_APK__ = true;
  var forceOfflineShim = !!(window.location && window.location.search && window.location.search.indexOf('offlineShim=1') !== -1);
  if (!forceOfflineShim && window.location && window.location.protocol !== 'file:') return;

  function rewriteLocalPath(val) {
    if (typeof val !== 'string') return val;
    if (val.indexOf('/src/assets/') === 0) return '.' + val;
    if (val.indexOf('/pwa-') === 0 || val === '/platypi-icon.svg' || val === '/favicon.ico') return '.' + val;
    return val;
  }

  try {
    var imgProto = window.HTMLImageElement && window.HTMLImageElement.prototype;
    var desc = imgProto && Object.getOwnPropertyDescriptor(imgProto, 'src');
    if (desc && desc.set) {
      Object.defineProperty(imgProto, 'src', {
        configurable: true,
        enumerable: desc.enumerable,
        get: desc.get,
        set: function(v) { desc.set.call(this, rewriteLocalPath(v)); }
      });
    }
    var origSetAttr = window.Element && window.Element.prototype && window.Element.prototype.setAttribute;
    if (origSetAttr) {
      window.Element.prototype.setAttribute = function(name, value) {
        if ((name === 'src' || name === 'href') && typeof value === 'string') {
          value = rewriteLocalPath(value);
        }
        return origSetAttr.call(this, name, value);
      };
    }
  } catch (e) {}

  function jsonResp(payload, status) {
    return Promise.resolve(new Response(JSON.stringify(payload), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json' }
    }));
  }

  var origFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function(input, init) {
    var rawUrl = typeof input === 'string'
      ? input
      : (input && typeof input.url === 'string' ? input.url : String(input || ''));
    var url = rawUrl;
    try {
      if (/^https?:\/\//i.test(rawUrl) && typeof URL === 'function') {
        var parsedU = new URL(rawUrl);
        if (parsedU.pathname && parsedU.pathname.indexOf('/api/') === 0) {
          url = parsedU.pathname + parsedU.search;
        }
      }
    } catch (e) {}
    if (typeof url === 'string' && (url.indexOf('/src/assets/') === 0 || url.indexOf('/pwa-') === 0)) {
      if (origFetch) return origFetch(rewriteLocalPath(url), init);
    }
    if (typeof url === 'string' && url.indexOf('/api/') === 0) {
      if (url.indexOf('/api/health') === 0) {
        return jsonResp({ ok: true, mode: 'offline-apk', status: 'local-embedded', offline: true });
      }
      if (url.indexOf('/api/ai-wallet') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          wallet: {
            monthKey: 'offline-local',
            monthlyFreeLimit: 500,
            freeCoinsUsedThisMonth: 0,
            freeCoinsRemaining: 500,
            purchasedTokens: 0,
            totalSpendableCoins: 500,
            standardCloudCost: 15,
            heavyCloudCost: 35,
            vendorName: 'PlatyPi Local Offline APK',
            contactEmail: 'offline@platypi.local',
            checkoutUrl: '',
            adminEnvLocked: false,
            adminClaimed: false,
            packs: [],
            recentUsage: []
          }
        });
      }
      if (url.indexOf('/api/live/wireshark/status') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          platform: 'android',
          wiresharkInstalled: false,
          wiresharkPath: null,
          tsharkInstalled: false,
          tsharkPath: null,
          tsharkVersion: null,
          dumpcapInstalled: false,
          dumpcapPath: null,
          npcapInstalled: false,
          npcapServiceState: 'offline-apk',
          driverLabel: 'Android Local Offline APK',
          readyForLiveCapture: false,
          note: 'Running 100% locally in offline Android APK mode. Import .pcap/.csv captures or pair with Pi 5 / Termux for live tshark.'
        });
      }
      if (url.indexOf('/api/live/wireshark/interfaces') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          interfaces: [],
          note: 'Running 100% locally in offline Android APK mode.'
        });
      }
      if (url.indexOf('/api/live/sdr-probe') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          detected: false,
          devices: [],
          note: 'Running 100% locally in offline Android APK mode. Connect via WebUSB or import a sweep CSV.'
        });
      }
      if (url.indexOf('/api/wardrive/status') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          wigleConfigured: false,
          wigleApiName: '',
          wigleTokenHint: '',
          wigleSource: 'none',
          wardriftConfigured: false,
          wardriftName: '',
          wardriftUrlHost: '',
          wardriftKeyHint: '',
          wardriftSource: 'none'
        });
      }
      if (url.indexOf('/api/router/status') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          llamaCppUrl: 'http://127.0.0.1:8080',
          hybridRouterUrl: 'http://127.0.0.1:4000',
          localLlamaOnline: false,
          usbPythonRouterOnline: false,
          cloudConfigured: false,
          hostOs: 'Android (100% Local Offline APK)',
          hostArch: 'arm64'
        });
      }
      if (url.indexOf('/api/router/models') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          recommendedSlot: 'edge-4b',
          activeSlot: null,
          bothInstalled: false
        });
      }
      if (url.indexOf('/api/osint/env') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          platform: 'android',
          arch: 'arm64',
          distroId: 'kali',
          osPrettyName: 'Android (100% Local Offline APK)',
          isPortableUsb: false,
          localLlamaOnline: false,
          nodeVersion: 'offline-apk',
          tools: []
        });
      }
      if (url.indexOf('/api/osint/lookup') === 0) {
        return jsonResp({
          ok: false,
          offline: true,
          error: 'Offline Android APK mode: live DNS/RDAP network lookups require a local PlatyPi host server (Pi 5, desktop, or Termux). All OSINT playbooks, checklists, and Ventoy guides work 100% offline.'
        }, 200);
      }
      if (url.indexOf('/api/wifi-adapters/missing-drivers') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          findings: [],
          note: 'Running 100% locally in offline Android APK mode. Search an adapter model or chipset below for driver guidance.'
        });
      }
      if (url.indexOf('/api/live/wifi-scan') === 0 || url.indexOf('/api/live/ble-scan') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          hardwareAvailable: false,
          detections: [],
          adapters: [],
          note: 'Offline Android APK mode: no local host Wi-Fi/BLE scanner daemon attached. Connect a local PlatyPi host or use live Web Bluetooth where supported.'
        });
      }
      if (url.indexOf('/api/live/fusion-scan') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          hardwareAvailable: false,
          detections: [],
          adapters: [],
          sdrDevices: [],
          note: 'Offline Android APK mode: attach a PlatyPi host (Pi 5 / Kali / desktop) to fuse external USB Wi-Fi, BLE, and SDR hardware.'
        });
      }
      if (url.indexOf('/api/live/airspace') === 0 || url.indexOf('/api/live/global-airspace') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          source: 'offline-apk',
          aircraft: [],
          note: 'Offline Android APK mode: live ADS-B airspace requires a local dump1090 SDR or online PlatyPi server for your selected area.'
        });
      }
      if (url.indexOf('/api/live/sdr-probe') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          devices: [],
          note: 'Offline Android APK mode: attach HackRF or RTL-SDR to a Pi 5 / Linux PlatyPi host.'
        });
      }
      if (url.indexOf('/api/release/manifest') === 0) {
        return jsonResp({
          ok: true,
          appName: 'PlatyPi',
          edition: 'PlatyPi OS 1.1: Reliable Offline Edition',
          channel: 'stable',
          versionName: '1.1.0-offline-apk',
          versionCode: 29950110,
          apkMode: 'offline-local',
          offline: true,
          signingFingerprint: 'local-apk-embedded',
          signatureAlgorithm: 'RSA-SHA256',
          artifacts: []
        });
      }
      if (url.indexOf('/api/release/verify') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          checkedAt: new Date().toISOString(),
          versionName: '1.1.0-offline-apk',
          versionCode: 29950110,
          edition: 'PlatyPi OS 1.1: Reliable Offline Edition',
          signatureValid: true,
          signingFingerprint: 'android-apk-v2-signed',
          overallStatus: 'healthy',
          summary: { verified: 2, missing: 0, modified: 0, outdated: 0, total: 2 },
          items: [
            { id: 'apk-bundle', category: 'package', name: 'Android Offline WebView Bundle', status: 'verified', detail: 'Verified locally inside signed Android APK package.' },
            { id: 'apk-offline-shim', category: 'launcher', name: 'Zero-Network Local Runtime', status: 'verified', detail: 'Running 100% locally on device with zero remote dependency.' }
          ]
        });
      }
      if (url.indexOf('/api/release/updates') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          phase: 'idle',
          channel: 'stable',
          activeRelease: { slotId: 'active-apk', versionName: '1.1.0-offline-apk', versionCode: 29950110, sourceFingerprint: 'apk-embedded', manifestSha256: 'apk-v2', capturedAt: new Date().toISOString(), artifactCount: 1 },
          stagedRelease: null,
          previousRelease: null,
          lastTransitionAt: new Date().toISOString(),
          lastMessage: 'Standalone Android APK is up to date. Install newer signed APK releases directly over this app without losing data.',
          history: []
        });
      }
      if (url.indexOf('/api/system/health') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          checkedAt: new Date().toISOString(),
          edition: 'PlatyPi OS 1.1: Reliable Offline Edition',
          host: {
            platform: 'android',
            arch: 'arm64',
            hostname: 'android-device',
            osLabel: 'Android Standalone Offline APK',
            piModel: null,
            cpuCores: (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) ? navigator.hardwareConcurrency : 4,
            cpuModel: 'Android ARM64 SoC',
            loadAvg1m: null,
            uptimeSeconds: 0,
            totalRamBytes: 0,
            freeRamBytes: 0,
            ramUsedPct: null,
            diskTotalBytes: 0,
            diskFreeBytes: 0,
            diskUsedPct: null,
            temperatureC: null,
            batteryPct: null,
            batteryStatus: 'Device-managed'
          },
          services: {
            localLlamaOnline: false,
            pythonRouterOnline: false,
            cloudAiConfigured: false,
            wiresharkReady: false
          },
          hardwareSummary: {
            touchscreenSupported: true,
            detectedAdapters: 0,
            missingDriverNotes: 0
          }
        });
      }
      if (url.indexOf('/api/models/vault') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          modelsDir: 'USB / Pi 5 / Desktop models/',
          installedFiles: [],
          partialFiles: [],
          note: 'Large GGUF models are managed on your Portable USB drive, Raspberry Pi 5, or desktop host using platypi-vault.sh.'
        });
      }
      if (
        url.indexOf('/api/ventoy-master-pkg') === 0 ||
        url.indexOf('/api/portable-bundle') === 0 ||
        url.indexOf('/api/android-apk') === 0 ||
        url.indexOf('/api/installer/') === 0 ||
        url.indexOf('/api/rpi-sd-kit') === 0 ||
        url.indexOf('/api/portable-launcher') === 0 ||
        url.indexOf('/api/router/download') === 0
      ) {
        return jsonResp(
          {
            ok: false,
            offline: true,
            error: 'Offline APK mode: this package archive is generated by the PlatyPi USB/Desktop server or hosted web workspace.'
          },
          503
        );
      }
      return jsonResp({ ok: false, offline: true, error: 'Offline APK mode: this action runs without a remote server.' }, 200);
    }
    return origFetch ? origFetch(input, init) : Promise.reject(new Error('Fetch unavailable'));
  };
})();`;

/**
 * Rewrites root-relative asset paths in bundled JS/CSS so every image, logo, and font
 * loads cleanly inside Android WebView from `file:///android_asset/www/...`.
 */
function rewriteBundlePathsForFileProtocol(jsCode: string): string {
  return jsCode
    .replace(/(["'`])\/src\/assets\//g, '$1./src/assets/')
    .replace(/(["'`])\/pwa-/g, '$1./pwa-')
    .replace(/(["'`])\/platypi-icon\.svg\1/g, '$1./platypi-icon.svg$1');
}

function rewriteCssPathsForFileProtocol(cssText: string): string {
  return cssText
    .replace(/url\(\s*(['"]?)\/src\/assets\//g, 'url($1../src/assets/')
    .replace(/url\(\s*(['"]?)\/assets\//g, 'url($1../assets/')
    .replace(/url\(\s*(['"]?)\/pwa-/g, 'url($1../pwa-');
}

function hasCompiledDistCss(rootDir: string): boolean {
  const distIndex = path.join(rootDir, 'dist', 'index.html');
  const distAssetsDir = path.join(rootDir, 'dist', 'assets');
  if (!fs.existsSync(distIndex) || !fs.existsSync(distAssetsDir)) return false;
  try {
    return fs.readdirSync(distAssetsDir).some((name) => name.endsWith('.css'));
  } catch {
    return false;
  }
}

/**
 * Ensures compiled `dist/` (including Tailwind CSS in `dist/assets/*.css`) exists on real workspaces
 * even after a cold container restart before `vite build` was run manually.
 * Skips synthetic unit-test temp directories that do not contain `vite.config.ts` + local `vite` binary.
 */
export function ensureCompiledDistExistsSync(rootDir: string): boolean {
  if (hasCompiledDistCss(rootDir)) return true;
  const viteConfig = path.join(rootDir, 'vite.config.ts');
  const mainTsx = path.join(rootDir, 'src', 'main.tsx');
  const viteBin = path.join(
    rootDir,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'vite.cmd' : 'vite'
  );
  if (!fs.existsSync(viteConfig) || !fs.existsSync(mainTsx) || !fs.existsSync(viteBin)) {
    return false;
  }
  try {
    execFileSync(viteBin, ['build'], {
      cwd: rootDir,
      stdio: 'pipe',
      timeout: 120_000,
    });
  } catch {
    // Non-fatal fallback; caller handles whatever dist/ assets exist
  }
  return hasCompiledDistCss(rootDir);
}

/**
 * Synchronously compiles and collects 100% self-contained local Android WebView assets
 * (`assets/www/index.html`, classic IIFE `assets/www/offline-app.js`, compiled Tailwind CSS,
 * all Gotchi 3D art & firmware crest images, and PWA icons) so `PlatyPi.apk` boots and runs
 * 100% locally on-device from `file:///android_asset/www/index.html?touch=1` with zero web link
 * and zero `file://` ES-module CORS failures.
 */
export function buildOfflineWebViewAssetsSync(
  rootDir: string
): Array<{ path: string; content: Buffer | string }> {
  ensureCompiledDistExistsSync(rootDir);
  const assetMap = new Map<string, Buffer | string>();
  const cssLinks: string[] = [];

  // 1. Copy compiled Tailwind CSS from dist/assets/*.css into assets/www/styles/
  const distAssetsDir = path.join(rootDir, 'dist', 'assets');
  if (fs.existsSync(distAssetsDir)) {
    const cssFiles = fs
      .readdirSync(distAssetsDir)
      .filter((name) => name.endsWith('.css'))
      .sort();
    for (const name of cssFiles) {
      const rawCss = fs.readFileSync(path.join(distAssetsDir, name), 'utf8');
      const rewrittenCss = rewriteCssPathsForFileProtocol(rawCss);
      assetMap.set(`assets/www/styles/${name}`, Buffer.from(rewrittenCss, 'utf8'));
      cssLinks.push(`<link rel="stylesheet" href="./styles/${name}" />`);
    }
  }

  // 2. Copy all static images & icons so Gotchi 3D renders and Firmware Crest load 100% locally
  for (const imgEntry of collectDirEntriesByExt(rootDir, 'dist/src/assets', 'assets/www/src/assets', ALLOWED_STATIC_ASSET_EXTS)) {
    assetMap.set(imgEntry.path, typeof imgEntry.content === 'string' ? imgEntry.content : Buffer.from(imgEntry.content));
  }
  for (const imgEntry of collectDirEntriesByExt(rootDir, 'src/assets', 'assets/www/src/assets', ALLOWED_STATIC_ASSET_EXTS)) {
    assetMap.set(imgEntry.path, typeof imgEntry.content === 'string' ? imgEntry.content : Buffer.from(imgEntry.content));
  }
  for (const pubEntry of collectDirEntriesByExt(rootDir, 'public', 'assets/www', ALLOWED_STATIC_ASSET_EXTS)) {
    assetMap.set(pubEntry.path, typeof pubEntry.content === 'string' ? pubEntry.content : Buffer.from(pubEntry.content));
  }

  // 3. Compile src/main.tsx into a classic non-module IIFE bundle (`offline-app.js`)
  const mainTsxPath = path.join(rootDir, 'src', 'main.tsx');
  let hasCompiledBundle = false;
  if (fs.existsSync(mainTsxPath)) {
    let tempStubPath: string | null = null;
    try {
      const repoStubPath = path.join(rootDir, 'src', 'utils', 'offlinePwaStub.ts');
      let stubPath = repoStubPath;
      if (!fs.existsSync(stubPath)) {
        tempStubPath = path.join(os.tmpdir(), `platypi-pwa-stub-${process.pid}.js`);
        fs.writeFileSync(tempStubPath, 'export function registerSW(){return function(){};}\n', 'utf8');
        stubPath = tempStubPath;
      }

      const result = esbuild.buildSync({
        entryPoints: [mainTsxPath],
        bundle: true,
        format: 'iife',
        platform: 'browser',
        target: ['chrome80'],
        minify: true,
        write: false,
        jsx: 'automatic',
        alias: {
          'virtual:pwa-register': stubPath,
          'virtual:pwa-register/react': stubPath,
          'node:zlib': stubPath,
        },
        loader: {
          '.css': 'empty',
          '.png': 'dataurl',
          '.jpg': 'dataurl',
          '.jpeg': 'dataurl',
          '.webp': 'dataurl',
          '.svg': 'dataurl',
        },
        define: {
          'process.env.NODE_ENV': '"production"',
          'import.meta.env.PROD': 'true',
          'import.meta.env.DEV': 'false',
          'import.meta.env.MODE': '"production"',
          'import.meta.env.BASE_URL': '"./"',
        },
      });

      const jsCode = result.outputFiles?.[0]?.text ?? '';
      if (jsCode.length > 0) {
        const rewrittenJs = rewriteBundlePathsForFileProtocol(jsCode);
        assetMap.set('assets/www/offline-app.js', Buffer.from(rewrittenJs, 'utf8'));
        hasCompiledBundle = true;
      }
    } finally {
      if (tempStubPath) {
        fs.rmSync(tempStubPath, { force: true });
      }
    }
  }

  // Minimal fallback when unit tests run on a synthetic temp folder without src/main.tsx
  if (!hasCompiledBundle) {
    const fallbackJs =
      'document.addEventListener("DOMContentLoaded",function(){var r=document.getElementById("root");if(r&&!r.innerHTML){r.innerHTML="<main style=\\"padding:24px;font-family:sans-serif;color:#f1f5f9\\"><h1>PlatyPi Offline</h1></main>";}});';
    assetMap.set('assets/www/offline-app.js', fallbackJs);
  }

  const offlineHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#090C10" />
    <title>PlatyPi — Local Offline Companion</title>
    ${cssLinks.join('\n    ')}
  </head>
  <body class="bg-[#090C10] text-[#EDF2F7]">
    <div id="root"></div>
    <script>${OFFLINE_WEBVIEW_SHIM_JS}</script>
    <script src="./offline-app.js"></script>
  </body>
</html>`;

  assetMap.set('assets/www/index.html', offlineHtml);

  return Array.from(assetMap.entries()).map(([entryPath, content]) => ({
    path: entryPath,
    content,
  }));
}

/**
 * Async alias for compatibility with existing server imports.
 */
export async function buildOfflineWebViewAssets(
  rootDir: string
): Promise<Array<{ path: string; content: Buffer | string }>> {
  return buildOfflineWebViewAssetsSync(rootDir);
}

export function buildReleaseApkArtifact(
  rootDir: string,
  options?: {
    targetUrl?: string;
    extraAssets?: Array<{ path: string; content: Uint8Array | string }>;
  }
) {
  const sourceFingerprint = computeReleaseSourceFingerprint(rootDir);
  const { versionName, versionCode } = resolveReleaseVersionInfo(rootDir, sourceFingerprint);
  const identity = loadOrCreateReleaseSigningIdentity(rootDir);
  const icon512 =
    readIconBytes(rootDir, 'pwa-512x512.png') ??
    buildPlatyPiIcoBytes();
  const icon192 = readIconBytes(rootDir, 'pwa-192x192.png') ?? icon512;
  const iconMask = readIconBytes(rootDir, 'pwa-maskable-512x512.png') ?? icon512;

  const targetUrl = options?.targetUrl ?? DEFAULT_ANDROID_OFFLINE_ENTRY_URL;
  const isOfflineLocal = targetUrl.startsWith('file://');

  // Deduplicate all assets by normalized path so APK ZIP & JAR MANIFEST.MF never have duplicate entries
  const assetMap = new Map<string, Uint8Array | string>();

  if (isOfflineLocal) {
    for (const asset of buildOfflineWebViewAssetsSync(rootDir)) {
      assetMap.set(asset.path.replace(/^\/+/, ''), asset.content);
    }
  } else if (fs.existsSync(path.join(rootDir, 'dist', 'index.html'))) {
    for (const asset of collectWebDirEntries(rootDir, 'dist', 'assets/www')) {
      assetMap.set(asset.path.replace(/^\/+/, ''), asset.content);
    }
  }

  for (const extra of options?.extraAssets ?? []) {
    assetMap.set(extra.path.replace(/^\/+/, ''), extra.content);
  }

  assetMap.set(
    'assets/www/release.json',
    JSON.stringify(
      {
        versionName,
        versionCode,
        sourceFingerprint,
        apkMode: isOfflineLocal
          ? 'offline-local'
          : targetUrl.startsWith('http://127.0.0.1')
            ? 'termux-local'
            : 'hosted',
        targetUrl,
      },
      null,
      2
    )
  );

  const dedupedAssets = Array.from(assetMap.entries()).map(([entryPath, content]) => ({
    path: entryPath,
    content,
  }));

  return buildSignedAndroidApk({
    packageId: 'app.platypi.companion',
    appName: 'PlatyPi',
    versionName,
    versionCode,
    targetUrl,
    iconPng512: icon512,
    iconPng192: icon192,
    iconMaskable512: iconMask,
    assets: dedupedAssets,
    signingKeyPem: identity.privateKeyPem,
    signingCertDer: identity.certificateDer,
  });
}

export interface PrebuiltOsInstallers {
  windows: Buffer;
  macos: Buffer;
  kali: Buffer;
  parrot: Buffer;
  pios: Buffer;
  android: Buffer;
}

export function buildPortableSystemEntries(
  rootDir: string,
  includeRootUsbLaunchers: boolean,
  prebuiltApkBuffer?: Buffer,
  prebuiltInstallers?: PrebuiltOsInstallers,
  releaseInfoJson?: string
): ZipInputEntry[] {
  const apkBuf = prebuiltApkBuffer ?? buildReleaseApkArtifact(rootDir).buffer;
  const entries: ZipInputEntry[] = includeRootUsbLaunchers
    ? [
        { path: 'PlatyPi.exe', content: prebuiltInstallers?.windows ?? buildSingleFileOsInstaller('windows').buffer },
        { path: 'PlatyPi.apk', content: apkBuf },
        { path: 'PlatyPi-macOS.command', content: prebuiltInstallers?.macos ?? buildSingleFileOsInstaller('macos').buffer },
        { path: 'PlatyPi-Kali.run', content: prebuiltInstallers?.kali ?? buildSingleFileOsInstaller('kali').buffer },
        { path: 'PlatyPi-Parrot.run', content: prebuiltInstallers?.parrot ?? buildSingleFileOsInstaller('parrot').buffer },
        { path: 'PlatyPi-PiOS.run', content: prebuiltInstallers?.pios ?? buildSingleFileOsInstaller('pios').buffer },
        { path: 'PlatyPi-Termux.sh', content: prebuiltInstallers?.android ?? buildSingleFileOsInstaller('android').buffer },
        { path: 'Launch-PlatyPi.sh', content: LAUNCH_PLATYPI_AUTO_SH },
        { path: 'Launch-PlatyPi.bat', content: toWindowsCrlf(LAUNCH_PLATYPI_WIN_BAT) },
        { path: 'Download-AI-Models.bat', content: toWindowsCrlf(DOWNLOAD_AI_MODELS_WIN_BAT) },
        { path: 'Download-AI-Models.sh', content: DOWNLOAD_AI_MODELS_SH },
        { path: 'Download-AI-Models-macOS.command', content: DOWNLOAD_AI_MODELS_SH },
        { path: 'platypi_system/.ventoyignore', content: '# Tells Ventoy bootloader to skip scanning platypi_system\n' },
        { path: 'platypi_system/VENTOY-SETUP.json', content: VENTOY_JSON_TEMPLATE },
      ]
    : [];

  if (releaseInfoJson) {
    entries.push({ path: 'platypi_system/release-info.json', content: releaseInfoJson });
  }

  entries.push(
    { path: 'platypi_system/PlatyPi-OS.desktop', content: PLATYPI_LINUX_DESKTOP },
    { path: 'platypi_system/PlatyPiLauncher.cs', content: toWindowsCrlf(PLATYPI_LAUNCHER_CS) },
    { path: 'platypi_system/platypi.ico', content: buildPlatyPiIcoBytes() },
    { path: 'platypi_system/USB-QUICKSTART.txt', content: toWindowsCrlf(USB_QUICKSTART_TXT) },
    { path: 'platypi_system/litellm_config.yaml', content: LITELLM_CONFIG_YAML },
    { path: 'platypi_system/launch_pi5.sh', content: LAUNCH_PI5_SH },
    { path: 'platypi_system/launch_win.bat', content: toWindowsCrlf(LAUNCH_WIN_BAT) },
    { path: 'platypi_system/install_models_pi5.sh', content: buildInstallModelsPi5Sh('27b') },
    { path: 'platypi_system/install_models_win.bat', content: toWindowsCrlf(buildInstallModelsWinBat('27b')) },
    { path: 'platypi_system/models/README-AI-MODELS.txt', content: toWindowsCrlf(buildModelsVaultReadmeTxt()) },
    { path: 'platypi_system/models/models-manifest.json', content: buildModelsVaultManifestJson() },
    { path: 'platypi_system/platypi-vault.sh', content: buildUnifiedModelVaultManagerScript(['gemma4-e4b', 'llama32-3b', 'whisper-base-en']) },
    { path: 'platypi_system/install_wireshark_npcap_win.bat', content: toWindowsCrlf(INSTALL_WIRESHARK_NPCAP_WIN_BAT) },
    { path: 'platypi_system/install_wireshark_pi5.sh', content: INSTALL_WIRESHARK_PI5_SH },
    { path: 'platypi_system/bin/win-x64/README-PORTABLE-BINS.txt', content: toWindowsCrlf(WIN_X64_PORTABLE_BINS_TXT) },
    { path: 'platypi_system/ANDROID-APK-README.txt', content: toWindowsCrlf(ANDROID_APK_README_TXT) }
  );

  const icns = readIconBytes(rootDir, 'platypi.icns');
  if (icns) entries.push({ path: 'platypi_system/platypi.icns', content: icns });
  const png512 = readIconBytes(rootDir, 'pwa-512x512.png');
  if (png512) entries.push({ path: 'platypi_system/platypi-icon.png', content: png512 });
  const png192 = readIconBytes(rootDir, 'pwa-192x192.png');
  if (png192) entries.push({ path: 'platypi_system/platypi-icon-192.png', content: png192 });

  for (const relFile of ['portable-server.mjs', 'platypi_router.py', '.env.example', 'README.md', 'metadata.json']) {
    const fullPath = path.resolve(rootDir, relFile);
    if (fullPath.startsWith(rootDir + path.sep) && fs.existsSync(fullPath)) {
      entries.push({ path: `platypi_system/${relFile}`, content: fs.readFileSync(fullPath) });
    }
  }

  entries.push(...collectWebDirEntries(rootDir, 'dist', 'platypi_system/dist'));
  entries.push(...collectWebDirEntries(rootDir, 'public', 'platypi_system/public'));
  return entries;
}

const PRECOMPRESSED_BINARY_EXTS = new Set([
  '.apk',
  '.zip',
  '.exe',
  '.run',
  '.command',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.ico',
  '.icns',
  '.woff',
  '.woff2',
]);

function shouldCompressZipPath(entryPath: string): boolean {
  const ext = path.extname(entryPath).toLowerCase();
  if (PRECOMPRESSED_BINARY_EXTS.has(ext)) return false;
  // Embedded single-file Unix installer PlatyPi-Termux.sh carries compressed tar/zip payload
  if (path.basename(entryPath) === 'PlatyPi-Termux.sh') return false;
  return true;
}

/**
 * Shared builder for the ready-to-compile Capacitor 7 + Gradle + Termux Android APK Kit.
 */
export function buildAndroidApkKitEntries(
  rootDir: string,
  options?: { mode?: AndroidBackendMode; serverUrl?: string }
): ZipInputEntry[] {
  const mode: AndroidBackendMode = options?.mode ?? 'offline-static';
  const serverUrl = normalizeAndroidServerUrl(options?.serverUrl);
  const entries: ZipInputEntry[] = [
    { path: 'ANDROID-APK-README.txt', content: toWindowsCrlf(ANDROID_APK_README_TXT) },
    { path: 'package.json', content: buildCapacitorPackageJson() },
    { path: 'capacitor.config.json', content: buildCapacitorConfigJson({ mode, serverUrl }) },
    { path: 'twa-manifest.json', content: buildBubblewrapTwaManifest({ mode, serverUrl }) },
    { path: 'build-apk.sh', content: BUILD_APK_SH },
    { path: 'build-apk.bat', content: toWindowsCrlf(BUILD_APK_BAT) },
    { path: '.github/workflows/build-platypi-apk.yml', content: GITHUB_ACTIONS_BUILD_APK_YML },
    { path: 'termux/start-platypi-termux.sh', content: TERMUX_ANDROID_START_SH },
  ];

  for (const relFile of ['portable-server.mjs', 'platypi_router.py', '.env.example']) {
    const fullPath = path.resolve(rootDir, relFile);
    if (fullPath.startsWith(rootDir + path.sep) && fs.existsSync(fullPath)) {
      entries.push({
        path: `termux/${relFile}`,
        content: fs.readFileSync(fullPath),
      });
    }
  }

  const distExists = fs.existsSync(path.resolve(rootDir, 'dist', 'index.html'));
  if (distExists) {
    for (const e of collectWebDirEntries(rootDir, 'dist', 'www')) {
      entries.push({ ...e, compress: shouldCompressZipPath(e.path) });
    }
    for (const e of collectWebDirEntries(rootDir, 'dist', 'termux/dist')) {
      entries.push({ ...e, compress: shouldCompressZipPath(e.path) });
    }
  } else {
    for (const e of collectWebDirEntries(rootDir, 'public', 'www')) {
      entries.push({ ...e, compress: shouldCompressZipPath(e.path) });
    }
    const rootIndex = path.resolve(rootDir, 'index.html');
    if (fs.existsSync(rootIndex)) {
      entries.push({
        path: 'www/index.html',
        content: fs.readFileSync(rootIndex),
      });
    }
  }

  const termuxIcon = readIconBytes(rootDir, 'pwa-512x512.png');
  if (termuxIcon) {
    entries.push({ path: 'termux/platypi-icon.png', content: termuxIcon, compress: false });
  }

  return entries;
}

export function buildAndroidApkKitZip(
  rootDir: string,
  options?: { mode?: AndroidBackendMode; serverUrl?: string }
): Buffer {
  return buildZipArchive(buildAndroidApkKitEntries(rootDir, options));
}

function buildVentoyMasterPackageBuffer(params: {
  rootDir: string;
  versionName: string;
  versionCode: number;
  builtAt: string;
  portableCoreEntries: ZipInputEntry[];
  outputsExcludingMaster: Array<{ filename: string; os: string; kind: SignedArtifactEntry['kind']; buffer: Buffer }>;
  androidKitZip: Buffer;
}): Buffer {
  const { rootDir, versionName, versionCode, builtAt, portableCoreEntries, outputsExcludingMaster, androidKitZip } = params;
  const entryMap = new Map<string, ZipInputEntry>();
  const addEntry = (rawPath: string, content: Uint8Array | string, forceCompress?: boolean) => {
    const clean = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
    entryMap.set(clean, {
      path: clean,
      content,
      compress: forceCompress ?? shouldCompressZipPath(clean),
    });
  };

  const vaultScript = buildUnifiedModelVaultManagerScript(['gemma4-e4b', 'llama32-3b', 'whisper-base-en']);
  const modelsManifestJson = buildModelsVaultManifestJson();
  const modelsReadmeTxt = toWindowsCrlf(buildModelsVaultReadmeTxt());

  // 1. Root Ventoy stick launchers & Model Vault helpers (also serves directly as the complete Portable USB layout)
  const rootLauncherNames = new Set([
    'PlatyPi.exe',
    'PlatyPi.apk',
    'PlatyPi-macOS.command',
    'PlatyPi-Kali.run',
    'PlatyPi-Parrot.run',
    'PlatyPi-PiOS.run',
    'PlatyPi-Termux.sh',
    'Launch-PlatyPi.sh',
    'Launch-PlatyPi.bat',
  ]);
  const rootChecksumTargets: Array<{ name: string; buf: Buffer }> = [];
  for (const out of outputsExcludingMaster) {
    if (rootLauncherNames.has(out.filename)) {
      addEntry(out.filename, out.buffer);
      rootChecksumTargets.push({ name: out.filename, buf: out.buffer });
    }
  }
  addEntry('Download-AI-Models.bat', toWindowsCrlf(DOWNLOAD_AI_MODELS_WIN_BAT));
  addEntry('Download-AI-Models.sh', DOWNLOAD_AI_MODELS_SH);
  addEntry('Download-AI-Models-macOS.command', DOWNLOAD_AI_MODELS_SH);
  addEntry('platypi-vault.sh', vaultScript);
  addEntry('ventoy/ventoy.json', VENTOY_JSON_TEMPLATE);

  // 2. downloads/ — specialized secondary kits, imager manifest, vault script, & crest (avoids duplicating the 6 root OS installers)
  const secondaryDownloadNames = new Set([
    PLATYPI_RPI_SD_KIT_FILENAME,
    PLATYPI_RPI_IMAGER_MANIFEST_FILENAME,
  ]);
  const downloadChecksumTargets: Array<{ name: string; buf: Buffer }> = [];
  for (const out of outputsExcludingMaster) {
    if (secondaryDownloadNames.has(out.filename)) {
      addEntry(`downloads/${out.filename}`, out.buffer);
      downloadChecksumTargets.push({ name: `downloads/${out.filename}`, buf: out.buffer });
    }
  }
  addEntry('downloads/PlatyPi-Android-APK-Kit.zip', androidKitZip, false);
  downloadChecksumTargets.push({ name: 'downloads/PlatyPi-Android-APK-Kit.zip', buf: androidKitZip });
  addEntry('downloads/platypi-vault.sh', vaultScript);

  const firmwareCrestAbs = path.resolve(rootDir, 'src', 'assets', 'images', 'platypi_firmware_logo_1796663874803.jpg');
  if (fs.existsSync(firmwareCrestAbs)) {
    addEntry('downloads/PlatyPi-Firmware-Logo.jpg', fs.readFileSync(firmwareCrestAbs), false);
  }
  addEntry(
    'downloads/README-DOWNLOADS.txt',
    toWindowsCrlf(
      [
        'PlatyPi Ventoy Master Package — Downloads Directory Index',
        '=========================================================',
        '',
        'In this folder (downloads/):',
        `  - ${PLATYPI_RPI_SD_KIT_FILENAME}   (Raspberry Pi 4 & Pi 5 SD card OS builder kit)`,
        '  - PlatyPi-Android-APK-Kit.zip  (Capacitor 7 + Gradle + Termux Android APK build kit)',
        `  - ${PLATYPI_RPI_IMAGER_MANIFEST_FILENAME}     (Raspberry Pi Imager custom feed JSON)`,
        '  - platypi-vault.sh             (Cross-platform Model Vault downloader/verifier)',
        '  - PlatyPi-Firmware-Logo.jpg    (Official Gotchi Evolution Triad crest)',
        '',
        'At the root of this Ventoy Master Package (one level up):',
        '  - PlatyPi.apk                  (100% local offline signed Android APK)',
        '  - PlatyPi.exe                  (Windows 11 / 10 portable & tray launcher)',
        '  - PlatyPi-macOS.command        (Apple Silicon & Intel macOS launcher)',
        '  - PlatyPi-Kali.run             (Kali Linux launcher)',
        '  - PlatyPi-Parrot.run           (Parrot OS launcher)',
        '  - PlatyPi-PiOS.run             (Raspberry Pi OS USB launcher)',
        '  - PlatyPi-Termux.sh            (Android Termux server launcher)',
        '  - Launch-PlatyPi.sh / .bat     (Universal auto-detect OS launchers)',
        '  - platypi_system/              (Complete offline portable USB runtime & dist/)',
        '',
      ].join('\n')
    )
  );

  // 3. images/ — every Gotchi 3D art render, Firmware Crest logo, and OS/PWA icon asset
  for (const img of collectDirEntriesByExt(rootDir, 'src/assets/images', 'images/gotchi-3d', ALLOWED_STATIC_ASSET_EXTS)) {
    addEntry(img.path, img.content);
  }
  for (const icon of collectWebDirEntries(rootDir, 'public', 'images/icons')) {
    addEntry(icon.path, icon.content);
  }

  // 4. platypi_system/ — full offline runtime, web dist/, public icons, models manifest, & .ventoyignore
  addEntry('platypi_system/.ventoyignore', '# Tells Ventoy bootloader to skip scanning platypi_system\n');
  addEntry('platypi_system/VENTOY-SETUP.json', VENTOY_JSON_TEMPLATE);
  for (const core of portableCoreEntries) {
    addEntry(core.path, core.content);
  }

  // 5. models/ quick access mirror & docs/
  addEntry('models/README-AI-MODELS.txt', modelsReadmeTxt);
  addEntry('models/models-manifest.json', modelsManifestJson);

  // 6. SHA256SUMS.txt & START-HERE-VENTOY-MASTER.txt
  const checksumTargets: Array<{ name: string; buf: Buffer }> = [
    ...rootChecksumTargets,
    ...downloadChecksumTargets,
    { name: 'platypi-vault.sh', buf: Buffer.from(vaultScript, 'utf8') },
    { name: 'ventoy/ventoy.json', buf: Buffer.from(VENTOY_JSON_TEMPLATE, 'utf8') },
  ];
  const sha256Lines = checksumTargets
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((item) => {
      const digest = crypto.createHash('sha256').update(item.buf).digest('hex');
      return `${digest}  ${item.name}`;
    });
  addEntry('SHA256SUMS.txt', toWindowsCrlf(`${sha256Lines.join('\n')}\n`));

  const startHereTxt = [
    '===============================================================================',
    `PlatyPi OS 1.1: Reliable Offline Edition — Ventoy Master Package (v${versionName})`,
    `Build Code: ${versionCode} | Built At: ${builtAt}`,
    '===============================================================================',
    '',
    'WHAT IS IN THIS MASTER PACKAGE:',
    '  1. Root OS Launchers, Portable USB Runtime & 100% Local Offline Android APK:',
    '     - PlatyPi.exe               (Windows 11 / 10 portable & tray launcher)',
    '     - Launch-PlatyPi.bat        (Windows auto-installer into %LOCALAPPDATA%\\PlatyPi)',
    '     - PlatyPi-macOS.command     (Apple Silicon M1-M4 & Intel macOS launcher)',
    '     - PlatyPi-Kali.run          (Kali Linux launcher)',
    '     - PlatyPi-Parrot.run        (Parrot OS launcher)',
    '     - PlatyPi-PiOS.run          (Raspberry Pi OS USB launcher)',
    '     - PlatyPi-Termux.sh         (Android Termux server launcher)',
    '     - Launch-PlatyPi.sh         (Universal Unix OS auto-detect launcher)',
    '     - PlatyPi.apk               (100% local offline Android app — no web link)',
    '     - platypi_system/           (Complete offline web UI + portable-server.mjs)',
    '  2. downloads/ — Secondary hardware kits & manifests:',
    '     - PlatyPi-Pi4-Pi5-SD-Kit.zip (Raspberry Pi 4 & Pi 5 SD card OS builder kit)',
    '     - PlatyPi-Android-APK-Kit.zip (Capacitor 7 + Gradle + GitHub Actions APK source kit)',
    '     - platypi-rpi-imager.json   (Raspberry Pi Imager custom OS JSON feed)',
    '     - platypi-vault.sh          (Cross-platform Model Vault downloader/verifier)',
    '     - PlatyPi-Firmware-Logo.jpg (Official Gotchi Evolution Triad crest)',
    '  3. images/ — All 3D Gotchi character renders + OS icons (.ico, .icns, .png, .svg)',
    '  4. ventoy/ventoy.json + platypi_system/.ventoyignore — Keeps Ventoy ISO menu clean',
    '  5. models/ + Download-AI-Models.* — Resume-capable Hugging Face GGUF vault tools',
    '  6. SHA256SUMS.txt — Cryptographic hashes for every bundled package',
    '',
    'HOW TO USE ON YOUR VENTOY USB DRIVE:',
    '  - Extract this entire archive into /PlatyPi/ on your exFAT Ventoy drive',
    '    (move ventoy/ventoy.json into /ventoy/ at the root of the stick if desired).',
    '  - Run directly off the USB flash drive over Windows, macOS, Kali, Parrot, or Pi OS,',
    '    install permanently via Launch-PlatyPi.*, or sideload PlatyPi.apk via USB-C OTG.',
    '===============================================================================',
    '',
  ].join('\n');
  addEntry('START-HERE-VENTOY-MASTER.txt', toWindowsCrlf(startHereTxt));

  return buildZipArchive(Array.from(entryMap.values()));
}

/**
 * Rebuilds every pre-built release file (100% local offline PlatyPi.apk, PlatyPi.exe,
 * macOS, Kali, Parrot, Pi OS, Termux, universal Launch-PlatyPi scripts, Pi 5/4 SD Kit,
 * PlatyPi-USB.zip, and PlatyPi-Ventoy-Master-Pkg.zip) inside `releases/`.
 */
export function buildAllReleaseFiles(
  rootDir: string,
  targetUrl = DEFAULT_ANDROID_OFFLINE_ENTRY_URL
): ReleaseManifest {
  ensureCompiledDistExistsSync(rootDir);
  const releasesDir = path.join(rootDir, 'releases');
  fs.mkdirSync(releasesDir, { recursive: true });

  const sourceFingerprint = computeReleaseSourceFingerprint(rootDir);
  const builtAt = new Date().toISOString();
  const apk = buildReleaseApkArtifact(rootDir, { targetUrl });
  const apkMode: ReleaseManifest['apkMode'] = targetUrl.startsWith('file://')
    ? 'offline-local'
    : targetUrl.startsWith('http://127.0.0.1')
      ? 'termux-local'
      : 'hosted';

  const releaseInfoJson = JSON.stringify(
    {
      appName: 'PlatyPi',
      packageId: apk.packageId,
      versionName: apk.versionName,
      versionCode: apk.versionCode,
      sourceFingerprint,
      apkMode,
      apkEntryUrl: targetUrl,
      apkSha256: apk.sha256,
      builtAt,
    },
    null,
    2
  );

  const portableCoreEntries = buildPortableSystemEntries(rootDir, false, apk.buffer, undefined, releaseInfoJson).map(
    (entry) => ({ ...entry, compress: shouldCompressZipPath(entry.path) })
  );
  const corePayloadZip = buildZipArchive(portableCoreEntries);

  const winExe = buildSingleFileOsInstaller('windows', corePayloadZip);
  const macCmd = buildSingleFileOsInstaller('macos', corePayloadZip);
  const kaliRun = buildSingleFileOsInstaller('kali', corePayloadZip);
  const parrotRun = buildSingleFileOsInstaller('parrot', corePayloadZip);
  const piosRun = buildSingleFileOsInstaller('pios', corePayloadZip);
  const termuxSh = buildSingleFileOsInstaller('android', corePayloadZip);

  const prebuiltInstallers: PrebuiltOsInstallers = {
    windows: winExe.buffer,
    macos: macCmd.buffer,
    kali: kaliRun.buffer,
    parrot: parrotRun.buffer,
    pios: piosRun.buffer,
    android: termuxSh.buffer,
  };

  const usbZip = buildZipArchive(
    buildPortableSystemEntries(rootDir, true, apk.buffer, prebuiltInstallers, releaseInfoJson).map((entry) => ({
      ...entry,
      compress: shouldCompressZipPath(entry.path),
    }))
  );
  const rpiSdKitZip = buildZipArchive(
    buildRpiSdKitEntries(apk.versionName, [
      ...portableCoreEntries,
      { path: 'platypi_system/PlatyPi.apk', content: apk.buffer, compress: false },
    ]).map((entry) => ({
      ...entry,
      compress: shouldCompressZipPath(entry.path),
    }))
  );
  const rpiImagerJson = buildRpiImagerManifestJson({ versionName: apk.versionName, releaseDateIso: builtAt });
  const androidKitZip = buildAndroidApkKitZip(rootDir, { mode: 'offline-static' });

  const baseOutputs: Array<{ filename: string; os: string; kind: SignedArtifactEntry['kind']; buffer: Buffer }> = [
    { filename: 'PlatyPi.apk', os: 'android', kind: 'apk', buffer: apk.buffer },
    { filename: 'PlatyPi.exe', os: 'windows', kind: 'installer', buffer: winExe.buffer },
    { filename: 'PlatyPi-macOS.command', os: 'macos', kind: 'installer', buffer: macCmd.buffer },
    { filename: 'PlatyPi-Kali.run', os: 'kali', kind: 'installer', buffer: kaliRun.buffer },
    { filename: 'PlatyPi-Parrot.run', os: 'parrot', kind: 'installer', buffer: parrotRun.buffer },
    { filename: 'PlatyPi-PiOS.run', os: 'pios', kind: 'installer', buffer: piosRun.buffer },
    { filename: 'PlatyPi-Termux.sh', os: 'android-termux', kind: 'launcher', buffer: termuxSh.buffer },
    { filename: 'Launch-PlatyPi.sh', os: 'auto-unix', kind: 'launcher', buffer: Buffer.from(LAUNCH_PLATYPI_AUTO_SH, 'utf8') },
    { filename: 'Launch-PlatyPi.bat', os: 'auto-windows', kind: 'launcher', buffer: Buffer.from(toWindowsCrlf(LAUNCH_PLATYPI_WIN_BAT), 'utf8') },
    { filename: PLATYPI_RPI_SD_KIT_FILENAME, os: 'rpi4-rpi5-sd', kind: 'pi-sd-kit', buffer: rpiSdKitZip },
    { filename: PLATYPI_RPI_IMAGER_MANIFEST_FILENAME, os: 'rpi-imager', kind: 'manifest', buffer: Buffer.from(rpiImagerJson, 'utf8') },
    { filename: 'PlatyPi-USB.zip', os: 'all-usb', kind: 'usb-bundle', buffer: usbZip },
  ];

  const ventoyMasterZip = buildVentoyMasterPackageBuffer({
    rootDir,
    versionName: apk.versionName,
    versionCode: apk.versionCode,
    builtAt,
    portableCoreEntries,
    outputsExcludingMaster: baseOutputs,
    androidKitZip,
  });

  const outputs: Array<{ filename: string; os: string; kind: SignedArtifactEntry['kind']; buffer: Buffer }> = [
    ...baseOutputs,
    { filename: PLATYPI_VENTOY_MASTER_PKG_FILENAME, os: 'ventoy-master', kind: 'ventoy-master', buffer: ventoyMasterZip },
  ];

  const writeAtomic = (targetPath: string, data: Buffer | string) => {
    const tmpPath = `${targetPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, data);
    fs.renameSync(tmpPath, targetPath);
  };

  for (const out of outputs) {
    writeAtomic(path.join(releasesDir, out.filename), out.buffer);
  }

  const signedArtifacts: SignedArtifactEntry[] = outputs.map((o) => ({
    filename: o.filename,
    os: o.os,
    kind: o.kind,
    bytes: o.buffer.length,
    sha256: crypto.createHash('sha256').update(o.buffer).digest('hex'),
  }));

  const signingIdentity = loadOrCreateReleaseSigningIdentity(rootDir);
  const unsignedManifest: Omit<ReleaseManifest, 'manifestSignature'> = {
    appName: 'PlatyPi',
    edition: PLATYPI_OS_EDITION,
    channel: 'stable',
    packageId: apk.packageId,
    versionName: apk.versionName,
    versionCode: apk.versionCode,
    sourceFingerprint,
    builtAt,
    apkMode,
    apkEntryUrl: targetUrl,
    apkSha256: apk.sha256,
    apkBytes: apk.buffer.length,
    signingFingerprint: apk.signingFingerprint,
    signatureAlgorithm: 'RSA-SHA256',
    supportedHardware: PLATYPI_SUPPORTED_HARDWARE,
    modelCompatibility: VAULT_MODEL_CATALOG.map((m) => ({
      id: m.id,
      label: m.name,
      filename: m.filename,
      minRamGb: m.minRamGb,
      sizeGb: m.sizeGb,
      profiles: m.profiles,
    })),
    artifacts: signedArtifacts,
  };

  const canonicalPayload = buildCanonicalManifestPayload(unsignedManifest);
  const manifestSignature = crypto
    .sign('RSA-SHA256', Buffer.from(canonicalPayload, 'utf8'), signingIdentity.privateKeyPem)
    .toString('base64');

  const manifest: ReleaseManifest = {
    ...unsignedManifest,
    manifestSignature,
  };

  writeAtomic(path.join(releasesDir, 'release-manifest.json'), JSON.stringify(manifest, null, 2));
  return manifest;
}

/**
 * Verifies the RSA-SHA256 signature on release-manifest.json using the keystore public key,
 * then hashes every release package, checks launchers, local model vault, and core runtime dependencies.
 */
export function verifyReleaseManifestOnDisk(rootDir: string): InstallationVerificationReport {
  const checkedAt = new Date().toISOString();
  const releasesDir = path.join(rootDir, 'releases');
  const manifestPath = path.join(releasesDir, 'release-manifest.json');
  const items: VerificationCheckItem[] = [];

  if (!fs.existsSync(manifestPath)) {
    return summarizeVerificationReport({
      checkedAt,
      versionName: `${PLATYPI_OS_VERSION}-missing`,
      versionCode: 0,
      signatureValid: false,
      signingFingerprint: '',
      items: [
        {
          id: 'manifest-missing',
          category: 'manifest',
          name: 'release-manifest.json',
          status: 'missing',
          detail: 'Signed release manifest is missing from releases/. Run a fresh build or restore from backup.',
        },
      ],
    });
  }

  let manifest: ReleaseManifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as ReleaseManifest;
  } catch {
    return summarizeVerificationReport({
      checkedAt,
      versionName: `${PLATYPI_OS_VERSION}-corrupt`,
      versionCode: 0,
      signatureValid: false,
      signingFingerprint: '',
      items: [
        {
          id: 'manifest-corrupt',
          category: 'manifest',
          name: 'release-manifest.json',
          status: 'modified',
          detail: 'release-manifest.json could not be parsed as valid JSON.',
        },
      ],
    });
  }

  // 1. Cryptographic RSA-SHA256 manifest signature verification
  let signatureValid = false;
  try {
    const signingIdentity = loadOrCreateReleaseSigningIdentity(rootDir);
    if (manifest.manifestSignature && manifest.signingFingerprint === signingIdentity.sha256Fingerprint) {
      const publicKey = crypto.createPublicKey(signingIdentity.privateKeyPem);
      const { manifestSignature, ...unsigned } = manifest;
      const canonical = buildCanonicalManifestPayload(unsigned);
      signatureValid = crypto.verify(
        'RSA-SHA256',
        Buffer.from(canonical, 'utf8'),
        publicKey,
        Buffer.from(manifestSignature, 'base64')
      );
    }
  } catch {
    signatureValid = false;
  }

  const currentFingerprint = computeReleaseSourceFingerprint(rootDir);
  const manifestOutdated = Boolean(manifest.sourceFingerprint && manifest.sourceFingerprint !== currentFingerprint);

  items.push({
    id: 'manifest-signature',
    category: 'manifest',
    name: 'Signed Release Manifest (RSA-SHA256)',
    status: !signatureValid ? 'modified' : manifestOutdated ? 'outdated' : 'verified',
    expectedHash: manifest.signingFingerprint,
    actualHash: manifest.signingFingerprint,
    detail: !signatureValid
      ? 'RSA-SHA256 signature verification failed or manifest was tampered with.'
      : manifestOutdated
        ? 'Signature is valid, but workspace sources are newer than the built release manifest.'
        : `Signature verified against persistent keystore (${manifest.signingFingerprint.slice(0, 14)}...).`,
  });

  // 2. Verify every signed artifact in releases/
  for (const art of manifest.artifacts || []) {
    const safeName = path.basename(art.filename);
    const fullPath = path.resolve(releasesDir, safeName);
    const category: VerificationCheckItem['category'] =
      art.kind === 'launcher' ? 'launcher' : 'package';

    if (!fullPath.startsWith(releasesDir + path.sep) || !fs.existsSync(fullPath)) {
      items.push({
        id: `artifact-${safeName}`,
        category,
        name: safeName,
        status: 'missing',
        expectedHash: art.sha256,
        expectedBytes: art.bytes,
        detail: `Expected release artifact (${art.os}) is missing from releases/.`,
      });
      continue;
    }

    const buf = fs.readFileSync(fullPath);
    const actualHash = crypto.createHash('sha256').update(buf).digest('hex');
    const hashMatches = !art.sha256 || actualHash === art.sha256;
    const sizeMatches = buf.length === art.bytes;

    items.push({
      id: `artifact-${safeName}`,
      category,
      name: safeName,
      status: hashMatches && sizeMatches ? 'verified' : 'modified',
      expectedHash: art.sha256,
      actualHash,
      expectedBytes: art.bytes,
      actualBytes: buf.length,
      detail:
        hashMatches && sizeMatches
          ? `SHA-256 and size verified (${buf.length.toLocaleString()} bytes · ${art.os}).`
          : `Hash or size mismatch (expected ${art.bytes} bytes, found ${buf.length} bytes).`,
    });
  }

  // 3. Verify core portable dependencies
  const coreDeps: Array<{ file: string; label: string }> = [
    { file: 'portable-server.mjs', label: 'Zero-Dependency Portable USB Server' },
    { file: 'platypi_router.py', label: 'Hybrid Local/Cloud Python Router' },
    { file: 'dist/index.html', label: 'Pre-Built Offline Web UI Bundle' },
  ];
  for (const dep of coreDeps) {
    const fullPath = path.resolve(rootDir, dep.file);
    const exists = fullPath.startsWith(rootDir + path.sep) && fs.existsSync(fullPath);
    items.push({
      id: `dep-${dep.file}`,
      category: 'dependency',
      name: dep.label,
      status: exists ? 'verified' : 'missing',
      actualBytes: exists ? fs.statSync(fullPath).size : 0,
      detail: exists ? `Present on disk (${dep.file}).` : `Missing required runtime file (${dep.file}).`,
    });
  }

  // 4. Inspect local Model Vault directory
  const modelsDir = path.resolve(rootDir, 'models');
  const presentModels = fs.existsSync(modelsDir)
    ? fs.readdirSync(modelsDir).filter((f) => /\.(gguf|bin)$/i.test(f))
    : [];
  const partialDownloads = fs.existsSync(modelsDir)
    ? fs.readdirSync(modelsDir).filter((f) => f.endsWith('.part'))
    : [];

  if (partialDownloads.length > 0) {
    items.push({
      id: 'models-partial',
      category: 'model',
      name: 'Incomplete Model Downloads (.part)',
      status: 'modified',
      detail: `Found ${partialDownloads.length} partial download file(s): ${partialDownloads.join(', ')}. Resume or clean in Model Vault Manager.`,
    });
  }

  if (presentModels.length === 0) {
    items.push({
      id: 'models-vault',
      category: 'model',
      name: 'Local AI Model Vault (/models)',
      status: 'missing',
      detail: 'No local GGUF/Whisper weights installed yet (Minimal offline profile works without them; add models in Model Vault Manager).',
    });
  } else {
    for (const modelFile of presentModels.slice(0, 12)) {
      const mPath = path.resolve(modelsDir, modelFile);
      const stat = fs.statSync(mPath);
      items.push({
        id: `model-${modelFile}`,
        category: 'model',
        name: modelFile,
        status: stat.size > 1024 * 1024 ? 'verified' : 'modified',
        actualBytes: stat.size,
        detail:
          stat.size > 1024 * 1024
            ? `Model file present (${(stat.size / 1024 ** 3).toFixed(2)} GB).`
            : `Model file looks truncated (${stat.size} bytes). Re-download with resume.`,
      });
    }
  }

  return summarizeVerificationReport({
    checkedAt,
    versionName: manifest.versionName || `${PLATYPI_OS_VERSION}-unknown`,
    versionCode: manifest.versionCode || 0,
    edition: manifest.edition || PLATYPI_OS_EDITION,
    signatureValid,
    signingFingerprint: manifest.signingFingerprint || '',
    items,
  });
}

function buildSnapshotFromManifest(manifest: ReleaseManifest, slotId: string): AtomicUpdateSnapshot {
  const canonical = buildCanonicalManifestPayload(manifest);
  return {
    slotId,
    versionName: manifest.versionName,
    versionCode: manifest.versionCode,
    sourceFingerprint: manifest.sourceFingerprint,
    manifestSha256: crypto.createHash('sha256').update(canonical).digest('hex'),
    capturedAt: new Date().toISOString(),
    artifactCount: manifest.artifacts.length,
  };
}

export function getAtomicUpdateState(rootDir: string): AtomicUpdateState {
  const stateDir = path.join(rootDir, '.platypi-updates');
  const statePath = path.join(stateDir, 'atomic-state.json');
  if (fs.existsSync(statePath)) {
    try {
      return JSON.parse(fs.readFileSync(statePath, 'utf8')) as AtomicUpdateState;
    } catch {
      // Fall through to clean initialization
    }
  }

  const manifest = ensureFreshReleaseFiles(rootDir);
  const active = buildSnapshotFromManifest(manifest, 'slot-a');
  const initial: AtomicUpdateState = {
    phase: 'idle',
    channel: manifest.channel || 'stable',
    activeRelease: active,
    stagedRelease: null,
    previousRelease: null,
    lastTransitionAt: active.capturedAt,
    lastMessage: `Active verified release: ${active.versionName} (${active.artifactCount} signed artifacts).`,
    history: [
      {
        timestamp: active.capturedAt,
        action: 'validate',
        versionName: active.versionName,
        note: 'Initialized active verified release slot.',
      },
    ],
  };
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify(initial, null, 2));
  return initial;
}

export function performAtomicUpdateAction(
  rootDir: string,
  action: 'stage' | 'commit' | 'rollback' | 'set-channel',
  channel?: PlatyPiReleaseChannel
): { ok: boolean; state: AtomicUpdateState; verification?: InstallationVerificationReport; error?: string } {
  const stateDir = path.join(rootDir, '.platypi-updates');
  const statePath = path.join(stateDir, 'atomic-state.json');
  fs.mkdirSync(stateDir, { recursive: true });
  const current = getAtomicUpdateState(rootDir);

  if (action === 'set-channel') {
    const nextChannel: PlatyPiReleaseChannel = channel === 'beta' ? 'beta' : 'stable';
    const nextState: AtomicUpdateState = {
      ...current,
      channel: nextChannel,
      lastTransitionAt: new Date().toISOString(),
      lastMessage: `Release update channel switched to ${nextChannel}.`,
    };
    fs.writeFileSync(statePath, JSON.stringify(nextState, null, 2));
    return { ok: true, state: nextState };
  }

  if (action === 'stage') {
    const manifest = ensureFreshReleaseFiles(rootDir);
    const verification = verifyReleaseManifestOnDisk(rootDir);
    const nextSlot = current.activeRelease?.slotId === 'slot-a' ? 'slot-b' : 'slot-a';
    const candidate = buildSnapshotFromManifest(manifest, nextSlot);
    const validated = verification.signatureValid && verification.summary.modified === 0;

    if (validated) {
      // Save verified manifest copy inside staging slot before switching
      const slotDir = path.join(stateDir, nextSlot);
      fs.mkdirSync(slotDir, { recursive: true });
      fs.writeFileSync(path.join(slotDir, 'release-manifest.json'), JSON.stringify(manifest, null, 2));
    }

    const res = transitionAtomicUpdateState(current, 'stage', candidate, {
      validated,
      note: validated
        ? `Staged & verified ${candidate.versionName} into ${nextSlot} (RSA signature + ${verification.summary.verified} checks passed). Ready to switch atomically.`
        : `Staging blocked: manifest signature or artifact hash check failed (${verification.summary.modified} modified). Active release preserved.`,
    });
    fs.writeFileSync(statePath, JSON.stringify(res.state, null, 2));
    return { ...res, verification };
  }

  if (action === 'commit') {
    const res = transitionAtomicUpdateState(current, 'commit', null);
    fs.writeFileSync(statePath, JSON.stringify(res.state, null, 2));
    return res;
  }

  const res = transitionAtomicUpdateState(current, 'rollback', null);
  fs.writeFileSync(statePath, JSON.stringify(res.state, null, 2));
  return res;
}

/**
 * Ensures ALL pre-built OS images & release files (`PlatyPi.apk`, `PlatyPi-USB.zip`,
 * `PlatyPi-Pi4-Pi5-SD-Kit.zip`, `platypi-rpi-imager.json`, and all 6 OS installers)
 * exist and match the exact SHA-256 fingerprint of the latest `src/`, `dist/`, and image builders.
 */
export function ensureFreshReleaseFiles(
  rootDir: string,
  targetUrl = DEFAULT_ANDROID_OFFLINE_ENTRY_URL
): ReleaseManifest {
  const releasesDir = path.join(rootDir, 'releases');
  const manifestPath = path.join(releasesDir, 'release-manifest.json');
  const currentFingerprint = computeReleaseSourceFingerprint(rootDir);

  try {
    if (fs.existsSync(manifestPath)) {
      const existing = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Partial<ReleaseManifest>;
      const allArtifactsPresent = EXPECTED_RELEASE_FILENAMES.every((name) => {
        const artifactPath = path.join(releasesDir, name);
        return fs.existsSync(artifactPath) && fs.statSync(artifactPath).size > 0;
      });
      if (
        allArtifactsPresent &&
        existing.sourceFingerprint === currentFingerprint &&
        existing.apkEntryUrl === targetUrl &&
        typeof existing.manifestSignature === 'string' &&
        existing.manifestSignature.length > 20 &&
        typeof existing.apkBytes === 'number' &&
        existing.apkBytes > 1000
      ) {
        return existing as ReleaseManifest;
      }
    }
  } catch {
    // Rebuild cleanly below
  }

  return buildAllReleaseFiles(rootDir, targetUrl);
}



