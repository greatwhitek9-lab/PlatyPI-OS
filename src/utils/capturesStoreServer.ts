/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Server-side defensive `captures/` file management backend for Platygotchi:
 * saves captured packets, handshakes, and wireless telemetry into a confined
 * `captures/` folder (`handshakes/`, `wifi/`, `ble/`, `rf/`, `wireless/`, `metadata/`),
 * exports simultaneously into all checked pentest formats (.pcap, .pcapng, .cap,
 * Kismet .netxml, WiGLE .wigle.csv, Wireshark filters .txt, JSON, CSV, Markdown),
 * and supports safe file listing, renaming, deletion, re-export, and ZIP bundling.
 */

import fs from 'fs';
import path from 'path';
import type { CaptureDataKind, CaptureRecord } from '../data/seedData.ts';
import {
  classifyCaptureSubfolder,
  convertPcapToPcapngBytes,
  DEFAULT_CAPTURES_EXPORT_PREFS,
  isSafeRelativeCapturePath,
  normalizeCapturesExportPrefs,
  sanitizeCaptureFilename,
  validateCaptureExportSettingsInput,
  type CaptureSubfolder,
  type CapturesFolderExportPrefs,
} from './capturesFolderEngine.ts';
import { buildStandardPcapBytes } from './wifiAdapterLogic.ts';
import { formatCaptureExport } from './workbenchLogic.ts';
import { buildZipArchive, type ZipInputEntry } from './zipBuilder.ts';

export const MAX_CAPTURE_STORE_BYTES = 8 * 1024 * 1024;
const MAX_INDEX_ENTRIES = 250;
const SAFE_CAPTURE_ID_RE = /^[a-zA-Z0-9_-]{3,96}$/;

export interface StoredCaptureExportFile {
  relativePath: string;
  filename: string;
  formatLabel: string;
  sizeBytes: number;
}

export interface StoredCaptureEntry {
  id: string;
  filename: string;
  relativePath: string;
  subfolder: CaptureSubfolder;
  dataKind: CaptureDataKind;
  protocol: CaptureRecord['protocol'];
  interfaceId: string;
  summary: string;
  frequency: string;
  sourceLabel?: string;
  sizeBytes: number;
  handshakeCount?: number;
  ssid?: string;
  bssid?: string;
  channel?: number;
  rssiDbm?: number;
  createdAt: string;
  exports: StoredCaptureExportFile[];
}

export interface CapturesFolderStats {
  totalCaptures: number;
  totalExportFiles: number;
  totalBytes: number;
  subfolders: Record<CaptureSubfolder, number>;
}

export function getCapturesBaseDir(): string {
  const override = process.env.PLATYPI_CAPTURES_DIR?.trim();
  return path.resolve(override || path.join(process.cwd(), 'captures'));
}

function ensureCapturesDirs(baseDir = getCapturesBaseDir()): {
  baseDir: string;
  handshakesDir: string;
  wifiDir: string;
  bleDir: string;
  rfDir: string;
  wirelessDir: string;
  metadataDir: string;
} {
  const handshakesDir = path.join(baseDir, 'handshakes');
  const wifiDir = path.join(baseDir, 'wifi');
  const bleDir = path.join(baseDir, 'ble');
  const rfDir = path.join(baseDir, 'rf');
  const wirelessDir = path.join(baseDir, 'wireless');
  const metadataDir = path.join(baseDir, 'metadata');
  for (const dir of [handshakesDir, wifiDir, bleDir, rfDir, wirelessDir, metadataDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return { baseDir, handshakesDir, wifiDir, bleDir, rfDir, wirelessDir, metadataDir };
}

export function resolveConfinedCapturePath(
  relativePath: string,
  baseDir = getCapturesBaseDir()
): string | null {
  if (!isSafeRelativeCapturePath(relativePath)) return null;
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, relativePath);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) return null;
  return resolvedTarget;
}

export function isValidPcapOrPcapngBuffer(buf: Buffer): boolean {
  if (buf.length < 24) return false;
  const magicBE = buf.readUInt32BE(0);
  // Standard libpcap (microsecond/nanosecond BE/LE) or pcapng Section Header Block (0x0a0d0d0a)
  return (
    magicBE === 0xa1b2c3d4 ||
    magicBE === 0xd4c3b2a1 ||
    magicBE === 0xa1b23c4d ||
    magicBE === 0x4d3cb2a1 ||
    magicBE === 0x0a0d0d0a
  );
}

export function readCapturesSettings(baseDir = getCapturesBaseDir()): CapturesFolderExportPrefs {
  try {
    const settingsPath = path.join(baseDir, 'settings.json');
    if (!fs.existsSync(settingsPath)) {
      return normalizeCapturesExportPrefs(DEFAULT_CAPTURES_EXPORT_PREFS);
    }
    const raw = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    return normalizeCapturesExportPrefs(raw);
  } catch {
    return normalizeCapturesExportPrefs(DEFAULT_CAPTURES_EXPORT_PREFS);
  }
}

export function writeCapturesSettings(
  rawInput: unknown,
  baseDir = getCapturesBaseDir()
):
  | { ok: true; settings: CapturesFolderExportPrefs }
  | { ok: false; error: string } {
  const checked = validateCaptureExportSettingsInput(rawInput);
  if (!checked.ok) return checked;
  ensureCapturesDirs(baseDir);
  const settingsPath = path.join(baseDir, 'settings.json');
  fs.writeFileSync(settingsPath, JSON.stringify(checked.settings, null, 2), 'utf8');
  return checked;
}

export function readCapturesIndex(baseDir = getCapturesBaseDir()): StoredCaptureEntry[] {
  try {
    const idxPath = path.join(baseDir, 'index.json');
    if (!fs.existsSync(idxPath)) return [];
    const parsed = JSON.parse(fs.readFileSync(idxPath, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is StoredCaptureEntry =>
        Boolean(entry) &&
        typeof entry.id === 'string' &&
        typeof entry.filename === 'string' &&
        typeof entry.relativePath === 'string' &&
        isSafeRelativeCapturePath(entry.relativePath)
    );
  } catch {
    return [];
  }
}

function writeCapturesIndex(entries: StoredCaptureEntry[], baseDir = getCapturesBaseDir()): void {
  ensureCapturesDirs(baseDir);
  const idxPath = path.join(baseDir, 'index.json');
  fs.writeFileSync(
    idxPath,
    JSON.stringify(entries.slice(0, MAX_INDEX_ENTRIES), null, 2),
    'utf8'
  );
}

export function listStoredCaptures(baseDir = getCapturesBaseDir()): StoredCaptureEntry[] {
  ensureCapturesDirs(baseDir);
  const entries = readCapturesIndex(baseDir);
  return entries.filter((entry) => {
    const full = resolveConfinedCapturePath(entry.relativePath, baseDir);
    return Boolean(full && fs.existsSync(full));
  });
}

export function getCapturesFolderStats(baseDir = getCapturesBaseDir()): CapturesFolderStats {
  const entries = listStoredCaptures(baseDir);
  const subfolders: Record<CaptureSubfolder, number> = {
    handshakes: 0,
    wifi: 0,
    ble: 0,
    rf: 0,
    wireless: 0,
  };
  let totalExportFiles = 0;
  let totalBytes = 0;

  for (const entry of entries) {
    if (entry.subfolder in subfolders) {
      subfolders[entry.subfolder] += 1;
    }
    totalBytes += entry.sizeBytes || 0;
    totalExportFiles += Array.isArray(entry.exports) ? entry.exports.length : 0;
  }

  return {
    totalCaptures: entries.length,
    totalExportFiles,
    totalBytes,
    subfolders,
  };
}

function buildRecordFromStoredMeta(opts: {
  id: string;
  filename: string;
  subfolder: CaptureSubfolder;
  dataKind: CaptureDataKind;
  protocol: CaptureRecord['protocol'];
  interfaceId: string;
  summary: string;
  frequency: string;
  sourceLabel?: string;
  sizeBytes: number;
  createdAt: string;
  handshakeCount?: number;
  ssid?: string;
  bssid?: string;
  channel?: number;
  rssiDbm?: number;
}): CaptureRecord {
  return {
    id: opts.id,
    filename: opts.filename,
    folder: `/captures/${opts.subfolder}`,
    protocol: opts.protocol,
    dataKind: opts.dataKind,
    summary: opts.summary,
    timestamp: opts.createdAt.slice(0, 16).replace('T', ' '),
    sizeBytes: opts.sizeBytes,
    frequency: opts.frequency,
    sourceLabel: opts.sourceLabel || `Host capture (${opts.interfaceId})`,
    framePreview: `Stored in /captures/${opts.subfolder}/${opts.filename} (${opts.sizeBytes.toLocaleString()} bytes)`,
    wiresharkFilter:
      opts.dataKind === 'handshakes'
        ? 'eapol || wlan.fc.type_subtype == 0x08'
        : opts.protocol === 'BLE'
          ? 'btle || btatt'
          : 'wlan.fc.type == 0 || eapol',
    educationalNotes:
      'Routed automatically into /captures for multi-format pentest inspection, handshakes archiving, and reporting.',
    handshakeCount: opts.handshakeCount,
    ssid: opts.ssid,
    bssid: opts.bssid,
    channel: opts.channel,
    rssiDbm: opts.rssiDbm,
  };
}

function materializeExportsForEntry(opts: {
  baseDir: string;
  subfolder: CaptureSubfolder;
  primaryRelativePath: string;
  primaryFilename: string;
  primaryBuffer: Buffer;
  isBinaryPcap: boolean;
  record: CaptureRecord;
  settings: CapturesFolderExportPrefs;
}): StoredCaptureExportFile[] {
  const {
    baseDir,
    subfolder,
    primaryRelativePath,
    primaryFilename,
    primaryBuffer,
    isBinaryPcap,
    record,
    settings,
  } = opts;

  ensureCapturesDirs(baseDir);
  const exportsWritten: StoredCaptureExportFile[] = [];
  const stem = primaryFilename.replace(/\.(pcapng|pcap|cap|json|txt|csv|md|netxml)$/i, '');

  const resolvedPcapBuf: Buffer = isBinaryPcap
    ? primaryBuffer
    : Buffer.from(buildStandardPcapBytes(record));

  if (settings.formats.wiresharkPcap !== false) {
    if (isBinaryPcap) {
      const lowerPrimary = primaryFilename.toLowerCase();
      if (lowerPrimary.endsWith('.pcapng')) {
        const companionName = `${stem}.pcap`;
        const companionRel = path.posix.join(subfolder, companionName);
        const companionPath = resolveConfinedCapturePath(companionRel, baseDir);
        if (companionPath) {
          fs.writeFileSync(companionPath, resolvedPcapBuf);
          exportsWritten.push({
            relativePath: companionRel,
            filename: companionName,
            formatLabel: 'Wireshark / tcpdump (.pcap)',
            sizeBytes: resolvedPcapBuf.length,
          });
        }
      } else {
        exportsWritten.push({
          relativePath: primaryRelativePath,
          filename: primaryFilename,
          formatLabel: 'Wireshark / tcpdump (.pcap)',
          sizeBytes: primaryBuffer.length,
        });
      }
    } else {
      const pcapName = `${stem}.pcap`;
      const pcapRel = path.posix.join(subfolder, pcapName);
      const pcapTarget = resolveConfinedCapturePath(pcapRel, baseDir);
      if (pcapTarget) {
        fs.writeFileSync(pcapTarget, resolvedPcapBuf);
        exportsWritten.push({
          relativePath: pcapRel,
          filename: pcapName,
          formatLabel: 'Wireshark / tcpdump (.pcap)',
          sizeBytes: resolvedPcapBuf.length,
        });
      }
    }
  }

  if (settings.formats.pcapng) {
    const ngName = `${stem}.pcapng`;
    const ngRel = path.posix.join(subfolder, ngName);
    const ngTarget = resolveConfinedCapturePath(ngRel, baseDir);
    if (ngTarget) {
      const ngBytes = Buffer.from(convertPcapToPcapngBytes(new Uint8Array(resolvedPcapBuf)));
      fs.writeFileSync(ngTarget, ngBytes);
      exportsWritten.push({
        relativePath: ngRel,
        filename: ngName,
        formatLabel: 'Wireshark PCAPNG (.pcapng)',
        sizeBytes: ngBytes.length,
      });
    }
  }

  if (settings.formats.aircrackCap) {
    const capName = `${stem}.cap`;
    const capRel = path.posix.join(subfolder, capName);
    const capTarget = resolveConfinedCapturePath(capRel, baseDir);
    if (capTarget) {
      if (capRel !== primaryRelativePath) {
        fs.writeFileSync(capTarget, resolvedPcapBuf);
      }
      exportsWritten.push({
        relativePath: capRel,
        filename: capName,
        formatLabel: 'Aircrack-ng Legacy (.cap)',
        sizeBytes: resolvedPcapBuf.length,
      });
    }
  }

  const textExports = formatCaptureExport([record], settings.formats);
  for (const tf of textExports) {
    const lowerTf = tf.filename.toLowerCase();
    let suffixExt = path.extname(tf.filename) || '.txt';
    if (lowerTf.endsWith('.wigle.csv')) {
      suffixExt = '.wigle.csv';
    }
    const cleanTag = tf.filename
      .replace(/^captures_/, '')
      .replace(/\.wigle\.csv$/i, '')
      .replace(/\.[^.]+$/, '');
    const rawMetaName = `${stem}_${cleanTag}${suffixExt}`
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .slice(0, 120);
    const relMetaPath = path.posix.join('metadata', rawMetaName);
    const fullMetaPath = resolveConfinedCapturePath(relMetaPath, baseDir);
    if (!fullMetaPath) continue;
    const buf = Buffer.from(tf.content, 'utf8');
    fs.writeFileSync(fullMetaPath, buf);
    exportsWritten.push({
      relativePath: relMetaPath,
      filename: rawMetaName,
      formatLabel: tf.formatLabel,
      sizeBytes: buf.length,
    });
  }

  return exportsWritten;
}

export function saveCaptureWithConfiguredExports(opts: {
  filename?: string;
  pcapBuffer?: Buffer;
  wirelessPayloadText?: string;
  interfaceId?: string;
  protocol?: CaptureRecord['protocol'];
  dataKind?: CaptureDataKind;
  frequency?: string;
  summary?: string;
  sourceLabel?: string;
  handshakeCount?: number;
  ssid?: string;
  bssid?: string;
  channel?: number;
  rssiDbm?: number;
  settingsOverride?: CapturesFolderExportPrefs;
  baseDir?: string;
}):
  | { ok: true; entry: StoredCaptureEntry }
  | { ok: false; statusCode: number; error: string } {
  const {
    pcapBuffer,
    wirelessPayloadText,
    interfaceId = 'host',
    protocol = 'Wi-Fi',
    frequency = '2.4 / 5 / 6 GHz',
  } = opts;

  const hasPcap = Boolean(pcapBuffer && Buffer.isBuffer(pcapBuffer) && pcapBuffer.length > 0);
  const hasWireless = Boolean(wirelessPayloadText && wirelessPayloadText.trim().length > 0);

  if (!hasPcap && !hasWireless) {
    return { ok: false, statusCode: 400, error: 'Capture buffer or wireless payload is required.' };
  }

  let primaryBuffer: Buffer;
  let isBinaryPcap = false;
  let defaultExt = '.pcap';

  if (hasPcap && pcapBuffer) {
    if (pcapBuffer.length > MAX_CAPTURE_STORE_BYTES) {
      return { ok: false, statusCode: 413, error: 'Capture exceeds the 8 MB safety limit.' };
    }
    if (!isValidPcapOrPcapngBuffer(pcapBuffer)) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Only valid .pcap or .pcapng binary captures are accepted for packet buffers.',
      };
    }
    primaryBuffer = pcapBuffer;
    isBinaryPcap = true;
  } else {
    const trimmedText = (wirelessPayloadText ?? '').trim();
    primaryBuffer = Buffer.from(trimmedText, 'utf8');
    if (primaryBuffer.length > MAX_CAPTURE_STORE_BYTES) {
      return { ok: false, statusCode: 413, error: 'Wireless payload exceeds the 8 MB safety limit.' };
    }
    isBinaryPcap = false;
    defaultExt = trimmedText.startsWith('{') || trimmedText.startsWith('[') ? '.json' : '.txt';
  }

  const baseDir = opts.baseDir ?? getCapturesBaseDir();
  ensureCapturesDirs(baseDir);
  const settings = opts.settingsOverride ?? readCapturesSettings(baseDir);
  const createdAt = new Date().toISOString();
  const stamp = createdAt.replace(/[:.]/g, '-').slice(0, 19);
  const id = `cap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const { subfolder, dataKind } = classifyCaptureSubfolder({
    protocol,
    dataKind: opts.dataKind ?? (isBinaryPcap ? undefined : 'wireless-data'),
    handshakeCount: opts.handshakeCount,
    filename: opts.filename,
  });

  const sanitized = sanitizeCaptureFilename(
    opts.filename || `${subfolder}_${interfaceId}_${stamp}${defaultExt}`,
    defaultExt
  );
  const extMatch = sanitized.match(/\.(pcapng|pcap|cap|json|txt|csv)$/i);
  const targetExt = extMatch ? extMatch[0].toLowerCase() : defaultExt;
  const uniqueFilename = sanitized.includes(stamp)
    ? sanitized
    : `${sanitized.replace(/\.(pcapng|pcap|cap|json|txt|csv)$/i, '')}_${stamp}${targetExt}`;

  const primaryRelativePath = path.posix.join(subfolder, uniqueFilename);
  const primaryFullPath = resolveConfinedCapturePath(primaryRelativePath, baseDir);
  if (!primaryFullPath) {
    return { ok: false, statusCode: 400, error: 'Invalid capture path.' };
  }
  fs.mkdirSync(path.dirname(primaryFullPath), { recursive: true });
  fs.writeFileSync(primaryFullPath, primaryBuffer);

  const summaryText =
    opts.summary?.trim().slice(0, 180) ||
    `${dataKind === 'handshakes' ? 'EAPOL handshake' : dataKind === 'wireless-data' ? 'Wireless survey' : protocol} capture on ${interfaceId} (${primaryBuffer.length.toLocaleString()} bytes)`;

  const record = buildRecordFromStoredMeta({
    id,
    filename: uniqueFilename,
    subfolder,
    dataKind,
    protocol,
    interfaceId,
    summary: summaryText,
    frequency: frequency.trim().slice(0, 64) || '2.4 / 5 / 6 GHz',
    sourceLabel: opts.sourceLabel,
    sizeBytes: primaryBuffer.length,
    createdAt,
    handshakeCount: opts.handshakeCount,
    ssid: opts.ssid,
    bssid: opts.bssid,
    channel: opts.channel,
    rssiDbm: opts.rssiDbm,
  });

  const exportsWritten = materializeExportsForEntry({
    baseDir,
    subfolder,
    primaryRelativePath,
    primaryFilename: uniqueFilename,
    primaryBuffer,
    isBinaryPcap,
    record,
    settings,
  });

  const entry: StoredCaptureEntry = {
    id,
    filename: uniqueFilename,
    relativePath: primaryRelativePath,
    subfolder,
    dataKind,
    protocol,
    interfaceId: String(interfaceId).slice(0, 64),
    summary: record.summary,
    frequency: record.frequency,
    sourceLabel: record.sourceLabel,
    sizeBytes: primaryBuffer.length,
    handshakeCount: opts.handshakeCount,
    ssid: opts.ssid,
    bssid: opts.bssid,
    channel: opts.channel,
    rssiDbm: opts.rssiDbm,
    createdAt,
    exports: exportsWritten,
  };

  const current = readCapturesIndex(baseDir).filter((item) => item.id !== entry.id);
  writeCapturesIndex([entry, ...current], baseDir);

  return { ok: true, entry };
}

export function reexportStoredCapture(
  id: string,
  settingsOverride?: CapturesFolderExportPrefs,
  baseDir = getCapturesBaseDir()
):
  | { ok: true; entry: StoredCaptureEntry }
  | { ok: false; statusCode: number; error: string } {
  if (!SAFE_CAPTURE_ID_RE.test(id)) {
    return { ok: false, statusCode: 400, error: 'Invalid capture ID.' };
  }
  const index = readCapturesIndex(baseDir);
  const existing = index.find((e) => e.id === id);
  if (!existing) {
    return { ok: false, statusCode: 404, error: 'Capture entry not found.' };
  }
  const primaryFull = resolveConfinedCapturePath(existing.relativePath, baseDir);
  if (!primaryFull || !fs.existsSync(primaryFull)) {
    return { ok: false, statusCode: 404, error: 'Primary capture file missing on disk.' };
  }

  const primaryBuffer = fs.readFileSync(primaryFull);
  const isBinaryPcap = isValidPcapOrPcapngBuffer(primaryBuffer);
  const settings = settingsOverride ?? readCapturesSettings(baseDir);

  for (const prevExp of existing.exports) {
    if (prevExp.relativePath === existing.relativePath) continue;
    const prevFull = resolveConfinedCapturePath(prevExp.relativePath, baseDir);
    if (prevFull && fs.existsSync(prevFull)) {
      try {
        fs.unlinkSync(prevFull);
      } catch {
        // Ignore cleanup failure
      }
    }
  }

  const record = buildRecordFromStoredMeta({
    id: existing.id,
    filename: existing.filename,
    subfolder: existing.subfolder,
    dataKind: existing.dataKind ?? 'packets',
    protocol: existing.protocol,
    interfaceId: existing.interfaceId,
    summary: existing.summary,
    frequency: existing.frequency,
    sourceLabel: existing.sourceLabel,
    sizeBytes: existing.sizeBytes,
    createdAt: existing.createdAt,
    handshakeCount: existing.handshakeCount,
    ssid: existing.ssid,
    bssid: existing.bssid,
    channel: existing.channel,
    rssiDbm: existing.rssiDbm,
  });

  const nextExports = materializeExportsForEntry({
    baseDir,
    subfolder: existing.subfolder,
    primaryRelativePath: existing.relativePath,
    primaryFilename: existing.filename,
    primaryBuffer,
    isBinaryPcap,
    record,
    settings,
  });

  const updatedEntry: StoredCaptureEntry = {
    ...existing,
    exports: nextExports,
  };
  writeCapturesIndex(
    index.map((item) => (item.id === id ? updatedEntry : item)),
    baseDir
  );
  return { ok: true, entry: updatedEntry };
}

export function reexportAllStoredCaptures(
  settingsOverride?: CapturesFolderExportPrefs,
  baseDir = getCapturesBaseDir()
): { updatedCount: number; entries: StoredCaptureEntry[] } {
  const settings = settingsOverride ?? readCapturesSettings(baseDir);
  const current = listStoredCaptures(baseDir);
  let updatedCount = 0;
  for (const item of current) {
    const res = reexportStoredCapture(item.id, settings, baseDir);
    if (res.ok) updatedCount += 1;
  }
  return { updatedCount, entries: listStoredCaptures(baseDir) };
}

export function renameStoredCapture(
  id: string,
  requestedFilename: string,
  baseDir = getCapturesBaseDir()
):
  | { ok: true; entry: StoredCaptureEntry }
  | { ok: false; statusCode: number; error: string } {
  if (!SAFE_CAPTURE_ID_RE.test(id)) {
    return { ok: false, statusCode: 400, error: 'Invalid capture ID.' };
  }
  const index = readCapturesIndex(baseDir);
  const existing = index.find((e) => e.id === id);
  if (!existing) {
    return { ok: false, statusCode: 404, error: 'Capture entry not found.' };
  }

  const oldFull = resolveConfinedCapturePath(existing.relativePath, baseDir);
  if (!oldFull || !fs.existsSync(oldFull)) {
    return { ok: false, statusCode: 404, error: 'Capture file missing on disk.' };
  }

  const origExt = path.extname(existing.filename) || '.pcap';
  const nextFilename = sanitizeCaptureFilename(requestedFilename, origExt);
  const nextRel = path.posix.join(existing.subfolder, nextFilename);
  const nextFull = resolveConfinedCapturePath(nextRel, baseDir);
  if (!nextFull) {
    return { ok: false, statusCode: 400, error: 'Invalid target filename.' };
  }

  if (nextFull !== oldFull) {
    if (fs.existsSync(nextFull)) {
      return { ok: false, statusCode: 409, error: `A file named "${nextFilename}" already exists.` };
    }
    fs.renameSync(oldFull, nextFull);
  }

  const updatedIndex = index.map((item) =>
    item.id === id
      ? {
          ...item,
          filename: nextFilename,
          relativePath: nextRel,
        }
      : item
  );
  writeCapturesIndex(updatedIndex, baseDir);

  return reexportStoredCapture(id, readCapturesSettings(baseDir), baseDir);
}

export function deleteStoredCapture(
  id: string,
  baseDir = getCapturesBaseDir()
):
  | { ok: true; deletedId: string }
  | { ok: false; statusCode: number; error: string } {
  if (!SAFE_CAPTURE_ID_RE.test(id)) {
    return { ok: false, statusCode: 400, error: 'Invalid capture ID.' };
  }
  const index = readCapturesIndex(baseDir);
  const existing = index.find((e) => e.id === id);
  if (!existing) {
    return { ok: false, statusCode: 404, error: 'Capture entry not found.' };
  }

  const pathsToRemove = new Set<string>([
    existing.relativePath,
    ...existing.exports.map((e) => e.relativePath),
  ]);

  for (const rel of pathsToRemove) {
    const full = resolveConfinedCapturePath(rel, baseDir);
    if (full && fs.existsSync(full)) {
      try {
        fs.unlinkSync(full);
      } catch {
        // Ignore removal error on stale handle
      }
    }
  }

  writeCapturesIndex(
    index.filter((item) => item.id !== id),
    baseDir
  );
  return { ok: true, deletedId: id };
}

export function buildStoredCaptureZipBundle(
  id: string,
  baseDir = getCapturesBaseDir()
):
  | { ok: true; filename: string; zipBuffer: Buffer }
  | { ok: false; statusCode: number; error: string } {
  if (!SAFE_CAPTURE_ID_RE.test(id)) {
    return { ok: false, statusCode: 400, error: 'Invalid capture ID.' };
  }
  const index = readCapturesIndex(baseDir);
  const existing = index.find((e) => e.id === id);
  if (!existing) {
    return { ok: false, statusCode: 404, error: 'Capture entry not found.' };
  }

  const zipEntries: ZipInputEntry[] = [];
  const seenPaths = new Set<string>();
  const addFromRel = (rel: string) => {
    if (seenPaths.has(rel)) return;
    const full = resolveConfinedCapturePath(rel, baseDir);
    if (!full || !fs.existsSync(full)) return;
    seenPaths.add(rel);
    zipEntries.push({
      path: rel,
      content: fs.readFileSync(full),
    });
  };

  addFromRel(existing.relativePath);
  for (const exp of existing.exports) {
    addFromRel(exp.relativePath);
  }

  if (zipEntries.length === 0) {
    return { ok: false, statusCode: 404, error: 'No files available to bundle.' };
  }

  const stem = existing.filename.replace(/\.[^.]+$/, '');
  return {
    ok: true,
    filename: `${stem}_pentest_bundle.zip`,
    zipBuffer: buildZipArchive(zipEntries),
  };
}
