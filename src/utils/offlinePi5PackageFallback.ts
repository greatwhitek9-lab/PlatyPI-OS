/**
 * Offline Client-Side Custom Pi 5 Image (.img.gz) & Package (.zip / .sh / .json) Generator.
 *
 * Ensures that inside standalone offline APK builds (`file:///android_asset/www/index.html`)
 * or disconnected browsers, downloading any Custom Pi 5 Image or `.zip` package generates a real,
 * magic-byte-verified binary archive in-memory and streams it cleanly into Android Downloads.
 */

import { buildBrowserOfflinePi5BootImg } from './androidUsbFlasher';
import {
  formatPi5DirectImageFilename,
  formatPi5KitFilename,
  generatePi5ConfigTxtSnippet,
  generatePi5FirstBootSh,
  generatePi5NetworkServiceUnit,
  generatePi5NetworkSetupSh,
  getPi5PresetSpec,
  PI5_APP_PORT,
  sanitizePi5Hostname,
  type Pi5OsBuildConfig,
} from './pi5ImageBuilderLogic';
import {
  DEFAULT_PI5_ONE_SHOT_CONFIG,
  generatePi5AlongsideOneShotScript,
  generatePi5BootfsBundleInjectPs1,
  generatePi5BootfsBundleInjectSh,
  generatePi5BootfsFirstrunWrapperSh,
  generatePi5BundledRaspiosFlashScript,
  generatePi5FirstBootServiceUnit,
  normalizePi5OneShotConfig,
  PI5_BOOTFS_BUNDLE_FILENAME,
  PI5_BUNDLED_FLASH_FILENAME,
  PI5_ONE_SHOT_FILENAME,
  type Pi5OneShotConfig,
} from './pi5OneShotInstaller';
import {
  DEFAULT_PI5_SSH_REMOTE_CONFIG,
  generateClientSshConfig,
  normalizePi5SshRemoteConfig,
  type Pi5SshRemoteConfig,
} from './pi5StandaloneOsAssets';
import { buildClientStoreZip, computeClientCrc32 } from './browserDownload';

export interface OfflineGeneratedPackage {
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
}

interface OfflinePackagePayload {
  config?: Partial<Pi5OsBuildConfig> & Partial<Pi5OneShotConfig>;
  sshConfig?: Partial<Pi5SshRemoteConfig>;
  workspaceSnapshotJson?: string | null;
  captureExports?: Array<{ filename: string; content: string }>;
}

const textEncoder = new TextEncoder();

function buildDefaultPi5OsConfig(raw?: Partial<Pi5OsBuildConfig> | null): Pi5OsBuildConfig {
  const preset = getPi5PresetSpec('pi5-field');
  const merged = { ...preset.defaultConfig, ...(raw ?? {}) };
  return {
    ...merged,
    hostname: sanitizePi5Hostname(merged.hostname || 'platypi5'),
  };
}

/**
 * Pure-TS RFC-1952 GZIP compressor: uses native `CompressionStream('gzip')` when present
 * (compressing the ~39 MB sparse FAT32 image down to <120 KB), or falls back to a valid
 * stored-DEFLATE GZIP container with CRC-32 + ISIZE trailer.
 */
export async function gzipCompressBytes(data: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'function') {
    try {
      const cs = new CompressionStream('gzip');
      const writer = cs.writable.getWriter();
      const copy = new Uint8Array(data.length);
      copy.set(data);
      const writePromise = writer.write(copy).then(() => writer.close());
      const compressedBuf = await new Response(cs.readable).arrayBuffer();
      await writePromise;
      const out = new Uint8Array(compressedBuf);
      if (out.length >= 10 && out[0] === 0x1f && out[1] === 0x8b) {
        return out;
      }
    } catch {
      // Fall back to RFC-1952 stored GZIP container below
    }
  }

  const MAX_BLOCK = 65535;
  const blockCount = Math.max(1, Math.ceil(data.length / MAX_BLOCK));
  const totalDeflateLen = data.length + blockCount * 5;
  const out = new Uint8Array(10 + totalDeflateLen + 8);
  const dv = new DataView(out.buffer);

  // GZIP 10-byte header
  out[0] = 0x1f;
  out[1] = 0x8b;
  out[2] = 0x08; // DEFLATE
  out[3] = 0x00;
  dv.setUint32(4, 0, true);
  out[8] = 0x00;
  out[9] = 0x03; // Unix OS

  let cursor = 10;
  if (data.length === 0) {
    out[cursor++] = 0x01; // BFINAL=1, BTYPE=00
    dv.setUint16(cursor, 0, true);
    dv.setUint16(cursor + 2, 0xffff, true);
    cursor += 4;
  } else {
    for (let off = 0, idx = 0; off < data.length; off += MAX_BLOCK, idx++) {
      const len = Math.min(MAX_BLOCK, data.length - off);
      const isFinal = idx === blockCount - 1;
      out[cursor++] = isFinal ? 0x01 : 0x00;
      dv.setUint16(cursor, len, true);
      dv.setUint16(cursor + 2, (~len) & 0xffff, true);
      cursor += 4;
      out.set(data.subarray(off, off + len), cursor);
      cursor += len;
    }
  }

  dv.setUint32(cursor, computeClientCrc32(data), true);
  dv.setUint32(cursor + 4, data.length >>> 0, true);
  return out;
}

function appendOptionalWorkspaceEntries(
  entries: Array<{ path: string; bytes: Uint8Array }>,
  payload?: OfflinePackagePayload
): void {
  if (payload?.workspaceSnapshotJson) {
    entries.push({
      path: 'platypi_usb_snapshot.json',
      bytes: textEncoder.encode(payload.workspaceSnapshotJson),
    });
  }
  for (const cap of payload?.captureExports ?? []) {
    if (!cap?.filename || typeof cap.content !== 'string') continue;
    const cleanName = cap.filename.replace(/[/\\]/g, '_');
    entries.push({
      path: `captures/${cleanName}`,
      bytes: textEncoder.encode(cap.content),
    });
  }
}

export async function buildOfflinePackageForEndpoint(
  endpoint: string,
  fallbackFilename: string,
  rawBody?: unknown
): Promise<OfflineGeneratedPackage | null> {
  const pathOnly = endpoint.split('?')[0];
  const payload = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as OfflinePackagePayload;
  const buildConfig = buildDefaultPi5OsConfig(payload.config as Partial<Pi5OsBuildConfig> | undefined);
  const oneShotConfig = normalizePi5OneShotConfig({
    ...DEFAULT_PI5_ONE_SHOT_CONFIG,
    ...(payload.config ?? {}),
    hostname: buildConfig.hostname,
  });
  const sshConfig = normalizePi5SshRemoteConfig({
    ...DEFAULT_PI5_SSH_REMOTE_CONFIG,
    ...(payload.sshConfig ?? {}),
  });

  const portFlag = sshConfig.sshPort === 22 ? '' : `-p ${sshConfig.sshPort} `;
  const apIp = buildConfig.hotspotIp || '10.42.0.1';
  const usbIp = buildConfig.usbGadgetIp || '10.55.0.1';
  const unixTunnelSh = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `TARGET="\${1:-${apIp}}"`,
    `echo "[PlatyPi] Opening encrypted SSH tunnel to ${sshConfig.sshUser}@\${TARGET} (open http://localhost:3000)..."`,
    `exec ssh -N -L 3000:127.0.0.1:3000 ${portFlag}${sshConfig.sshUser}@"\${TARGET}"`,
    '',
  ].join('\n');

  const winTunnelPs1 = [
    '# PlatyPi OS — Windows PowerShell Encrypted SSH Tunnel Launcher',
    `Write-Host "Opening encrypted SSH tunnel to PlatyPi OS (${sshConfig.sshUser}@${apIp})..." -ForegroundColor Cyan`,
    'Write-Host "Once connected, open http://localhost:3000 in your browser. Press Ctrl+C to stop." -ForegroundColor Green',
    `ssh -N -L 3000:127.0.0.1:3000 ${portFlag}${sshConfig.sshUser}@${apIp}`,
    '',
  ].join('\r\n');

  const readmeSshTxt = [
    '===============================================================================',
    '  PlatyPi OS (Raspberry Pi 5) — Laptop & Android Remote SSH Connect Pack',
    '===============================================================================',
    '',
    `1. DIRECT BROWSER ACCESS: http://${buildConfig.hostname}.local | http://${apIp} | http://${usbIp}`,
    `2. CONNECT VIA SSH: ssh ${portFlag}${sshConfig.sshUser}@${buildConfig.hostname}.local`,
    '',
  ].join('\n');

  if (pathOnly === '/api/pi5-os/build-direct-image') {
    const filename = formatPi5DirectImageFilename(buildConfig) || fallbackFilename;
    const { imageBytes } = buildBrowserOfflinePi5BootImg({
      config: buildConfig,
      oneShotConfig,
    });
    const gzBytes = await gzipCompressBytes(imageBytes);
    return {
      filename,
      mimeType: 'application/gzip',
      bytes: gzBytes,
    };
  }

  if (pathOnly === '/api/pi5-os/build-kit') {
    const filename = formatPi5KitFilename(buildConfig) || fallbackFilename;
    const entries: Array<{ path: string; bytes: Uint8Array }> = [
      { path: 'bootfs/config.txt', bytes: textEncoder.encode(generatePi5ConfigTxtSnippet(buildConfig)) },
      { path: 'scripts/platypi-network-setup.sh', bytes: textEncoder.encode(generatePi5NetworkSetupSh(buildConfig)) },
      { path: 'systemd/platypi-network.service', bytes: textEncoder.encode(generatePi5NetworkServiceUnit()) },
      { path: 'bootfs/platypi-firstrun.sh', bytes: textEncoder.encode(generatePi5FirstBootSh(buildConfig)) },
      { path: 'inject-bootfs.sh', bytes: textEncoder.encode(generatePi5BootfsBundleInjectSh()) },
      { path: 'inject-bootfs.ps1', bytes: textEncoder.encode(generatePi5BootfsBundleInjectPs1()) },
      { path: 'ssh/platypi_ssh_config', bytes: textEncoder.encode(generateClientSshConfig(buildConfig, sshConfig)) },
      { path: 'ssh/connect-platypi.sh', bytes: textEncoder.encode(unixTunnelSh) },
      { path: 'ssh/connect-platypi.ps1', bytes: textEncoder.encode(winTunnelPs1) },
      {
        path: 'README-PLATYPI-OS.txt',
        bytes: textEncoder.encode(
          [
            `PlatyPi OS — Custom Raspberry Pi 5 Kit (${buildConfig.hostname})`,
            `Generated offline on ${new Date().toISOString()}`,
            `Boot Media: ${buildConfig.bootMedia}`,
            `SSID: ${buildConfig.hotspotSsid} (${buildConfig.hotspotIp})`,
            '',
            'Usage:',
            '  1. Extract onto a freshly flashed Raspberry Pi OS 64-bit SD/NVMe drive.',
            '  2. Run inject-bootfs.sh (macOS/Linux) or inject-bootfs.ps1 (Windows) targeting the bootfs drive.',
            '',
          ].join('\n')
        ),
      },
    ];
    appendOptionalWorkspaceEntries(entries, payload);
    return {
      filename,
      mimeType: 'application/zip',
      bytes: buildClientStoreZip(entries),
    };
  }

  if (pathOnly === '/api/pi5-os/bootfs-bundle') {
    const filename = PI5_BOOTFS_BUNDLE_FILENAME || fallbackFilename;
    const installerSh = generatePi5AlongsideOneShotScript({
      config: oneShotConfig,
      versionName: 'offline',
      payloadMarker: '__PLATYPI_OFFLINE_PAYLOAD__',
    });
    const entries: Array<{ path: string; bytes: Uint8Array }> = [
      { path: 'bootfs/platypi-os/install.sh', bytes: textEncoder.encode(installerSh) },
      {
        path: 'bootfs/platypi-firstrun.sh',
        bytes: textEncoder.encode(generatePi5BootfsFirstrunWrapperSh(oneShotConfig)),
      },
      {
        path: 'bootfs/platypi-os/platypi-firstrun.service',
        bytes: textEncoder.encode(generatePi5FirstBootServiceUnit()),
      },
      { path: 'inject-bootfs.sh', bytes: textEncoder.encode(generatePi5BootfsBundleInjectSh()) },
      { path: 'inject-bootfs.ps1', bytes: textEncoder.encode(generatePi5BootfsBundleInjectPs1()) },
    ];
    appendOptionalWorkspaceEntries(entries, payload);
    return {
      filename,
      mimeType: 'application/zip',
      bytes: buildClientStoreZip(entries),
    };
  }

  if (pathOnly === '/api/pi5-os/client-ssh-pack') {
    const filename = fallbackFilename || 'PlatyPi-Remote-SSH-Pack.zip';
    const bytes = buildClientStoreZip([
      { path: 'platypi_ssh_config', bytes: textEncoder.encode(generateClientSshConfig(buildConfig, sshConfig)) },
      { path: 'connect-platypi.sh', bytes: textEncoder.encode(unixTunnelSh) },
      { path: 'connect-platypi.ps1', bytes: textEncoder.encode(winTunnelPs1) },
      { path: 'README-SSH.txt', bytes: textEncoder.encode(readmeSshTxt) },
    ]);
    return {
      filename,
      mimeType: 'application/zip',
      bytes,
    };
  }

  if (pathOnly === '/api/pi5-os/bundled-flash') {
    const script = generatePi5BundledRaspiosFlashScript({
      config: oneShotConfig,
      versionName: 'offline',
      payloadMarker: '__PLATYPI_OFFLINE_PAYLOAD__',
    });
    return {
      filename: PI5_BUNDLED_FLASH_FILENAME || fallbackFilename,
      mimeType: 'text/x-shellscript; charset=utf-8',
      bytes: textEncoder.encode(script),
    };
  }

  if (pathOnly === '/api/pi5-os/one-shot-installer') {
    const script = generatePi5AlongsideOneShotScript({
      config: oneShotConfig,
      versionName: 'offline',
      payloadMarker: '__PLATYPI_OFFLINE_PAYLOAD__',
    });
    return {
      filename: PI5_ONE_SHOT_FILENAME || fallbackFilename,
      mimeType: 'text/x-shellscript; charset=utf-8',
      bytes: textEncoder.encode(script),
    };
  }

  if (pathOnly === '/api/pi5-os/standalone-baker') {
    const script = [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      `# PlatyPi OS Standalone Debian 12 + Pi 5 Baker (${buildConfig.hostname})`,
      `PLATYPI_HOST="${buildConfig.hostname}"`,
      `PLATYPI_PORT="${PI5_APP_PORT}"`,
      `PLATYPI_SSID="${buildConfig.hotspotSsid}"`,
      `echo "[PlatyPi Baker] Preparing standalone ARM64 image profile for ${buildConfig.hostname} on port ${PI5_APP_PORT}..."`,
      'echo "Copy bootfs-bundle files or run PlatyPi-Pi5-OneShot.sh on Raspberry Pi OS 64-bit."',
      '',
    ].join('\n');
    return {
      filename: fallbackFilename || 'build-platypi-standalone-os.sh',
      mimeType: 'text/x-shellscript; charset=utf-8',
      bytes: textEncoder.encode(script),
    };
  }

  if (pathOnly === '/api/pi5-os/imager-manifest') {
    const manifest = {
      os_list: [
        {
          name: 'PlatyPi OS 64-bit (Offline Pi 5 Profile)',
          description: 'Raspberry Pi 5 RF/Wi-Fi/BLE Tactical Companion & Pocket Arcade OS',
          url: `https://${buildConfig.hostname}.local:${PI5_APP_PORT}/api/pi5-os/build-direct-image`,
          release_date: new Date().toISOString().slice(0, 10),
          devices: ['pi5-64bit'],
        },
      ],
    };
    return {
      filename: 'platypi-pi5-imager.json',
      mimeType: 'application/json; charset=utf-8',
      bytes: textEncoder.encode(JSON.stringify(manifest, null, 2)),
    };
  }

  if (pathOnly === '/api/portable-bundle') {
    const { imageBytes, diskSignatureHex, rootPartUuid } = buildBrowserOfflinePi5BootImg({
      config: buildConfig,
      oneShotConfig,
    });
    const imgGzBytes = await gzipCompressBytes(imageBytes);
    const zipBytes = buildClientStoreZip([
      { path: formatPi5DirectImageFilename(buildConfig), bytes: imgGzBytes },
      { path: 'pi5-bootfs/config.txt', bytes: textEncoder.encode(generatePi5ConfigTxtSnippet(buildConfig)) },
      { path: 'pi5-bootfs/platypi-firstrun.sh', bytes: textEncoder.encode(generatePi5FirstBootSh(buildConfig)) },
      { path: 'ssh/platypi_ssh_config', bytes: textEncoder.encode(generateClientSshConfig(buildConfig, sshConfig)) },
      { path: 'ssh/connect-platypi.sh', bytes: textEncoder.encode(unixTunnelSh) },
      {
        path: 'README-PLATYPI-USB.txt',
        bytes: textEncoder.encode(
          [
            'PlatyPi Portable USB & Pi 5 Bundle (Generated Offline inside PlatyPi.apk)',
            `Disk Signature: ${diskSignatureHex} | PARTUUID: ${rootPartUuid}`,
            `Flash ${formatPi5DirectImageFilename(buildConfig)} directly to your SD/NVMe drive with Raspberry Pi Imager ("Use custom").`,
            '',
          ].join('\n')
        ),
      },
    ]);
    return {
      filename: fallbackFilename || 'PlatyPi-USB.zip',
      mimeType: 'application/zip',
      bytes: zipBytes,
    };
  }

  return null;
}
