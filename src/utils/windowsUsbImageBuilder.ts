/**
 * PlatyPi OS — Node.js Writable Windows USB Drive Disk Image Builder
 *
 * Pure TypeScript with zero external binary dependencies. Reuses the standards-compliant
 * DOS MBR + FAT32 disk serializer from `pi5DirectImageBuilder.ts` to emit a writable
 * Windows USB `.img.gz` disk image (`PLATYPI_WIN`), `.zip` kit, and `RUN-PLATYPI-LIVE.bat`.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  buildRawPi5DiskImageBuffer,
  type DiskImageFileEntry,
} from './pi5DirectImageBuilder.ts';
import { buildZipArchive, toWindowsCrlf, type ZipInputEntry } from './zipBuilder.ts';
import {
  formatWindowsUsbImageFilename,
  formatWindowsUsbKitFilename,
  formatWindowsUsbLauncherFilename,
  generateWindowsInstallerPs1,
  generateWindowsLiveLauncherBat,
  generateWindowsUsbEnv,
  generateWindowsUsbReadmeTxt,
  generateWindowsWriteUsbPs1,
  normalizeWindowsUsbConfig,
  type WindowsUsbBuildConfig,
} from './windowsUsbImageLogic.ts';
import {
  normalizeDesktopSecurityConfig,
  type DesktopSecurityConfig,
} from './desktopBootSecurity.ts';
import {
  generateOsDesktopBootJson,
  PLATYPI_BOOTSPLASH_ASSET_RELATIVE_PATH,
} from './osBootSplashAssets.ts';
import {
  buildOfflineWebViewAssetsSync,
  ensureCompiledDistExistsSync,
} from './releasePipeline.ts';

export interface BuiltWindowsUsbImage {
  filename: string;
  rawImageFilename: string;
  gzippedBuffer: Buffer;
  extractSize: number;
  extractSha256: string;
  downloadSize: number;
  downloadSha256: string;
  filesWritten: number;
  sha256Manifest: string;
}

export interface BuiltWindowsUsbKit {
  filename: string;
  zipBuffer: Buffer;
  sizeBytes: number;
  sha256: string;
  fileCount: number;
}

function computeWindowsUsbDiskSignature(config: WindowsUsbBuildConfig): number {
  const seed = `platypi-windows-usb-${config.volumeLabel}-${config.appPort}`;
  const hash = crypto.createHash('sha256').update(seed).digest();
  return (hash.readUInt32LE(0) || 0x504c574e) >>> 0;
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

function collectWindowsUsbEntries(options: {
  config: WindowsUsbBuildConfig;
  versionName: string;
  rootDir?: string;
  bootConfig?: Partial<DesktopSecurityConfig>;
  workspaceSnapshotJson?: string | null;
  captureExports?: ReadonlyArray<{ filename: string; content: string }>;
}): { entries: DiskImageFileEntry[]; sha256Manifest: string } {
  const { versionName, rootDir } = options;
  const config = normalizeWindowsUsbConfig(options.config);
  const bootCfg = normalizeDesktopSecurityConfig(options.bootConfig);
  const desktopBootJson = generateOsDesktopBootJson(bootCfg);

  const autorunInf = toWindowsCrlf(
    `[AutoRun]\nlabel=${config.volumeLabel}\nopen=RUN-PLATYPI-LIVE.bat\naction=Launch PlatyPi OS Directly from USB\n`
  );

  const entries: DiskImageFileEntry[] = [
    {
      path: formatWindowsUsbLauncherFilename(),
      content: generateWindowsLiveLauncherBat(config, versionName),
    },
    {
      path: 'INSTALL-PLATYPI-WINDOWS.ps1',
      content: generateWindowsInstallerPs1(config, versionName),
    },
    {
      path: 'README-PLATYPI-WINDOWS-USB.txt',
      content: generateWindowsUsbReadmeTxt(config, versionName),
    },
    { path: 'autorun.inf', content: autorunInf },
    { path: 'platypi_win/platypi-win.env', content: generateWindowsUsbEnv(config, versionName) },
    {
      path: 'platypi_win/Write-PlatyPi-USB.ps1',
      content: generateWindowsWriteUsbPs1(config, versionName),
    },
    { path: 'platypi_os/desktop-boot.json', content: desktopBootJson },
    { path: 'platypi_win/desktop-boot.json', content: desktopBootJson },
    {
      path: 'platypi-data/README.txt',
      content: toWindowsCrlf(
        'Writable PlatyPi OS USB storage folder. Live View (--persistent) saves captures, snapshots, and logs here.\n'
      ),
    },
    {
      path: 'node/README.txt',
      content: toWindowsCrlf(
        'Optional: extract Windows x64 portable node.exe into this folder so PlatyPi OS runs on PCs without Node.js installed.\n'
      ),
    },
  ];

  if (rootDir) {
    const resolvedRoot = path.resolve(rootDir);
    const splashFullPath = path.resolve(resolvedRoot, PLATYPI_BOOTSPLASH_ASSET_RELATIVE_PATH);
    if (
      splashFullPath.startsWith(resolvedRoot + path.sep) &&
      fs.existsSync(splashFullPath)
    ) {
      const splashBytes = fs.readFileSync(splashFullPath);
      entries.push({ path: 'platypi_os/gotchi-bootsplash.jpg', content: splashBytes });
      entries.push({ path: 'platypi_win/gotchi-bootsplash.jpg', content: splashBytes });
    }
    for (const relFile of ['portable-server.mjs', 'platypi_router.py', '.env.example', 'metadata.json']) {
      const fullPath = path.resolve(resolvedRoot, relFile);
      if (fullPath.startsWith(resolvedRoot + path.sep) && fs.existsSync(fullPath)) {
        entries.push({ path: `platypi_system/${relFile}`, content: fs.readFileSync(fullPath) });
      }
    }
    // Ensure compiled Vite dist/ exists so RUN-PLATYPI-LIVE.bat always has platypi_system/dist/index.html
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
          'Unable to bundle platypi_system/dist/index.html for the Windows USB image. Run npm run build first.'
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
  const sha256Manifest = toWindowsCrlf(`${shaLines.join('\n')}\n`);
  entries.push({ path: 'SHA256SUMS.txt', content: sha256Manifest });

  return { entries, sha256Manifest };
}

export function buildWindowsWritableUsbImageSync(options: {
  config: WindowsUsbBuildConfig;
  versionName: string;
  rootDir?: string;
  bootConfig?: Partial<DesktopSecurityConfig>;
  workspaceSnapshotJson?: string | null;
  captureExports?: ReadonlyArray<{ filename: string; content: string }>;
}): BuiltWindowsUsbImage {
  const config = normalizeWindowsUsbConfig(options.config);
  const diskSig = computeWindowsUsbDiskSignature(config);
  const filename = formatWindowsUsbImageFilename();
  const rawImageFilename = filename.replace(/\.gz$/i, '');

  const { entries, sha256Manifest } = collectWindowsUsbEntries({
    config,
    versionName: options.versionName,
    rootDir: options.rootDir,
    bootConfig: options.bootConfig,
    workspaceSnapshotJson: options.workspaceSnapshotJson,
    captureExports: options.captureExports,
  });

  const { rawBuffer, filesWritten } = buildRawPi5DiskImageBuffer({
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
    filesWritten,
    sha256Manifest,
  };
}

export function buildWindowsUsbKitZipSync(options: {
  config: WindowsUsbBuildConfig;
  versionName: string;
  rootDir?: string;
  bootConfig?: Partial<DesktopSecurityConfig>;
  workspaceSnapshotJson?: string | null;
  captureExports?: ReadonlyArray<{ filename: string; content: string }>;
}): BuiltWindowsUsbKit {
  const config = normalizeWindowsUsbConfig(options.config);
  const filename = formatWindowsUsbKitFilename();
  const { entries } = collectWindowsUsbEntries({
    config,
    versionName: options.versionName,
    rootDir: options.rootDir,
    bootConfig: options.bootConfig,
    workspaceSnapshotJson: options.workspaceSnapshotJson,
    captureExports: options.captureExports,
  });
  const zipInputs: ZipInputEntry[] = entries.map((e) => ({ path: e.path, content: e.content }));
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
