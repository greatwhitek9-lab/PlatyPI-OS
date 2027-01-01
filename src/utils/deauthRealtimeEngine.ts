/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Real-time defensive IEEE 802.11 Deauthentication (0x0C) & Disassociation (0x0A)
 * detection engine, automated alert logger, and binary PCAP snippet builder.
 * Strictly passive/defensive — zero transmission or injection capabilities.
 */

import {
  buildPcapBytes,
  LINKTYPE_IEEE802_11_RADIOTAP,
  type DecodedPacket,
} from './packetViewerEngine.ts';
import { getReasonCodeLabel, type InterferenceLevel } from './deauthDetectorLogic.ts';

export const DEAUTH_MONITOR_OPEN_EVENT = 'platypi:deauth-monitor-open';
export const DEAUTH_ALERTS_STORAGE_KEY = 'platypi_deauth_alert_log_v1';
export const MAX_LOCAL_ALERTS = 50;
export const MAX_SNIPPET_BYTES = 512 * 1024;
export const MAX_SNIPPET_FRAMES = 60;
const BROADCAST_MAC = 'ff:ff:ff:ff:ff:ff';

export interface DeauthMonitorOpenDetail {
  interfaceName?: string | null;
  adapterLabel?: string | null;
  currentMode?: string | null;
  autoStart?: boolean;
}

export function openDeauthMonitorWindow(detail?: DeauthMonitorOpenDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<DeauthMonitorOpenDetail>(DEAUTH_MONITOR_OPEN_EVENT, {
      detail: detail ?? {},
    })
  );
}

export interface RealDeauthFrameEvent {
  id: string;
  packetNumber: number;
  timestampSec: number;
  timestampMs: number;
  timestampIso: string;
  subtype: 'deauth' | 'disassoc';
  subtypeHex: '0x0C' | '0x0A';
  source: string;
  destination: string;
  bssid: string;
  ssidHint: string | null;
  isBroadcast: boolean;
  channel: number | null;
  rssiDbm: number | null;
  reasonCode: number | null;
  reasonLabel: string;
  rawPacket: DecodedPacket;
}

export interface RealDeauthBssidTally {
  bssid: string;
  ssidHint: string | null;
  channel: number | null;
  deauthCount: number;
  disassocCount: number;
  totalCount: number;
  broadcastCount: number;
  targetedCount: number;
  avgRssiDbm: number | null;
  dominantReasonCode: number | null;
  dominantReasonLabel: string;
  lastSeenIso: string;
}

export interface RealDeauthAssessment {
  level: InterferenceLevel;
  activeWarning: boolean;
  ratePerSec: number;
  recent1sCount: number;
  windowCount: number;
  windowDurationSec: number;
  deauthCountInWindow: number;
  disassocCountInWindow: number;
  broadcastCountInWindow: number;
  targetedCountInWindow: number;
  affectedBssid: string | null;
  affectedSsid: string | null;
  affectedChannel: number | null;
  dominantReasonCode: number | null;
  dominantReasonLabel: string | null;
  avgRssiDbm: number | null;
  headline: string;
  detail: string;
  recommendedActions: string[];
}

export interface DeauthAlertLogEntry {
  id: string;
  timestampIso: string;
  severity: Exclude<InterferenceLevel, 'clear'> | 'manual';
  sourceMode: 'live' | 'pcap-import' | 'manual';
  interfaceName: string;
  ratePerSec: number;
  thresholdPerSec: number;
  windowDurationSec: number;
  windowCount: number;
  deauthCount: number;
  disassocCount: number;
  broadcastCount: number;
  targetedCount: number;
  affectedBssid: string | null;
  affectedSsid: string | null;
  affectedChannel: number | null;
  dominantReasonCode: number | null;
  dominantReasonLabel: string | null;
  avgRssiDbm: number | null;
  summary: string;
  pcapSnippetFilename: string;
  pcapSnippetBytes: number;
  pcapSnippetPacketCount: number;
  pcapSnippetBase64?: string;
  serverDownloadUrl?: string;
  savedToHost?: boolean;
}

export interface DeauthRatePoint {
  tsMs: number;
  ratePerSec: number;
  level: InterferenceLevel;
  hits: number;
}

export function encodeUint8ArrayToBase64(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export function extractReasonCodeFromPacket(pkt: DecodedPacket): number | null {
  // Fast path: packetViewerEngine formats "(reason X)" in info
  const infoMatch = /\(reason\s+(\d+)\)/i.exec(pkt.info);
  if (infoMatch) {
    const parsed = Number.parseInt(infoMatch[1], 10);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 65535) return parsed;
  }
  // Fallback: inspect raw 802.11 frame bytes directly
  const raw = pkt.rawBytes;
  if (!raw || raw.length < 26) return null;
  let frameStart = 0;
  if (pkt.linkType === LINKTYPE_IEEE802_11_RADIOTAP) {
    if (raw.length < 8 || raw[0] !== 0) return null;
    const rtLen = raw[2] | (raw[3] << 8);
    if (rtLen < 8 || rtLen + 26 > raw.length) return null;
    frameStart = rtLen;
  }
  const code = raw[frameStart + 24] | (raw[frameStart + 25] << 8);
  return Number.isFinite(code) ? code : null;
}

/**
 * Extracts real IEEE 802.11 Deauthentication (0x0C) and Disassociation (0x0A)
 * events from decoded libpcap packets, attaching observed SSID hints from beacons
 * in the same capture batch.
 */
export function extractDeauthEventsFromPackets(
  packets: DecodedPacket[],
  idPrefix = 'live'
): RealDeauthFrameEvent[] {
  const ssidByBssid = new Map<string, string>();
  for (const p of packets) {
    if (p.bssid && p.ssid && p.ssid !== '<hidden>') {
      const key = p.bssid.toLowerCase();
      if (!ssidByBssid.has(key)) ssidByBssid.set(key, p.ssid);
    }
  }

  const events: RealDeauthFrameEvent[] = [];
  for (const pkt of packets) {
    if (pkt.category !== 'deauth') continue;
    const isDisassoc = /disassoc/i.test(pkt.frameTypeLabel);
    const subtype: 'deauth' | 'disassoc' = isDisassoc ? 'disassoc' : 'deauth';
    const bssid = (pkt.bssid ?? pkt.source ?? 'unknown').toLowerCase();
    const dstLower = (pkt.destination ?? '').toLowerCase();
    const reasonCode = extractReasonCodeFromPacket(pkt);
    const tsSec = Number.isFinite(pkt.timestampSec) && pkt.timestampSec > 0
      ? pkt.timestampSec
      : Date.now() / 1000;
    const tsMs = Math.round(tsSec * 1000);

    events.push({
      id: `${idPrefix}-${pkt.number}-${tsMs}`,
      packetNumber: pkt.number,
      timestampSec: tsSec,
      timestampMs: tsMs,
      timestampIso: new Date(tsMs).toISOString(),
      subtype,
      subtypeHex: isDisassoc ? '0x0A' : '0x0C',
      source: (pkt.source || '—').toUpperCase(),
      destination: (pkt.destination || '—').toUpperCase(),
      bssid: bssid.toUpperCase(),
      ssidHint: ssidByBssid.get(bssid) ?? pkt.ssid ?? null,
      isBroadcast: dstLower === BROADCAST_MAC,
      channel: pkt.channel,
      rssiDbm: pkt.rssiDbm,
      reasonCode,
      reasonLabel: getReasonCodeLabel(reasonCode),
      rawPacket: pkt,
    });
  }
  return events;
}

export function buildRealBssidTallies(events: RealDeauthFrameEvent[]): RealDeauthBssidTally[] {
  const byBssid = new Map<
    string,
    {
      tally: RealDeauthBssidTally;
      rssiSum: number;
      rssiCount: number;
      reasonCounts: Map<number, number>;
    }
  >();

  for (const ev of events) {
    const key = ev.bssid.toUpperCase();
    let entry = byBssid.get(key);
    if (!entry) {
      entry = {
        tally: {
          bssid: key,
          ssidHint: ev.ssidHint,
          channel: ev.channel,
          deauthCount: 0,
          disassocCount: 0,
          totalCount: 0,
          broadcastCount: 0,
          targetedCount: 0,
          avgRssiDbm: null,
          dominantReasonCode: ev.reasonCode,
          dominantReasonLabel: ev.reasonLabel,
          lastSeenIso: ev.timestampIso,
        },
        rssiSum: 0,
        rssiCount: 0,
        reasonCounts: new Map<number, number>(),
      };
      byBssid.set(key, entry);
    }

    entry.tally.totalCount += 1;
    if (ev.subtype === 'deauth') entry.tally.deauthCount += 1;
    else entry.tally.disassocCount += 1;
    if (ev.isBroadcast) entry.tally.broadcastCount += 1;
    else entry.tally.targetedCount += 1;
    if (!entry.tally.ssidHint && ev.ssidHint) entry.tally.ssidHint = ev.ssidHint;
    if (!entry.tally.channel && ev.channel) entry.tally.channel = ev.channel;
    if (ev.timestampIso > entry.tally.lastSeenIso) entry.tally.lastSeenIso = ev.timestampIso;
    if (typeof ev.rssiDbm === 'number' && Number.isFinite(ev.rssiDbm)) {
      entry.rssiSum += ev.rssiDbm;
      entry.rssiCount += 1;
    }
    if (ev.reasonCode !== null) {
      entry.reasonCounts.set(ev.reasonCode, (entry.reasonCounts.get(ev.reasonCode) ?? 0) + 1);
    }
  }

  return Array.from(byBssid.values())
    .map((item) => {
      let bestReason: number | null = null;
      let bestReasonCount = -1;
      for (const [code, count] of item.reasonCounts.entries()) {
        if (count > bestReasonCount) {
          bestReason = code;
          bestReasonCount = count;
        }
      }
      return {
        ...item.tally,
        avgRssiDbm: item.rssiCount > 0 ? Math.round(item.rssiSum / item.rssiCount) : null,
        dominantReasonCode: bestReason,
        dominantReasonLabel: bestReason !== null ? getReasonCodeLabel(bestReason) : 'Unspecified',
      };
    })
    .sort((a, b) => b.totalCount - a.totalCount);
}

function buildDefenseRecommendations(
  level: InterferenceLevel,
  dominantReasonCode: number | null,
  affectedChannel: number | null
): string[] {
  if (level === 'clear') {
    return [
      'Enforce WPA3-SAE or mandatory 802.11w Protected Management Frames (PMF) on managed APs.',
      'Keep passive alert logging active to capture PCAP snippets if a burst occurs.',
    ];
  }
  const actions = [
    'Enable WPA3-SAE or mandatory 802.11w PMF so clients drop spoofed 0x0C/0x0A frames.',
  ];
  if (affectedChannel !== null && affectedChannel <= 14) {
    actions.push(
      `Consider moving critical clients off 2.4 GHz Ch ${affectedChannel} onto 5/6 GHz channels with PMF.`
    );
  } else {
    actions.push(
      'Compare RSSI of alert frames against legitimate AP beacons to detect spoofed transmitters.'
    );
  }
  if (dominantReasonCode === 7 || dominantReasonCode === 2 || dominantReasonCode === 6) {
    actions.push(
      'Inspect the saved .pcap snippet in Wireshark with filter: wlan.fc.type_subtype == 0x0c || wlan.fc.type_subtype == 0x0a.'
    );
  }
  return actions;
}

export function evaluateRealDeauthWindow(params: {
  events: RealDeauthFrameEvent[];
  thresholdPerSec: number;
  windowDurationSec: number;
  nowMs: number;
}): RealDeauthAssessment {
  const { events, thresholdPerSec, windowDurationSec, nowMs } = params;
  const safeThreshold = Math.max(1, Math.round(thresholdPerSec));
  const safeWindowSec = Math.max(1, Math.round(windowDurationSec));
  const windowCutoffMs = nowMs - safeWindowSec * 1000;
  const recent1sCutoffMs = nowMs - 1000;

  const inWindow = events.filter((e) => e.timestampMs >= windowCutoffMs && e.timestampMs <= nowMs + 2000);
  const recent1sCount = inWindow.filter((e) => e.timestampMs >= recent1sCutoffMs).length;
  const avgRate = inWindow.length / safeWindowSec;
  const ratePerSec = Math.round(Math.max(recent1sCount, avgRate) * 10) / 10;

  let deauthCountInWindow = 0;
  let disassocCountInWindow = 0;
  let broadcastCountInWindow = 0;
  let targetedCountInWindow = 0;
  for (const ev of inWindow) {
    if (ev.subtype === 'deauth') deauthCountInWindow += 1;
    else disassocCountInWindow += 1;
    if (ev.isBroadcast) broadcastCountInWindow += 1;
    else targetedCountInWindow += 1;
  }

  const tallies = buildRealBssidTallies(inWindow);
  const topSource = tallies[0] ?? null;

  let level: InterferenceLevel = 'clear';
  if (ratePerSec >= safeThreshold * 2.5 || avgRate >= safeThreshold * 1.5) {
    level = 'critical';
  } else if (ratePerSec >= safeThreshold) {
    level = 'elevated';
  }

  const activeWarning = level !== 'clear';
  const affectedBssid = activeWarning && topSource ? topSource.bssid : null;
  const affectedSsid = activeWarning && topSource ? topSource.ssidHint : null;
  const affectedChannel = activeWarning && topSource ? topSource.channel : null;
  const dominantReasonCode = activeWarning && topSource ? topSource.dominantReasonCode : null;
  const dominantReasonLabel = activeWarning && topSource ? topSource.dominantReasonLabel : null;
  const avgRssiDbm = activeWarning && topSource ? topSource.avgRssiDbm : null;

  let headline = 'CLEAR · Normal Airspace';
  let detail =
    inWindow.length === 0
      ? `No 0x0C deauthentication or 0x0A disassociation frames observed in the last ${safeWindowSec}s.`
      : `Observed ${inWindow.length} deauth/disassoc frame(s) in the last ${safeWindowSec}s (${ratePerSec.toFixed(1)}/s), below the ${safeThreshold}/s alert threshold.`;

  if (level === 'critical') {
    headline = `CRITICAL DEAUTH FLOOD · ${ratePerSec.toFixed(1)} frames/s`;
    detail = `Sustained deauth/disassoc activity (${ratePerSec.toFixed(1)}/s) strongly exceeds the ${safeThreshold}/s threshold on ${affectedSsid ?? affectedBssid ?? 'observed AP'}${affectedChannel ? ` (Ch ${affectedChannel})` : ''}.`;
  } else if (level === 'elevated') {
    headline = `DEAUTH ALERT · Elevated Burst (${ratePerSec.toFixed(1)} frames/s)`;
    detail = `Observed 0x0C/0x0A rate reached ${ratePerSec.toFixed(1)}/s (threshold ${safeThreshold}/s) targeting ${affectedSsid ?? affectedBssid ?? 'observed AP'}${affectedChannel ? ` (Ch ${affectedChannel})` : ''}.`;
  }

  return {
    level,
    activeWarning,
    ratePerSec,
    recent1sCount,
    windowCount: inWindow.length,
    windowDurationSec: safeWindowSec,
    deauthCountInWindow,
    disassocCountInWindow,
    broadcastCountInWindow,
    targetedCountInWindow,
    affectedBssid,
    affectedSsid,
    affectedChannel,
    dominantReasonCode,
    dominantReasonLabel,
    avgRssiDbm,
    headline,
    detail,
    recommendedActions: buildDefenseRecommendations(level, dominantReasonCode, affectedChannel),
  };
}

export function shouldEmitAutomatedAlert(params: {
  lastAlertAtMs: number;
  nowMs: number;
  level: InterferenceLevel;
  prevLevel: InterferenceLevel;
  cooldownMs: number;
}): boolean {
  const { lastAlertAtMs, nowMs, level, prevLevel, cooldownMs } = params;
  if (level === 'clear') return false;
  if (lastAlertAtMs <= 0) return true;
  if (level === 'critical' && prevLevel !== 'critical') return true;
  return nowMs - lastAlertAtMs >= Math.max(1000, cooldownMs);
}

/**
 * Builds a valid classic libpcap (.pcap) binary snippet containing the triggering
 * deauth/disassoc frames plus optional beacon/management context frames for BSSID/SSID attribution.
 */
export function buildDeauthPcapSnippet(params: {
  triggerEvents: RealDeauthFrameEvent[];
  contextPackets?: DecodedPacket[];
  maxFrames?: number;
  maxBytes?: number;
}): { bytes: Uint8Array; packetCount: number; linkType: number } {
  const maxFrames = Math.max(1, Math.min(200, params.maxFrames ?? MAX_SNIPPET_FRAMES));
  const maxBytes = Math.max(1024, Math.min(MAX_SNIPPET_BYTES, params.maxBytes ?? MAX_SNIPPET_BYTES));

  const seenKeys = new Set<string>();
  const collected: DecodedPacket[] = [];

  const targetBssids = new Set(
    params.triggerEvents.map((e) => e.bssid.toLowerCase()).filter(Boolean)
  );

  // Prioritize triggering deauth/disassoc frames first
  for (const ev of params.triggerEvents) {
    if (!ev.rawPacket.rawBytes || ev.rawPacket.rawBytes.length === 0) continue;
    const key = `${ev.packetNumber}:${ev.timestampMs}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    collected.push(ev.rawPacket);
    if (collected.length >= maxFrames) break;
  }

  // Include matching beacons / probe responses so Wireshark displays SSID names
  if (collected.length < maxFrames && params.contextPackets) {
    const beacons = params.contextPackets.filter(
      (p) =>
        p.rawBytes &&
        p.rawBytes.length > 0 &&
        p.category === 'management' &&
        (p.frameTypeLabel === 'Beacon' || p.frameTypeLabel === 'Probe Resp') &&
        (!p.bssid || targetBssids.size === 0 || targetBssids.has(p.bssid.toLowerCase()))
    );
    const seenBeacons = new Set<string>();
    for (const b of beacons) {
      const bKey = (b.bssid ?? b.source).toLowerCase();
      if (seenBeacons.has(bKey)) continue;
      seenBeacons.add(bKey);
      const pktKey = `${b.number}:${Math.round(b.timestampSec * 1000)}`;
      if (seenKeys.has(pktKey)) continue;
      seenKeys.add(pktKey);
      collected.push(b);
      if (collected.length >= maxFrames) break;
    }
  }

  // Sort chronologically for clean Wireshark inspection
  collected.sort((a, b) => a.timestampSec - b.timestampSec);

  const linkType = collected[0]?.linkType ?? LINKTYPE_IEEE802_11_RADIOTAP;
  let bytes = buildPcapBytes(collected, linkType);
  let trimmed = collected;
  while (bytes.length > maxBytes && trimmed.length > 1) {
    trimmed = trimmed.slice(0, trimmed.length - 1);
    bytes = buildPcapBytes(trimmed, linkType);
  }
  return { bytes, packetCount: trimmed.length, linkType };
}

export function sanitizeSnippetFilename(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_').slice(0, 72);
  if (!cleaned) return `deauth-snippet-${Date.now()}.pcap`;
  return cleaned.endsWith('.pcap') ? cleaned : `${cleaned}.pcap`;
}

export function createDeauthAlertLogEntry(params: {
  assessment: RealDeauthAssessment;
  triggerEvents: RealDeauthFrameEvent[];
  contextPackets?: DecodedPacket[];
  interfaceName: string;
  thresholdPerSec: number;
  sourceMode: 'live' | 'pcap-import' | 'manual';
  now?: Date;
  includeBase64?: boolean;
}): DeauthAlertLogEntry {
  const now = params.now ?? new Date();
  const stampSlug = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const randSuffix = Math.floor(Math.random() * 0xffff)
    .toString(16)
    .padStart(4, '0');
  const severity: DeauthAlertLogEntry['severity'] =
    params.sourceMode === 'manual'
      ? 'manual'
      : params.assessment.level === 'critical'
      ? 'critical'
      : 'elevated';
  const id = `deauth-${severity}-${stampSlug}-${randSuffix}`;
  const safeIface = (params.interfaceName || 'wlan').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 20);
  const filename = sanitizeSnippetFilename(`platypi-deauth-${severity}-${safeIface}-${stampSlug}.pcap`);

  const snippet = buildDeauthPcapSnippet({
    triggerEvents: params.triggerEvents,
    contextPackets: params.contextPackets,
  });

  const targetDesc =
    params.assessment.affectedSsid ||
    params.assessment.affectedBssid ||
    params.triggerEvents[0]?.bssid ||
    'unknown BSSID';
  const channelDesc = params.assessment.affectedChannel ?? params.triggerEvents[0]?.channel ?? null;
  const reasonDesc =
    params.assessment.dominantReasonLabel || params.triggerEvents[0]?.reasonLabel || null;

  const summary =
    params.sourceMode === 'manual'
      ? `Manual PCAP snippet saved (${snippet.packetCount} frames) on ${targetDesc}${channelDesc ? ` Ch ${channelDesc}` : ''}`
      : `${severity.toUpperCase()} deauth spike (${params.assessment.ratePerSec.toFixed(1)}/s) on ${targetDesc}${channelDesc ? ` Ch ${channelDesc}` : ''}${reasonDesc ? ` · ${reasonDesc}` : ''}`;

  return {
    id,
    timestampIso: now.toISOString(),
    severity,
    sourceMode: params.sourceMode,
    interfaceName: params.interfaceName || 'unknown',
    ratePerSec: params.assessment.ratePerSec,
    thresholdPerSec: params.thresholdPerSec,
    windowDurationSec: params.assessment.windowDurationSec,
    windowCount: params.assessment.windowCount || params.triggerEvents.length,
    deauthCount:
      params.assessment.deauthCountInWindow ||
      params.triggerEvents.filter((e) => e.subtype === 'deauth').length,
    disassocCount:
      params.assessment.disassocCountInWindow ||
      params.triggerEvents.filter((e) => e.subtype === 'disassoc').length,
    broadcastCount:
      params.assessment.broadcastCountInWindow ||
      params.triggerEvents.filter((e) => e.isBroadcast).length,
    targetedCount:
      params.assessment.targetedCountInWindow ||
      params.triggerEvents.filter((e) => !e.isBroadcast).length,
    affectedBssid: params.assessment.affectedBssid ?? params.triggerEvents[0]?.bssid ?? null,
    affectedSsid: params.assessment.affectedSsid ?? params.triggerEvents[0]?.ssidHint ?? null,
    affectedChannel: channelDesc,
    dominantReasonCode:
      params.assessment.dominantReasonCode ?? params.triggerEvents[0]?.reasonCode ?? null,
    dominantReasonLabel: reasonDesc,
    avgRssiDbm: params.assessment.avgRssiDbm ?? params.triggerEvents[0]?.rssiDbm ?? null,
    summary,
    pcapSnippetFilename: filename,
    pcapSnippetBytes: snippet.bytes.length,
    pcapSnippetPacketCount: snippet.packetCount,
    pcapSnippetBase64:
      params.includeBase64 !== false && snippet.bytes.length > 0
        ? encodeUint8ArrayToBase64(snippet.bytes)
        : undefined,
  };
}

export function loadLocalDeauthAlerts(): DeauthAlertLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DEAUTH_ALERTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_LOCAL_ALERTS) : [];
  } catch {
    return [];
  }
}

export function saveLocalDeauthAlerts(alerts: DeauthAlertLogEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    // Keep snippet base64 under a 1.5 MB localStorage budget so browser quota never throws
    let budget = 1_500_000;
    const trimmed = alerts.slice(0, MAX_LOCAL_ALERTS).map((entry) => {
      const b64 = entry.pcapSnippetBase64;
      if (b64 && b64.length <= budget) {
        budget -= b64.length;
        return entry;
      }
      return { ...entry, pcapSnippetBase64: undefined };
    });
    window.localStorage.setItem(DEAUTH_ALERTS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Fallback: strip base64 snippets and save metadata only
    try {
      const metaOnly = alerts
        .slice(0, MAX_LOCAL_ALERTS)
        .map((e) => ({ ...e, pcapSnippetBase64: undefined }));
      window.localStorage.setItem(DEAUTH_ALERTS_STORAGE_KEY, JSON.stringify(metaOnly));
    } catch {
      /* ignore quota failures */
    }
  }
}

export function exportDeauthAlertsCsv(alerts: DeauthAlertLogEntry[]): string {
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    'id',
    'timestamp_iso',
    'severity',
    'source_mode',
    'interface',
    'rate_per_sec',
    'threshold_per_sec',
    'deauth_count',
    'disassoc_count',
    'broadcast_count',
    'targeted_count',
    'affected_bssid',
    'affected_ssid',
    'channel',
    'reason_code',
    'avg_rssi_dbm',
    'pcap_snippet_file',
    'pcap_snippet_packets',
    'pcap_snippet_bytes',
    'summary',
  ].join(',');

  const rows = alerts.map((a) =>
    [
      a.id,
      a.timestampIso,
      a.severity,
      a.sourceMode,
      a.interfaceName,
      a.ratePerSec,
      a.thresholdPerSec,
      a.deauthCount,
      a.disassocCount,
      a.broadcastCount,
      a.targetedCount,
      a.affectedBssid ?? '',
      a.affectedSsid ?? '',
      a.affectedChannel ?? '',
      a.dominantReasonCode ?? '',
      a.avgRssiDbm ?? '',
      a.pcapSnippetFilename,
      a.pcapSnippetPacketCount,
      a.pcapSnippetBytes,
      a.summary,
    ]
      .map(esc)
      .join(',')
  );

  return [header, ...rows].join('\n');
}
