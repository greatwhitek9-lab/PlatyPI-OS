/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure `/captures` folder helpers: converts live or imported IEEE 802.11 / EAPOL
 * handshake captures into CaptureRecord items stored under `/captures`, manages
 * persistent multi-format export checkboxes (Wireshark .pcap + filters + JSON/CSV/MD),
 * and enforces PlatyPi's defensive guardrail against credential-cracking exports.
 */

import type { CaptureRecord, ExportFormatSelection } from '../data/seedData.ts';
import {
  buildPcapBytes,
  type DecodedPacket,
  type HandshakeSessionSummary,
} from './packetViewerEngine.ts';
import { formatCaptureExport, type ExportBundleItem } from './workbenchLogic.ts';
import { buildStandardPcapBytes } from './wifiAdapterLogic.ts';

export const CAPTURES_EXPORT_PREFS_STORAGE_KEY = 'platypi_captures_export_prefs_v1';
export const CAPTURES_AUTO_EXPORT_EVENT = 'platypi:captures-auto-export';

export interface CapturesFolderExportPrefs {
  autoExportOnCapture: boolean;
  formats: ExportFormatSelection;
}

export const DEFAULT_CAPTURES_EXPORT_PREFS: CapturesFolderExportPrefs = {
  autoExportOnCapture: false,
  formats: {
    wiresharkPcap: true,
    wiresharkFilter: true,
    jsonLog: true,
    csvTable: false,
    studyReport: false,
  },
};

export const DISALLOWED_CRACK_EXPORT_FORMATS = ['hashcat', 'hc22000', '22000', 'john', 'wpapcap2john', 'hccapx'] as const;

export function isDisallowedCrackFormat(formatName: string): boolean {
  const lower = formatName.trim().toLowerCase();
  return DISALLOWED_CRACK_EXPORT_FORMATS.some((blocked) => lower.includes(blocked));
}

export function normalizeExportFormatSelection(
  raw?: Partial<ExportFormatSelection> | null
): ExportFormatSelection {
  return {
    wiresharkPcap: raw?.wiresharkPcap ?? true,
    wiresharkFilter: raw?.wiresharkFilter ?? true,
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

export function resolvePcapBytesForCapture(record: CaptureRecord): {
  filename: string;
  bytes: Uint8Array;
} {
  const filename = record.filename.endsWith('.pcap')
    ? record.filename
    : record.filename.replace(/\.cap$/i, '.pcap');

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

  if (normalized.wiresharkPcap) {
    const { filename, bytes } = resolvePcapBytesForCapture(record);
    binaryFiles.push({ filename, bytes });
    labels.push('Wireshark Binary (.pcap)');
  }

  const textFiles = formatCaptureExport([record], {
    wiresharkFilter: normalized.wiresharkFilter,
    jsonLog: normalized.jsonLog,
    csvTable: normalized.csvTable,
    studyReport: normalized.studyReport,
  });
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

  const topSsid =
    handshakes.find((h) => h.ssid)?.ssid ??
    packets.find((p) => p.ssid && p.ssid !== '<hidden>')?.ssid ??
    null;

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
  };
}
