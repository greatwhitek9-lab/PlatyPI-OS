/**
 * PlatyPi OS — Writable USB Drive Disk Image Builder (For Existing Kali & Parrot Machines)
 *
 * Pure TypeScript with zero external binary dependencies. Reuses the standards-compliant
 * DOS MBR + FAT32 disk serializer from `pi5DirectImageBuilder.ts` to emit a writable
 * PlatyPi OS `.img.gz` USB drive image, `.zip` kit, and Live/Install runner script.
 *
 * Does NOT package Kali OS or Parrot OS images — built strictly to run PlatyPi OS
 * ON TOP OF an existing Kali Linux or Parrot OS machine.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  buildRawPi5DiskImageBuffer,
  type DiskImageFileEntry,
} from './pi5DirectImageBuilder.ts';
import { PLATYPI_T114_UDEV_RULES } from './rpiSdImageBuilder.ts';
import { buildZipArchive, toWindowsCrlf, type ZipInputEntry } from './zipBuilder.ts';
import {
  formatLinuxUsbImageFilename,
  formatLinuxUsbKitFilename,
  formatLinuxUsbRunnerFilename,
  generateKaliParrotProfileEnv,
  generateLinuxInstallerSh,
  generateLinuxLiveViewLauncherSh,
  generateLinuxUsbGrubCfg,
  generateLinuxUsbReadmeTxt,
  generateLinuxUsbSyslinuxCfg,
  generateLinuxWriteUsbPs1,
  generateLinuxWriteUsbSh,
  normalizeLinuxUsbConfig,
  type LinuxUsbBuildConfig,
} from './linuxUsbImageLogic.ts';
import {
  normalizeDesktopSecurityConfig,
  type DesktopSecurityConfig,
} from './desktopBootSecurity.ts';
import {
  generateLinuxDesktopBootSetupSh,
  generateOsDesktopBootJson,
  generatePlymouthThemeManifest,
  generatePlymouthThemeScript,
  PLATYPI_BOOTSPLASH_ASSET_RELATIVE_PATH,
  PLATYPI_PLYMOUTH_THEME_NAME,
} from './osBootSplashAssets.ts';
import {
  buildOfflineWebViewAssetsSync,
  ensureCompiledDistExistsSync,
} from './releasePipeline.ts';

export interface BuiltLinuxUsbImage {
  filename: string;
  rawImageFilename: string;
  gzippedBuffer: Buffer;
  extractSize: number;
  extractSha256: string;
  downloadSize: number;
  downloadSha256: string;
  diskSignatureHex: string;
  filesWritten: number;
  clustersUsed: number;
  freeClusters: number;
  sha256Manifest: string;
}

export interface BuiltLinuxUsbKit {
  filename: string;
  zipBuffer: Buffer;
  sizeBytes: number;
  sha256: string;
  fileCount: number;
}

function computePlatyPiUsbDiskSignature(config: LinuxUsbBuildConfig): number {
  const seed = `platypi-os-writable-usb-${config.archTarget}-${config.volumeLabel}`;
  const hash = crypto.createHash('sha256').update(seed).digest();
  return (hash.readUInt32LE(0) || 0x504c4f53) >>> 0;
}

function collectRuntimeFiles(
  rootDir: string,
  subDir: string,
  targetPrefix: string
): DiskImageFileEntry[] {
  const out: DiskImageFileEntry[] = [];
  const absRoot = path.resolve(rootDir, subDir);
  if (!absRoot.startsWith(path.resolve(rootDir) + path.sep) || !fs.existsSync(absRoot)) {
    return out;
  }
  const walk = (dir: string, rel: string) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const d of entries) {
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

function collectPlatyPiUsbEntries(options: {
  config: LinuxUsbBuildConfig;
  versionName: string;
  rootDir?: string;
  bootConfig?: Partial<DesktopSecurityConfig>;
  workspaceSnapshotJson?: string | null;
  captureExports?: ReadonlyArray<{ filename: string; content: string }>;
}): { entries: DiskImageFileEntry[]; sha256Manifest: string } {
  const { versionName, rootDir } = options;
  const config = normalizeLinuxUsbConfig(options.config);
  const bootCfg = normalizeDesktopSecurityConfig(options.bootConfig);

  const grubCfg = generateLinuxUsbGrubCfg(config, versionName);
  const syslinuxCfg = generateLinuxUsbSyslinuxCfg(config, versionName);
  const profileEnv = generateKaliParrotProfileEnv(config, versionName);
  const liveLauncherSh = generateLinuxLiveViewLauncherSh(config, versionName);
  const installerSh = generateLinuxInstallerSh(config, versionName);
  const writeUsbSh = generateLinuxWriteUsbSh(config, versionName);
  const writeUsbPs1 = toWindowsCrlf(generateLinuxWriteUsbPs1(config, versionName));
  const readmeTxt = generateLinuxUsbReadmeTxt(config, versionName);
  const torrc = [
    '# PlatyPi OS Local Tor SOCKS5 Proxy (Optional Overlay Config)',
    'SocksPort 127.0.0.1:9050',
    'DNSPort 127.0.0.1:9053',
    'AutomapHostsOnResolve 1',
    'ClientOnly 1',
    '',
  ].join('\n');
  const autorunInf = toWindowsCrlf(
    `[AutoRun]\nlabel=${config.volumeLabel}\nopen=README-PLATYPI-USB.txt\naction=PlatyPi OS Writable USB (For Kali & Parrot Hosts)\n`
  );

  const entries: DiskImageFileEntry[] = [
    { path: 'RUN-PLATYPI-LIVE.sh', content: liveLauncherSh },
    { path: 'INSTALL-PLATYPI-OS.sh', content: installerSh },
    { path: 'README-PLATYPI-USB.txt', content: readmeTxt },
    { path: 'autorun.inf', content: autorunInf },
    { path: 'boot/grub/grub.cfg', content: grubCfg },
    { path: 'EFI/BOOT/grub.cfg', content: grubCfg },
    { path: 'syslinux/syslinux.cfg', content: syslinuxCfg },
    { path: 'platypi_os/platypi-usb.env', content: profileEnv },
    { path: 'platypi_os/99-platypi-rf.rules', content: PLATYPI_T114_UDEV_RULES },
    { path: 'platypi_os/write-platypi-usb.sh', content: writeUsbSh },
    { path: 'platypi_os/write-platypi-usb.ps1', content: writeUsbPs1 },
    { path: 'platypi_os/torrc.platypi', content: torrc },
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
    {
      path: 'platypi_os/overlay-manifest.json',
      content: JSON.stringify(
        {
          schema: 'platypi.writable-usb-overlay.v1',
          product: 'PlatyPi OS',
          imageType: 'writable-overlay-usb',
          replacesHostOs: false,
          supportedHosts: ['kali', 'parrot'],
          version: versionName,
          defaultBootMode: config.defaultBootMode,
          archTarget: config.archTarget,
          volumeLabel: config.volumeLabel,
          installPath: config.installPath,
          appPort: config.appPort,
          writableStorage: config.enablePersistence
            ? { enabled: true, sizeGb: config.persistenceSizeGb, folder: 'platypi-data/' }
            : { enabled: false },
          modes: ['live-persistent', 'live', 'install', 'check'],
          imageFilename: formatLinuxUsbImageFilename(config),
          generatedAtIso: new Date().toISOString(),
        },
        null,
        2
      ),
    },
  ];

  // Ensure writable data folder exists inside the image via a small marker file
  entries.push({
    path: 'platypi-data/README.txt',
    content: 'Writable PlatyPi OS storage folder. Live View (--persistent) saves captures, snapshots, and logs here.\n',
  });

  if (rootDir) {
    const resolvedRoot = path.resolve(rootDir);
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
    // Ensure compiled Vite dist/ exists so RUN-PLATYPI-LIVE.sh always has platypi_system/dist/index.html
    ensureCompiledDistExistsSync(resolvedRoot);
    const distEntries = collectRuntimeFiles(resolvedRoot, 'dist', 'platypi_system/dist');
    const hasDistIndex = distEntries.some(
      (e) => e.path.toLowerCase() === 'platypi_system/dist/index.html'
    );
    if (hasDistIndex) {
      entries.push(...distEntries);
    } else {
      const fallbackAssets = buildOfflineWebViewAssetsSync(resolvedRoot);
      for (const asset of fallbackAssets) {
        if (asset.path.startsWith('assets/www/')) {
          entries.push({
            path: `platypi_system/dist/${asset.path.slice('assets/www/'.length)}`,
            content: asset.content,
          });
        }
      }
      const hasFallbackIndex = entries.some(
        (e) => e.path.toLowerCase() === 'platypi_system/dist/index.html'
      );
      if (!hasFallbackIndex && fs.existsSync(path.join(resolvedRoot, 'package.json'))) {
        throw new Error(
          'Unable to bundle platypi_system/dist/index.html for the Kali/Parrot USB image. Run npm run build first.'
        );
      }
    }
    entries.push(...collectRuntimeFiles(resolvedRoot, 'public', 'platypi_system/public'));
  }

  if (config.includeWorkspaceSnapshot && options.workspaceSnapshotJson) {
    entries.push({ path: 'platypi_usb_snapshot.json', content: options.workspaceSnapshotJson });
  }
  if (config.includeCapturesFolder && options.captureExports && options.captureExports.length > 0) {
    for (const cap of options.captureExports.slice(0, 50)) {
      const safeName = cap.filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
      if (safeName) {
        entries.push({ path: `captures/${safeName}`, content: cap.content });
      }
    }
  }

  const shaLines = entries.map((entry) => {
    const buf =
      typeof entry.content === 'string'
        ? Buffer.from(entry.content, 'utf8')
        : Buffer.from(entry.content);
    const digest = crypto.createHash('sha256').update(buf).digest('hex');
    return `${digest}  ${entry.path}`;
  });
  const sha256Manifest = `${shaLines.join('\n')}\n`;
  entries.push({ path: 'SHA256SUMS.txt', content: sha256Manifest });

  return { entries, sha256Manifest };
}

export function buildLinuxBootableUsbImageSync(options: {
  config: LinuxUsbBuildConfig;
  versionName: string;
  rootDir?: string;
  bootConfig?: Partial<DesktopSecurityConfig>;
  workspaceSnapshotJson?: string | null;
  captureExports?: ReadonlyArray<{ filename: string; content: string }>;
}): BuiltLinuxUsbImage {
  const config = normalizeLinuxUsbConfig(options.config);
  const diskSig = computePlatyPiUsbDiskSignature(config);
  const diskSignatureHex = diskSig.toString(16).padStart(8, '0');
  const filename = formatLinuxUsbImageFilename(config);
  const rawImageFilename = filename.replace(/\.gz$/i, '');

  const { entries, sha256Manifest } = collectPlatyPiUsbEntries({
    config,
    versionName: options.versionName,
    rootDir: options.rootDir,
    bootConfig: options.bootConfig,
    workspaceSnapshotJson: options.workspaceSnapshotJson,
    captureExports: options.captureExports,
  });

  const { rawBuffer, filesWritten, clustersUsed, freeClusters } = buildRawPi5DiskImageBuffer({
    diskSignature: diskSig,
    volumeLabel: config.volumeLabel.slice(0, 11).padEnd(11, ' '),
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
    filesWritten,
    clustersUsed,
    freeClusters,
    sha256Manifest,
  };
}

export function buildLinuxUsbKitZipSync(options: {
  config: LinuxUsbBuildConfig;
  versionName: string;
  rootDir?: string;
  bootConfig?: Partial<DesktopSecurityConfig>;
  workspaceSnapshotJson?: string | null;
  captureExports?: ReadonlyArray<{ filename: string; content: string }>;
}): BuiltLinuxUsbKit {
  const config = normalizeLinuxUsbConfig(options.config);
  const filename = formatLinuxUsbKitFilename(config);
  const { entries } = collectPlatyPiUsbEntries({
    config,
    versionName: options.versionName,
    rootDir: options.rootDir,
    bootConfig: options.bootConfig,
    workspaceSnapshotJson: options.workspaceSnapshotJson,
    captureExports: options.captureExports,
  });

  const zipInputs: ZipInputEntry[] = entries.map((e) => ({
    path: e.path,
    content: e.content,
  }));
  const zipBuffer = buildZipArchive(zipInputs);
  const sha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex');

  return {
    filename,
    zipBuffer,
    sizeBytes: zipBuffer.length,
    sha256,
    fileCount: zipInputs.length,
  };
}

/**
 * Generates a single portable PlatyPi OS launcher script supporting Live View
 * (writable USB or RAM-only) and permanent overlay Install on Kali & Parrot hosts.
 */
export function buildLinuxUnifiedRunnerSh(options: {
  config: LinuxUsbBuildConfig;
  versionName: string;
}): { filename: string; content: string } {
  const config = normalizeLinuxUsbConfig(options.config);
  const filename = formatLinuxUsbRunnerFilename(config);
  const content = `#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# PlatyPi OS (v${options.versionName}) — Live View & Install Launcher
# Runs on top of your existing Kali Linux or Parrot OS machine.
# Usage:
#   bash ${filename}                   # Interactive menu
#   bash ${filename} --live-persistent # Live View + save back to writable USB
#   bash ${filename} --live            # Live View (RAM only, zero writes)
#   sudo bash ${filename} --install    # Install on top of host at ${config.installPath}
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
MODE="\${1:-}"

if [ -z "$MODE" ]; then
  echo "========================================================================"
  echo "  PlatyPi OS v${options.versionName} — Runs on Top of Kali & Parrot OS"
  echo "========================================================================"
  echo "  1) Live View + USB Save  (Try from USB, save progress onto USB drive)"
  echo "  2) Live View (RAM Only)  (Zero writes to host or USB drive)"
  echo "  3) Install PlatyPi OS    (Keep Kali/Parrot untouched, install to ${config.installPath})"
  echo "  4) Host Compatibility    (Check Node.js & USB permissions)"
  echo "  5) Quit"
  echo ""
  read -r -p "Choose an option [1-5]: " CHOICE
  case "\${CHOICE:-1}" in
    1) MODE="--live-persistent" ;;
    2) MODE="--live" ;;
    3) MODE="--install" ;;
    4) MODE="--check" ;;
    *) exit 0 ;;
  esac
fi

case "$MODE" in
  --live)
    exec bash "$SCRIPT_DIR/RUN-PLATYPI-LIVE.sh" --ram
    ;;
  --live-persistent)
    exec bash "$SCRIPT_DIR/RUN-PLATYPI-LIVE.sh" --persistent
    ;;
  --install)
    exec sudo bash "$SCRIPT_DIR/INSTALL-PLATYPI-OS.sh"
    ;;
  --check)
    exec bash "$SCRIPT_DIR/RUN-PLATYPI-LIVE.sh" --check
    ;;
  *)
    echo "Unknown flag: $MODE (use --live-persistent, --live, --install, or --check)"
    exit 1
    ;;
esac
`;
  return { filename, content };
}
