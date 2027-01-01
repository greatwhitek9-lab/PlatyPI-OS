/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure `/captures` folder helpers: converts live or imported IEEE 802.11 / EAPOL
 * handshake captures into CaptureRecord items stored under `/captures`, provides
 * simultaneous conversion across all popular pentest/forensics export formats
 * (.pcap, .pcapng, .cap, Kismet .netxml, WiGLE .wigle.csv, Wireshark filters .txt,
 * JSON, CSV, Markdown), and enforces PlatyPi's defensive guardrail against
 * credential-cracking exports.
 */

import type {
  CaptureDataKind,
  CaptureRecord,
  ExportFormatSelection,
  ProtocolCategory,
} from '../data/seedData.ts';
import {
  buildPcapBytes,
  type DecodedPacket,
  type HandshakeSessionSummary,
} from './packetViewerEngine.ts';
import { formatCaptureExport, type ExportBundleItem } from './workbenchLogic.ts';
import { buildStandardPcapBytes } from './wifiAdapterLogic.ts';

export const CAPTURES_EXPORT_PREFS_STORAGE_KEY = 'platypi_captures_export_prefs_v1';
export const CAPTURES_AUTO_EXPORT_EVENT = 'platypi:captures-auto-export';

export type CaptureSubfolder = 'handshakes' | 'wifi' | 'ble' | 'rf' | 'wireless';

export interface PentestExportFormatSpec {
  id: keyof ExportFormatSelection;
  label: string;
  extension: string;
  suite: string;
  description: string;
  kind: 'binary' | 'text';
}

export const PENTEST_EXPORT_FORMAT_CATALOG: PentestExportFormatSpec[] = [
  {
    id: 'wiresharkPcap',
    label: 'Wireshark / tcpdump (.pcap)',
    extension: '.pcap',
    suite: 'Wireshark / tcpdump / Scapy',
    description: 'Classic libpcap packet & handshake binary capture.',
    kind: 'binary',
  },
  {
    id: 'pcapng',
    label: 'Wireshark PCAPNG (.pcapng)',
    extension: '.pcapng',
    suite: 'Wireshark Next-Gen / tshark',
    description: 'Multi-interface Section & Enhanced Packet Block capture.',
    kind: 'binary',
  },
  {
    id: 'aircrackCap',
    label: 'Aircrack-ng Legacy (.cap)',
    extension: '.cap',
    suite: 'Aircrack-ng / Besside / Airgeddon',
    description: 'Legacy libpcap .cap file for 802.11 & EAPOL toolchains.',
    kind: 'binary',
  },
  {
    id: 'kismetNetxml',
    label: 'Kismet NetXML (.netxml)',
    extension: '.netxml',
    suite: 'Kismet / GISKismet / Maltego',
    description: 'Standard Kismet XML wireless AP, channel, and SNR survey.',
    kind: 'text',
  },
  {
    id: 'wigleCsv',
    label: 'WiGLE Wardrive (.wigle.csv)',
    extension: '.wigle.csv',
    suite: 'WiGLE / Wardriving / GIS',
    description: 'WigleWifi-1.4 CSV inventory with MAC, AuthMode, RSSI & channel.',
    kind: 'text',
  },
  {
    id: 'wiresharkFilter',
    label: 'Wireshark Filters (.txt)',
    extension: '.txt',
    suite: 'Wireshark / tshark',
    description: 'Ready-to-paste display filters (eapol, wlan, btle).',
    kind: 'text',
  },
  {
    id: 'jsonLog',
    label: 'Structured JSON (.json)',
    extension: '.json',
    suite: 'Bettercap / SIEM / Python',
    description: 'Machine-readable JSON telemetry and frame metadata.',
    kind: 'text',
  },
  {
    id: 'csvTable',
    label: 'Inventory Table (.csv)',
    extension: '.csv',
    suite: 'Splunk / Excel / Pandas',
    description: 'Flat tabular wireless & capture asset summary.',
    kind: 'text',
  },
  {
    id: 'studyReport',
    label: 'Pentest Report (.md)',
    extension: '.md',
    suite: 'Pentest Notes / Obsidian / Git',
    description: 'Markdown findings and wireless audit documentation.',
    kind: 'text',
  },
];

export interface CapturesFolderExportPrefs {
  autoExportOnCapture: boolean;
  formats: ExportFormatSelection;
}

export const DEFAULT_CAPTURES_EXPORT_PREFS: CapturesFolderExportPrefs = {
  autoExportOnCapture: false,
  formats: {
    wiresharkPcap: true,
    pcapng: false,
    aircrackCap: false,
    wiresharkFilter: true,
    kismetNetxml: false,
    wigleCsv: false,
    jsonLog: true,
    csvTable: false,
    studyReport: false,
  },
};

export function createAllPentestFormatsSelection(checked: boolean): ExportFormatSelection {
  return {
    wiresharkPcap: checked,
    pcapng: checked,
    aircrackCap: checked,
    wiresharkFilter: checked,
    kismetNetxml: checked,
    wigleCsv: checked,
    jsonLog: checked,
    csvTable: checked,
    studyReport: checked,
  };
}

export function classifyCaptureSubfolder(opts: {
  protocol?: ProtocolCategory;
  dataKind?: CaptureDataKind;
  handshakeCount?: number;
  filename?: string;
}): { subfolder: CaptureSubfolder; dataKind: CaptureDataKind } {
  const filenameLower = String(opts.filename || '').toLowerCase();
  const isHandshake =
    opts.dataKind === 'handshakes' ||
    (typeof opts.handshakeCount === 'number' && opts.handshakeCount > 0) ||
    filenameLower.startsWith('handshake_') ||
    filenameLower.startsWith('platypi-hs-');

  if (isHandshake) {
    return { subfolder: 'handshakes', dataKind: 'handshakes' };
  }
  if (opts.dataKind === 'wireless-data') {
    return { subfolder: 'wireless', dataKind: 'wireless-data' };
  }
  if (opts.protocol === 'BLE') {
    return { subfolder: 'ble', dataKind: 'packets' };
  }
  if (opts.protocol === 'Sub-GHz' || opts.protocol === 'SDR' || opts.protocol === 'NFC') {
    return { subfolder: 'rf', dataKind: 'wireless-data' };
  }
  return { subfolder: 'wifi', dataKind: opts.dataKind ?? 'packets' };
}

export const DISALLOWED_CRACK_EXPORT_FORMATS = [
  'hashcat',
  '2hashcat',
  'hc22000',
  '22000',
  'hcxpcapngtool',
  'john',
  '2john',
  'wpapcap2john',
  'hccapx',
] as const;

export function isDisallowedCrackFormat(formatName: string): boolean {
  const lower = formatName.trim().toLowerCase();
  return DISALLOWED_CRACK_EXPORT_FORMATS.some((blocked) => lower.includes(blocked));
}

export function sanitizeCaptureFilename(
  rawName: string | null | undefined,
  fallbackExt = '.pcap'
): string {
  const base = String(rawName ?? '')
    .trim()
    .replace(/[/\\]+/g, '_')
    .replace(/\.\.+/g, '_')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^[_.-]+|[_.-]+$/g, '')
    .slice(0, 96);
  const safeExt = fallbackExt.startsWith('.') ? fallbackExt : `.${fallbackExt}`;
  if (!base) return `capture_${Date.now()}${safeExt}`;
  const lower = base.toLowerCase();
  if (
    lower.endsWith('.pcap') ||
    lower.endsWith('.pcapng') ||
    lower.endsWith('.cap') ||
    lower.endsWith('.netxml') ||
    lower.endsWith('.json') ||
    lower.endsWith('.csv') ||
    lower.endsWith('.txt') ||
    lower.endsWith('.md')
  ) {
    return base;
  }
  return `${base}${safeExt}`;
}

export function isSafeRelativeCapturePath(relPath: string | null | undefined): boolean {
  const raw = String(relPath ?? '').trim();
  if (!raw || raw.startsWith('/') || raw.startsWith('\\') || raw.includes('\0')) return false;
  if (/^[a-zA-Z]:/.test(raw)) return false;
  const parts = raw.split(/[\\/]+/);
  return (
    parts.length >= 1 &&
    parts.length <= 3 &&
    parts.every((seg) => seg.length > 0 && seg !== '.' && seg !== '..' && /^[a-zA-Z0-9._-]+$/.test(seg))
  );
}

export function validateCaptureExportSettingsInput(raw: unknown): {
  ok: true;
  settings: CapturesFolderExportPrefs;
} | {
  ok: false;
  error: string;
} {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid capture export settings object.' };
  }
  const obj = raw as Record<string, unknown>;
  const rawFormats = obj.formats && typeof obj.formats === 'object' ? (obj.formats as Record<string, unknown>) : {};

  for (const key of Object.keys(rawFormats)) {
    if (isDisallowedCrackFormat(key) && Boolean(rawFormats[key])) {
      return {
        ok: false,
        error: `Format "${key}" is disabled. PlatyPi only exports defensive Wireshark (.pcap/.pcapng), filter (.txt), JSON, CSV, and Markdown files.`,
      };
    }
  }
  if (Array.isArray(obj.requestedFormats)) {
    for (const item of obj.requestedFormats) {
      if (typeof item === 'string' && isDisallowedCrackFormat(item)) {
        return {
          ok: false,
          error: `Format "${item}" is disabled. PlatyPi only exports defensive Wireshark (.pcap/.pcapng), filter (.txt), JSON, CSV, and Markdown files.`,
        };
      }
    }
  }

  return {
    ok: true,
    settings: normalizeCapturesExportPrefs({
      autoExportOnCapture: obj.autoExportOnCapture,
      formats: rawFormats,
    }),
  };
}

export function normalizeExportFormatSelection(
  raw?: Partial<ExportFormatSelection> | null
): ExportFormatSelection {
  return {
    wiresharkPcap: raw?.wiresharkPcap ?? true,
    pcapng: Boolean(raw?.pcapng),
    aircrackCap: Boolean(raw?.aircrackCap),
    wiresharkFilter: raw?.wiresharkFilter ?? true,
    kismetNetxml: Boolean(raw?.kismetNetxml),
    wigleCsv: Boolean(raw?.wigleCsv),
    jsonLog: raw?.jsonLog ?? true,
    csvTable: Boolean(raw?.csvTable),
    studyReport: Boolean(raw?.studyReport),
  };
}

export function normalizeCapturesExportPrefs(raw?: unknown): CapturesFolderExportPrefs {
  if (!raw || typeof raw !== 'object') {
    return {
      autoExportOnCapture: DEFAULT_CAPTURES_EXPORT_PREFS.autoExportOnCapture,
      formats: { ...DEFAULT_CAPTURES_EXPORT_PREFS.formats },
    };
  }
  const obj = raw as Record<string, unknown>;
  return {
    autoExportOnCapture: Boolean(obj.autoExportOnCapture),
    formats: normalizeExportFormatSelection(
      (obj.formats as Partial<ExportFormatSelection> | undefined) ?? undefined
    ),
  };
}

export function loadCapturesExportPrefs(): CapturesFolderExportPrefs {
  if (typeof window === 'undefined') {
    return {
      autoExportOnCapture: false,
      formats: { ...DEFAULT_CAPTURES_EXPORT_PREFS.formats },
    };
  }
  try {
    const raw = window.localStorage.getItem(CAPTURES_EXPORT_PREFS_STORAGE_KEY);
    if (!raw) return normalizeCapturesExportPrefs(null);
    return normalizeCapturesExportPrefs(JSON.parse(raw));
  } catch {
    return normalizeCapturesExportPrefs(null);
  }
}

export function saveCapturesExportPrefs(prefs: CapturesFolderExportPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CAPTURES_EXPORT_PREFS_STORAGE_KEY,
      JSON.stringify(normalizeCapturesExportPrefs(prefs))
    );
  } catch {
    // Ignore storage quota restrictions
  }
}

export function encodeUint8ArrayToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function decodeBase64ToUint8ArraySafe(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/**
 * Convert a standard libpcap binary buffer into a valid PCAPNG binary
 * (Section Header Block 0x0A0D0D0A + Interface Description Block 0x00000001 +
 * Enhanced Packet Blocks 0x00000006). If input is already PCAPNG, returns as-is.
 */
export function convertPcapToPcapngBytes(pcapBytes: Uint8Array): Uint8Array {
  if (pcapBytes.length >= 4) {
    const view0 = new DataView(pcapBytes.buffer, pcapBytes.byteOffset, pcapBytes.byteLength);
    if (view0.getUint32(0, false) === 0x0a0d0d0a) {
      return pcapBytes;
    }
  }

  let littleEndian = true;
  let linkType = 105; // IEEE 802.11 default
  let snapLen = 65535;
  const packets: Array<{ tsSec: number; tsUsec: number; origLen: number; payload: Uint8Array }> = [];

  if (pcapBytes.length >= 24) {
    const view = new DataView(pcapBytes.buffer, pcapBytes.byteOffset, pcapBytes.byteLength);
    const magicLE = view.getUint32(0, true);
    const magicBE = view.getUint32(0, false);
    if (magicLE === 0xa1b2c3d4 || magicLE === 0xa1b23c4d) {
      littleEndian = true;
    } else if (magicBE === 0xa1b2c3d4 || magicBE === 0xa1b23c4d) {
      littleEndian = false;
    }
    snapLen = view.getUint32(16, littleEndian) || 65535;
    linkType = view.getUint32(20, littleEndian) || 105;

    let offset = 24;
    while (offset + 16 <= pcapBytes.length) {
      const tsSec = view.getUint32(offset, littleEndian);
      const tsUsec = view.getUint32(offset + 4, littleEndian);
      const capLen = view.getUint32(offset + 8, littleEndian);
      const origLen = view.getUint32(offset + 12, littleEndian);
      offset += 16;
      if (capLen > 1024 * 1024 || offset + capLen > pcapBytes.length) break;
      packets.push({
        tsSec,
        tsUsec,
        origLen: origLen || capLen,
        payload: pcapBytes.subarray(offset, offset + capLen),
      });
      offset += capLen;
    }
  }

  const blocks: Uint8Array[] = [];

  // 1. Section Header Block (28 bytes)
  const shb = new Uint8Array(28);
  const shbView = new DataView(shb.buffer);
  shbView.setUint32(0, 0x0a0d0d0a, true);
  shbView.setUint32(4, 28, true);
  shbView.setUint32(8, 0x1a2b3c4d, true);
  shbView.setUint16(12, 1, true);
  shbView.setUint16(14, 0, true);
  shbView.setUint32(16, 0xffffffff, true);
  shbView.setUint32(20, 0xffffffff, true);
  shbView.setUint32(24, 28, true);
  blocks.push(shb);

  // 2. Interface Description Block (20 bytes)
  const idb = new Uint8Array(20);
  const idbView = new DataView(idb.buffer);
  idbView.setUint32(0, 0x00000001, true);
  idbView.setUint32(4, 20, true);
  idbView.setUint16(8, linkType & 0xffff, true);
  idbView.setUint16(10, 0, true);
  idbView.setUint32(12, snapLen, true);
  idbView.setUint32(16, 20, true);
  blocks.push(idb);

  // 3. Enhanced Packet Blocks
  for (const pkt of packets) {
    const paddedLen = (pkt.payload.length + 3) & ~3;
    const totalLen = 32 + paddedLen;
    const epb = new Uint8Array(totalLen);
    const epbView = new DataView(epb.buffer);
    const usTotal = BigInt(pkt.tsSec) * 1_000_000n + BigInt(pkt.tsUsec);
    const tsHigh = Number((usTotal >> 32n) & 0xffffffffn);
    const tsLow = Number(usTotal & 0xffffffffn);

    epbView.setUint32(0, 0x00000006, true);
    epbView.setUint32(4, totalLen, true);
    epbView.setUint32(8, 0, true);
    epbView.setUint32(12, tsHigh, true);
    epbView.setUint32(16, tsLow, true);
    epbView.setUint32(20, pkt.payload.length, true);
    epbView.setUint32(24, pkt.origLen, true);
    epb.set(pkt.payload, 28);
    epbView.setUint32(totalLen - 4, totalLen, true);
    blocks.push(epb);
  }

  const totalSize = blocks.reduce((acc, b) => acc + b.length, 0);
  const out = new Uint8Array(totalSize);
  let cursor = 0;
  for (const b of blocks) {
    out.set(b, cursor);
    cursor += b.length;
  }
  return out;
}

export function resolvePcapBytesForCapture(record: CaptureRecord): {
  filename: string;
  bytes: Uint8Array;
} {
  const filename = record.filename.endsWith('.pcap')
    ? record.filename
    : record.filename.replace(/\.(pcapng|cap|json)$/i, '.pcap');

  if (record.rawPcapBase64 && record.rawPcapBase64.trim().length > 0) {
    const decoded = decodeBase64ToUint8ArraySafe(record.rawPcapBase64);
    if (decoded.length >= 24) {
      return { filename, bytes: decoded };
    }
  }
  return {
    filename,
    bytes: buildStandardPcapBytes(record),
  };
}

export interface AutoExportDownloadSet {
  binaryFiles: Array<{ filename: string; bytes: Uint8Array }>;
  textFiles: ExportBundleItem[];
  labels: string[];
}

export function buildCaptureDownloadSet(
  record: CaptureRecord,
  formats: ExportFormatSelection
): AutoExportDownloadSet {
  const normalized = normalizeExportFormatSelection(formats);
  const binaryFiles: Array<{ filename: string; bytes: Uint8Array }> = [];
  const labels: string[] = [];

  const resolvedPcap =
    normalized.wiresharkPcap || normalized.pcapng || normalized.aircrackCap
      ? resolvePcapBytesForCapture(record)
      : null;

  const baseStem = record.filename.replace(/\.(pcapng|pcap|cap|json|txt|csv|md)$/i, '');

  if (normalized.wiresharkPcap && resolvedPcap) {
    binaryFiles.push({
      filename: `${baseStem}.pcap`,
      bytes: resolvedPcap.bytes,
    });
    labels.push('Wireshark / tcpdump (.pcap)');
  }

  if (normalized.pcapng && resolvedPcap) {
    binaryFiles.push({
      filename: `${baseStem}.pcapng`,
      bytes: convertPcapToPcapngBytes(resolvedPcap.bytes),
    });
    labels.push('Wireshark PCAPNG (.pcapng)');
  }

  if (normalized.aircrackCap && resolvedPcap) {
    binaryFiles.push({
      filename: `${baseStem}.cap`,
      bytes: resolvedPcap.bytes,
    });
    labels.push('Aircrack-ng Legacy (.cap)');
  }

  const textFiles = formatCaptureExport([record], normalized);
  for (const tf of textFiles) {
    labels.push(tf.formatLabel);
  }

  return { binaryFiles, textFiles, labels };
}

export function buildCaptureRecordFromMonitorBuffer(opts: {
  packets: DecodedPacket[];
  handshakes: HandshakeSessionSummary[];
  sourceLabel: string;
  interfaceName?: string;
  bandLabel?: string;
}): CaptureRecord {
  const { packets, handshakes, sourceLabel, interfaceName, bandLabel } = opts;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const rawPcap = buildPcapBytes(packets, packets[0]?.linkType);
  const rawPcapBase64 = encodeUint8ArrayToBase64(rawPcap);

  const hasHandshakes = handshakes.length > 0;
  const safeStem = (interfaceName || 'monitor')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const filename = hasHandshakes
    ? `handshake_${safeStem || 'wifi'}_${stamp}.pcap`
    : `wifi_${safeStem || 'monitor'}_${stamp}.pcap`;

  const topHs = handshakes[0];
  const topSsid =
    handshakes.find((h) => h.ssid)?.ssid ??
    packets.find((p) => p.ssid && p.ssid !== '<hidden>')?.ssid ??
    undefined;
  const topBssid = topHs?.bssid ?? packets.find((p) => p.bssid)?.bssid ?? undefined;
  const topChannel = topHs?.channel ?? packets.find((p) => p.channel)?.channel ?? undefined;
  const topRssi = packets.find((p) => typeof p.rssiDbm === 'number')?.rssiDbm ?? undefined;

  const firstFreq = packets.find((p) => p.frequencyMhz)?.frequencyMhz;
  const frequency =
    bandLabel ||
    (firstFreq
      ? `${(firstFreq / 1000).toFixed(3)} GHz`
      : '2.4 / 5 / 6 GHz');

  const complete4WayCount = handshakes.filter((h) => h.complete4Way).length;
  const eapolCount = packets.filter((p) => p.category === 'handshake').length;
  const deauthCount = packets.filter((p) => p.category === 'deauth').length;

  const previewLines = packets
    .slice(0, 5)
    .map(
      (p) =>
        `#${p.number} ${p.frameTypeLabel} ${p.source} -> ${p.destination}${
          p.ssid ? ` SSID="${p.ssid}"` : ''
        }`
    )
    .join('\n');

  return {
    id: `cap-mon-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    filename,
    folder: hasHandshakes ? '/captures/handshakes' : '/captures/wifi',
    protocol: 'Wi-Fi',
    dataKind: hasHandshakes ? 'handshakes' : 'packets',
    summary: hasHandshakes
      ? `${handshakes.length} EAPOL handshake session(s) (${complete4WayCount} complete 4-way)${
          topSsid ? ` on ${topSsid}` : ''
        }`
      : `${packets.length} captured 802.11 frame(s)${topSsid ? ` including ${topSsid}` : ''}${
          deauthCount > 0 ? ` · ${deauthCount} deauth alert frame(s)` : ''
        }`,
    timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
    sizeBytes: rawPcap.length,
    frequency,
    sourceLabel: sourceLabel || 'Unified Wi-Fi Monitor',
    framePreview: previewLines || '802.11 PCAP capture buffer',
    wiresharkFilter: hasHandshakes
      ? 'eapol || wlan.fc.type_subtype == 0x08'
      : deauthCount > 0
      ? 'wlan.fc.type_subtype == 0x0c || wlan.fc.type_subtype == 0x0a'
      : 'wlan.fc.type == 0 || eapol',
    educationalNotes:
      'Captured via PlatyPi Unified Wi-Fi Monitor for Wireshark packet inspection and structural EAPOL audit. Password-cracking exports are disabled.',
    rawPcapBase64,
    handshakeCount: handshakes.length || eapolCount,
    ssid: topSsid,
    bssid: topBssid,
    channel: topChannel,
    rssiDbm: topRssi,
  };
}

export function buildWirelessDataCaptureRecord(opts: {
  title: string;
  protocol: ProtocolCategory;
  ssid?: string;
  bssid?: string;
  channel?: number;
  rssiDbm?: number;
  frequency?: string;
  sourceLabel?: string;
  summary: string;
  payloadText: string;
}): CaptureRecord {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const safeStem = sanitizeCaptureFilename(opts.title || 'wireless_survey', '.json').replace(
    /\.[^.]+$/,
    ''
  );
  const filename = `${safeStem}_${stamp}.json`;
  return {
    id: `cap-wireless-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    filename,
    folder: '/captures/wireless',
    protocol: opts.protocol,
    dataKind: 'wireless-data',
    summary: opts.summary,
    timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
    sizeBytes: opts.payloadText.length,
    frequency: opts.frequency || (opts.channel ? `Ch ${opts.channel}` : '2.4 / 5 / 6 GHz'),
    sourceLabel: opts.sourceLabel || 'Platygotchi Wireless Data Recorder',
    framePreview: opts.payloadText.slice(0, 320),
    wiresharkFilter: opts.bssid ? `wlan.bssid == ${opts.bssid.toLowerCase()}` : 'wlan.fc.type == 0 || btle',
    educationalNotes: 'Structured wireless telemetry archived inside /captures/wireless.',
    ssid: opts.ssid,
    bssid: opts.bssid,
    channel: opts.channel,
    rssiDbm: opts.rssiDbm,
  };
}
