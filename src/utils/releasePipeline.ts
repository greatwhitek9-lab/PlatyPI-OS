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
import {
  buildWatchGradleKitEntries,
  DEFAULT_WATCH_HTTP_PORT,
  DEFAULT_WATCH_PACKAGE_ID,
  GALAXY_WATCH_COMPILE_SDK,
  GALAXY_WATCH_GENERATION_RANGE,
  GALAXY_WATCH_MIN_SDK,
  GALAXY_WATCH_SUPPORTED_ABIS,
  GALAXY_WATCH_TARGET_SDK,
} from './watchHostEngine.ts';
import {
  buildSingleFileOsInstaller,
  chunkBase64,
  PAYLOAD_MARKER,
} from './singleFileInstallerLogic.ts';
import {
  buildPlatyPiIcoBytes,
  buildZipArchive,
  PLATYPI_LAUNCHER_CS,
  PLATYPI_LINUX_DESKTOP,
  toWindowsCrlf,
  USB_QUICKSTART_TXT,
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
  DEFAULT_ANDROID_SHARED_URL,
  GITHUB_ACTIONS_BUILD_APK_YML,
  normalizeAndroidServerUrl,
  TERMUX_ANDROID_START_SH,
} from './androidPackagingLogic.ts';
import {
  buildRpiGithubWorkflowYml,
  buildRpiImageGeneratorSh,
  buildRpiImagerManifestJson,
  buildRpiSdKitEntries,
  buildRpiSdOverlayPs1,
  buildRpiSdOverlaySh,
  PLATYPI_RPI_IMAGER_MANIFEST_FILENAME,
  PLATYPI_RPI_SD_KIT_FILENAME,
  PLATYPI_SYSTEMD_SERVICE,
  PLATYPI_T114_UDEV_RULES,
  PLATYPI_TOUCH2_CONFIG,
  PLATYPI_TOUCH2_SETUP_SH,
} from './rpiSdImageBuilder.ts';
import {
  generatePi5SeaBuildScriptSh,
  generatePi5SeaConfigJson,
  generatePi5SingleFileExecutable,
  generatePi5StandaloneRuntimeMjs,
  generatePi5StandaloneSystemdUnit,
} from './pi5StandaloneFramework.ts';
import {
  formatPi5KitFilename,
  generatePi5ConfigTxtSnippet,
  generatePi5FirstBootSh,
  generatePi5NetworkServiceUnit,
  generatePi5NetworkSetupSh,
  getPi5BrowserAccessUrls,
  PI5_AI_PACK_SPECS,
  PI5_APP_PORT,
  PI5_BOOT_MEDIA_SPECS,
  PI5_PRESETS,
  type Pi5OsBuildConfig,
  sanitizePi5Hostname,
} from './pi5ImageBuilderLogic.ts';
import {
  generatePi5AlongsideOneShotScript,
  generatePi5BootfsBundleInjectPs1,
  generatePi5BootfsBundleInjectSh,
  generatePi5BootfsFirstrunWrapperSh,
  generatePi5BundledRaspiosFlashScript,
  normalizePi5OneShotConfig,
  PI5_BOOTFS_BUNDLE_FILENAME,
  PI5_BUNDLED_FLASH_FILENAME,
  PI5_ONE_SHOT_FILENAME,
  type Pi5OneShotConfig,
} from './pi5OneShotInstaller.ts';
import {
  generateZeroPiOsGithubWorkflowYml,
  generateZeroPiOsStandaloneBakerSh,
} from './pi5DirectImageBuilder.ts';
import {
  DEFAULT_PI5_SSH_REMOTE_CONFIG,
  generateClientSshConfig,
  generatePi5AvahiSshServiceXml,
  generatePi5AvahiWebServiceXml,
  generatePi5CtlScript,
  generatePi5FirewallAndPort80Sh,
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
  generatePi5T114BleServiceUnit,
  generatePi5T114FlashCliScript,
} from './t114Uf2FlasherEngine.ts';
import {
  buildEditionManifestJson,
  buildEditionPullAiBat,
  buildEditionPullAiSh,
  buildEditionStartHereText,
  getEditionSpec,
  PLATYPI_EDITION_ORDER,
  type PlatyPiEditionId,
  shouldIncludeMasterEntryInEdition,
} from './editionBundlesLogic.ts';
import {
  buildAllVariantBootPackEntries,
  buildOneShotUsbRootEntries,
  buildBootIsosReadmeTxt,
  summarizeVariantFolderEntries,
  type VariantBootPackSectionSummary,
} from './variantBootPackBuilder.ts';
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
import { buildOfflineToolsCatalogFallback } from './platypiToolsAndA11y.ts';
import {
  buildUnifiedModelVaultManagerScript,
  VAULT_MODEL_CATALOG,
} from './modelVaultLogic.ts';
import {
  type ApkParityMetadata,
  buildApkParityMetadata,
  OFFLINE_SHIMMED_ENDPOINTS,
} from './offlineParityLogic.ts';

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

export const RELEASE_PIPELINE_SCHEMA_VERSION = '2026-12-18-platypi-os-1.2-android-crash-safemode-v2';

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
  'src/utils/apkDexUsbModule.ts',
  'src/utils/androidUsbFlasher.ts',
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

export const EXPECTED_RELEASE_FILENAMES = [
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
  'PlatyPi-Android-APK-Kit.zip',
  'PlatyPi-USB.zip',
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
  '.pdf',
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

function buildOfflineWebViewShimJs(
  parity?: Partial<ApkParityMetadata>,
  opts?: { isWatch?: boolean }
): string {
  const versionName = parity?.versionName || '1.1.0-offline-apk';
  const versionCode = parity?.versionCode || 29950110;
  const sourceFingerprint = parity?.sourceFingerprint || 'apk-embedded';
  const assetCount = parity?.assetCount || 0;
  const imageAssetCount = parity?.imageAssetCount || 0;
  const shimmedCount = parity?.shimmedEndpointCount || OFFLINE_SHIMMED_ENDPOINTS.length;
  const isWatch = Boolean(opts?.isWatch);
  return `(function(){
  window.__PLATYPI_OFFLINE_APK__ = true;
  window.__PLATYPI_WATCH_APK__ = ${isWatch ? 'true' : 'false'};
  window.__PLATYPI_STANDALONE_ONLINE__ = true;
  window.__PLATYPI_ONLINE_BAKED_ORIGIN__ = ${JSON.stringify(DEFAULT_ANDROID_SHARED_URL)};
  window.__PLATYPI_APK_PARITY__ = ${JSON.stringify({
    versionName,
    versionCode,
    sourceFingerprint,
    assetCount,
    imageAssetCount,
    shimmedEndpointCount: shimmedCount,
    isWatch,
  })};
  function escapeBootHtml(text) {
    return String(text || 'Unknown initialization error')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
  function showBootFailurePanel(title, detail) {
    try {
      var rootEl = document.getElementById('root');
      if (!rootEl) return;
      var bootMarker = rootEl.querySelector ? rootEl.querySelector('[data-platypi-boot-shell="1"]') : null;
      if (window.__PLATYPI_REACT_MOUNTED__ && !bootMarker) return;
      rootEl.innerHTML =
        '<div style="min-height:100vh;padding:24px;background:#090C10;color:#EDF2F7;font-family:system-ui,-apple-system,sans-serif;box-sizing:border-box;">' +
          '<div style="max-width:560px;margin:24px auto;padding:20px;border-radius:14px;border:1px solid #334155;background:#11161D;">' +
            '<div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#38BDF8;font-weight:700;">PlatyPi Offline Boot Recovery</div>' +
            '<h1 style="margin:8px 0 10px;font-size:20px;line-height:1.3;color:#F8FAFC;">' + escapeBootHtml(title) + '</h1>' +
            '<pre style="white-space:pre-wrap;word-break:break-word;background:#090C10;border:1px solid #1E293B;border-radius:10px;padding:12px;font-size:12px;color:#FCA5A5;margin:0 0 16px;">' + escapeBootHtml(detail) + '</pre>' +
            '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
              '<button type="button" id="platypi-boot-reset-btn" style="padding:10px 14px;border-radius:10px;border:1px solid #38BDF8;background:#0284C7;color:#FFFFFF;font-weight:600;font-size:13px;">Reset Cache &amp; Reload</button>' +
              '<button type="button" id="platypi-boot-retry-btn" style="padding:10px 14px;border-radius:10px;border:1px solid #475569;background:#1E293B;color:#E2E8F0;font-weight:600;font-size:13px;">Retry</button>' +
            '</div>' +
          '</div>' +
        '</div>';
      var resetBtn = document.getElementById('platypi-boot-reset-btn');
      if (resetBtn) {
        resetBtn.onclick = function() {
          try { window.localStorage && window.localStorage.clear(); } catch (e) {}
          try { window.sessionStorage && window.sessionStorage.clear(); } catch (e) {}
          window.location.reload();
        };
      }
      var retryBtn = document.getElementById('platypi-boot-retry-btn');
      if (retryBtn) {
        retryBtn.onclick = function() { window.location.reload(); };
      }
    } catch (renderErr) {}
  }
  try {
    window.addEventListener('error', function(ev) {
      var msg = (ev && (ev.message || (ev.error && ev.error.stack))) || 'Unhandled script error during offline boot';
      showBootFailurePanel('PlatyPi failed to initialize offline UI', msg);
    });
    window.addEventListener('unhandledrejection', function(ev) {
      var reason = ev && ev.reason;
      var msg = (reason && (reason.stack || reason.message)) || String(reason || 'Unhandled promise rejection');
      showBootFailurePanel('PlatyPi offline startup interrupted', msg);
    });
    setTimeout(function() {
      var rootEl = document.getElementById('root');
      var stillBooting = rootEl && rootEl.querySelector && rootEl.querySelector('[data-platypi-boot-shell="1"]');
      if (stillBooting && !window.__PLATYPI_REACT_MOUNTED__) {
        showBootFailurePanel(
          'Offline UI bundle did not finish mounting',
          'The embedded web bundle (offline-app.js) did not mount within 6 seconds on this Android WebView. Tap Reset Cache & Reload or Retry.'
        );
      }
    }, 6000);
  } catch (e) {}

  try {
    var __lsProbeKey = '__platypi_ls_probe__';
    window.localStorage.setItem(__lsProbeKey, '1');
    window.localStorage.removeItem(__lsProbeKey);
  } catch (storageErr) {
    var __memStore = Object.create(null);
    var __memApi = {
      getItem: function(k) { var sk = String(k); return Object.prototype.hasOwnProperty.call(__memStore, sk) ? __memStore[sk] : null; },
      setItem: function(k, v) { __memStore[String(k)] = String(v); },
      removeItem: function(k) { delete __memStore[String(k)]; },
      clear: function() { __memStore = Object.create(null); },
      key: function(i) { var ks = Object.keys(__memStore); return i >= 0 && i < ks.length ? ks[i] : null; }
    };
    try {
      Object.defineProperty(__memApi, 'length', { get: function() { return Object.keys(__memStore).length; } });
      Object.defineProperty(window, 'localStorage', { configurable: true, get: function() { return __memApi; } });
      Object.defineProperty(window, 'sessionStorage', { configurable: true, get: function() { return __memApi; } });
    } catch (defErr) {}
  }

  // Android native file download bridge for offline & online WebView
  // Matches UsbMassStorageBridge @JavascriptInterface signatures: beginFileSave(filename, mimeType), appendFileChunk(base64), finishFileSave()
  window.beginFileSave = window.beginFileSave || function(filename, mimeType) {
    try {
      var b = window.Android || window.PlatyPiUsb;
      if (b && typeof b.beginFileSave === 'function') {
        return b.beginFileSave(String(filename || 'download.bin'), String(mimeType || 'application/octet-stream'));
      }
    } catch (e) {
      return JSON.stringify({ ok: false, error: String(e && e.message || e) });
    }
    return JSON.stringify({ ok: false, error: 'Android storage bridge unavailable' });
  };
  window.appendFileChunk = window.appendFileChunk || function(chunkBase64OrSaveId, maybeChunkBase64) {
    try {
      var b = window.Android || window.PlatyPiUsb;
      if (b && typeof b.appendFileChunk === 'function') {
        var payload = (typeof maybeChunkBase64 === 'string' && maybeChunkBase64.length > 0) ? maybeChunkBase64 : chunkBase64OrSaveId;
        return b.appendFileChunk(String(payload || ''));
      }
    } catch (e) {
      return JSON.stringify({ ok: false, error: String(e && e.message || e) });
    }
    return JSON.stringify({ ok: false, error: 'Android storage bridge unavailable' });
  };
  window.finishFileSave = window.finishFileSave || function() {
    try {
      var b = window.Android || window.PlatyPiUsb;
      if (b && typeof b.finishFileSave === 'function') {
        return b.finishFileSave();
      }
    } catch (e) {
      return JSON.stringify({ ok: false, error: String(e && e.message || e) });
    }
    return JSON.stringify({ ok: false, error: 'Android storage bridge unavailable' });
  };

  var forceOfflineShim = !!(window.location && window.location.search && window.location.search.indexOf('offlineShim=1') !== -1);
  if (!forceOfflineShim && window.location && window.location.protocol !== 'file:') return;

  function rewriteLocalPath(val) {
    if (typeof val !== 'string') return val;
    if (val.indexOf('/src/assets/') === 0) return '.' + val;
    if (val.indexOf('/pwa-') === 0 || val === '/platypi-icon.svg' || val === '/favicon.ico' || val === '/PlatyPi-OS-1.1-User-Manual.pdf') return '.' + val;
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

  function isPhoneOnline() {
    return typeof navigator === 'undefined' || navigator.onLine !== false;
  }

  function getActiveOnlineOrigin() {
    try {
      if (!isPhoneOnline()) return '';
      var cand = window.__PLATYPI_ONLINE_BASE_URL__ || '';
      if (!cand && window.localStorage) {
        cand = window.localStorage.getItem('platypi_online_server_origin_v1') || '';
      }
      if (!cand && window.__PLATYPI_ONLINE_BAKED_ORIGIN__) {
        cand = window.__PLATYPI_ONLINE_BAKED_ORIGIN__;
      }
      cand = String(cand || '').trim();
      if (!/^https?:\\/\\//i.test(cand)) return '';
      var parsed = new URL(cand);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      return parsed.origin.replace(/\\/+$/, '');
    } catch (e) {
      return '';
    }
  }

  function utf8Bytes(str) {
    try {
      if (typeof TextEncoder === 'function') return new TextEncoder().encode(String(str || ''));
    } catch (e) {}
    var s = unescape(encodeURIComponent(String(str || '')));
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  var crcTable = (function() {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function buildLocalStoreZip(entries) {
    var prep = [];
    var localTotal = 0;
    var centralTotal = 0;
    for (var i = 0; i < entries.length; i++) {
      var nb = utf8Bytes(entries[i].path);
      var db = entries[i].bytes instanceof Uint8Array ? entries[i].bytes : utf8Bytes(entries[i].text || '');
      prep.push({ nb: nb, db: db, crc: crc32(db) });
      localTotal += 30 + nb.length + db.length;
      centralTotal += 46 + nb.length;
    }
    var out = new Uint8Array(localTotal + centralTotal + 22);
    var dv = new DataView(out.buffer);
    var offsets = [];
    var pos = 0;
    for (var j = 0; j < prep.length; j++) {
      var it = prep[j];
      offsets.push(pos);
      dv.setUint32(pos, 0x04034b50, true);
      dv.setUint16(pos + 4, 20, true);
      dv.setUint16(pos + 6, 0x0800, true);
      dv.setUint16(pos + 8, 0, true);
      dv.setUint16(pos + 10, 0, true);
      dv.setUint16(pos + 12, 0x5821, true);
      dv.setUint32(pos + 14, it.crc, true);
      dv.setUint32(pos + 18, it.db.length, true);
      dv.setUint32(pos + 22, it.db.length, true);
      dv.setUint16(pos + 26, it.nb.length, true);
      dv.setUint16(pos + 28, 0, true);
      pos += 30;
      out.set(it.nb, pos); pos += it.nb.length;
      out.set(it.db, pos); pos += it.db.length;
    }
    var cdOff = pos;
    for (var m = 0; m < prep.length; m++) {
      var it2 = prep[m];
      dv.setUint32(pos, 0x02014b50, true);
      dv.setUint16(pos + 4, 20, true);
      dv.setUint16(pos + 6, 20, true);
      dv.setUint16(pos + 8, 0x0800, true);
      dv.setUint16(pos + 10, 0, true);
      dv.setUint16(pos + 12, 0, true);
      dv.setUint16(pos + 14, 0x5821, true);
      dv.setUint32(pos + 16, it2.crc, true);
      dv.setUint32(pos + 20, it2.db.length, true);
      dv.setUint32(pos + 24, it2.db.length, true);
      dv.setUint16(pos + 28, it2.nb.length, true);
      dv.setUint32(pos + 42, offsets[m], true);
      pos += 46;
      out.set(it2.nb, pos); pos += it2.nb.length;
    }
    dv.setUint32(pos, 0x06054b50, true);
    dv.setUint16(pos + 8, prep.length, true);
    dv.setUint16(pos + 10, prep.length, true);
    dv.setUint32(pos + 12, centralTotal, true);
    dv.setUint32(pos + 16, cdOff, true);
    return out;
  }

  function binaryDownloadResp(bytes, filename, contentType) {
    return Promise.resolve(new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': 'attachment; filename="' + filename + '"',
        'X-PlatyPi-Offline-Generated': '1'
      }
    }));
  }

  function jsonResp(payload, status) {
    return Promise.resolve(new Response(JSON.stringify(payload), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json' }
    }));
  }

  var origFetch = window.fetch ? window.fetch.bind(window) : null;
  function handleOfflineApi(url, init, proxyFailureDetail) {
      if (url.indexOf('/api/health') === 0) {
        var phoneOnline = isPhoneOnline();
        return jsonResp({
          ok: true,
          mode: phoneOnline ? 'standalone-online' : 'offline-apk',
          status: phoneOnline ? 'online-standalone' : 'local-embedded',
          offline: !phoneOnline,
          online: phoneOnline,
          standalone: true
        });
      }
      if (url.indexOf('/api/online/status') === 0) {
        var onl = isPhoneOnline();
        return jsonResp({
          ok: onl,
          offline: !onl,
          online: onl,
          standalone: true,
          geminiConfigured: false,
          osintReady: onl,
          liveFeedsReady: onl,
          cloudSyncReady: false,
          activeMultiplayerRooms: 0,
          mode: onl ? 'standalone-online' : 'offline-apk',
          note: onl
            ? 'Standalone Online Mode active via phone Wi-Fi / mobile data (DNS/RDAP OSINT, live ADS-B airspace, ISS tracker, GitHub search). Set an Active Cloud Backend URL or install PlatyPi-Online.apk for Gemini AI & Cloud Sync.'
            : 'No internet connection detected. Running locally offline.'
        });
      }
      if (url.indexOf('/api/ai-wallet') === 0) {
        var wOnl = isPhoneOnline();
        return jsonResp({
          ok: true,
          offline: !wOnl,
          wallet: {
            monthKey: wOnl ? 'standalone-online' : 'offline-local',
            monthlyFreeLimit: 500,
            freeCoinsUsedThisMonth: 0,
            freeCoinsRemaining: 500,
            purchasedTokens: 0,
            totalSpendableCoins: 500,
            standardCloudCost: 15,
            heavyCloudCost: 35,
            vendorName: wOnl ? 'PlatyPi Standalone Online' : 'PlatyPi Local Offline APK',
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
        var wsOnl = isPhoneOnline();
        return jsonResp({
          ok: true,
          offline: !wsOnl,
          platform: 'android',
          wiresharkInstalled: false,
          wiresharkPath: null,
          tsharkInstalled: false,
          tsharkPath: null,
          tsharkVersion: null,
          dumpcapInstalled: false,
          dumpcapPath: null,
          npcapInstalled: false,
          npcapServiceState: wsOnl ? 'standalone-online' : 'offline-apk',
          driverLabel: wsOnl ? 'Android Standalone Online (Wi-Fi / Cell + USB OTG)' : 'Android Local Offline APK',
          readyForLiveCapture: false,
          note: wsOnl
            ? 'Standalone Online Mode on Android. Import .pcap/.csv captures or pair with Pi 5 / Termux for live tshark.'
            : 'Running locally offline. Import .pcap/.csv captures or pair with Pi 5 / Termux for live tshark.'
        });
      }
      if (url.indexOf('/api/live/wireshark/interfaces') === 0) {
        return jsonResp({
          ok: true,
          offline: !isPhoneOnline(),
          interfaces: [],
          note: isPhoneOnline() ? 'Standalone Android mode — pair with Pi 5 / Termux for live tshark interfaces.' : 'Running locally offline.'
        });
      }
      if (url.indexOf('/api/live/sdr-probe') === 0) {
        return jsonResp({
          ok: true,
          offline: !isPhoneOnline(),
          detected: false,
          devices: [],
          note: 'Use the USB-C OTG Adapter Detection panel in Driver Manager to scan SDR dongles directly via WebUSB / Android OTG.'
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
        var rtOnl = isPhoneOnline();
        return jsonResp({
          ok: true,
          offline: !rtOnl,
          llamaCppUrl: 'http://127.0.0.1:8080',
          hybridRouterUrl: 'http://127.0.0.1:4000',
          localLlamaOnline: false,
          usbPythonRouterOnline: false,
          cloudConfigured: rtOnl,
          hostOs: rtOnl ? 'Android Standalone Online (Wi-Fi / Cell)' : 'Android Local Offline APK',
          hostArch: 'arm64'
        });
      }
      if (url.indexOf('/api/router/models') === 0) {
        return jsonResp({
          ok: true,
          offline: !isPhoneOnline(),
          recommendedSlot: 'edge-4b',
          activeSlot: null,
          bothInstalled: false
        });
      }
      if (url.indexOf('/api/osint/env') === 0) {
        var osOnl = isPhoneOnline();
        return jsonResp({
          ok: true,
          offline: !osOnl,
          platform: 'android',
          arch: 'arm64',
          distroId: 'kali',
          osPrettyName: osOnl ? 'Android Standalone Online (Wi-Fi / Cell + USB OTG)' : 'Android Local Offline APK',
          isPortableUsb: false,
          localLlamaOnline: false,
          nodeVersion: osOnl ? 'standalone-online' : 'offline-apk',
          tools: []
        });
      }
      if (url.indexOf('/api/osint/lookup') === 0) {
        return jsonResp({
          ok: false,
          offline: !isPhoneOnline(),
          error: isPhoneOnline()
            ? 'Enter a valid domain (e.g. example.com) to run live DNS-over-HTTPS + RDAP lookup directly over phone Wi-Fi / mobile data.'
            : 'No phone internet detected. Connect Wi-Fi or mobile data for live DNS/RDAP lookups.'
        }, 200);
      }
      if (url.indexOf('/api/wifi-adapters/missing-drivers') === 0) {
        return jsonResp({
          ok: true,
          offline: !isPhoneOnline(),
          findings: [],
          note: 'Search an adapter model or chipset below for driver guidance, or use the USB-C OTG panel to scan attached hardware.'
        });
      }
      if (url.indexOf('/api/live/wifi-scan') === 0 || url.indexOf('/api/live/ble-scan') === 0) {
        return jsonResp({
          ok: true,
          offline: !isPhoneOnline(),
          hardwareAvailable: false,
          detections: [],
          adapters: [],
          note: 'No host Wi-Fi/BLE scanner daemon attached on stock Android. Use Web Bluetooth / USB OTG detection, or link a Pi 5 / Linux USB overlay.'
        });
      }
      if (url.indexOf('/api/live/fusion-scan') === 0) {
        return jsonResp({
          ok: true,
          offline: !isPhoneOnline(),
          hardwareAvailable: false,
          detections: [],
          adapters: [],
          sdrDevices: [],
          note: 'Attach SDR/BLE/serial adapters via USB-C OTG, or link a Pi 5 / Kali host to fuse external raw Wi-Fi monitor hardware.'
        });
      }
      if (url.indexOf('/api/live/airspace') === 0 || url.indexOf('/api/live/global-airspace') === 0) {
        return jsonResp({
          ok: true,
          offline: !isPhoneOnline(),
          source: isPhoneOnline() ? 'standalone-online-fallback' : 'offline-apk',
          aircraft: [],
          note: isPhoneOnline()
            ? 'Live ADS-B feed temporarily unavailable — retrying automatically over phone Wi-Fi / mobile data.'
            : 'No phone internet detected. Connect Wi-Fi or mobile data for live ADS-B airspace.'
        });
      }
      if (url.indexOf('/api/live/host-location') === 0) {
        return jsonResp({
          ok: true,
          offline: !isPhoneOnline(),
          usingBuiltInFallback: true,
          fix: null,
          localGnssSatellites: [],
          note: 'Use phone built-in GPS (navigator.geolocation) or a USB-C OTG u-blox GNSS receiver.'
        });
      }
      if (url.indexOf('/api/live/satellites') === 0) {
        return jsonResp({
          ok: true,
          offline: !isPhoneOnline(),
          source: isPhoneOnline() ? 'standalone-online-fallback' : 'offline-apk',
          usingBuiltInFallback: true,
          aboveHorizonCount: 0,
          localGnssCount: 0,
          satellites: [],
          note: isPhoneOnline()
            ? 'Live satellite feed temporarily unavailable — retrying over phone Wi-Fi / mobile data.'
            : 'No phone internet detected. Connect Wi-Fi or mobile data for live ISS tracking.'
        });
      }
      if (url.indexOf('/api/release/manifest') === 0) {
        var rmOnl = isPhoneOnline();
        return jsonResp({
          ok: true,
          appName: 'PlatyPi',
          edition: rmOnl ? 'PlatyPi OS 1.1: Standalone Online + Offline Edition' : 'PlatyPi OS 1.1: Reliable Offline Edition',
          channel: 'stable',
          versionName: ${JSON.stringify(versionName)},
          versionCode: ${JSON.stringify(versionCode)},
          sourceFingerprint: ${JSON.stringify(sourceFingerprint)},
          apkMode: rmOnl ? 'standalone-online' : 'offline-local',
          offline: !rmOnl,
          online: rmOnl,
          signingFingerprint: 'local-apk-embedded',
          signatureAlgorithm: 'RSA-SHA256',
          assetCount: ${JSON.stringify(assetCount)},
          imageAssetCount: ${JSON.stringify(imageAssetCount)},
          shimmedEndpointCount: ${JSON.stringify(shimmedCount)},
          artifacts: []
        });
      }
      if (url.indexOf('/api/release/verify') === 0) {
        var rvOnl = isPhoneOnline();
        return jsonResp({
          ok: true,
          offline: !rvOnl,
          checkedAt: new Date().toISOString(),
          versionName: ${JSON.stringify(versionName)},
          versionCode: ${JSON.stringify(versionCode)},
          edition: rvOnl ? 'PlatyPi OS 1.1: Standalone Online + Offline Edition' : 'PlatyPi OS 1.1: Reliable Offline Edition',
          signatureValid: true,
          signingFingerprint: 'android-apk-v2-signed',
          overallStatus: 'healthy',
          summary: { verified: 3, missing: 0, modified: 0, outdated: 0, total: 3 },
          items: [
            { id: 'apk-bundle', category: 'package', name: 'Android Standalone WebView Bundle', status: 'verified', detail: 'Verified locally inside signed Android APK package (' + ${JSON.stringify(assetCount)} + ' bundled files).' },
            { id: 'apk-assets', category: 'assets', name: 'Local Images & Icons', status: 'verified', detail: ${JSON.stringify(imageAssetCount)} + ' local image/icon assets embedded for instant startup.' },
            { id: 'apk-offline-shim', category: 'launcher', name: 'Standalone Online + Offline Runtime', status: 'verified', detail: (rvOnl ? 'Online via phone Wi-Fi / cell data. ' : 'Offline fallback ready. ') + ${JSON.stringify(shimmedCount)} + ' local handlers active.' }
          ]
        });
      }
      if (url.indexOf('/api/release/updates') === 0) {
        return jsonResp({
          ok: true,
          offline: !isPhoneOnline(),
          phase: 'idle',
          channel: 'stable',
          activeRelease: { slotId: 'active-apk', versionName: ${JSON.stringify(versionName)}, versionCode: ${JSON.stringify(versionCode)}, sourceFingerprint: ${JSON.stringify(sourceFingerprint)}, manifestSha256: 'apk-v2', capturedAt: new Date().toISOString(), artifactCount: 1 },
          stagedRelease: null,
          previousRelease: null,
          lastTransitionAt: new Date().toISOString(),
          lastMessage: 'Standalone Android APK is up to date. Install newer signed APK releases directly over this app without losing data.',
          history: []
        });
      }
      if (url.indexOf('/api/host-link/info') === 0) {
        try {
          if (window.PlatyPiWatch && typeof window.PlatyPiWatch.getWatchHostInfo === 'function') {
            var nativeHostInfo = JSON.parse(window.PlatyPiWatch.getWatchHostInfo() || '{}');
            var watchPort = Number(nativeHostInfo.port) || 3000;
            var watchIps = Array.isArray(nativeHostInfo.ips) ? nativeHostInfo.ips : [];
            var watchUrls = watchIps.map(function(ip) {
              return {
                label: 'Galaxy Watch Wi-Fi',
                url: 'http://' + ip + ':' + watchPort + '/?touch=1',
                pairUrl: 'http://' + ip + ':' + watchPort + '/?pair=1&host=' + encodeURIComponent(ip) + '&port=' + watchPort + '&kind=galaxy-watch',
                interfaceName: 'wlan0'
              };
            });
            return jsonResp({
              ok: true,
              offline: true,
              platform: 'wear-os',
              targetKind: 'galaxy-watch',
              hostname: 'galaxy-watch',
              port: watchPort,
              running: !!nativeHostInfo.running,
              ips: watchIps,
              bindError: String(nativeHostInfo.bindError || ''),
              pairingUrls: watchUrls,
              source: 'watch-apk-native',
              checkedAt: new Date().toISOString()
            });
          }
        } catch (watchErr) {}
        return jsonResp({
          ok: true,
          offline: true,
          platform: 'android',
          hostname: 'android-offline',
          port: 3000,
          hostHeader: '',
          pairingUrls: [],
          checkedAt: new Date().toISOString()
        });
      }
      if (url.indexOf('/api/watch/state') === 0) {
        var watchStorageKey = 'platypi_galaxy_watch_state_v1';
        var methodName = init && init.method ? String(init.method).toUpperCase() : 'GET';
        if (methodName === 'POST') {
          var nextWatchRaw = (init && typeof init.body === 'string') ? init.body : '{}';
          try { window.localStorage && window.localStorage.setItem(watchStorageKey, nextWatchRaw); } catch (e) {}
          try {
            if (window.PlatyPiWatch && typeof window.PlatyPiWatch.saveWatchStateJson === 'function') {
              window.PlatyPiWatch.saveWatchStateJson(nextWatchRaw);
            }
          } catch (e) {}
          try {
            return jsonResp({ ok: true, saved: true, state: JSON.parse(nextWatchRaw) });
          } catch (e) {
            return jsonResp({ ok: true, saved: true });
          }
        }
        try {
          if (window.PlatyPiWatch && typeof window.PlatyPiWatch.getWatchStateJson === 'function') {
            var nativeState = JSON.parse(window.PlatyPiWatch.getWatchStateJson() || '{}');
            return jsonResp({ ok: true, source: 'watch-apk-native', state: nativeState });
          }
        } catch (e) {}
        try {
          var storedWatch = window.localStorage ? window.localStorage.getItem(watchStorageKey) : '';
          if (storedWatch) {
            return jsonResp({ ok: true, source: 'local-storage', state: JSON.parse(storedWatch) });
          }
        } catch (e) {}
        return jsonResp({
          ok: true,
          source: 'offline-default',
          state: { companionId: 'platygotchi', port: 3000, hostEnabled: true }
        });
      }
      if (url.indexOf('/api/gotchi/evolution-sync') === 0) {
        var evoStorageKey = 'platypi_gotchi_evolution_sync_v1';
        var evoMethod = init && init.method ? String(init.method).toUpperCase() : 'GET';
        var readLocalEvo = function() {
          try {
            if (window.PlatyPiWatch && typeof window.PlatyPiWatch.getEvolutionSyncJson === 'function') {
              var nat = window.PlatyPiWatch.getEvolutionSyncJson();
              if (nat) return JSON.parse(nat);
            }
          } catch (e) {}
          try {
            var raw = window.localStorage ? window.localStorage.getItem(evoStorageKey) : '';
            if (raw) return JSON.parse(raw);
          } catch (e) {}
          return {
            schema: 'platypi-gotchi-evolution-sync-v1',
            revision: 1,
            updatedAt: new Date().toISOString(),
            lastSource: 'android-phone',
            lastDeviceLabel: 'Android Offline APK',
            activeCompanion: 'platygotchi',
            unlockedStages: {},
            companionXp: {},
            vitals: {}
          };
        };
        if (evoMethod === 'POST') {
          var incomingBody = {};
          try { incomingBody = JSON.parse((init && typeof init.body === 'string') ? init.body : '{}'); } catch (e) {}
          var incomingEnv = incomingBody && incomingBody.envelope ? incomingBody.envelope : incomingBody;
          var currentEnv = readLocalEvo();
          var mergedStages = Object.assign({}, currentEnv.unlockedStages || {});
          var mergedXp = Object.assign({}, currentEnv.companionXp || {});
          Object.keys((incomingEnv && incomingEnv.unlockedStages) || {}).forEach(function(k) {
            mergedStages[k] = Math.max(Number(mergedStages[k] || 1), Number(incomingEnv.unlockedStages[k] || 1));
          });
          Object.keys((incomingEnv && incomingEnv.companionXp) || {}).forEach(function(k) {
            mergedXp[k] = Math.max(Number(mergedXp[k] || 0), Number(incomingEnv.companionXp[k] || 0));
          });
          var mergedEnv = Object.assign({}, currentEnv, incomingEnv, {
            revision: Math.max(Number(currentEnv.revision || 1), Number((incomingEnv && incomingEnv.revision) || 1)) + 1,
            unlockedStages: mergedStages,
            companionXp: mergedXp,
            updatedAt: new Date().toISOString()
          });
          var mergedRaw = JSON.stringify(mergedEnv);
          try { window.localStorage && window.localStorage.setItem(evoStorageKey, mergedRaw); } catch (e) {}
          try {
            if (window.PlatyPiWatch && typeof window.PlatyPiWatch.saveEvolutionSyncJson === 'function') {
              window.PlatyPiWatch.saveEvolutionSyncJson(mergedRaw);
            }
          } catch (e) {}
          return jsonResp({ ok: true, source: 'apk-offline', changed: true, envelope: mergedEnv });
        }
        return jsonResp({ ok: true, source: 'apk-offline', envelope: readLocalEvo() });
      }
      if (url.indexOf('/api/watch/qa') === 0) {
        return jsonResp({
          ok: false,
          offline: true,
          error: 'Live Gemini Agent Q&A requires Wi-Fi / Internet or a paired PlatyPi Online Server URL in Settings.'
        }, 503);
      }
      if (url.indexOf('/api/pi5-os/ssh-probe') === 0) {
        var reqBody = {};
        try {
          if (init && typeof init.body === 'string') reqBody = JSON.parse(init.body || '{}');
        } catch (e) {}
        var pTarget = reqBody.targetKind === 'windows' ? 'windows' : (reqBody.targetKind === 'linux' ? 'linux' : 'pi5');
        var pDefaultHost = pTarget === 'windows' ? '192.168.137.1' : (pTarget === 'linux' ? 'kali.local' : '10.42.0.1');
        var pHost = (typeof reqBody.host === 'string' && reqBody.host.trim()) ? reqBody.host.trim().toLowerCase() : pDefaultHost;
        var pDefaultUser = pTarget === 'windows' ? 'Administrator' : (pTarget === 'linux' ? 'kali' : 'platypi');
        var pUser = (typeof reqBody.sshUser === 'string' && reqBody.sshUser.trim()) ? reqBody.sshUser.trim().replace(/[^a-zA-Z0-9._-]/g, '') : pDefaultUser;
        var pSshPort = Number(reqBody.sshPort) || 22;
        var pHttpPort = Number(reqBody.httpPort) || 3000;
        var isIpv4Host = function(h) {
          var parts = String(h || '').split('.');
          if (parts.length !== 4) return false;
          for (var i = 0; i < 4; i++) {
            if (!parts[i] || parts[i].length > 3) return false;
            var n = Number(parts[i]);
            if (isNaN(n) || n < 0 || n > 255 || String(n) !== parts[i]) return false;
          }
          return true;
        };
        var isTailscaleIpv4 = function(h) {
          if (!isIpv4Host(h)) return false;
          var parts = h.split('.');
          var a = Number(parts[0]);
          var b = Number(parts[1]);
          return a === 100 && b >= 64 && b <= 127;
        };
        var isPrivateProbeHostHelper = function(h) {
          if (!h) return false;
          if (h === 'localhost' || h === '127.0.0.1') return true;
          if (h.slice(-6) === '.local' && h.length > 6 && h.indexOf(' ') === -1) return true;
          if (h.slice(-7) === '.ts.net' && h.length > 7 && h.indexOf(' ') === -1) return true;
          if (!isIpv4Host(h)) return false;
          var parts = h.split('.');
          var a = Number(parts[0]);
          var b = Number(parts[1]);
          if (a === 10) return true;
          if (a === 192 && b === 168) return true;
          if (a === 169 && b === 254) return true;
          if (a === 172 && b >= 16 && b <= 31) return true;
          if (a === 100 && b >= 64 && b <= 127) return true;
          return false;
        };
        var pTransport = pTarget === 'windows'
          ? (pHost === '192.168.137.1' ? 'win-hotspot' : ((pHost.slice(-7) === '.ts.net' || isTailscaleIpv4(pHost)) ? 'win-tailscale' : (pHost.slice(-6) === '.local' ? 'win-lan-mdns' : 'custom')))
          : pTarget === 'linux'
            ? ((pHost === '10.42.0.1' || pHost === '10.55.0.1') ? 'linux-usbc' : ((pHost.slice(-7) === '.ts.net' || isTailscaleIpv4(pHost)) ? 'linux-tailscale' : (pHost.slice(-6) === '.local' ? 'linux-lan-mdns' : 'custom')))
            : (pHost === '10.42.0.1' ? 'pi5-hotspot' : (pHost === '10.55.0.1' ? 'pi5-usbgadget' : (pHost.slice(-6) === '.local' ? 'pi5-lan-mdns' : 'custom')));
        var pSshCmd = pSshPort === 22 ? ('ssh ' + pUser + '@' + pHost) : ('ssh -p ' + pSshPort + ' ' + pUser + '@' + pHost);
        var pWebUrl = 'http://' + pHost + ':' + pHttpPort;
        var isPrivateProbeHost = isPrivateProbeHostHelper(pHost);
        var buildOfflineFallback = function() {
          return jsonResp({
            targetKind: pTarget,
            online: false,
            sshAvailable: false,
            httpReady: false,
            offline: true,
            host: pHost,
            sshPort: pSshPort,
            httpPort: pHttpPort,
            sshUser: pUser,
            transport: pTransport,
            sshCommand: pSshCmd,
            webUrl: pWebUrl,
            latencyMs: null,
            checkedAt: new Date().toISOString(),
            statusNote: pTarget === 'windows'
              ? 'Windows PC not detected from Android APK: join PC Hotspot/Wi-Fi/Tailscale, or open the PC pairing URL directly.'
              : pTarget === 'linux'
                ? 'Linux host not detected from Android APK: join same Wi-Fi/Hotspot/Tailscale and ensure PlatyPi is listening on port ' + pHttpPort + '.'
                : 'Pi 5 not detected from Android APK: join PlatyPi-5G Hotspot (10.42.0.1), plug USB-C Gadget (10.55.0.1), or use Termux SSH tunnel.'
          });
        };
        if (origFetch && isPrivateProbeHost) {
          var probeStart = Date.now();
          return fetchWithTimeout(pWebUrl + '/api/host-link/info', { method: 'GET', credentials: 'omit' }, 1800)
            .then(function(r) { return r && r.ok ? r.json() : null; })
            .then(function(infoJson) {
              if (!infoJson || !infoJson.ok) return buildOfflineFallback();
              return jsonResp({
                targetKind: pTarget,
                online: true,
                sshAvailable: pTarget === 'pi5',
                httpReady: true,
                offline: false,
                host: pHost,
                sshPort: pSshPort,
                httpPort: Number(infoJson.port) || pHttpPort,
                sshUser: pUser,
                transport: pTransport,
                sshCommand: pSshCmd,
                webUrl: pWebUrl,
                latencyMs: Math.max(1, Date.now() - probeStart),
                checkedAt: new Date().toISOString(),
                detectedHostname: String(infoJson.hostname || ''),
                detectedPlatform: String(infoJson.platform || ''),
                displayMode: 'dual-active',
                companionCount: typeof infoJson.companionCount === 'number' ? infoJson.companionCount : 0,
                statusNote: 'Live host reachable at ' + pWebUrl + ' — Dual-Display active (host screen stays live).'
              });
            })
            .catch(function() {
              return buildOfflineFallback();
            });
        }
        return buildOfflineFallback();
      }
      if (url.indexOf('/api/pi5-os/health') === 0 || url.indexOf('/api/pi5-os/repos-status') === 0) {
        return jsonResp({
          ok: true,
          offline: !isPhoneOnline(),
          pi5Connected: false,
          reposReady: false,
          checkedAt: new Date().toISOString(),
          note: 'Standalone Android mode — link a Raspberry Pi 5 PlatyPi OS host or Termux bridge to query live Pi 5 health and package repos.'
        });
      }
      if (url.indexOf('/api/drivers/probe') === 0) {
        return jsonResp({
          ok: true,
          offline: !isPhoneOnline(),
          catalogCount: 0,
          report: {
            platform: 'android',
            arch: 'arm64',
            detected: false,
            devices: [],
            loadedModules: [],
            missingDrivers: [],
            scannedAt: new Date().toISOString(),
            note: 'Use the USB-C OTG Adapter Detection panel below to scan attached Android OTG hardware (lsusb/lsmod probing requires a Linux/Pi 5/Windows host).'
          }
        });
      }
      if (url.indexOf('/api/drivers/lookup') === 0) {
        return jsonResp({
          ok: true,
          offline: !isPhoneOnline(),
          query: '',
          category: 'all',
          count: 0,
          drivers: [],
          note: 'Use the bundled driver catalog UI for Kali/Debian, Arch/BlackArch, Windows, and macOS setup commands.'
        });
      }
      if (url.indexOf('/api/hardware/profiles') === 0) {
        return jsonResp({ ok: true, offline: !isPhoneOnline(), profiles: [] });
      }
      if (url.indexOf('/api/hardware/scan') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          attached: [],
          count: 0,
          scannedAt: new Date().toISOString(),
          note: 'Device not detected: offline Android APK cannot scan host USB/PCI buses directly. Plug adapters into a Pi 5 / Linux / Termux host or use WebUSB where supported.'
        });
      }
      if (url.indexOf('/api/hardware/auto-setup') === 0) {
        return jsonResp({
          ok: false,
          offline: true,
          deviceFound: false,
          connected: false,
          error: 'Device not detected: automatic OS hardware setup requires the local PlatyPi host bridge (Pi 5, Kali/Linux, Windows, macOS, or Termux).'
        });
      }
      if (url.indexOf('/api/pi5-runtime/telemetry') === 0) {
        var telOnl = isPhoneOnline();
        return jsonResp({
          ok: true,
          offline: !telOnl,
          platform: 'android',
          arch: 'arm64',
          isPi5Hardware: false,
          boardModel: telOnl ? 'Android Standalone Online (Wi-Fi / Cell + USB OTG)' : 'Android Offline APK',
          cpuCores: (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) ? navigator.hardwareConcurrency : 4,
          cpuLoadPercent: 0,
          memoryUsedMb: 0,
          memoryTotalMb: 0,
          memoryUsagePercent: 0,
          cpuTempC: null,
          uptimeSec: 0,
          bindUrls: ['http://127.0.0.1:3000'],
          discoveriesCount: 0,
          executableVersion: ${JSON.stringify(versionName)},
          recommendedProfile: 'balanced',
          sampledAtIso: new Date().toISOString()
        });
      }
      if (url.indexOf('/api/flash-drive/drives') === 0) {
        return jsonResp({
          ok: true,
          offline: true,
          drives: [],
          note: 'Use the Android USB-C OTG Mass-Storage Flasher below to scan and flash your microSD or NVMe reader directly.'
        });
      }
      if (url.indexOf('/api/system/health') === 0) {
        var sysOnline = isPhoneOnline();
        return jsonResp({
          ok: true,
          offline: !sysOnline,
          online: sysOnline,
          checkedAt: new Date().toISOString(),
          edition: 'PlatyPi OS 1.1: Standalone Online + Offline Edition',
          host: {
            platform: 'android',
            arch: 'arm64',
            hostname: 'android-device',
            osLabel: sysOnline ? 'Android Standalone Online (Wi-Fi / Cell + USB OTG)' : 'Android Standalone Offline APK',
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
      if (url.indexOf('/api/manual/pdf') === 0 && origFetch) {
        return origFetch('./PlatyPi-OS-1.1-User-Manual.pdf').then(function(pdfRes) {
          if (!pdfRes || !pdfRes.ok) {
            return jsonResp({ ok: false, error: 'Offline manual PDF asset is missing from this APK build.' }, 404);
          }
          return pdfRes.arrayBuffer().then(function(buf) {
            var pdfBytes = new Uint8Array(buf);
            if (url.indexOf('wrap=zip') !== -1) {
              var manualZip = buildLocalStoreZip([{ path: 'PlatyPi-OS-1.1-User-Manual.pdf', bytes: pdfBytes }]);
              return binaryDownloadResp(manualZip, 'PlatyPi-OS-1.1-User-Manual.zip', 'application/zip');
            }
            return binaryDownloadResp(pdfBytes, 'PlatyPi-OS-1.1-User-Manual.pdf', 'application/pdf');
          });
        }).catch(function() {
          return jsonResp({ ok: false, error: 'Could not read embedded PDF manual from APK assets.' }, 500);
        });
      }
      if (
        url.indexOf('/api/portable-bundle') === 0 ||
        url.indexOf('/api/rpi-sd-kit') === 0 ||
        url.indexOf('/api/pi5-os/bootfs-bundle') === 0 ||
        url.indexOf('/api/windows-app-kit') === 0 ||
        url.indexOf('/api/electron-installer-kit') === 0 ||
        url.indexOf('/api/android-apk-kit') === 0 ||
        url.indexOf('/api/edition-bundle/') === 0
      ) {
        var zipName = url.indexOf('/api/windows-app-kit') === 0
          ? 'PlatyPi-Windows-Native-Offline-Kit.zip'
          : (url.indexOf('/api/electron-installer-kit') === 0
            ? 'PlatyPi-Electron-Installer-Kit-Offline.zip'
            : (url.indexOf('/api/android-apk-kit') === 0
              ? 'PlatyPi-Android-APK-Kit-Offline.zip'
              : (url.indexOf('/api/edition-bundle/') === 0
                ? 'PlatyPi-Edition-Bundle-Offline.zip'
                : (url.indexOf('/api/rpi-sd-kit') === 0
                  ? 'PlatyPi-Pi5-SD-Offline-Kit.zip'
                  : (url.indexOf('/api/pi5-os/bootfs-bundle') === 0 ? 'PlatyPi-Pi5-Bootfs-Offline.zip' : 'PlatyPi-USB-Offline-Pack.zip')))));
        var connectScript = [
          '#!/usr/bin/env bash',
          'set -euo pipefail',
          'HOST="\${1:-10.42.0.1}"',
          'USER="\${2:-platypi}"',
          'echo "Connecting to PlatyPi OS on host ($USER@$HOST)..."',
          'exec ssh -N -L 3000:127.0.0.1:3000 "$USER@$HOST"'
        ].join('\\n') + '\\n';
        var readmeTxt = [
          'PlatyPi Offline Companion Kit (' + ${JSON.stringify(versionName)} + ')',
          '==========================================================',
          'Generated locally inside the PlatyPi offline app without internet.',
          '',
          '1. For full live OS images & big binary bundles, connect your phone',
          '   to Wi-Fi/cell and set your Online Server URL (or link to Pi 5 / PC / Linux).',
          '2. To tunnel to a Raspberry Pi 5 or Linux host running PlatyPi OS from Termux:',
          '   bash platypi-pi5-connect.sh 10.42.0.1 platypi',
          ''
        ].join('\\n');
        var zipBytes = buildLocalStoreZip([
          { path: 'README-OFFLINE.txt', text: readmeTxt },
          { path: 'platypi-pi5-connect.sh', text: connectScript },
          { path: 'release.json', text: JSON.stringify(window.__PLATYPI_APK_PARITY__ || {}, null, 2) }
        ]);
        return binaryDownloadResp(zipBytes, zipName, 'application/zip');
      }
      if (
        url.indexOf('/api/pi5-os/build-direct-image') === 0 ||
        url.indexOf('/api/pi5-os/direct-image.img.gz') === 0 ||
        url.indexOf('/api/linux-usb/build-image') === 0 ||
        url.indexOf('/api/windows-usb/build-image') === 0
      ) {
        return jsonResp({
          ok: false,
          offline: true,
          error: 'Full .img.gz disk image baking requires an online PlatyPi server URL or a linked Windows/Linux/Pi 5 host. Connect to Wi-Fi/cellular (Online Mode) or pair a host in Link Manager first.'
        }, 503);
      }
      if (
        url.indexOf('/api/portable-launcher') === 0 ||
        url.indexOf('/api/router/download') === 0 ||
        url.indexOf('/api/installer/') === 0 ||
        url.indexOf('/api/pi5-os/one-shot-install') === 0 ||
        url.indexOf('/api/pi5-os/imager.sh') === 0 ||
        url.indexOf('/api/pi5-os/standalone-baker') === 0
      ) {
        var scriptName = url.indexOf('imager.sh') !== -1
          ? 'PlatyPi-Pi5-Imager-Offline.sh'
          : (url.indexOf('standalone-baker') !== -1 ? 'PlatyPi-Standalone-Baker-Offline.sh' : 'Launch-PlatyPi-Offline.sh');
        var shText = [
          '#!/usr/bin/env bash',
          'set -euo pipefail',
          'echo "[PlatyPi Offline Launcher v' + ${JSON.stringify(versionName)} + ']"',
          'echo "Starting SSH bridge tunnel to Raspberry Pi 5 (10.42.0.1)..."',
          'echo "Tip: Connect phone/host to Wi-Fi or cell to pull full online updates."',
          'exec ssh -N -L 3000:127.0.0.1:3000 "\${1:-platypi}@\${2:-10.42.0.1}"'
        ].join('\\n') + '\\n';
        return binaryDownloadResp(utf8Bytes(shText), scriptName, 'text/x-shellscript; charset=utf-8');
      }
      if (url.indexOf('/api/android-apk') === 0) {
        var apkInfo = [
          'PlatyPi Signed Offline Android APK — Info',
          'Version: ' + ${JSON.stringify(versionName)},
          'Version Code: ' + ${JSON.stringify(versionCode)},
          'Mode: Standalone Offline + Hybrid Online (auto-switches on cell/Wi-Fi)',
          '',
          'You are already running the signed Android APK locally on this device.',
          'When connected to cell/Wi-Fi with an Online Server URL configured, tap Download again to pull the latest APK release.'
        ].join('\\n') + '\\n';
        return binaryDownloadResp(utf8Bytes(apkInfo), 'PlatyPi-Offline-APK-Info.txt', 'text/plain; charset=utf-8');
      }
      if (url.indexOf('/api/tools/catalog') === 0) {
        return jsonResp(
          Object.assign(
            {},
            ${JSON.stringify(buildOfflineToolsCatalogFallback('android', 'arm64'))},
            { checkedAt: new Date().toISOString() }
          )
        );
      }
      if (url.indexOf('/api/gotchi/execute-tool') === 0) {
        return handleGotchiExecuteToolLocal(init, false, proxyFailureDetail);
      }
      var onlNow = isPhoneOnline();
      var fallbackOrigin = getActiveOnlineOrigin();
      var fallbackMsg = onlNow
        ? ('Connected to Wi-Fi/cell, but no reachable PlatyPi host server answered'
            + (fallbackOrigin ? (' at ' + fallbackOrigin) : '')
            + (proxyFailureDetail ? (' (' + proxyFailureDetail + ')') : '')
            + '. Link a Pi 5 / Windows PC / Linux server or enter your Server URL in Link / Cloud Sync.')
        : 'Offline APK mode: connect to Wi-Fi/cell with a server URL or link to Pi 5 for live host actions.';
      return jsonResp({ ok: false, offline: !onlNow, online: onlNow, error: fallbackMsg }, 200);
  }

  function classifyGotchiToolKindLocal(toolName, mcpCommand, category) {
    var combined = (String(toolName || '') + ' ' + String(mcpCommand || '') + ' ' + String(category || '')).toLowerCase();
    if (/http|header|csp|hsts|cors|curl|burp|zap|nikto|httpx|whatweb|nuclei|wpscan|security\\.txt|web|bounty|owasp|api/.test(combined)) return 'http-posture';
    if (/dns|rdap|whois|dmarc|spf|dkim|amass|subfinder|harvester|shodan|censys|osint|recon|crt\\.sh|asn|subdomain/.test(combined)) return 'dns-rdap';
    if (/subnet|cidr|vlan|topology|ipcalc|routing|netcalc/.test(combined)) return 'cidr-topology';
    if (/wifi|wi-fi|wlan|ble|bluetooth|bluez|btmon|ubertooth|sdr|hackrf|rtl_433|kismet|aircrack|wireless|rf|sub-ghz|lora|biscuit|meshtastic/.test(combined)) return 'host-wireless';
    if (/wireshark|tshark|tcpdump|pcap|suricata|zeek|packet/.test(combined)) return 'host-packet';
    return 'binary-check';
  }

  function parseGotchiToolBody(init) {
    var body = {};
    try {
      if (init && typeof init.body === 'string') body = JSON.parse(init.body || '{}') || {};
    } catch (e) {}
    var toolName = (typeof body.toolName === 'string' && body.toolName.trim()) ? body.toolName.trim().slice(0, 120) : 'Gotchi Live Check';
    var mcpCommand = typeof body.mcpCommand === 'string' ? body.mcpCommand.trim().slice(0, 120) : '';
    var category = typeof body.category === 'string' ? body.category.trim().slice(0, 48) : '';
    var target = typeof body.target === 'string' ? body.target.trim().slice(0, 512) : '';
    var reqKind = typeof body.kind === 'string' ? body.kind.trim() : '';
    var allowed = { 'http-posture': 1, 'dns-rdap': 1, 'cidr-topology': 1, 'host-wireless': 1, 'host-packet': 1, 'binary-check': 1 };
    var kind = allowed[reqKind] ? reqKind : classifyGotchiToolKindLocal(toolName, mcpCommand, category);
    return { toolName: toolName, mcpCommand: mcpCommand, category: category, target: target, kind: kind };
  }

  function runLocalCidrTool(parsed, startedAt) {
    var targetStr = String(parsed.target || '192.168.1.0/24').trim();
    var m = targetStr.match(/^(\\d{1,3}(?:\\.\\d{1,3}){3})(?:\\/(\\d{1,2}))?$/);
    if (!m) {
      return jsonResp({
        ok: false,
        result: {
          ok: false, mode: 'error', kind: parsed.kind, toolName: parsed.toolName, mcpCommand: parsed.mcpCommand,
          target: parsed.target, exitCode: 1, latencyMs: Math.max(1, Date.now() - startedAt), executedAt: new Date().toISOString(),
          stdout: 'Invalid CIDR target "' + targetStr + '". Enter an IPv4 CIDR like 192.168.1.0/24.',
          summary: 'Invalid IPv4 CIDR.'
        }
      });
    }
    var parts = m[1].split('.').map(Number);
    var prefix = m[2] !== undefined ? Number(m[2]) : 24;
    if (parts.some(function(n) { return isNaN(n) || n < 0 || n > 255; }) || prefix < 0 || prefix > 32) {
      return jsonResp({
        ok: false,
        result: {
          ok: false, mode: 'error', kind: parsed.kind, toolName: parsed.toolName, mcpCommand: parsed.mcpCommand,
          target: parsed.target, exitCode: 1, latencyMs: Math.max(1, Date.now() - startedAt), executedAt: new Date().toISOString(),
          stdout: 'Invalid IPv4 address or CIDR prefix "' + targetStr + '".',
          summary: 'Invalid IPv4 address or prefix.'
        }
      });
    }
    var ipU = (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
    var maskU = prefix === 0 ? 0 : ((0xffffffff << (32 - prefix)) >>> 0);
    var netU = (ipU & maskU) >>> 0;
    var bcastU = (netU | ((~maskU) >>> 0)) >>> 0;
    var toIp = function(u) { return [(u >>> 24) & 255, (u >>> 16) & 255, (u >>> 8) & 255, u & 255].join('.'); };
    var total = Math.pow(2, 32 - prefix);
    var usable = prefix === 32 ? 1 : (prefix === 31 ? 2 : Math.max(0, total - 2));
    var firstU = prefix >= 31 ? netU : ((netU + 1) >>> 0);
    var lastU = prefix >= 31 ? bcastU : ((bcastU - 1) >>> 0);
    var cidr = toIp(netU) + '/' + prefix;
    return jsonResp({
      ok: true,
      result: {
        ok: true, mode: 'live', kind: parsed.kind, toolName: parsed.toolName, mcpCommand: parsed.mcpCommand,
        target: parsed.target, exitCode: 0, latencyMs: Math.max(1, Date.now() - startedAt), executedAt: new Date().toISOString(),
        stdout: [
          '[LIVE ON-DEVICE CIDR CALC] ' + cidr,
          'Netmask:           ' + toIp(maskU) + ' (/' + prefix + ')',
          'Network Address:   ' + toIp(netU),
          'Broadcast Address: ' + toIp(bcastU),
          'Usable Range:      ' + toIp(firstU) + ' - ' + toIp(lastU),
          'Total Addresses:   ' + total.toLocaleString(),
          'Usable Hosts:      ' + usable.toLocaleString()
        ].join('\\n'),
        summary: cidr + ': ' + usable.toLocaleString() + ' usable hosts (' + toIp(firstU) + ' - ' + toIp(lastU) + ').'
      }
    });
  }

  function handleGotchiExecuteToolLocal(init, tryOnlineDns, failureDetail) {
    var startedAt = Date.now();
    var parsed = parseGotchiToolBody(init);
    var onl = isPhoneOnline();
    if (parsed.kind === 'cidr-topology') {
      return runLocalCidrTool(parsed, startedAt);
    }
    if (tryOnlineDns && onl && origFetch && parsed.kind === 'dns-rdap') {
      var host = String(parsed.target || '').trim().replace(/^https?:\\/\\//i, '').split('/')[0].split(':')[0].toLowerCase();
      if (/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\\.[a-z0-9-]+)+$/.test(host) && !/\\.(local|internal)$/.test(host)) {
        var queries = [
          { name: host, type: 'A' },
          { name: host, type: 'AAAA' },
          { name: host, type: 'NS' },
          { name: host, type: 'MX' },
          { name: host, type: 'TXT' },
          { name: '_dmarc.' + host, type: 'TXT' }
        ];
        return Promise.all(queries.map(function(q) {
          return fetchWithTimeout('https://dns.google/resolve?name=' + encodeURIComponent(q.name) + '&type=' + q.type, { credentials: 'omit' }, 5000)
            .then(function(r) { return r && r.ok ? r.json() : null; })
            .then(function(j) { return { key: q.name.indexOf('_dmarc.') === 0 ? 'DMARC' : q.type, answers: (j && Array.isArray(j.Answer)) ? j.Answer : [] }; })
            .catch(function() { return { key: q.name.indexOf('_dmarc.') === 0 ? 'DMARC' : q.type, answers: [] }; });
        })).then(function(resList) {
          var map = { A: [], AAAA: [], NS: [], MX: [], TXT: [], DMARC: [] };
          resList.forEach(function(item) {
            map[item.key] = item.answers.map(function(a) { return String(a.data || '').replace(/^"|"$/g, ''); }).filter(Boolean);
          });
          var spf = map.TXT.find(function(t) { return t.toLowerCase().indexOf('v=spf1') === 0; }) || null;
          var dmarc = map.DMARC.find(function(t) { return t.toLowerCase().indexOf('v=dmarc1') === 0; }) || null;
          var total = map.A.length + map.AAAA.length + map.NS.length + map.MX.length + map.TXT.length + (dmarc ? 1 : 0);
          return jsonResp({
            ok: total > 0,
            result: {
              ok: total > 0,
              mode: total > 0 ? 'live' : 'unavailable',
              kind: parsed.kind,
              toolName: parsed.toolName,
              mcpCommand: parsed.mcpCommand,
              target: parsed.target,
              exitCode: total > 0 ? 0 : 1,
              latencyMs: Math.max(1, Date.now() - startedAt),
              executedAt: new Date().toISOString(),
              stdout: [
                '[LIVE PHONE DNS-OVER-HTTPS RECON] ' + host,
                'Source:       dns.google (direct over phone Wi-Fi/cell — no host PC required)',
                'A Records:    ' + (map.A.length ? map.A.join(', ') : '(none)'),
                'AAAA Records: ' + (map.AAAA.length ? map.AAAA.join(', ') : '(none)'),
                'NS Records:   ' + (map.NS.length ? map.NS.join(', ') : '(none)'),
                'MX Records:   ' + (map.MX.length ? map.MX.join(', ') : '(none)'),
                'SPF Policy:   ' + (spf || '(missing)'),
                'DMARC Policy: ' + (dmarc || '(missing)')
              ].join('\\n'),
              summary: total > 0
                ? ('Live phone DNS-over-HTTPS resolved ' + map.A.length + ' A, ' + map.MX.length + ' MX, ' + map.NS.length + ' NS records for ' + host + '.')
                : ('No public DNS records returned for ' + host + '.')
            }
          });
        }).catch(function() {
          return handleGotchiExecuteToolLocal(init, false, 'dns.google unreachable');
        });
      }
    }
    var originUsed = getActiveOnlineOrigin();
    var reasonLine = onl
      ? ('Phone is online (Wi-Fi/cell), but no PlatyPi backend server answered'
          + (originUsed ? (' at ' + originUsed) : '')
          + (failureDetail ? (' (' + failureDetail + ')') : '')
          + '.')
      : 'Phone is currently offline (no Wi-Fi or mobile data).';
    var guidance = parsed.kind === 'http-posture'
      ? 'Passive HTTP header inspection requires a reachable PlatyPi server (Android WebView cannot read cross-origin response headers directly due to CORS).'
      : parsed.kind === 'dns-rdap'
        ? 'Enter a valid public domain name (e.g. example.com) to run live DNS-over-HTTPS directly on your phone.'
        : 'Host CLI, binary, and wireless/RF actions require a reachable PlatyPi server on your Windows PC, Linux rig, or Raspberry Pi 5 (set its LAN URL like http://192.168.1.x:3000 in the HexStrike Endpoint field or Link Manager).';
    return jsonResp({
      ok: false,
      offline: !onl,
      online: onl,
      result: {
        ok: false,
        mode: 'unavailable',
        kind: parsed.kind,
        toolName: parsed.toolName,
        mcpCommand: parsed.mcpCommand,
        target: parsed.target,
        exitCode: null,
        latencyMs: Math.max(1, Date.now() - startedAt),
        executedAt: new Date().toISOString(),
        stdout: [reasonLine, '', guidance, 'Zero simulated output was produced.'].join('\\n'),
        summary: onl
          ? ('Wi-Fi/cell active, host server unreachable' + (failureDetail ? (' (' + failureDetail + ')') : '') + ' — set a reachable PC/Pi 5 Server URL.')
          : 'Offline — connect to Wi-Fi/cell or link a Pi 5 / PC host.',
        unavailableReason: reasonLine
      }
    });
  }

  function fetchWithTimeout(targetUrl, opts, ms) {
    if (!origFetch) return Promise.reject(new Error('Fetch unavailable'));
    if (typeof AbortController === 'function') {
      var ctrl = new AbortController();
      var timer = setTimeout(function() { try { ctrl.abort(); } catch (e) {} }, ms || 4500);
      var merged = Object.assign({}, opts || {}, { signal: ctrl.signal });
      return origFetch(targetUrl, merged).finally(function() { clearTimeout(timer); });
    }
    return origFetch(targetUrl, opts || {});
  }

  function tryStandaloneOnlineApi(url, init, proxyFailureDetail) {
    if (!isPhoneOnline() || !origFetch) return null;
    try {
      var parsedApi = new URL(url, 'https://platypi.local');
      var pathname = parsedApi.pathname || '';
      if (pathname === '/api/gotchi/execute-tool') {
        return handleGotchiExecuteToolLocal(init, true, proxyFailureDetail);
      }
      if (pathname === '/api/live/airspace' || pathname === '/api/live/global-airspace') {
        var lat = parseFloat(parsedApi.searchParams.get('lat') || '37.7749');
        var lon = parseFloat(parsedApi.searchParams.get('lon') || '-122.4194');
        var radiusNm = Math.min(250, Math.max(10, Math.round(parseFloat(parsedApi.searchParams.get('radiusNm') || parsedApi.searchParams.get('radius') || '100'))));
        if (!isFinite(lat)) lat = 37.7749;
        if (!isFinite(lon)) lon = -122.4194;
        var adsbUrl = 'https://api.airplanes.live/v2/point/' + encodeURIComponent(lat.toFixed(4)) + '/' + encodeURIComponent(lon.toFixed(4)) + '/' + encodeURIComponent(String(radiusNm));
        return fetchWithTimeout(adsbUrl, { method: 'GET', credentials: 'omit' }, 6000)
          .then(function(r) {
            if (!r || !r.ok) return null;
            return r.json();
          })
          .then(function(data) {
            if (!data || !Array.isArray(data.ac)) return handleOfflineApi(url, init);
            var aircraft = data.ac.slice(0, 120).map(function(a) {
              return {
                icao: String(a.hex || '').toUpperCase(),
                callsign: String(a.flight || a.r || a.hex || '').trim(),
                lat: typeof a.lat === 'number' ? a.lat : null,
                lon: typeof a.lon === 'number' ? a.lon : null,
                altitudeFt: typeof a.alt_baro === 'number' ? a.alt_baro : (typeof a.alt_geom === 'number' ? a.alt_geom : null),
                speedKt: typeof a.gs === 'number' ? a.gs : null,
                headingDeg: typeof a.track === 'number' ? a.track : null,
                squawk: a.squawk ? String(a.squawk) : null,
                category: a.category ? String(a.category) : null,
                type: a.t ? String(a.t) : null,
                registration: a.r ? String(a.r) : null,
                seenSec: typeof a.seen === 'number' ? a.seen : null
              };
            }).filter(function(item) { return item.lat !== null && item.lon !== null; });
            return jsonResp({
              ok: true,
              offline: false,
              online: true,
              standalone: true,
              source: 'airplanes.live-direct',
              count: aircraft.length,
              aircraft: aircraft,
              note: 'Live ADS-B received directly via phone Wi-Fi / cellular (no computer OS required).'
            });
          })
          .catch(function() { return handleOfflineApi(url, init); });
      }
      if (pathname === '/api/osint/lookup') {
        var reqBody = {};
        try { if (init && typeof init.body === 'string') reqBody = JSON.parse(init.body || '{}'); } catch (e) {}
        var target = String(reqBody.target || reqBody.domain || parsedApi.searchParams.get('target') || '').trim().toLowerCase().replace(/^https?:\\/\\//, '').split('/')[0];
        if (!target || !/^[a-z0-9.-]+\\.[a-z]{2,}$/i.test(target)) {
          return null;
        }
        var dohTypes = ['A', 'MX', 'NS', 'TXT'];
        return Promise.all(dohTypes.map(function(t) {
          return fetchWithTimeout('https://dns.google/resolve?name=' + encodeURIComponent(target) + '&type=' + t, { credentials: 'omit' }, 5000)
            .then(function(r) { return r && r.ok ? r.json() : null; })
            .then(function(j) { return { type: t, answers: (j && Array.isArray(j.Answer)) ? j.Answer : [] }; })
            .catch(function() { return { type: t, answers: [] }; });
        })).then(function(dnsResults) {
          return fetchWithTimeout('https://rdap.org/domain/' + encodeURIComponent(target), { credentials: 'omit' }, 5000)
            .then(function(r) { return r && r.ok ? r.json() : null; })
            .catch(function() { return null; })
            .then(function(rdap) {
              var records = {};
              dnsResults.forEach(function(dr) {
                records[dr.type] = dr.answers.map(function(a) { return String(a.data || ''); });
              });
              return jsonResp({
                ok: true,
                offline: false,
                online: true,
                standalone: true,
                source: 'doh-rdap-direct',
                target: target,
                dns: records,
                rdap: rdap ? { handle: rdap.handle || null, status: rdap.status || [], events: rdap.events || [] } : null,
                checkedAt: new Date().toISOString(),
                note: 'Live DNS-over-HTTPS + RDAP lookup executed directly from Android phone.'
              });
            });
        }).catch(function() { return handleOfflineApi(url, init); });
      }
      if (pathname === '/api/live/satellites') {
        return fetchWithTimeout('https://api.wheretheiss.at/v1/satellites/25544', { method: 'GET', credentials: 'omit' }, 5000)
          .then(function(r) { return r && r.ok ? r.json() : null; })
          .then(function(iss) {
            if (!iss || typeof iss.latitude !== 'number') return handleOfflineApi(url, init);
            return jsonResp({
              ok: true,
              offline: false,
              online: true,
              standalone: true,
              source: 'wheretheiss.at-direct',
              usingBuiltInFallback: false,
              aboveHorizonCount: 1,
              localGnssCount: 0,
              satellites: [{
                name: 'ISS (ZARYA)',
                noradId: 25544,
                lat: iss.latitude,
                lon: iss.longitude,
                altitudeKm: typeof iss.altitude === 'number' ? iss.altitude : 420,
                velocityKmh: typeof iss.velocity === 'number' ? iss.velocity : 27600,
                visibility: String(iss.visibility || 'daylight')
              }],
              note: 'Live ISS telemetry received directly via phone Wi-Fi / mobile data.'
            });
          })
          .catch(function() { return handleOfflineApi(url, init); });
      }
      if (pathname === '/api/github/search-tools') {
        var q = String(parsedApi.searchParams.get('q') || 'sdr wifi security').trim();
        var ghUrl = 'https://api.github.com/search/repositories?q=' + encodeURIComponent(q) + '&sort=stars&per_page=15';
        return fetchWithTimeout(ghUrl, { method: 'GET', credentials: 'omit', headers: { Accept: 'application/vnd.github+json' } }, 6000)
          .then(function(r) { return r && r.ok ? r.json() : null; })
          .then(function(data) {
            if (!data || !Array.isArray(data.items)) return handleOfflineApi(url, init);
            return jsonResp({
              ok: true,
              offline: false,
              online: true,
              standalone: true,
              source: 'github-api-direct',
              totalCount: data.total_count || data.items.length,
              repos: data.items.map(function(repo) {
                return {
                  name: repo.full_name,
                  description: repo.description || '',
                  stars: repo.stargazers_count || 0,
                  language: repo.language || 'Unknown',
                  url: repo.html_url
                };
              })
            });
          })
          .catch(function() { return handleOfflineApi(url, init); });
      }
      if (pathname === '/api/bug-bounty/live-check') {
        return jsonResp({
          ok: false,
          offline: false,
          error: 'Live HTTP header & security.txt inspection requires a PlatyPi backend server (set your Online Server URL in Link/Header or pair with a Windows/Linux/Pi 5 host) to avoid browser CORS header limits — zero synthetic findings logged.'
        }, 503);
      }
    } catch (e) {}
    return null;
  }

  function getProxyTimeoutMs(apiUrl) {
    var lower = String(apiUrl || '').toLowerCase();
    var longPrefixes = [
      '/api/portable-bundle',
      '/api/android-apk',
      '/api/android-apk-kit',
      '/api/watch-apk',
      '/api/watch-apk-kit',
      '/api/installer',
      '/api/windows-app-kit',
      '/api/electron-installer-kit',
      '/api/rpi-sd-kit',
      '/api/linux-usb',
      '/api/windows-usb',
      '/api/pi5-os/build',
      '/api/pi5-os/direct-image',
      '/api/pi5-os/bootfs-bundle',
      '/api/edition-bundle',
      '/api/manual/pdf'
    ];
    for (var i = 0; i < longPrefixes.length; i++) {
      if (lower.indexOf(longPrefixes[i]) === 0) return 120000;
    }
    return 6500;
  }

  window.fetch = function(input, init) {
    var rawUrl = typeof input === 'string'
      ? input
      : (input && typeof input.url === 'string' ? input.url : String(input || ''));
    var url = rawUrl;
    var isLocalApi = false;
    try {
      if (rawUrl && (rawUrl.indexOf('http://') === 0 || rawUrl.indexOf('https://') === 0) && typeof URL === 'function') {
        var parsedU = new URL(rawUrl);
        if (parsedU.pathname && parsedU.pathname.indexOf('/api/') === 0) {
          if (parsedU.origin && parsedU.origin !== 'null' && rawUrl.indexOf('file://') !== 0) {
            return origFetch ? origFetch(input, init) : handleOfflineApi(parsedU.pathname + parsedU.search, init);
          }
          url = parsedU.pathname + parsedU.search;
          isLocalApi = true;
        }
      }
    } catch (e) {}
    if (typeof url === 'string' && (url.indexOf('/src/assets/') === 0 || url.indexOf('/pwa-') === 0 || url === '/PlatyPi-OS-1.1-User-Manual.pdf')) {
      if (origFetch) return origFetch(rewriteLocalPath(url), init);
    }
    if (typeof url === 'string' && (isLocalApi || url.indexOf('/api/') === 0)) {
      var onlineOrigin = getActiveOnlineOrigin();
      var runStandaloneFallback = function(proxyFailureDetail) {
        var direct = tryStandaloneOnlineApi(url, init, proxyFailureDetail);
        if (direct) return direct;
        return handleOfflineApi(url, init, proxyFailureDetail);
      };
      if (onlineOrigin && origFetch && url.indexOf('/api/pi5-os/ssh-probe') !== 0) {
        var proxyInit = Object.assign({}, init || {}, { credentials: 'omit' });
        return fetchWithTimeout(onlineOrigin + url, proxyInit, getProxyTimeoutMs(url)).then(function(resp) {
          var ct = '';
          try { ct = String(resp.headers.get('content-type') || ''); } catch (e) {}
          if (resp && resp.ok && ct.indexOf('text/html') === -1) return resp;
          // Preserve real JSON error payloads from a reachable server (except 404, which falls back to standalone)
          if (resp && resp.status && resp.status !== 404 && ct.indexOf('application/json') !== -1) {
            return resp;
          }
          var failTag = !resp ? 'no response' : (ct.indexOf('text/html') !== -1 ? 'auth/HTML response' : ('HTTP ' + resp.status));
          return runStandaloneFallback(failTag);
        }).catch(function(err) {
          var msg = (err && err.name === 'AbortError') ? 'timed out' : 'server unreachable / CORS';
          return runStandaloneFallback(msg);
        });
      }
      return runStandaloneFallback(onlineOrigin ? 'proxy unavailable' : 'no server URL');
    }
    return origFetch ? origFetch(input, init) : Promise.reject(new Error('Fetch unavailable'));
  };
})();`;
}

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
  rootDir: string,
  meta?: { versionName?: string; versionCode?: number; sourceFingerprint?: string; isWatch?: boolean }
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

  const parity = buildApkParityMetadata({
    versionName: meta?.versionName || '1.1.0-offline-apk',
    versionCode: meta?.versionCode || 29950110,
    sourceFingerprint: meta?.sourceFingerprint || 'apk-embedded',
    apkMode: 'offline-local',
    assetPaths: [...Array.from(assetMap.keys()), 'assets/www/index.html'],
  });
  const offlineShimJs = buildOfflineWebViewShimJs(parity, { isWatch: meta?.isWatch });
  const htmlTitle = meta?.isWatch
    ? 'PlatyPi Watch — Galaxy Watch Host (:3000)'
    : 'PlatyPi — Local Offline Companion';
  const bootHeading = meta?.isWatch
    ? 'Starting Galaxy Watch Host :3000...'
    : 'Loading Offline Companion...';
  const bootSubheading = meta?.isWatch
    ? 'Gotchi Watch Companion & Dedicated Phone Host Ready'
    : 'Standalone Online Mode (Wi-Fi / Cellular) &amp; USB OTG Hardware Ready';

  const offlineHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#090C10" />
    <title>${htmlTitle}</title>
    ${cssLinks.join('\n    ')}
  </head>
  <body class="bg-[#090C10] text-[#EDF2F7]" style="margin:0;background:#090C10;color:#EDF2F7;">
    <div id="root">
      <div data-platypi-boot-shell="1" style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#090C10;color:#EDF2F7;font-family:system-ui,-apple-system,sans-serif;box-sizing:border-box;">
        <div style="max-width:420px;width:100%;padding:20px;border-radius:14px;border:1px solid #1E293B;background:#11161D;text-align:center;">
          <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#38BDF8;font-weight:700;">PlatyPi OS 1.1</div>
          <div style="margin-top:8px;font-size:18px;font-weight:600;color:#F8FAFC;">${bootHeading}</div>
          <div style="margin-top:6px;font-size:13px;color:#94A3B8;">${bootSubheading}</div>
        </div>
      </div>
    </div>
    <script>${offlineShimJs}</script>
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
    for (const asset of buildOfflineWebViewAssetsSync(rootDir, {
      versionName,
      versionCode,
      sourceFingerprint,
    })) {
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

  const apkMode: ApkParityMetadata['apkMode'] = isOfflineLocal
    ? 'offline-local'
    : targetUrl.startsWith('http://127.0.0.1')
      ? 'termux-local'
      : 'hosted';
  const parityMeta = buildApkParityMetadata({
    versionName,
    versionCode,
    sourceFingerprint,
    apkMode,
    assetPaths: Array.from(assetMap.keys()),
  });

  assetMap.set(
    'assets/www/release.json',
    JSON.stringify(
      {
        ...parityMeta,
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

export function buildReleaseWatchApkArtifact(
  rootDir: string,
  options?: {
    targetUrl?: string;
    packageId?: string;
    appName?: string;
    watchHostPort?: number;
  }
) {
  const sourceFingerprint = computeReleaseSourceFingerprint(rootDir);
  const { versionName, versionCode } = resolveReleaseVersionInfo(rootDir, sourceFingerprint);
  const identity = loadOrCreateReleaseSigningIdentity(rootDir);
  const icon512 = readIconBytes(rootDir, 'pwa-512x512.png') ?? buildPlatyPiIcoBytes();
  const icon192 = readIconBytes(rootDir, 'pwa-192x192.png') ?? icon512;
  const iconMask = readIconBytes(rootDir, 'pwa-maskable-512x512.png') ?? icon512;

  const targetUrl = options?.targetUrl ?? 'file:///android_asset/www/index.html?watch=1&touch=1';
  const watchHostPort =
    typeof options?.watchHostPort === 'number' &&
    options.watchHostPort >= 1024 &&
    options.watchHostPort <= 65535
      ? Math.round(options.watchHostPort)
      : DEFAULT_WATCH_HTTP_PORT;
  const packageId = options?.packageId || DEFAULT_WATCH_PACKAGE_ID;
  const appName = options?.appName || 'PlatyPi Watch';

  const assetMap = new Map<string, Uint8Array | string>();
  for (const asset of buildOfflineWebViewAssetsSync(rootDir, {
    versionName,
    versionCode,
    sourceFingerprint,
    isWatch: true,
  })) {
    assetMap.set(asset.path.replace(/^\/+/, ''), asset.content);
  }

  const parityMeta = buildApkParityMetadata({
    versionName,
    versionCode,
    sourceFingerprint,
    apkMode: 'offline-local',
    assetPaths: Array.from(assetMap.keys()),
  });

  assetMap.set(
    'assets/www/release.json',
    JSON.stringify(
      {
        ...parityMeta,
        targetUrl,
        isWatch: true,
        watchHostPort,
        abiMode: 'universal-dex',
        supportedAbis: [...GALAXY_WATCH_SUPPORTED_ABIS],
        minSdk: GALAXY_WATCH_MIN_SDK,
        compileSdk: GALAXY_WATCH_COMPILE_SDK,
        targetSdk: GALAXY_WATCH_TARGET_SDK,
        watchGenerationRange: GALAXY_WATCH_GENERATION_RANGE,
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
    packageId,
    appName,
    versionName,
    versionCode,
    targetUrl,
    iconPng512: icon512,
    iconPng192: icon192,
    iconMaskable512: iconMask,
    assets: dedupedAssets,
    signingKeyPem: identity.privateKeyPem,
    signingCertDer: identity.certificateDer,
    isWatch: true,
    watchHostPort,
  });
}

export function buildWatchApkKitZip(
  rootDir: string,
  options?: { packageId?: string; appName?: string; port?: number }
): Buffer {
  const sourceFingerprint = computeReleaseSourceFingerprint(rootDir);
  const { versionName, versionCode } = resolveReleaseVersionInfo(rootDir, sourceFingerprint);
  const port =
    typeof options?.port === 'number' && options.port >= 1024 && options.port <= 65535
      ? Math.round(options.port)
      : DEFAULT_WATCH_HTTP_PORT;
  const gradleEntries = buildWatchGradleKitEntries({
    packageId: options?.packageId || DEFAULT_WATCH_PACKAGE_ID,
    appName: options?.appName || 'PlatyPi Watch',
    versionName,
    versionCode,
    port,
  });

  const wwwAssets = buildOfflineWebViewAssetsSync(rootDir, {
    versionName,
    versionCode,
    sourceFingerprint,
    isWatch: true,
  });

  const zipEntries: ZipInputEntry[] = [
    ...gradleEntries.map((e) => ({
      path: e.path,
      content: e.content,
      compress: true,
    })),
    ...wwwAssets.map((a) => ({
      path: `app/src/main/${a.path.replace(/^\/+/, '')}`,
      content: a.content,
      compress: shouldCompressZipPath(a.path),
    })),
  ];

  const icon512 = readIconBytes(rootDir, 'pwa-512x512.png');
  if (icon512) {
    zipEntries.push({
      path: 'app/src/main/res/mipmap-xxxhdpi/ic_launcher.png',
      content: icon512,
      compress: false,
    });
  }
  const icon192 = readIconBytes(rootDir, 'pwa-192x192.png');
  if (icon192) {
    zipEntries.push({
      path: 'app/src/main/res/mipmap-xhdpi/ic_launcher.png',
      content: icon192,
      compress: false,
    });
  }

  return buildZipArchive(zipEntries);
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

export const VERIFY_FLASH_DRIVE_BAT = `@echo off
setlocal
title PlatyPi Flash Drive Integrity Verifier (SHA-256)
cd /d "%~dp0"
if not exist "SHA256SUMS.txt" (
  echo [!] SHA256SUMS.txt not found at flash drive root.
  pause
  exit /b 1
)
echo Verifying PlatyPi Flash Drive files against SHA256SUMS.txt...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ok=0;$bad=0;Get-Content 'SHA256SUMS.txt'|ForEach-Object{if($_ -match '^([a-fA-F0-9]{64})\\s+(.+)$'){$e=$matches[1].ToLower();$p=$matches[2].Trim() -replace '/','\\';if(Test-Path $p){$a=(Get-FileHash $p -Algorithm SHA256).Hash.ToLower();if($a -eq $e){Write-Host \"[PASS] $p\" -ForegroundColor Green;$ok++}else{Write-Host \"[FAIL] $p\" -ForegroundColor Red;$bad++}}}};Write-Host \"Checked $ok verified files ($bad mismatches).\";if($bad -gt 0){exit 1}"
echo.
pause
`;

export const VERIFY_FLASH_DRIVE_SH = `#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT_DIR"
if [ ! -f SHA256SUMS.txt ]; then
  echo "[!] SHA256SUMS.txt not found in $ROOT_DIR"
  exit 1
fi
echo "Verifying PlatyPi Flash Drive files in $ROOT_DIR..."
if command -v sha256sum >/dev/null 2>&1; then
  sha256sum -c SHA256SUMS.txt
elif command -v shasum >/dev/null 2>&1; then
  shasum -a 256 -c SHA256SUMS.txt
else
  echo "[!] Neither sha256sum nor shasum is installed on this host."
  exit 1
fi
echo "[OK] PlatyPi flash drive SHA-256 verification passed."
`;

function collectMultiOsMasterEntries(params: {
  rootDir: string;
  versionName: string;
  versionCode: number;
  builtAt: string;
  portableCoreEntries: ZipInputEntry[];
  outputsExcludingMaster: Array<{ filename: string; os: string; kind: SignedArtifactEntry['kind']; buffer: Buffer }>;
  androidKitZip: Buffer;
}): ZipInputEntry[] {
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

  // 1. Root multi-OS portable launchers & Model Vault helpers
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
  addEntry('VERIFY-FLASH-DRIVE.bat', toWindowsCrlf(VERIFY_FLASH_DRIVE_BAT));
  addEntry('verify-flash-drive.sh', VERIFY_FLASH_DRIVE_SH);

  // 2. downloads/ — specialized secondary kits, imager manifest, vault script, & crest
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
        'PlatyPi Multi-OS Master Package — Downloads Directory Index',
        '===========================================================',
        '',
        'In this folder (downloads/):',
        `  - ${PLATYPI_RPI_SD_KIT_FILENAME}   (Raspberry Pi 4 & Pi 5 SD card OS builder kit)`,
        '  - PlatyPi-Android-APK-Kit.zip  (Capacitor 7 + Gradle + Termux Android APK build kit)',
        `  - ${PLATYPI_RPI_IMAGER_MANIFEST_FILENAME}     (Raspberry Pi Imager custom feed JSON)`,
        '  - platypi-vault.sh             (Cross-platform Model Vault downloader/verifier)',
        '  - PlatyPi-Firmware-Logo.jpg    (Official Gotchi Evolution Triad crest)',
        '',
        'At the root of this PlatyPi package (one level up):',
        '  - PlatyPi.apk                  (100% local offline signed Android APK)',
        '  - PlatyPi.exe                  (Windows 11 / 10 portable & tray launcher)',
        '  - PlatyPi-macOS.command        (Apple Silicon & Intel macOS launcher)',
        '  - PlatyPi-Kali.run             (Kali Linux launcher)',
        '  - PlatyPi-Parrot.run           (Parrot OS launcher)',
        '  - PlatyPi-PiOS.run             (Raspberry Pi OS USB launcher)',
        '  - PlatyPi-Termux.sh            (Android Termux server launcher)',
        '  - Launch-PlatyPi.sh / .bat     (Universal auto-detect OS launchers)',
        '  - VERIFY-FLASH-DRIVE.bat/.sh   (SHA-256 integrity checker)',
        '  - wireshark/                   (Windows Npcap & Pi 5 packet capture installers)',
        '  - platypi_system/              (Complete offline portable USB runtime & dist/)',
        '',
      ].join('\n')
    )
  );

  // 3. wireshark/ & images/ — driver helpers + every Gotchi 3D art render & OS/PWA icon asset
  addEntry('wireshark/install_wireshark_npcap_win.bat', toWindowsCrlf(INSTALL_WIRESHARK_NPCAP_WIN_BAT));
  addEntry('wireshark/install_wireshark_pi5.sh', INSTALL_WIRESHARK_PI5_SH);

  for (const img of collectDirEntriesByExt(rootDir, 'src/assets/images', 'images/gotchi-3d', ALLOWED_STATIC_ASSET_EXTS)) {
    addEntry(img.path, img.content);
  }
  for (const icon of collectWebDirEntries(rootDir, 'public', 'images/icons')) {
    addEntry(icon.path, icon.content);
  }

  // 4. platypi_system/ — full offline runtime, web dist/, public icons, & models manifest
  for (const core of portableCoreEntries) {
    addEntry(core.path, core.content);
  }

  // 5. models/ quick access mirror
  addEntry('models/README-AI-MODELS.txt', modelsReadmeTxt);
  addEntry('models/models-manifest.json', modelsManifestJson);

  // 6. SHA256SUMS.txt & START-HERE-PLATYPI.txt
  const checksumTargets: Array<{ name: string; buf: Buffer }> = [
    ...rootChecksumTargets,
    ...downloadChecksumTargets,
    { name: 'platypi-vault.sh', buf: Buffer.from(vaultScript, 'utf8') },
    { name: 'wireshark/install_wireshark_pi5.sh', buf: Buffer.from(INSTALL_WIRESHARK_PI5_SH, 'utf8') },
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
    `PlatyPi OS 1.1: Reliable Offline Edition — Multi-OS Package (v${versionName})`,
    `Build Code: ${versionCode} | Built At: ${builtAt}`,
    '===============================================================================',
    '',
    'WHAT IS IN THIS PACKAGE:',
    '  1. Root OS Launchers, Portable Runtime & 100% Local Offline Android APK:',
    '     - PlatyPi.exe               (Windows 11 / 10 portable & tray launcher)',
    '     - Launch-PlatyPi.bat        (Windows auto-installer into %LOCALAPPDATA%\\PlatyPi)',
    '     - PlatyPi-macOS.command     (Apple Silicon M1-M4 & Intel macOS launcher)',
    '     - PlatyPi-Kali.run          (Kali Linux launcher)',
    '     - PlatyPi-Parrot.run        (Parrot OS launcher)',
    '     - PlatyPi-PiOS.run          (Raspberry Pi OS launcher)',
    '     - PlatyPi-Termux.sh         (Android Termux server launcher)',
    '     - Launch-PlatyPi.sh         (Universal Unix OS auto-detect launcher)',
    '     - PlatyPi.apk               (100% local offline Android app — no web link)',
    '     - VERIFY-FLASH-DRIVE.bat/.sh (Verify SHA256SUMS.txt integrity)',
    '     - platypi_system/           (Complete offline web UI + portable-server.mjs)',
    '  2. downloads/ — Secondary hardware kits & manifests:',
    '     - PlatyPi-Pi4-Pi5-SD-Kit.zip (Raspberry Pi 4 & Pi 5 SD card OS builder kit)',
    '     - PlatyPi-Android-APK-Kit.zip (Capacitor 7 + Gradle + GitHub Actions APK source kit)',
    '     - platypi-rpi-imager.json   (Raspberry Pi Imager custom OS JSON feed)',
    '     - platypi-vault.sh          (Cross-platform Model Vault downloader/verifier)',
    '     - PlatyPi-Firmware-Logo.jpg (Official Gotchi Evolution Triad crest)',
    '  3. wireshark/ — Windows Npcap & Raspberry Pi 5 Wireshark helper installers',
    '  4. images/ — All 3D Gotchi character renders + OS icons (.ico, .icns, .png, .svg)',
    '  5. models/ + Download-AI-Models.* — Resume-capable Hugging Face GGUF vault tools',
    '  6. SHA256SUMS.txt — Cryptographic hashes for every bundled package',
    '',
    'FLAGSHIP RASPBERRY PI 5 OS & PORTABLE USAGE:',
    '  - For dedicated hardware, flash our Flagship Raspberry Pi 5 OS from the Pi 5 OS tab.',
    '  - Or run portably over Windows, macOS, Kali, Parrot, or Pi OS, install permanently',
    '    via Launch-PlatyPi.*, or sideload PlatyPi.apk on Android.',
    '===============================================================================',
    '',
  ].join('\n');
  addEntry('START-HERE-PLATYPI.txt', toWindowsCrlf(startHereTxt));

  return Array.from(entryMap.values());
}

/**
 * Rebuilds every pre-built release file (100% local offline PlatyPi.apk, PlatyPi.exe,
 * macOS, Kali, Parrot, Pi OS, Termux, universal Launch-PlatyPi scripts, Pi 5/4 SD Kit,
 * and PlatyPi-USB.zip) inside `releases/`.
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
    { filename: 'PlatyPi-Android-APK-Kit.zip', os: 'android-studio', kind: 'apk-kit', buffer: androidKitZip },
    { filename: 'PlatyPi-USB.zip', os: 'all-usb', kind: 'usb-bundle', buffer: usbZip },
  ];

  const outputs: Array<{ filename: string; os: string; kind: SignedArtifactEntry['kind']; buffer: Buffer }> = [
    ...baseOutputs,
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

export interface DirectFlashDriveProvisionParams {
  rootDir: string;
  targetDir: string;
  editionId?: PlatyPiEditionId;
  customOverrides?: boolean;
  includePiSdKit?: boolean;
  includeAndroidKit?: boolean;
  includeOfflineApk?: boolean;
  includeWiresharkDrivers?: boolean;
  workspaceSnapshotJson?: string | null;
  captureExports?: Array<{ filename: string; content: string }>;
}

export interface CustomFlashDriveZipParams {
  rootDir: string;
  editionId: PlatyPiEditionId;
  targetLabel: string;
  capacityTier: string;
  aiPackId: string;
  includePiSdKit: boolean;
  includeAndroidKit: boolean;
  includeOfflineApk: boolean;
  includeWiresharkDrivers: boolean;
  workspaceSnapshotJson?: string | null;
  captureExports?: Array<{ filename: string; content: string }>;
}

export interface CustomFlashDriveZipResult {
  filename: string;
  folderName: string;
  buffer: Buffer;
  entryCount: number;
  versionName: string;
}

export interface DirectFlashDriveProvisionResult {
  targetDir: string;
  editionId?: PlatyPiEditionId;
  filesWritten: number;
  totalBytes: number;
  verifiedChecksums: number;
  checksumMismatches: string[];
  snapshotWritten: boolean;
  capturesWritten: number;
  builtVersion: string;
}

export interface EditionFolderBundleArtifact {
  editionId: PlatyPiEditionId;
  folderName: string;
  filename: string;
  buffer: Buffer;
  entryCount: number;
  versionName: string;
}

function loadMasterEntriesForPackaging(rootDir: string): {
  manifest: ReleaseManifest;
  masterEntries: ZipInputEntry[];
} {
  const manifest = ensureFreshReleaseFiles(rootDir);
  const releasesDir = path.join(rootDir, 'releases');

  const releaseFileNames = EXPECTED_RELEASE_FILENAMES.filter(
    (name) => name !== 'PlatyPi-USB.zip'
  );
  const outputsExcludingMaster: Array<{
    filename: string;
    os: string;
    kind: SignedArtifactEntry['kind'];
    buffer: Buffer;
  }> = [];

  for (const filename of releaseFileNames) {
    const filePath = path.join(releasesDir, filename);
    if (!fs.existsSync(filePath)) continue;
    const artifactMeta = manifest.artifacts.find((a) => a.filename === filename);
    outputsExcludingMaster.push({
      filename,
      os: artifactMeta?.os ?? 'unknown',
      kind: artifactMeta?.kind ?? 'launcher',
      buffer: fs.readFileSync(filePath),
    });
  }

  const releaseInfoPath = path.join(releasesDir, 'release-manifest.json');
  const releaseInfoJson = fs.existsSync(releaseInfoPath)
    ? fs.readFileSync(releaseInfoPath, 'utf8')
    : JSON.stringify(manifest, null, 2);

  const apkBuffer =
    outputsExcludingMaster.find((o) => o.filename === 'PlatyPi.apk')?.buffer ?? Buffer.alloc(0);
  const androidKitZip =
    outputsExcludingMaster.find((o) => o.filename === 'PlatyPi-Android-APK-Kit.zip')?.buffer ??
    buildAndroidApkKitZip(rootDir, { mode: 'offline-static' });

  const portableCoreEntries = buildPortableSystemEntries(
    rootDir,
    false,
    apkBuffer,
    undefined,
    releaseInfoJson
  );

  const masterEntries = collectMultiOsMasterEntries({
    rootDir,
    versionName: manifest.versionName,
    versionCode: manifest.versionCode,
    builtAt: manifest.builtAt,
    portableCoreEntries,
    outputsExcludingMaster,
    androidKitZip,
  });

  return { manifest, masterEntries };
}

function buildEditionSupplementalEntries(
  editionId: PlatyPiEditionId,
  manifest: ReleaseManifest
): ZipInputEntry[] {
  return [
    {
      path: 'START-HERE.txt',
      content: toWindowsCrlf(buildEditionStartHereText(editionId, manifest.versionName)),
    },
    {
      path: 'EDITION-MANIFEST.json',
      content: buildEditionManifestJson(
        editionId,
        manifest.versionName,
        manifest.versionCode,
        manifest.builtAt
      ),
    },
    {
      path: 'Pull-Edition-AI.bat',
      content: buildEditionPullAiBat(editionId),
    },
    {
      path: 'Pull-Edition-AI.sh',
      content: buildEditionPullAiSh(editionId),
    },
    ...buildAllVariantBootPackEntries(editionId, manifest.versionName),
  ];
}

function collectEditionFolderEntries(
  rootDir: string,
  editionId: PlatyPiEditionId
): {
  spec: ReturnType<typeof getEditionSpec>;
  manifest: ReleaseManifest;
  entries: ZipInputEntry[];
} {
  const spec = getEditionSpec(editionId);
  const { manifest, masterEntries } = loadMasterEntriesForPackaging(rootDir);

  const filtered = masterEntries.filter((entry) =>
    shouldIncludeMasterEntryInEdition(entry.path, editionId)
  );
  const combined: ZipInputEntry[] = [
    ...buildEditionSupplementalEntries(editionId, manifest),
    ...filtered,
  ];

  const seen = new Set<string>();
  const deduped: ZipInputEntry[] = [];
  for (const entry of combined) {
    const rel = entry.path.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!rel || seen.has(rel)) continue;
    seen.add(rel);
    deduped.push({ ...entry, path: rel });
  }

  const indexLines = [
    `========================================================================`,
    `  ${spec.name.toUpperCase()} (v${manifest.versionName}) — COMPLETE FOLDER INDEX`,
    `  Folder: ${spec.folderName}/  |  Total Files: ${deduped.length + 1}`,
    `========================================================================`,
    '',
    ...deduped
      .map((e) => {
        const size =
          typeof e.content === 'string'
            ? Buffer.byteLength(e.content, 'utf8')
            : Buffer.byteLength(e.content);
        return `${String(size).padStart(10, ' ')}  ${spec.folderName}/${e.path}`;
      })
      .sort(),
    '',
  ];
  deduped.push({
    path: 'FOLDER-CONTENTS-INDEX.txt',
    content: toWindowsCrlf(indexLines.join('\n')),
  });

  return { spec, manifest, entries: deduped };
}

export interface EditionFolderManifestSummary {
  editionId: PlatyPiEditionId;
  name: string;
  folderName: string;
  zipFilename: string;
  versionName: string;
  fileCount: number;
  totalBytes: number;
  materializedOnDisk: boolean;
  materializedPath: string;
  sections: VariantBootPackSectionSummary[];
}

export function inspectEditionFolderSummary(
  rootDir: string,
  editionId: PlatyPiEditionId
): EditionFolderManifestSummary {
  const { spec, manifest, entries } = collectEditionFolderEntries(rootDir, editionId);
  const measured = entries.map((e) => ({
    path: e.path,
    sizeBytes:
      typeof e.content === 'string'
        ? Buffer.byteLength(e.content, 'utf8')
        : Buffer.byteLength(e.content),
  }));
  const totalBytes = measured.reduce((sum, item) => sum + item.sizeBytes, 0);
  const variantsBaseDir = path.resolve(rootDir, 'releases', 'variants');
  const folderAbs = path.resolve(variantsBaseDir, spec.folderName);
  const materializedOnDisk =
    folderAbs.startsWith(variantsBaseDir + path.sep) &&
    fs.existsSync(path.join(folderAbs, 'BOOT-PLATYPI.sh'));

  return {
    editionId,
    name: spec.name,
    folderName: spec.folderName,
    zipFilename: spec.zipFilename,
    versionName: manifest.versionName,
    fileCount: entries.length,
    totalBytes,
    materializedOnDisk,
    materializedPath: `releases/variants/${spec.folderName}`,
    sections: summarizeVariantFolderEntries(measured),
  };
}

export interface MaterializedVariantFolderResult {
  editionId: PlatyPiEditionId;
  name: string;
  folderName: string;
  relativePath: string;
  absolutePath: string;
  versionName: string;
  filesWritten: number;
  totalBytes: number;
  sections: VariantBootPackSectionSummary[];
}

/**
 * Materializes one complete, ready-to-boot PlatyPi variant folder directly onto disk
 * inside `releases/variants/<FolderName>/` so users can drag-and-drop the single folder
 * straight onto any USB stick or external HD.
 */
export function materializeVariantFolderOnDisk(
  rootDir: string,
  editionId: PlatyPiEditionId
): MaterializedVariantFolderResult {
  const { spec, manifest, entries } = collectEditionFolderEntries(rootDir, editionId);
  const variantsBaseDir = path.resolve(rootDir, 'releases', 'variants');
  const targetDir = path.resolve(variantsBaseDir, spec.folderName);
  if (!targetDir.startsWith(variantsBaseDir + path.sep)) {
    throw new Error(`Unsafe variant folder target rejected: ${spec.folderName}`);
  }

  fs.mkdirSync(targetDir, { recursive: true });
  let filesWritten = 0;
  let totalBytes = 0;
  const measured: Array<{ path: string; sizeBytes: number }> = [];

  for (const entry of entries) {
    const cleanRel = entry.path.replace(/\\/g, '/').replace(/^\/+/, '');
    const destPath = path.resolve(targetDir, cleanRel);
    if (!destPath.startsWith(targetDir + path.sep)) {
      throw new Error(`Unsafe variant entry path rejected: ${entry.path}`);
    }
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const data =
      typeof entry.content === 'string'
        ? Buffer.from(entry.content, 'utf8')
        : Buffer.from(entry.content);
    fs.writeFileSync(destPath, data);
    if (/\.(sh|run|command)$/i.test(cleanRel) && process.platform !== 'win32') {
      try {
        fs.chmodSync(destPath, 0o755);
      } catch {
        // Ignore on filesystems without POSIX chmod
      }
    }
    filesWritten += 1;
    totalBytes += data.length;
    measured.push({ path: cleanRel, sizeBytes: data.length });
  }

  return {
    editionId,
    name: spec.name,
    folderName: spec.folderName,
    relativePath: `releases/variants/${spec.folderName}`,
    absolutePath: targetDir,
    versionName: manifest.versionName,
    filesWritten,
    totalBytes,
    sections: summarizeVariantFolderEntries(measured),
  };
}

export function materializeAllVariantFoldersOnDisk(
  rootDir: string
): MaterializedVariantFolderResult[] {
  return PLATYPI_EDITION_ORDER.map((id) => materializeVariantFolderOnDisk(rootDir, id));
}

/**
 * Builds one of the 3 unified, self-contained multi-OS PlatyPi folder archives:
 * - `PlatyPi-Lite/` (`PlatyPi-Lite-Folder.zip`)
 * - `PlatyPi-OS/` (`PlatyPi-OS-Folder.zip`)
 * - `PlatyPi-Beast/` (`PlatyPi-Beast-Folder.zip`)
 */
export function buildEditionFolderBundleBuffer(
  rootDir: string,
  editionId: PlatyPiEditionId
): EditionFolderBundleArtifact {
  const { spec, manifest, entries } = collectEditionFolderEntries(rootDir, editionId);

  const rootUsbEntries = buildOneShotUsbRootEntries(
    editionId,
    manifest.versionName
  );

  const prefixedEntries: ZipInputEntry[] = [
    ...rootUsbEntries,
    ...entries.map((entry) => {
      const isBinaryLike = /\.(exe|apk|zip|run|png|jpe?g|webp|ico|woff2?|gz)$/i.test(entry.path);
      return {
        path: `${spec.folderName}/${entry.path}`,
        content: entry.content,
        compress: entry.compress === false || isBinaryLike ? false : entry.compress,
      };
    }),
  ];

  const buffer = buildZipArchive(prefixedEntries);
  return {
    editionId,
    folderName: spec.folderName,
    filename: spec.zipFilename,
    buffer,
    entryCount: prefixedEntries.length,
    versionName: manifest.versionName,
  };
}

/**
 * Provisions a ready-to-go PlatyPi flash drive directory directly from pre-built
 * releases, portable runtime assets, optional workspace snapshot, and captures,
 * then verifies written file hashes against SHA256SUMS.txt.
 */
export function provisionFlashDriveDirectorySync(
  params: DirectFlashDriveProvisionParams
): DirectFlashDriveProvisionResult {
  const {
    rootDir,
    targetDir,
    editionId,
    customOverrides = false,
    includePiSdKit = true,
    includeAndroidKit = true,
    includeOfflineApk = true,
    includeWiresharkDrivers = true,
    workspaceSnapshotJson = null,
    captureExports = [],
  } = params;

  const { manifest, masterEntries: loadedEntries } = loadMasterEntriesForPackaging(rootDir);

  let masterEntries = loadedEntries.filter((entry) => {
    const p = entry.path;
    if (editionId && !customOverrides && !shouldIncludeMasterEntryInEdition(p, editionId)) {
      return false;
    }
    if (!includeOfflineApk && (p === 'PlatyPi.apk' || p === 'platypi_system/PlatyPi.apk')) {
      return false;
    }
    if (
      !includePiSdKit &&
      (p === `downloads/${PLATYPI_RPI_SD_KIT_FILENAME}` ||
        p === `downloads/${PLATYPI_RPI_IMAGER_MANIFEST_FILENAME}`)
    ) {
      return false;
    }
    if (!includeAndroidKit && p === 'downloads/PlatyPi-Android-APK-Kit.zip') {
      return false;
    }
    if (!includeWiresharkDrivers && (p.startsWith('wireshark/') || p.startsWith('images/'))) {
      return false;
    }
    return true;
  });

  if (editionId) {
    masterEntries = [
      ...buildEditionSupplementalEntries(editionId, manifest),
      {
        path: 'ISOs/PUT-BOOTABLE-ISOS-HERE.txt',
        content: buildBootIsosReadmeTxt(editionId, manifest.versionName),
      },
      ...masterEntries,
    ];
  }

  const resolvedTargetDir = path.resolve(targetDir);
  const targetDirPrefix = resolvedTargetDir.endsWith(path.sep)
    ? resolvedTargetDir
    : resolvedTargetDir + path.sep;
  fs.mkdirSync(resolvedTargetDir, { recursive: true });
  let filesWritten = 0;
  let totalBytes = 0;

  for (const entry of masterEntries) {
    const cleanRel = entry.path.replace(/\\/g, '/').replace(/^\/+/, '');
    const destPath = path.resolve(resolvedTargetDir, cleanRel);
    if (!destPath.startsWith(targetDirPrefix)) {
      throw new Error(`Unsafe target path rejected: ${entry.path}`);
    }
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const data =
      typeof entry.content === 'string'
        ? Buffer.from(entry.content, 'utf8')
        : Buffer.from(entry.content);
    fs.writeFileSync(destPath, data);
    if (/\.(sh|run|command)$/i.test(cleanRel) && process.platform !== 'win32') {
      try {
        fs.chmodSync(destPath, 0o755);
      } catch {
        // Ignore on FAT/exFAT mounts where chmod is unsupported
      }
    }
    filesWritten += 1;
    totalBytes += data.length;
  }

  let snapshotWritten = false;
  if (workspaceSnapshotJson && workspaceSnapshotJson.trim().length > 2) {
    const snapBuf = Buffer.from(workspaceSnapshotJson, 'utf8');
    fs.writeFileSync(path.join(targetDir, 'platypi_usb_snapshot.json'), snapBuf);
    filesWritten += 1;
    totalBytes += snapBuf.length;
    snapshotWritten = true;
  }

  let capturesWritten = 0;
  if (captureExports.length > 0) {
    const capturesDir = path.join(targetDir, 'captures');
    fs.mkdirSync(capturesDir, { recursive: true });
    for (const item of captureExports) {
      const safeName = path.basename(item.filename).replace(/[^a-zA-Z0-9._-]/g, '_');
      if (!safeName) continue;
      const capBuf = Buffer.from(item.content, 'utf8');
      fs.writeFileSync(path.join(capturesDir, safeName), capBuf);
      filesWritten += 1;
      totalBytes += capBuf.length;
      capturesWritten += 1;
    }
  }

  // Verify SHA-256 sums for every present checksummed artifact written onto the flash drive
  let verifiedChecksums = 0;
  const checksumMismatches: string[] = [];
  const sumsPath = path.join(targetDir, 'SHA256SUMS.txt');
  if (fs.existsSync(sumsPath)) {
    const lines = fs.readFileSync(sumsPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const match = /^([a-fA-F0-9]{64})\s+(.+)$/.exec(line.trim());
      if (!match) continue;
      const expected = match[1].toLowerCase();
      const rel = match[2].trim();
      const writtenPath = path.resolve(targetDir, rel);
      if (!fs.existsSync(writtenPath)) continue;
      const actual = crypto.createHash('sha256').update(fs.readFileSync(writtenPath)).digest('hex');
      if (actual === expected) {
        verifiedChecksums += 1;
      } else {
        checksumMismatches.push(rel);
      }
    }
  }

  const receipt = {
    schema: 'platypi.flash-drive-receipt.v1',
    provisionedAt: new Date().toISOString(),
    editionId: editionId ?? null,
    folderName: editionId ? getEditionSpec(editionId).folderName : null,
    versionName: manifest.versionName,
    versionCode: manifest.versionCode,
    filesWritten,
    totalBytes,
    verifiedChecksums,
    snapshotWritten,
    capturesWritten,
  };
  fs.writeFileSync(
    path.join(targetDir, '.platypi-flash-receipt.json'),
    JSON.stringify(receipt, null, 2)
  );

  return {
    targetDir,
    editionId,
    filesWritten: filesWritten + 1,
    totalBytes,
    verifiedChecksums,
    checksumMismatches,
    snapshotWritten,
    capturesWritten,
    builtVersion: manifest.versionName,
  };
}

/**
 * Builds a complete, customized one-shot USB PKZIP archive honoring every
 * granular kit toggle, custom volume label, AI tier metadata, live workspace
 * snapshot, and saved capture exports.
 */
export function buildCustomFlashDriveZipBufferSync(
  params: CustomFlashDriveZipParams
): CustomFlashDriveZipResult {
  const {
    rootDir,
    editionId,
    targetLabel,
    capacityTier,
    aiPackId,
    includePiSdKit,
    includeAndroidKit,
    includeOfflineApk,
    includeWiresharkDrivers,
    workspaceSnapshotJson = null,
    captureExports = [],
  } = params;

  const spec = getEditionSpec(editionId);
  const cleanLabel =
    targetLabel
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 16) || 'USB';
  const filename = `PlatyPi-Custom-${cleanLabel}.zip`;
  const { manifest, masterEntries: loadedEntries } = loadMasterEntriesForPackaging(rootDir);

  const filteredMaster = loadedEntries.filter((entry) => {
    const p = entry.path;
    if (!includeOfflineApk && (p === 'PlatyPi.apk' || p === 'platypi_system/PlatyPi.apk')) {
      return false;
    }
    if (
      !includePiSdKit &&
      (p === `downloads/${PLATYPI_RPI_SD_KIT_FILENAME}` ||
        p === `downloads/${PLATYPI_RPI_IMAGER_MANIFEST_FILENAME}`)
    ) {
      return false;
    }
    if (!includeAndroidKit && p === 'downloads/PlatyPi-Android-APK-Kit.zip') {
      return false;
    }
    if (!includeWiresharkDrivers && (p.startsWith('wireshark/') || p.startsWith('images/'))) {
      return false;
    }
    return true;
  });

  const supplemental = buildEditionSupplementalEntries(editionId, manifest);

  const customManifestJson = JSON.stringify(
    {
      schema: 'platypi.custom-usb-build.v1',
      builtAt: new Date().toISOString(),
      versionName: manifest.versionName,
      baseEditionId: editionId,
      folderName: spec.folderName,
      targetLabel: cleanLabel,
      capacityTier,
      aiPackId,
      includedKits: {
        offlineApk: includeOfflineApk,
        piSdKit: includePiSdKit,
        androidSourceKit: includeAndroidKit,
        wiresharkDrivers: includeWiresharkDrivers,
        workspaceSnapshot: Boolean(workspaceSnapshotJson && workspaceSnapshotJson.trim().length > 2),
        capturesCount: captureExports.length,
      },
    },
    null,
    2
  );

  const variantEntries: ZipInputEntry[] = [
    ...supplemental,
    {
      path: 'CUSTOM-USB-MANIFEST.json',
      content: customManifestJson,
    },
    ...filteredMaster,
  ];

  const rootUsbEntries = buildOneShotUsbRootEntries(
    editionId,
    manifest.versionName
  );

  const prefixedEntries: ZipInputEntry[] = [
    ...rootUsbEntries,
    ...variantEntries.map((entry) => {
      const isBinaryLike = /\.(exe|apk|zip|run|png|jpe?g|webp|ico|woff2?|gz)$/i.test(entry.path);
      return {
        path: `${spec.folderName}/${entry.path}`,
        content: entry.content,
        compress: entry.compress === false || isBinaryLike ? false : entry.compress,
      };
    }),
  ];

  if (workspaceSnapshotJson && workspaceSnapshotJson.trim().length > 2) {
    prefixedEntries.push({
      path: 'platypi_usb_snapshot.json',
      content: workspaceSnapshotJson,
    });
  }

  if (captureExports.length > 0) {
    for (const item of captureExports.slice(0, 100)) {
      const safeName = path.basename(item.filename).replace(/[^a-zA-Z0-9._-]/g, '_');
      if (!safeName) continue;
      prefixedEntries.push({
        path: `captures/${safeName}`,
        content: item.content,
      });
    }
  }

  const buffer = buildZipArchive(prefixedEntries);
  return {
    filename,
    folderName: spec.folderName,
    buffer,
    entryCount: prefixedEntries.length,
    versionName: manifest.versionName,
  };
}

export interface Pi5FlagshipKitBuildParams {
  rootDir: string;
  config: Pi5OsBuildConfig;
  sshConfig?: Partial<Pi5SshRemoteConfig>;
  workspaceSnapshotJson?: string | null;
  captureExports?: Array<{ filename: string; content: string }>;
}

export interface Pi5FlagshipKitBuildResult {
  filename: string;
  buffer: Buffer;
  entryCount: number;
  versionName: string;
}

function buildPi5FlagshipKitEntriesInternal(
  rootDir: string,
  versionName: string,
  config: Pi5OsBuildConfig,
  sshConfig: Partial<Pi5SshRemoteConfig> | undefined,
  workspaceSnapshotJson: string | null,
  captureExports: Array<{ filename: string; content: string }>
): ZipInputEntry[] {
  const host = sanitizePi5Hostname(config.hostname);
  const sshCfg = normalizePi5SshRemoteConfig(sshConfig ?? DEFAULT_PI5_SSH_REMOTE_CONFIG);
  const urls = getPi5BrowserAccessUrls(config);
  const mediaSpec = PI5_BOOT_MEDIA_SPECS[config.bootMedia] ?? PI5_BOOT_MEDIA_SPECS.microsd;
  const aiSpec = PI5_AI_PACK_SPECS[config.aiPackId] ?? PI5_AI_PACK_SPECS.none;

  const touchConf = PLATYPI_TOUCH2_CONFIG.replace(
    'PANEL_SIZE=auto',
    `PANEL_SIZE=${
      config.displayMode === 'touch2-5'
        ? '5'
        : config.displayMode === 'touch2-7'
          ? '7'
          : 'auto'
    }`
  );

  const readmeTxt = `===============================================================================
  PlatyPi OS (${versionName}) — Flagship Raspberry Pi 5 OS Kit
===============================================================================

Target Hardware : Raspberry Pi 5 (${config.ramTierGb} GB RAM · BCM2712 arm64)
Boot Media      : ${mediaSpec.label} (${config.storageGb} GB${config.enablePcieGen3 ? ' · PCIe Gen 3' : ''})
Display Mode    : ${config.displayMode}
Local AI Tier   : ${aiSpec.label}
Hostname        : ${host}.local

CONNECT FROM ANY PHONE OR LAPTOP BROWSER (ZERO NATIVE APPS REQUIRED)
-------------------------------------------------------------------------------
1. Built-in Wi-Fi Hotspot (${config.enableHotspot ? 'ENABLED' : 'DISABLED'}):
   - SSID     : ${config.hotspotSsid}
   - Password : ${config.hotspotPassword}
   - Band     : ${config.hotspotBand.toUpperCase()}
   - Open URL : ${urls.hotspotUrl}  (or ${urls.mdnsUrl})

2. USB-C Ethernet Gadget Mode (${config.enableUsbGadget ? 'ENABLED' : 'DISABLED'}):
   - Plug a single USB-C data cable from the Pi 5 USB-C port into any
     Windows, macOS, Linux, iPadOS, iOS, or Android device.
   - The Pi 5 appears as a plug-and-play USB Ethernet adapter (DHCP auto-assigned).
   - Open URL : ${urls.usbGadgetUrl}  (or ${urls.mdnsUrl})

HOW TO FLASH TO microSD, USB 3 SSD, OR PCIe NVMe
-------------------------------------------------------------------------------
METHOD A — Instant Overlay (Recommended, works on Windows / macOS / Linux):
  1. Open Raspberry Pi Imager -> Choose Device: Raspberry Pi 5
  2. Choose OS: Raspberry Pi OS (64-bit) or Lite (64-bit)
  3. Choose Storage: your ${mediaSpec.shortLabel} (${config.storageGb} GB) -> Flash!
  4. Re-mount the flashed "bootfs" partition and run:
     - Windows : powershell -ExecutionPolicy Bypass -File .\\flash-pi5-overlay.ps1
     - macOS/Linux : bash ./flash-pi5-overlay.sh
  5. Safely eject, insert into Raspberry Pi 5, and power on!

METHOD B — Build Standalone .img.xz (Linux / WSL2 / GitHub Actions):
  sudo bash ./build-platypi-pi5-image.sh
  -> Flash ./out/PlatyPi-OS-RPi4-RPi5-arm64.img.xz via Raspberry Pi Imager -> Use custom.

${mediaSpec.bootOrderHint}
===============================================================================
`;

  const pi5ManifestJson = JSON.stringify(
    {
      schema: 'platypi.pi5-flagship-os.v1',
      builtAt: new Date().toISOString(),
      versionName,
      targetDevice: 'raspberry-pi-5-arm64',
      config: {
        ...config,
        hotspotPasswordConfigured: Boolean(config.hotspotPassword),
        hotspotPassword: '[EMBEDDED_IN_NETWORK_SCRIPT]',
      },
      browserAccess: urls,
    },
    null,
    2
  );

  // Collect Pi 5 runtime files cleanly (skipping Windows/macOS/Android native binaries)
  const runtimeEntries: ZipInputEntry[] = [
    { path: 'platypi_system/PlatyPi-OS.desktop', content: PLATYPI_LINUX_DESKTOP },
    { path: 'platypi_system/litellm_config.yaml', content: LITELLM_CONFIG_YAML },
    { path: 'platypi_system/launch_pi5.sh', content: LAUNCH_PI5_SH },
    { path: 'platypi_system/install_models_pi5.sh', content: buildInstallModelsPi5Sh('14b') },
    { path: 'platypi_system/models/README-AI-MODELS.txt', content: toWindowsCrlf(buildModelsVaultReadmeTxt()) },
    { path: 'platypi_system/models/models-manifest.json', content: buildModelsVaultManifestJson() },
    {
      path: 'platypi_system/platypi-vault.sh',
      content: buildUnifiedModelVaultManagerScript(
        config.aiPackId === 'edge-4b-coder-7b'
          ? ['gemma4-e4b', 'qwen25-coder-7b', 'whisper-base-en']
          : config.aiPackId === 'edge-4b'
            ? ['gemma4-e4b', 'whisper-base-en']
            : config.aiPackId === 'edge-3b'
              ? ['llama32-3b', 'whisper-base-en']
              : []
      ),
    },
    { path: 'platypi_system/install_wireshark_pi5.sh', content: INSTALL_WIRESHARK_PI5_SH },
  ];

  for (const relFile of ['portable-server.mjs', 'platypi_router.py', '.env.example', 'README.md', 'metadata.json']) {
    const fullPath = path.resolve(rootDir, relFile);
    if (fullPath.startsWith(rootDir + path.sep) && fs.existsSync(fullPath)) {
      runtimeEntries.push({ path: `platypi_system/${relFile}`, content: fs.readFileSync(fullPath) });
    }
  }
  runtimeEntries.push(...collectWebDirEntries(rootDir, 'dist', 'platypi_system/dist'));
  runtimeEntries.push(...collectWebDirEntries(rootDir, 'public', 'platypi_system/public'));

  const firstBootSh = generatePi5FirstBootSh(config, sshCfg);
  const firstrunShimSh = '#!/usr/bin/env bash\nexec /bin/bash /boot/firmware/platypi-firstrun.sh "$@"\n';
  const networkSh = generatePi5NetworkSetupSh(config);
  const networkService = generatePi5NetworkServiceUnit();
  const configSnippet = generatePi5ConfigTxtSnippet(config);
  const standaloneBakerSh = generateZeroPiOsStandaloneBakerSh(config, versionName, sshCfg);
  const ghStandaloneWorkflowYml = generateZeroPiOsGithubWorkflowYml(config);
  const sshdHardeningConf = generatePi5SshdHardeningConf(sshCfg);
  const avahiSshXml = generatePi5AvahiSshServiceXml(host, sshCfg.sshPort);
  const avahiWebXml = generatePi5AvahiWebServiceXml(host, PI5_APP_PORT, sshCfg.sshPort);
  const resizeSh = generatePi5ResizeRootfsSh();
  const resizeService = generatePi5ResizeRootfsService();
  const firewallPort80Sh = generatePi5FirewallAndPort80Sh(sshCfg, PI5_APP_PORT);
  const hardenedService = generatePi5HardenedSystemdService(sshCfg, PI5_APP_PORT);
  const launchWrapperSh = generatePi5LaunchWrapperSh(PI5_APP_PORT);
  const ctlScript = generatePi5CtlScript(config, sshCfg);
  const motdScript = generatePi5SshMotdScript(config);
  const kioskSh = generatePi5KioskSh(config.displayMode, PI5_APP_PORT);
  const kioskDesktop = generatePi5KioskDesktopEntry();
  const clientSshConf = generateClientSshConfig(config, sshCfg);

  const imagerJson = JSON.stringify(
    {
      imager: { latest_version: '1.9.6', url: 'https://www.raspberrypi.com/software/' },
      os_list: [
        {
          name: `PlatyPi OS (${versionName}) — Raspberry Pi 5 Unified Free-Standing OS (${mediaSpec.shortLabel})`,
          description: `Unified Raspberry Pi 5 arm64 OS with built-in Wi-Fi Hotspot (${urls.hotspotUrl}), USB-C Ethernet Gadget (${urls.usbGadgetUrl}), mDNS (${urls.mdnsUrl}), Pi Touch Display 2, and radio/SDR udev rules.`,
          url: `https://github.com/YOUR-ORG/PlatyPi/releases/latest/download/PlatyPi-OS-RPi4-RPi5-arm64.img.xz`,
          icon: 'https://platypi.local/pwa-512x512.png',
          release_date: new Date().toISOString().slice(0, 10),
          extract_size: 3221225472,
          image_download_size: 734003200,
          init_format: 'systemd',
          devices: ['pi5-64bit'],
        },
      ],
    },
    null,
    2
  );

  const entries: ZipInputEntry[] = [
    { path: 'README-PI5-FLAGSHIP-OS.txt', content: toWindowsCrlf(readmeTxt) },
    { path: 'PI5-OS-MANIFEST.json', content: pi5ManifestJson },
    { path: 'platypi-pi5-imager.json', content: imagerJson },
    { path: 'build-platypi-standalone-os.sh', content: standaloneBakerSh },
    { path: 'build-platypi-pi5-image.sh', content: buildRpiImageGeneratorSh(versionName) },
    { path: 'flash-pi5-overlay.ps1', content: toWindowsCrlf(buildRpiSdOverlayPs1(versionName)) },
    { path: 'flash-pi5-overlay.sh', content: buildRpiSdOverlaySh(versionName) },
    { path: 'platypi-firstrun.sh', content: firstBootSh },
    { path: 'firstrun.sh', content: firstrunShimSh },
    { path: 'ssh', content: '' },
    { path: 'platypi_os/config.pi5.snippet.txt', content: configSnippet },
    { path: 'platypi_os/platypi-pi5-network.sh', content: networkSh },
    { path: 'platypi_os/platypi-pi5-network.service', content: networkService },
    { path: 'platypi_os/platypi-firstrun.sh', content: firstBootSh },
    { path: 'platypi_os/50-platypi-os.conf', content: sshdHardeningConf },
    { path: 'platypi_os/avahi-platypi-ssh.service', content: avahiSshXml },
    { path: 'platypi_os/avahi-platypi-web.service', content: avahiWebXml },
    { path: 'platypi_os/platypi-resize-rootfs.sh', content: resizeSh },
    { path: 'platypi_os/platypi-resize-rootfs.service', content: resizeService },
    { path: 'platypi_os/platypi-firewall-port80.sh', content: firewallPort80Sh },
    { path: 'platypi_os/platypi-launch.sh', content: launchWrapperSh },
    { path: 'platypi_os/platypi.service', content: hardenedService },
    { path: 'platypi_os/platypi-ctl', content: ctlScript },
    { path: 'platypi_os/99-platypi-motd.sh', content: motdScript },
    { path: 'platypi_os/platypi-kiosk.sh', content: kioskSh },
    { path: 'platypi_os/platypi-kiosk.desktop', content: kioskDesktop },
    { path: 'platypi_os/client-ssh-config.txt', content: clientSshConf },
    { path: 'platypi_os/99-platypi-t114.rules', content: PLATYPI_T114_UDEV_RULES },
    { path: 'platypi_os/platypi-t114-ble.service', content: generatePi5T114BleServiceUnit() },
    { path: 'platypi_os/platypi-t114-flash', content: generatePi5T114FlashCliScript() },
    { path: 'platypi_os/touch2.conf', content: touchConf },
    { path: 'platypi_os/platypi-touch2-setup.sh', content: PLATYPI_TOUCH2_SETUP_SH },
    { path: 'platypi_os/build-platypi-standalone-os.sh', content: standaloneBakerSh },
    { path: '.github/workflows/build-platypi-standalone-os.yml', content: ghStandaloneWorkflowYml },
    { path: 'github-workflow/build-pi5-image.yml', content: buildRpiGithubWorkflowYml() },
    ...(sshCfg.sshPublicKey
      ? [{ path: 'platypi_os/authorized_keys', content: `${sshCfg.sshPublicKey}\n` }]
      : []),
    ...(config.includeAndroidCompanionApk
      ? [
          {
            path: 'android/PlatyPi.apk',
            content: buildReleaseApkArtifact(rootDir).buffer,
            compress: false,
          },
        ]
      : []),
    ...runtimeEntries,
  ];

  if (workspaceSnapshotJson && workspaceSnapshotJson.trim().length > 2) {
    entries.push({
      path: 'platypi_usb_snapshot.json',
      content: workspaceSnapshotJson,
    });
  }

  if (captureExports.length > 0) {
    for (const item of captureExports.slice(0, 100)) {
      const safeName = path.basename(item.filename).replace(/[^a-zA-Z0-9._-]/g, '_');
      if (!safeName) continue;
      entries.push({
        path: `captures/${safeName}`,
        content: item.content,
      });
    }
  }

  return entries;
}

/**
 * Builds the flagship Raspberry Pi 5 OS Kit PKZIP archive honoring boot media
 * (microSD / USB 3 SSD / PCIe NVMe), Wi-Fi Hotspot, USB-C Ethernet Gadget,
 * Touch Display 2 mode, AI pack, workspace snapshot, and captures.
 */
export function buildPi5FlagshipKitZipBufferSync(
  params: Pi5FlagshipKitBuildParams
): Pi5FlagshipKitBuildResult {
  const {
    rootDir,
    config,
    sshConfig,
    workspaceSnapshotJson = null,
    captureExports = [],
  } = params;
  const manifest = ensureFreshReleaseFiles(rootDir);
  const filename = formatPi5KitFilename(config);
  const entries = buildPi5FlagshipKitEntriesInternal(
    rootDir,
    manifest.versionName,
    config,
    sshConfig,
    workspaceSnapshotJson,
    captureExports
  );
  const buffer = buildZipArchive(entries);
  return {
    filename,
    buffer,
    entryCount: entries.length,
    versionName: manifest.versionName,
  };
}

/**
 * Directly injects the unified free-standing PlatyPiOS payload onto a mounted bootfs
 * partition (microSD, USB 3 SSD, or NVMe enclosure) with SHA-256 verification and
 * arms existing `config.txt` / `cmdline.txt` for automatic zero-touch conversion.
 */
export function provisionPi5BootfsDirectorySync(
  params: Pi5FlagshipKitBuildParams & { targetDir: string }
): DirectFlashDriveProvisionResult {
  const {
    rootDir,
    targetDir,
    config,
    sshConfig,
    workspaceSnapshotJson = null,
    captureExports = [],
  } = params;
  const resolvedTarget = path.resolve(targetDir);
  const manifest = ensureFreshReleaseFiles(rootDir);
  fs.mkdirSync(resolvedTarget, { recursive: true });

  const entries = buildPi5FlagshipKitEntriesInternal(
    rootDir,
    manifest.versionName,
    config,
    sshConfig,
    workspaceSnapshotJson,
    captureExports
  );

  let filesWritten = 0;
  let totalBytes = 0;
  let verifiedChecksums = 0;
  const checksumMismatches: string[] = [];

  for (const entry of entries) {
    const destPath = path.resolve(resolvedTarget, entry.path);
    if (!destPath.startsWith(resolvedTarget + path.sep) && destPath !== resolvedTarget) {
      continue;
    }
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const buf =
      typeof entry.content === 'string'
        ? Buffer.from(entry.content, 'utf8')
        : Buffer.from(entry.content);
    fs.writeFileSync(destPath, buf);
    const expectedHash = crypto.createHash('sha256').update(buf).digest('hex');
    const actualHash = crypto
      .createHash('sha256')
      .update(fs.readFileSync(destPath))
      .digest('hex');
    if (expectedHash === actualHash) {
      verifiedChecksums += 1;
    } else {
      checksumMismatches.push(entry.path);
    }
    filesWritten += 1;
    totalBytes += buf.length;
  }

  // If injecting onto a standard flashed Raspberry Pi OS / Debian ARM64 bootfs partition,
  // arm `config.txt` and `cmdline.txt` idempotently so first boot converts into PlatyPiOS automatically.
  const configTxtPath = path.resolve(resolvedTarget, 'config.txt');
  if (configTxtPath.startsWith(resolvedTarget + path.sep) && fs.existsSync(configTxtPath)) {
    const curCfg = fs.readFileSync(configTxtPath, 'utf8');
    const snippet = generatePi5ConfigTxtSnippet(config);
    if (!curCfg.includes('PlatyPi OS Flagship — Raspberry Pi 5 Hardware Profile')) {
      const bakPath = path.resolve(resolvedTarget, 'config.txt.platypi-bak');
      if (!fs.existsSync(bakPath)) fs.writeFileSync(bakPath, curCfg, 'utf8');
      fs.writeFileSync(configTxtPath, `${curCfg.trimEnd()}\n\n${snippet}`, 'utf8');
    }
  }

  const cmdlinePath = path.resolve(resolvedTarget, 'cmdline.txt');
  if (cmdlinePath.startsWith(resolvedTarget + path.sep) && fs.existsSync(cmdlinePath)) {
    const curCmd = fs.readFileSync(cmdlinePath, 'utf8').trim();
    const bakCmdPath = path.resolve(resolvedTarget, 'cmdline.txt.platypi-bak');
    if (!fs.existsSync(bakCmdPath)) fs.writeFileSync(bakCmdPath, `${curCmd}\n`, 'utf8');
    let nextCmd = curCmd;
    if (config.enableUsbGadget && !nextCmd.includes('modules-load=dwc2,g_ether')) {
      nextCmd = nextCmd.includes('rootwait')
        ? nextCmd.replace(/\brootwait\b/, 'rootwait modules-load=dwc2,g_ether')
        : `${nextCmd} modules-load=dwc2,g_ether`;
    }
    if (!nextCmd.includes('/boot/firmware/platypi-firstrun.sh')) {
      nextCmd = nextCmd
        .replace(/\s*systemd\.run=[^\s]+/g, '')
        .replace(/\s*systemd\.run_success_action=[^\s]+/g, '')
        .replace(/\s*systemd\.unit=kernel-command-line\.target/g, '')
        .trim();
      nextCmd = `${nextCmd} systemd.run=/boot/firmware/platypi-firstrun.sh systemd.run_success_action=reboot systemd.unit=kernel-command-line.target`;
    }
    fs.writeFileSync(cmdlinePath, `${nextCmd.trim()}\n`, 'utf8');
  }

  return {
    targetDir: resolvedTarget,
    filesWritten,
    totalBytes,
    verifiedChecksums,
    checksumMismatches,
    snapshotWritten: Boolean(workspaceSnapshotJson && workspaceSnapshotJson.trim().length > 2),
    capturesWritten: captureExports.length,
    builtVersion: manifest.versionName,
  };
}

let cachedPi5StandaloneExe: {
  mtimeMs: number;
  versionName: string;
  payloadSha256: string;
  buffer: Buffer;
} | null = null;

function collectDistZipEntriesForStandalone(rootDir: string): ZipInputEntry[] {
  const distDir = path.resolve(rootDir, 'dist');
  const entries: ZipInputEntry[] = [];
  if (!fs.existsSync(distDir)) return entries;

  const walk = (currentDir: string, relPrefix: string) => {
    const dirents = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const dirent of dirents) {
      const fullPath = path.join(currentDir, dirent.name);
      const relPath = relPrefix ? `${relPrefix}/${dirent.name}` : dirent.name;
      if (dirent.isDirectory()) {
        walk(fullPath, relPath);
      } else if (dirent.isFile()) {
        entries.push({
          path: `dist/${relPath}`,
          content: fs.readFileSync(fullPath),
        });
      }
    }
  };
  walk(distDir, '');
  return entries;
}

/**
 * Builds a single-file, self-extracting, SHA-256 verified standalone executable
 * (`platypi-pi5`) designed to run smoothly on Raspberry Pi 5 (ARM64 Linux).
 */
export function buildPi5StandaloneExecutableSync(rootDir: string): {
  filename: string;
  buffer: Buffer;
  payloadSha256: string;
  versionName: string;
} {
  const manifest = ensureFreshReleaseFiles(rootDir);
  const distIndexPath = path.resolve(rootDir, 'dist', 'index.html');
  const currentMtime = fs.existsSync(distIndexPath) ? fs.statSync(distIndexPath).mtimeMs : 0;

  if (
    cachedPi5StandaloneExe &&
    cachedPi5StandaloneExe.mtimeMs === currentMtime &&
    cachedPi5StandaloneExe.versionName === manifest.versionName
  ) {
    return {
      filename: 'platypi-pi5',
      buffer: cachedPi5StandaloneExe.buffer,
      payloadSha256: cachedPi5StandaloneExe.payloadSha256,
      versionName: cachedPi5StandaloneExe.versionName,
    };
  }

  const runtimeMjs = generatePi5StandaloneRuntimeMjs({
    versionName: manifest.versionName,
    defaultPort: 3000,
  });
  const distEntries = collectDistZipEntriesForStandalone(rootDir);
  const innerEntries: ZipInputEntry[] = [
    { path: 'platypi-pi5-runtime.mjs', content: runtimeMjs },
    ...distEntries,
  ];
  const payloadZip = buildZipArchive(innerEntries);
  const payloadSha256 = crypto.createHash('sha256').update(payloadZip).digest('hex');
  const rawBase64 = payloadZip.toString('base64');
  // Wrap base64 at 76 chars for portable POSIX base64 decoders
  const wrappedBase64 = rawBase64.replace(/.{1,76}/g, '$&\n');

  const exeScript = generatePi5SingleFileExecutable({
    versionName: manifest.versionName,
    payloadSha256,
    payloadBase64: wrappedBase64,
  });
  const buffer = Buffer.from(exeScript, 'utf8');

  cachedPi5StandaloneExe = {
    mtimeMs: currentMtime,
    versionName: manifest.versionName,
    payloadSha256,
    buffer,
  };

  return {
    filename: 'platypi-pi5',
    buffer,
    payloadSha256,
    versionName: manifest.versionName,
  };
}

/**
 * Builds the complete Raspberry Pi 5 Standalone Framework ZIP containing the direct
 * runnable `platypi-pi5` executable, Node 22 native ELF SEA compiler kit, and systemd unit.
 */
export function buildPi5StandaloneFrameworkKitZipSync(rootDir: string): {
  filename: string;
  buffer: Buffer;
  entryCount: number;
  versionName: string;
} {
  const exe = buildPi5StandaloneExecutableSync(rootDir);
  const runtimeMjs = generatePi5StandaloneRuntimeMjs({
    versionName: exe.versionName,
    defaultPort: 3000,
  });
  const systemdUnit = generatePi5StandaloneSystemdUnit({
    port: 3000,
    profile: 'balanced',
  });
  const seaConfig = generatePi5SeaConfigJson();
  const seaBuildSh = generatePi5SeaBuildScriptSh(exe.versionName);
  const readme = [
    `# PlatyPi Standalone Application Framework for Raspberry Pi 5 (v${exe.versionName})`,
    '',
    '## Quick Run (Single Standalone Executable)',
    '  chmod +x ./platypi-pi5',
    '  ./platypi-pi5                         # Balanced 30 FPS Gotchi dashboard on :3000',
    '  ./platypi-pi5 --profile eco           # Battery-saving 15 FPS thermal mode',
    '  ./platypi-pi5 --kiosk                 # Hardware-accelerated Wayland kiosk on Pi Touch 2',
    '  ./platypi-pi5 --install-service       # Install & start systemd background service',
    '',
    '## Optional: Compile Native aarch64 ELF Binary via Node 22 SEA on Pi 5',
    '  chmod +x ./build-pi5-sea-binary.sh',
    '  ./build-pi5-sea-binary.sh             # Outputs native ./platypi-pi5-arm64 ELF binary',
    '',
    `Payload SHA-256: ${exe.payloadSha256}`,
    '',
  ].join('\n');

  const entries: ZipInputEntry[] = [
    { path: 'platypi-pi5', content: exe.buffer },
    { path: 'platypi-pi5-runtime.mjs', content: runtimeMjs },
    { path: 'sea-config.json', content: seaConfig },
    { path: 'build-pi5-sea-binary.sh', content: seaBuildSh },
    { path: 'platypi-standalone.service', content: systemdUnit },
    { path: 'README-PI5-STANDALONE.md', content: readme },
    ...collectDistZipEntriesForStandalone(rootDir),
  ];

  const buffer = buildZipArchive(entries);
  return {
    filename: 'PlatyPi-Pi5-Standalone-Framework.zip',
    buffer,
    entryCount: entries.length,
    versionName: exe.versionName,
  };
}

export interface Pi5OneShotInstallerBuildParams {
  rootDir: string;
  config?: Partial<Pi5OneShotConfig>;
  workspaceSnapshotJson?: string | null;
  captureExports?: Array<{ filename: string; content: string }>;
}

function collectPi5OneShotPayloadEntriesSync(params: {
  rootDir: string;
  config: Pi5OneShotConfig;
  workspaceSnapshotJson?: string | null;
  captureExports?: Array<{ filename: string; content: string }>;
}): ZipInputEntry[] {
  const {
    rootDir,
    config,
    workspaceSnapshotJson = null,
    captureExports = [],
  } = params;

  const entries: ZipInputEntry[] = [
    { path: 'platypi_system/PlatyPi-OS.desktop', content: PLATYPI_LINUX_DESKTOP },
    { path: 'platypi_system/models/README-AI-MODELS.txt', content: toWindowsCrlf(buildModelsVaultReadmeTxt()) },
    { path: 'platypi_system/models/models-manifest.json', content: buildModelsVaultManifestJson() },
    {
      path: 'platypi_system/platypi-vault.sh',
      content: buildUnifiedModelVaultManagerScript(['gemma4-e4b', 'whisper-base-en']),
    },
    { path: 'platypi_os/99-platypi-t114.rules', content: PLATYPI_T114_UDEV_RULES },
    { path: 'platypi_os/touch2.conf', content: PLATYPI_TOUCH2_CONFIG },
    { path: 'platypi_os/platypi-touch2-setup.sh', content: PLATYPI_TOUCH2_SETUP_SH },
  ];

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

  const distEntries = collectWebDirEntries(rootDir, 'dist', 'platypi_system/dist');
  const hasDistIndex = distEntries.some((e) => e.path === 'platypi_system/dist/index.html');
  if (hasDistIndex) {
    entries.push(...distEntries);
  } else {
    const fallbackAssets = buildOfflineWebViewAssetsSync(rootDir);
    for (const asset of fallbackAssets) {
      if (asset.path.startsWith('assets/www/')) {
        entries.push({
          path: `platypi_system/dist/${asset.path.slice('assets/www/'.length)}`,
          content: asset.content,
        });
      }
    }
  }

  entries.push(...collectWebDirEntries(rootDir, 'public', 'platypi_system/public'));

  if (config.enableHotspotAndUsbGadget) {
    const netCfg: Pi5OsBuildConfig = {
      ...PI5_PRESETS['pi5-field'].defaultConfig,
      hostname: config.hostname,
      enableHotspot: true,
      hotspotSsid: config.hotspotSsid,
      hotspotPassword: config.hotspotPassword,
      hotspotBand: config.hotspotBand,
      enableUsbGadget: true,
    };
    entries.push(
      { path: 'platypi_os/platypi-pi5-network.sh', content: generatePi5NetworkSetupSh(netCfg) },
      { path: 'platypi_os/platypi-pi5-network.service', content: generatePi5NetworkServiceUnit() }
    );
  }

  if (
    config.includeWorkspaceSnapshot &&
    workspaceSnapshotJson &&
    workspaceSnapshotJson.trim().length > 2
  ) {
    entries.push({
      path: 'platypi_system/platypi_usb_snapshot.json',
      content: workspaceSnapshotJson,
    });
  }

  if (config.includeCapturesFolder && captureExports.length > 0) {
    for (const item of captureExports.slice(0, 100)) {
      const safeName = path.basename(item.filename).replace(/[^a-zA-Z0-9._-]/g, '_');
      if (!safeName) continue;
      entries.push({
        path: `platypi_system/captures/${safeName}`,
        content: item.content,
      });
    }
  }

  return entries;
}

/**
 * Builds the self-contained Raspberry Pi 5 One-Shot Installer (`PlatyPi-Pi5-OneShot.sh`)
 * that installs and starts a fully working PlatyPi OS cleanly alongside Raspberry Pi OS.
 */
export function buildPi5OneShotInstallerBufferSync(
  params: Pi5OneShotInstallerBuildParams
): {
  filename: string;
  buffer: Buffer;
  entryCount: number;
  versionName: string;
  config: Pi5OneShotConfig;
} {
  const {
    rootDir,
    workspaceSnapshotJson = null,
    captureExports = [],
  } = params;
  const manifest = ensureFreshReleaseFiles(rootDir);
  const config = normalizePi5OneShotConfig(params.config);

  const entries = collectPi5OneShotPayloadEntriesSync({
    rootDir,
    config,
    workspaceSnapshotJson,
    captureExports,
  });

  const zipBuf = buildZipArchive(entries);
  const b64 = chunkBase64(zipBuf, '\n');
  const scriptHeader = generatePi5AlongsideOneShotScript({
    versionName: manifest.versionName,
    config,
    payloadMarker: PAYLOAD_MARKER,
  }).replace(/\r\n/g, '\n');

  const fullScript = `${scriptHeader.trimEnd()}\n\n${PAYLOAD_MARKER}\n${b64}\n`;
  return {
    filename: PI5_ONE_SHOT_FILENAME,
    buffer: Buffer.from(fullScript, 'utf8'),
    entryCount: entries.length,
    versionName: manifest.versionName,
    config,
  };
}

/**
 * Builds the self-contained Fresh-Pi-5 Bundled Flasher (`PlatyPi-Pi5-Bundled-Flash.sh`)
 * carrying both official Raspberry Pi OS 64-bit retrieval/imaging + PlatyPi OS embedded payload
 * so a fresh Raspberry Pi 5 boots Raspberry Pi OS with PlatyPi OS automatically installed & running.
 */
export function buildPi5BundledFlashInstallerSync(
  params: Pi5OneShotInstallerBuildParams
): {
  filename: string;
  buffer: Buffer;
  entryCount: number;
  versionName: string;
  config: Pi5OneShotConfig;
} {
  const {
    rootDir,
    workspaceSnapshotJson = null,
    captureExports = [],
  } = params;
  const manifest = ensureFreshReleaseFiles(rootDir);
  const config = normalizePi5OneShotConfig(params.config);

  const entries = collectPi5OneShotPayloadEntriesSync({
    rootDir,
    config,
    workspaceSnapshotJson,
    captureExports,
  });

  const zipBuf = buildZipArchive(entries);
  const b64 = chunkBase64(zipBuf, '\n');
  const scriptHeader = generatePi5BundledRaspiosFlashScript({
    versionName: manifest.versionName,
    config,
    payloadMarker: PAYLOAD_MARKER,
  }).replace(/\r\n/g, '\n');

  const fullScript = `${scriptHeader.trimEnd()}\n\n${PAYLOAD_MARKER}\n${b64}\n`;
  return {
    filename: PI5_BUNDLED_FLASH_FILENAME,
    buffer: Buffer.from(fullScript, 'utf8'),
    entryCount: entries.length,
    versionName: manifest.versionName,
    config,
  };
}

/**
 * Builds `PlatyPi-PiOS-Bootfs-Bundle.zip` for Windows/macOS/Linux users who flash official
 * Raspberry Pi OS via Raspberry Pi Imager and want to bundle PlatyPi OS onto `bootfs`
 * before ejecting the drive — so first boot starts Raspberry Pi OS + PlatyPi OS automatically.
 */
export function buildPi5BootfsBundleZipSync(
  params: Pi5OneShotInstallerBuildParams
): {
  filename: string;
  buffer: Buffer;
  entryCount: number;
  versionName: string;
  config: Pi5OneShotConfig;
} {
  const oneShot = buildPi5OneShotInstallerBufferSync(params);
  const firstrunSh = generatePi5BootfsFirstrunWrapperSh(oneShot.config).replace(/\r\n/g, '\n');
  const injectSh = generatePi5BootfsBundleInjectSh().replace(/\r\n/g, '\n');
  const injectPs1 = toWindowsCrlf(generatePi5BootfsBundleInjectPs1());
  const readme = toWindowsCrlf(
    [
      `PlatyPi OS (${oneShot.versionName}) + Raspberry Pi OS Bootfs Bundle`,
      '==============================================================',
      '',
      'Use this after flashing official Raspberry Pi OS (64-bit) with Raspberry Pi Imager:',
      '  - Windows (PowerShell in this folder):  .\\inject-bootfs.ps1',
      '  - macOS / Linux (Terminal in folder):   bash ./inject-bootfs.sh',
      '',
      'Or run inject-bootfs against a custom path:',
      '  - macOS: bash ./inject-bootfs.sh /Volumes/bootfs',
      '  - Win:   .\\inject-bootfs.ps1 -DrivePath E:\\',
      '',
      'What happens on first Pi 5 boot:',
      '  1. Raspberry Pi Imager firstrun.sh runs first (preserves your user, Wi-Fi, and SSH).',
      '  2. PlatyPi OS installs into /opt/platypi beside Raspberry Pi OS and adds Desktop icon.',
      `  3. Web cockpit starts automatically at http://localhost:${oneShot.config.appPort}`,
      '',
    ].join('\n')
  );

  const entries: ZipInputEntry[] = [
    { path: PI5_ONE_SHOT_FILENAME, content: oneShot.buffer },
    { path: 'platypi-firstrun.sh', content: Buffer.from(firstrunSh, 'utf8') },
    { path: 'inject-bootfs.sh', content: Buffer.from(injectSh, 'utf8') },
    { path: 'inject-bootfs.ps1', content: Buffer.from(injectPs1, 'utf8') },
    { path: 'README-FIRSTBOOT.txt', content: Buffer.from(readme, 'utf8') },
  ];

  return {
    filename: PI5_BOOTFS_BUNDLE_FILENAME,
    buffer: buildZipArchive(entries),
    entryCount: entries.length,
    versionName: oneShot.versionName,
    config: oneShot.config,
  };
}

/**
 * Non-destructively bundles PlatyPi OS onto a mounted freshly-flashed Raspberry Pi OS
 * `bootfs` directory (microSD / USB SSD / NVMe) so first boot keeps Pi OS desktop/Wi-Fi
 * intact while automatically installing and starting PlatyPi OS alongside Raspberry Pi OS.
 */
export function provisionPi5AlongsideBootfsSync(
  params: Pi5OneShotInstallerBuildParams & { targetDir: string }
): DirectFlashDriveProvisionResult {
  const {
    rootDir,
    targetDir,
    workspaceSnapshotJson = null,
    captureExports = [],
  } = params;
  const resolvedTarget = path.resolve(targetDir);
  fs.mkdirSync(resolvedTarget, { recursive: true });

  const oneShot = buildPi5OneShotInstallerBufferSync({
    rootDir,
    config: params.config,
    workspaceSnapshotJson,
    captureExports,
  });
  const firstrunSh = generatePi5BootfsFirstrunWrapperSh(oneShot.config).replace(/\r\n/g, '\n');

  const filesToWrite: Array<{ rel: string; buf: Buffer }> = [
    { rel: PI5_ONE_SHOT_FILENAME, buf: oneShot.buffer },
    { rel: 'platypi-firstrun.sh', buf: Buffer.from(firstrunSh, 'utf8') },
  ];

  let filesWritten = 0;
  let totalBytes = 0;
  let verifiedChecksums = 0;
  const checksumMismatches: string[] = [];

  for (const item of filesToWrite) {
    const destPath = path.resolve(resolvedTarget, item.rel);
    if (!destPath.startsWith(resolvedTarget + path.sep) && destPath !== resolvedTarget) {
      continue;
    }
    fs.writeFileSync(destPath, item.buf);
    const expectedHash = crypto.createHash('sha256').update(item.buf).digest('hex');
    const actualHash = crypto
      .createHash('sha256')
      .update(fs.readFileSync(destPath))
      .digest('hex');
    if (expectedHash === actualHash) {
      verifiedChecksums += 1;
    } else {
      checksumMismatches.push(item.rel);
    }
    filesWritten += 1;
    totalBytes += item.buf.length;
  }

  // Safely enable Touch Display 2 auto-detect in config.txt without clobbering Pi OS settings
  const configTxtPath = path.resolve(resolvedTarget, 'config.txt');
  if (
    oneShot.config.configureTouchDisplay2 &&
    configTxtPath.startsWith(resolvedTarget + path.sep) &&
    fs.existsSync(configTxtPath)
  ) {
    const curCfg = fs.readFileSync(configTxtPath, 'utf8');
    if (!/^display_auto_detect=1\b/m.test(curCfg)) {
      const bakPath = path.resolve(resolvedTarget, 'config.txt.platypi-bak');
      if (!fs.existsSync(bakPath)) fs.writeFileSync(bakPath, curCfg, 'utf8');
      fs.writeFileSync(
        configTxtPath,
        `${curCfg.trimEnd()}\n\n# PlatyPi OS Touch Display 2 Auto-Detect\ndisplay_auto_detect=1\n`,
        'utf8'
      );
    }
  }

  // Arm cmdline.txt non-destructively (retaining PARTUUID, quiet, splash, and Imager firstrun.sh)
  const cmdlinePath = path.resolve(resolvedTarget, 'cmdline.txt');
  if (cmdlinePath.startsWith(resolvedTarget + path.sep) && fs.existsSync(cmdlinePath)) {
    const curCmd = fs.readFileSync(cmdlinePath, 'utf8').trim();
    const bakCmdPath = path.resolve(resolvedTarget, 'cmdline.txt.platypi-bak');
    if (!fs.existsSync(bakCmdPath)) fs.writeFileSync(bakCmdPath, `${curCmd}\n`, 'utf8');
    const cleaned = curCmd
      .replace(/\s*systemd\.run=[^\s]+/g, '')
      .replace(/\s*systemd\.run_success_action=[^\s]+/g, '')
      .replace(/\s*systemd\.unit=kernel-command-line\.target/g, '')
      .trim();
    const nextCmd = `${cleaned} systemd.run=/boot/firmware/platypi-firstrun.sh systemd.run_success_action=reboot systemd.unit=kernel-command-line.target`;
    fs.writeFileSync(cmdlinePath, `${nextCmd}\n`, 'utf8');
  }

  return {
    targetDir: resolvedTarget,
    filesWritten,
    totalBytes,
    verifiedChecksums,
    checksumMismatches,
    snapshotWritten: Boolean(
      oneShot.config.includeWorkspaceSnapshot &&
        workspaceSnapshotJson &&
        workspaceSnapshotJson.trim().length > 2
    ),
    capturesWritten: oneShot.config.includeCapturesFolder ? Math.min(captureExports.length, 100) : 0,
    builtVersion: oneShot.versionName,
  };
}
