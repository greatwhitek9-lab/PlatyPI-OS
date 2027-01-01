/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure IEEE 802.11 / Wi-Fi AP real-time packet sniffer engine:
 * decodes and builds IEEE 802.11 Beacon, Probe, Auth, Assoc, EAPOL M1-M4
 * handshake, and Deauth frames, aggregates live AP/BSSID state, parses
 * host `/api/live/wifi-scan` & raw hex/tshark/tcpdump feeds, and packages
 * captures into valid libpcap (DLT_IEEE802_11 = 105) for `/captures`.
 */

import type { CaptureRecord } from '../data/seedData.ts';
import { encodeUint8ArrayToBase64 } from './capturesFolderEngine.ts';
import { buildPcapBytes, type DecodedPacket } from './packetViewerEngine.ts';

export type WifiFrameKind =
  | 'BEACON'
  | 'PROBE_REQ'
  | 'PROBE_RESP'
  | 'AUTH'
  | 'ASSOC_REQ'
  | 'EAPOL_M1'
  | 'EAPOL_M2'
  | 'EAPOL_M3'
  | 'EAPOL_M4'
  | 'DEAUTH'
  | 'DISASSOC'
  | 'DATA';

export type WifiSnifferCategory = 'management' | 'handshake' | 'deauth' | 'data';

export type WifiSnifferSource =
  | 'host-wifi-scan'
  | 'host-tshark'
  | '80211-test-burst'
  | 'hex-ingest';

export interface WifiInformationElement {
  tagId: number;
  tagHex: string;
  tagName: string;
  length: number;
  decoded: string;
}

export interface WifiSnifferPacket {
  id: string;
  seq: number;
  timestampIso: string;
  relativeMs: number;
  frameKind: WifiFrameKind;
  category: WifiSnifferCategory;
  bssid: string;
  sourceMac: string;
  destMac: string;
  ssid: string;
  channel: number;
  freqMhz: number;
  band: '2.4 GHz' | '5 GHz' | '6 GHz';
  rssiDbm: number | null;
  security: string;
  eapolMessageNumber?: 1 | 2 | 3 | 4;
  rawBytes: number[];
  rawHex: string;
  byteLength: number;
  infoElements: WifiInformationElement[];
  decodedSummary: string;
  source: WifiSnifferSource;
}

export interface WifiSnifferApSummary {
  bssid: string;
  ssid: string;
  channel: number;
  band: '2.4 GHz' | '5 GHz' | '6 GHz';
  freqMhz: number;
  security: string;
  vendorHint: string;
  peakRssiDbm: number | null;
  lastRssiDbm: number | null;
  frameCount: number;
  beaconCount: number;
  handshakeCount: number;
  eapolMessages: number[];
  hasCompleteHandshake: boolean;
  hasPairwiseHandshake: boolean;
  deauthCount: number;
  lastSeenIso: string;
}

export interface WifiSnifferFilter {
  category: 'all' | WifiSnifferCategory;
  channel: 'all' | number;
  selectedBssid: string | null;
  query: string;
}

export interface WifiSnifferStats {
  totalCount: number;
  beaconCount: number;
  handshakeCount: number;
  deauthCount: number;
  apCount: number;
  totalBytes: number;
  avgRssiDbm: number | null;
}

export interface WifiHexAsciiRow {
  offsetHex: string;
  hexCols: string;
  ascii: string;
}

export interface LiveWifiScanDetectionLike {
  ssid?: string;
  bssid?: string;
  channel?: number;
  band?: string;
  rssiDbm?: number;
  security?: string;
}

const OUI_VENDOR_HINTS: Record<string, string> = {
  '00:11:22': 'Cisco / Meraki Lab',
  '02:50:4C': 'PlatyPi AP Target',
  '18:E8:29': 'Ubiquiti UniFi',
  '24:5E:BE': 'Raspberry Pi / Broadcom',
  '3C:84:6A': 'TP-Link',
  'A0:36:BC': 'ASUSTek',
  'B8:27:EB': 'Raspberry Pi',
  'D8:3A:DD': 'Raspberry Pi 5',
  'DC:A6:32': 'Raspberry Pi',
  'E4:5F:01': 'Raspberry Pi',
  'F0:9F:C2': 'Ubiquiti',
};

const IE_TAG_NAMES: Record<number, string> = {
  0x00: 'SSID',
  0x01: 'Supported Rates',
  0x03: 'DS Parameter Set (Channel)',
  0x05: 'TIM',
  0x07: 'Country Info',
  0x2d: 'HT Capabilities',
  0x30: 'RSN Information (WPA2/WPA3)',
  0x32: 'Extended Supported Rates',
  0x7f: 'Extended Capabilities',
  0xdd: 'Vendor Specific',
};

export function normalizeMacAddress(raw: string | null | undefined, fallback = '02:50:4C:00:00:01'): string {
  const hex = String(raw || '')
    .replace(/[^0-9a-fA-F]/g, '')
    .toUpperCase();
  if (hex.length < 12) return fallback;
  return `${hex.slice(0, 2)}:${hex.slice(2, 4)}:${hex.slice(4, 6)}:${hex.slice(6, 8)}:${hex.slice(8, 10)}:${hex.slice(10, 12)}`;
}

export function macToBytes(mac: string): number[] {
  const norm = normalizeMacAddress(mac);
  return norm.split(':').map((part) => Number.parseInt(part, 16) & 0xff);
}

export function bytesToMac(bytes: number[], offset: number): string {
  if (offset + 6 > bytes.length) return '00:00:00:00:00:00';
  return bytes
    .slice(offset, offset + 6)
    .map((b) => (b & 0xff).toString(16).padStart(2, '0').toUpperCase())
    .join(':');
}

export function inferOuiVendorHint(mac: string): string {
  const prefix = normalizeMacAddress(mac).slice(0, 8);
  return OUI_VENDOR_HINTS[prefix] ?? 'IEEE 802.11 Radio';
}

export function channelToFreqAndBand(
  channel: number,
  bandHint?: string
): { channel: number; freqMhz: number; band: '2.4 GHz' | '5 GHz' | '6 GHz' } {
  const ch = Number.isFinite(channel) && channel > 0 ? Math.round(channel) : 6;
  const hintLower = String(bandHint || '').toLowerCase();
  if (hintLower.includes('6')) {
    return { channel: ch, freqMhz: 5950 + ch * 5, band: '6 GHz' };
  }
  if (ch >= 1 && ch <= 14) {
    const freqMhz = ch === 14 ? 2484 : 2407 + ch * 5;
    return { channel: ch, freqMhz, band: '2.4 GHz' };
  }
  if (ch >= 32 && ch <= 177) {
    return { channel: ch, freqMhz: 5000 + ch * 5, band: '5 GHz' };
  }
  return { channel: ch, freqMhz: 5950 + ch * 5, band: '6 GHz' };
}

export function formatWifiBytesToHex(bytes: number[]): string {
  return bytes.map((b) => (b & 0xff).toString(16).padStart(2, '0').toUpperCase()).join(' ');
}

export function formatWifiHexAsciiRows(bytes: number[], cols = 8): WifiHexAsciiRow[] {
  const rows: WifiHexAsciiRow[] = [];
  for (let i = 0; i < bytes.length; i += cols) {
    const slice = bytes.slice(i, i + cols);
    const offsetHex = i.toString(16).padStart(4, '0').toUpperCase();
    const hexCols = slice
      .map((b) => (b & 0xff).toString(16).padStart(2, '0').toUpperCase())
      .join(' ')
      .padEnd(cols * 3 - 1, ' ');
    const ascii = slice
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
      .join('');
    rows.push({ offsetHex, hexCols, ascii });
  }
  return rows;
}

export function buildBeaconRawBytes(opts: {
  bssid: string;
  ssid: string;
  channel: number;
  security?: string;
}): number[] {
  const bssidBytes = macToBytes(opts.bssid);
  const ssidBytes = Array.from(new TextEncoder().encode(opts.ssid || '')).slice(0, 32);
  const isOpen = (opts.security || '').toLowerCase().includes('open');
  const isWpa3 = (opts.security || '').toLowerCase().includes('wpa3');

  // 24-byte IEEE 802.11 Beacon Management Header + 12-byte fixed params (36 bytes total)
  const header = [
    0x80, 0x00, // Frame Control: Management / Beacon
    0x00, 0x00, // Duration
    0xff, 0xff, 0xff, 0xff, 0xff, 0xff, // Dest: Broadcast
    ...bssidBytes, // Source
    ...bssidBytes, // BSSID
    0x10, 0x00, // Sequence Control
    // Fixed parameters: 8B Timestamp, 2B Beacon Interval (100 TU), 2B Capability Info
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x64, 0x00,
    isOpen ? 0x01 : 0x11, 0x04,
  ];

  const ies: number[] = [
    0x00, ssidBytes.length, ...ssidBytes, // Tag 0: SSID
    0x01, 0x04, 0x82, 0x84, 0x8b, 0x96, // Tag 1: Supported Rates
    0x03, 0x01, Math.max(1, Math.min(233, Math.round(opts.channel || 6))), // Tag 3: DS Channel
  ];

  if (!isOpen) {
    // Tag 48 (0x30): RSN Information IE (WPA2-PSK CCMP or WPA3-SAE AKM 0x08)
    const akmSuiteByte = isWpa3 ? 0x08 : 0x02;
    ies.push(
      0x30, 0x14,
      0x01, 0x00, // Version 1
      0x00, 0x0f, 0xac, 0x04, // Group cipher: CCMP
      0x01, 0x00, 0x00, 0x0f, 0xac, 0x04, // Pairwise cipher: CCMP
      0x01, 0x00, 0x00, 0x0f, 0xac, akmSuiteByte, // AKM Suite
      isWpa3 ? 0xc0 : 0x00, 0x00 // RSN Capabilities (MFP required for SAE)
    );
  }

  return [...header, ...ies];
}

export function buildEapolHandshakeRawBytes(opts: {
  bssid: string;
  stationMac: string;
  messageNumber: 1 | 2 | 3 | 4;
}): number[] {
  const bssidBytes = macToBytes(opts.bssid);
  const staBytes = macToBytes(opts.stationMac);
  const fromAp = opts.messageNumber === 1 || opts.messageNumber === 3;
  const dest = fromAp ? staBytes : bssidBytes;
  const src = fromAp ? bssidBytes : staBytes;

  // 24-byte 802.11 Data frame (ToDS/FromDS flag)
  const macHdr = [
    0x08, fromAp ? 0x02 : 0x01, // Frame control: Data, FromDS or ToDS
    0x2c, 0x00,
    ...dest,
    ...bssidBytes,
    ...src,
    0x20, 0x00,
  ];
  // 8-byte LLC/SNAP header with EtherType 0x888E (EAPOL)
  const llcSnap = [0xaa, 0xaa, 0x03, 0x00, 0x00, 0x00, 0x88, 0x8e];
  // KeyInfo flags:
  // M1: KeyType(8) + Ack(0x80) = 0x008a
  // M2: KeyType(8) + MIC(0x100) = 0x010a
  // M3: KeyType(8) + Install(0x40) + Ack(0x80) + MIC(0x100) + Secure(0x200) = 0x13ca
  // M4: KeyType(8) + MIC(0x100) + Secure(0x200) = 0x030a
  const keyInfoHi = opts.messageNumber === 1 ? 0x00 : opts.messageNumber === 2 ? 0x01 : opts.messageNumber === 3 ? 0x13 : 0x03;
  const keyInfoLo = opts.messageNumber === 1 ? 0x8a : opts.messageNumber === 3 ? 0xca : 0x0a;
  const nonceFill = opts.messageNumber === 1 || opts.messageNumber === 3 ? 0xa1 : 0xb2;
  const micFill = opts.messageNumber === 1 ? 0x00 : 0x4f;

  const eapolKeyPayload = [
    0x02, 0x03, 0x00, 0x5f, // 802.1X v2, EAPOL-Key, len 95
    0x02, // Descriptor type: RSN
    keyInfoHi, keyInfoLo,
    0x00, 0x10, // Key len 16
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, opts.messageNumber <= 2 ? 0x01 : 0x02, // Replay counter
    ...Array.from({ length: 16 }, (_, i) => (nonceFill + i) & 0xff), // Nonce prefix (16B compact demo)
    ...Array.from({ length: 16 }, () => 0x00), // Key IV
    ...Array.from({ length: 8 }, (_, i) => (micFill ? (micFill + i) & 0xff : 0x00)), // MIC sample
  ];

  return [...macHdr, ...llcSnap, ...eapolKeyPayload];
}

export function buildDeauthRawBytes(opts: {
  bssid: string;
  targetMac: string;
  reasonCode?: number;
}): number[] {
  const bssidBytes = macToBytes(opts.bssid);
  const targetBytes = macToBytes(opts.targetMac);
  const reason = opts.reasonCode ?? 7;
  return [
    0xc0, 0x00, // Frame Control: Management / Deauth (subtype 0x0c)
    0x3a, 0x01,
    ...targetBytes,
    ...bssidBytes,
    ...bssidBytes,
    0x30, 0x00,
    reason & 0xff, (reason >> 8) & 0xff,
  ];
}

export function parseInformationElements(ieBytes: number[]): WifiInformationElement[] {
  const items: WifiInformationElement[] = [];
  let cursor = 0;
  while (cursor + 2 <= ieBytes.length) {
    const tagId = ieBytes[cursor] & 0xff;
    const len = ieBytes[cursor + 1] & 0xff;
    if (cursor + 2 + len > ieBytes.length) break;
    const payload = ieBytes.slice(cursor + 2, cursor + 2 + len);
    const tagHex = `0x${tagId.toString(16).padStart(2, '0').toUpperCase()}`;
    const tagName = IE_TAG_NAMES[tagId] ?? `Tag ${tagId}`;
    let decoded = formatWifiBytesToHex(payload);

    if (tagId === 0x00) {
      const str = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(payload)).trim();
      decoded = str ? `"${str}"` : '<hidden>';
    } else if (tagId === 0x03 && payload.length >= 1) {
      decoded = `Channel ${payload[0]}`;
    } else if (tagId === 0x30 && payload.length >= 18) {
      const akm = payload[17];
      decoded = akm === 0x08 ? 'WPA3-SAE (CCMP + MFP)' : akm === 0x01 ? 'WPA2-Enterprise (802.1X)' : 'WPA2-PSK (CCMP)';
    } else if (tagId === 0x01) {
      const rates = payload.map((r) => `${((r & 0x7f) * 0.5).toFixed(1)}M`).join(', ');
      decoded = rates;
    }

    items.push({ tagId, tagHex, tagName, length: len, decoded });
    cursor += 2 + len;
  }
  return items;
}

export function parse80211FrameBytes(
  rawBytesInput: number[],
  opts: {
    seq: number;
    timestampIso?: string;
    relativeMs?: number;
    rssiDbm?: number | null;
    channelHint?: number;
    bandHint?: string;
    ssidHint?: string;
    securityHint?: string;
    source: WifiSnifferSource;
  }
): WifiSnifferPacket {
  let bytes = rawBytesInput.map((b) => b & 0xff);
  // Strip Radiotap header if present (v0 + pad0 + little-endian length)
  if (bytes.length >= 12 && bytes[0] === 0x00 && bytes[1] === 0x00) {
    const rtLen = bytes[2] | (bytes[3] << 8);
    if (rtLen >= 8 && rtLen + 10 <= bytes.length) {
      bytes = bytes.slice(rtLen);
    }
  }

  const timestampIso = opts.timestampIso ?? new Date().toISOString();
  const relativeMs = opts.relativeMs ?? 0;

  const fc0 = bytes[0] ?? 0;
  const fc1 = bytes[1] ?? 0;
  const frameType = (fc0 >> 2) & 0x03; // 0 = mgmt, 1 = ctrl, 2 = data
  const subtype = (fc0 >> 4) & 0x0f;

  const addr1 = bytes.length >= 10 ? bytesToMac(bytes, 4) : 'FF:FF:FF:FF:FF:FF';
  const addr2 = bytes.length >= 16 ? bytesToMac(bytes, 10) : '02:50:4C:00:00:01';
  const addr3 = bytes.length >= 22 ? bytesToMac(bytes, 16) : addr2;

  const toDs = Boolean(fc1 & 0x01);
  const fromDs = Boolean(fc1 & 0x02);

  let bssid = addr3;
  let sourceMac = addr2;
  let destMac = addr1;

  if (frameType === 2) {
    if (fromDs && !toDs) {
      bssid = addr2;
      sourceMac = addr3;
      destMac = addr1;
    } else if (!fromDs && toDs) {
      bssid = addr1;
      sourceMac = addr2;
      destMac = addr3;
    }
  }

  let frameKind: WifiFrameKind = 'DATA';
  let category: WifiSnifferCategory = 'data';
  let infoElements: WifiInformationElement[] = [];
  let ssid = opts.ssidHint ?? '';
  let parsedChannel: number | undefined;
  let parsedSecurity = '';
  let eapolMessageNumber: 1 | 2 | 3 | 4 | undefined;
  let decodedSummary = '';

  if (frameType === 0) {
    category = 'management';
    if (subtype === 8) frameKind = 'BEACON';
    else if (subtype === 4) frameKind = 'PROBE_REQ';
    else if (subtype === 5) frameKind = 'PROBE_RESP';
    else if (subtype === 11) frameKind = 'AUTH';
    else if (subtype === 0) frameKind = 'ASSOC_REQ';
    else if (subtype === 12) {
      frameKind = 'DEAUTH';
      category = 'deauth';
    } else if (subtype === 10) {
      frameKind = 'DISASSOC';
      category = 'deauth';
    }

    if (frameKind === 'BEACON' || frameKind === 'PROBE_RESP') {
      const capLo = bytes[34] ?? 0;
      const hasPrivacy = Boolean(capLo & 0x10);
      infoElements = bytes.length > 36 ? parseInformationElements(bytes.slice(36)) : [];
      const ssidIe = infoElements.find((ie) => ie.tagId === 0x00);
      if (ssidIe) ssid = ssidIe.decoded.replace(/^"|"$/g, '');
      const chIe = infoElements.find((ie) => ie.tagId === 0x03);
      if (chIe) {
        const m = chIe.decoded.match(/\d+/);
        if (m) parsedChannel = Number.parseInt(m[0], 10);
      }
      const rsnIe = infoElements.find((ie) => ie.tagId === 0x30);
      if (rsnIe) {
        parsedSecurity = rsnIe.decoded.includes('WPA3') ? 'WPA3-SAE' : 'WPA2-PSK';
      } else {
        parsedSecurity = hasPrivacy ? 'WEP/WPA' : 'Open';
      }
      decodedSummary = `${frameKind === 'BEACON' ? 'Beacon' : 'Probe Resp'} SSID="${ssid || '<hidden>'}" · ${parsedSecurity}`;
    } else if (frameKind === 'PROBE_REQ') {
      infoElements = bytes.length > 24 ? parseInformationElements(bytes.slice(24)) : [];
      const ssidIe = infoElements.find((ie) => ie.tagId === 0x00);
      if (ssidIe) ssid = ssidIe.decoded.replace(/^"|"$/g, '');
      decodedSummary = `Probe Req from ${sourceMac} -> ${ssid || 'Broadcast'}`;
    } else if (frameKind === 'DEAUTH' || frameKind === 'DISASSOC') {
      const reason = bytes.length >= 26 ? bytes[24] | (bytes[25] << 8) : 7;
      decodedSummary = `${frameKind} Reason ${reason} (${sourceMac} -> ${destMac})`;
    } else {
      decodedSummary = `${frameKind} (${sourceMac} -> ${destMac})`;
    }
  } else if (frameType === 2) {
    // Check LLC/SNAP EtherType 0x888E at offset 24+6 = 30
    if (bytes.length >= 38 && bytes[30] === 0x88 && bytes[31] === 0x8e) {
      category = 'handshake';
      const keyInfoHi = bytes[37] ?? 0;
      const keyInfoLo = bytes[38] ?? 0;
      const hasAck = Boolean(keyInfoLo & 0x80);
      const hasInstall = Boolean(keyInfoLo & 0x40);
      const hasMic = Boolean(keyInfoHi & 0x01);
      const isSecure = Boolean(keyInfoHi & 0x02);
      if (hasAck && !hasMic) eapolMessageNumber = 1;
      else if (!hasAck && hasMic && !isSecure) eapolMessageNumber = 2;
      else if (hasAck && hasMic && hasInstall) eapolMessageNumber = 3;
      else eapolMessageNumber = 4;
      frameKind = `EAPOL_M${eapolMessageNumber}` as WifiFrameKind;
      parsedSecurity = 'WPA2/WPA3 EAPOL';
      decodedSummary = `EAPOL-Key M${eapolMessageNumber} (BSSID ${bssid} ↔ ${fromDs ? destMac : sourceMac})`;
    } else {
      frameKind = 'DATA';
      category = 'data';
      decodedSummary = `802.11 Data (${bytes.length} B)`;
    }
  }

  const { channel, freqMhz, band } = channelToFreqAndBand(
    parsedChannel ?? opts.channelHint ?? 6,
    opts.bandHint
  );

  return {
    id: `wifi-pkt-${opts.seq}-${Math.random().toString(36).slice(2, 6)}`,
    seq: opts.seq,
    timestampIso,
    relativeMs,
    frameKind,
    category,
    bssid,
    sourceMac,
    destMac,
    ssid: ssid || opts.ssidHint || '<hidden>',
    channel,
    freqMhz,
    band,
    rssiDbm: opts.rssiDbm ?? null,
    security: parsedSecurity || opts.securityHint || (category === 'handshake' ? 'WPA2/WPA3 EAPOL' : '802.11'),
    eapolMessageNumber,
    rawBytes: bytes,
    rawHex: formatWifiBytesToHex(bytes),
    byteLength: bytes.length,
    infoElements,
    decodedSummary,
    source: opts.source,
  };
}

export function parseWifiScanDetectionsToPackets(
  detections: LiveWifiScanDetectionLike[],
  startSeq: number,
  sessionStartMs: number
): WifiSnifferPacket[] {
  const nowMs = Date.now();
  const timestampIso = new Date(nowMs).toISOString();
  const relativeMs = Math.max(0, nowMs - sessionStartMs);
  return detections.map((det, idx) => {
    const bssid = normalizeMacAddress(det.bssid, `02:50:4C:00:01:${String(idx + 1).padStart(2, '0')}`);
    const ssid = (det.ssid || '').trim() || '<hidden>';
    const ch = Number.isFinite(det.channel) ? Number(det.channel) : 6;
    const sec = (det.security || 'WPA2-PSK').trim();
    const rawBytes = buildBeaconRawBytes({ bssid, ssid, channel: ch, security: sec });
    return parse80211FrameBytes(rawBytes, {
      seq: startSeq + idx,
      timestampIso,
      relativeMs,
      rssiDbm: typeof det.rssiDbm === 'number' ? det.rssiDbm : null,
      channelHint: ch,
      bandHint: det.band,
      ssidHint: ssid,
      securityHint: sec,
      source: 'host-wifi-scan',
    });
  });
}

export function parseWifiIngestText(
  text: string,
  startSeq: number,
  sessionStartMs: number
): WifiSnifferPacket[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out: WifiSnifferPacket[] = [];
  let seq = startSeq;
  const nowMs = Date.now();

  for (const line of lines) {
    const timestampIso = new Date(nowMs + out.length * 12).toISOString();
    const relativeMs = Math.max(0, nowMs - sessionStartMs + out.length * 12);

    // Format 1: AP|SSID|BSSID|CH|RSSI|SECURITY
    if (line.toUpperCase().startsWith('AP|')) {
      const parts = line.split('|');
      const ssid = parts[1]?.trim() || '<hidden>';
      const bssid = normalizeMacAddress(parts[2], '02:50:4C:10:20:30');
      const ch = Number.parseInt(parts[3] || '6', 10) || 6;
      const rssi = Number.parseInt(parts[4] || '-55', 10);
      const sec = parts[5]?.trim() || 'WPA2-PSK';
      const raw = buildBeaconRawBytes({ bssid, ssid, channel: ch, security: sec });
      out.push(
        parse80211FrameBytes(raw, {
          seq: seq++,
          timestampIso,
          relativeMs,
          rssiDbm: Number.isFinite(rssi) ? rssi : null,
          channelHint: ch,
          ssidHint: ssid,
          securityHint: sec,
          source: 'hex-ingest',
        })
      );
      continue;
    }

    // Format 2: EAPOL|SSID|BSSID|STA|M1..M4|CH|RSSI
    if (line.toUpperCase().startsWith('EAPOL|')) {
      const parts = line.split('|');
      const ssid = parts[1]?.trim() || 'TargetAP';
      const bssid = normalizeMacAddress(parts[2], '02:50:4C:44:55:66');
      const sta = normalizeMacAddress(parts[3], 'AA:BB:CC:11:22:33');
      const msgNum = Math.max(
        1,
        Math.min(4, Number.parseInt((parts[4] || '1').replace(/\D/g, ''), 10) || 1)
      ) as 1 | 2 | 3 | 4;
      const ch = Number.parseInt(parts[5] || '6', 10) || 6;
      const rssi = Number.parseInt(parts[6] || '-49', 10);
      const raw = buildEapolHandshakeRawBytes({ bssid, stationMac: sta, messageNumber: msgNum });
      out.push(
        parse80211FrameBytes(raw, {
          seq: seq++,
          timestampIso,
          relativeMs,
          rssiDbm: Number.isFinite(rssi) ? rssi : null,
          channelHint: ch,
          ssidHint: ssid,
          securityHint: 'WPA2/WPA3 EAPOL',
          source: 'hex-ingest',
        })
      );
      continue;
    }

    // Format 3: Raw 802.11 hex string
    const cleanedHex = line.replace(/^0x/i, '').replace(/[:\s-]+/g, '');
    if (cleanedHex.length >= 20 && cleanedHex.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(cleanedHex)) {
      const bytes: number[] = [];
      for (let i = 0; i < cleanedHex.length; i += 2) {
        bytes.push(Number.parseInt(cleanedHex.slice(i, i + 2), 16));
      }
      out.push(
        parse80211FrameBytes(bytes, {
          seq: seq++,
          timestampIso,
          relativeMs,
          rssiDbm: null,
          source: 'hex-ingest',
        })
      );
      continue;
    }

    // Format 4: tshark / tcpdump summary line containing MAC or SSID
    const macMatches = line.match(/([0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}/g) || [];
    if (macMatches.length >= 1) {
      const bssid = normalizeMacAddress(macMatches[0]);
      const sta = normalizeMacAddress(macMatches[1] || 'AA:BB:CC:DD:EE:01');
      const ssidMatch = line.match(/SSID[=:\s]+"?([^",\]]+)"?/i);
      const chMatch = line.match(/\bch(?:annel)?\s*[:=]?\s*(\d{1,3})/i);
      const rssiMatch = line.match(/(-\d{2,3})\s*dBm/i);
      const ch = chMatch ? Number.parseInt(chMatch[1], 10) : 6;
      const rssi = rssiMatch ? Number.parseInt(rssiMatch[1], 10) : null;
      const lower = line.toLowerCase();
      let raw: number[];
      if (lower.includes('eapol') || lower.includes('message 1') || lower.includes('message 2')) {
        const msg = lower.includes('2') ? 2 : lower.includes('3') ? 3 : lower.includes('4') ? 4 : 1;
        raw = buildEapolHandshakeRawBytes({ bssid, stationMac: sta, messageNumber: msg });
      } else if (lower.includes('deauth')) {
        raw = buildDeauthRawBytes({ bssid, targetMac: sta, reasonCode: 7 });
      } else {
        raw = buildBeaconRawBytes({
          bssid,
          ssid: ssidMatch?.[1]?.trim() || 'ObservedAP',
          channel: ch,
          security: lower.includes('wpa3') ? 'WPA3-SAE' : 'WPA2-PSK',
        });
      }
      out.push(
        parse80211FrameBytes(raw, {
          seq: seq++,
          timestampIso,
          relativeMs,
          rssiDbm: rssi,
          channelHint: ch,
          ssidHint: ssidMatch?.[1]?.trim(),
          source: 'hex-ingest',
        })
      );
    }
  }

  return out;
}

export function create80211ReferenceBurstPackets(
  startSeq: number,
  sessionStartMs: number
): WifiSnifferPacket[] {
  const nowMs = Date.now();
  const ap1Bssid = '18:E8:29:4A:12:C0';
  const ap2Bssid = '3C:84:6A:91:04:18';
  const staMac = 'D8:3A:DD:77:88:99';

  const specs: Array<{
    bytes: number[];
    ch: number;
    band?: string;
    rssi: number;
    ssid: string;
    sec: string;
    dt: number;
  }> = [
    {
      bytes: buildBeaconRawBytes({ bssid: ap1Bssid, ssid: 'CorpLab-WPA3', channel: 36, security: 'WPA3-SAE' }),
      ch: 36,
      band: '5 GHz',
      rssi: -46,
      ssid: 'CorpLab-WPA3',
      sec: 'WPA3-SAE',
      dt: 0,
    },
    {
      bytes: buildBeaconRawBytes({ bssid: ap2Bssid, ssid: 'GuestPortal-Open', channel: 6, security: 'Open' }),
      ch: 6,
      band: '2.4 GHz',
      rssi: -61,
      ssid: 'GuestPortal-Open',
      sec: 'Open',
      dt: 18,
    },
    {
      bytes: buildEapolHandshakeRawBytes({ bssid: ap1Bssid, stationMac: staMac, messageNumber: 1 }),
      ch: 36,
      band: '5 GHz',
      rssi: -47,
      ssid: 'CorpLab-WPA3',
      sec: 'WPA3-SAE EAPOL',
      dt: 42,
    },
    {
      bytes: buildEapolHandshakeRawBytes({ bssid: ap1Bssid, stationMac: staMac, messageNumber: 2 }),
      ch: 36,
      band: '5 GHz',
      rssi: -48,
      ssid: 'CorpLab-WPA3',
      sec: 'WPA3-SAE EAPOL',
      dt: 56,
    },
    {
      bytes: buildDeauthRawBytes({ bssid: ap2Bssid, targetMac: staMac, reasonCode: 7 }),
      ch: 6,
      band: '2.4 GHz',
      rssi: -63,
      ssid: 'GuestPortal-Open',
      sec: 'Deauth Reason 7',
      dt: 85,
    },
  ];

  return specs.map((item, idx) =>
    parse80211FrameBytes(item.bytes, {
      seq: startSeq + idx,
      timestampIso: new Date(nowMs + item.dt).toISOString(),
      relativeMs: Math.max(0, nowMs - sessionStartMs + item.dt),
      rssiDbm: item.rssi,
      channelHint: item.ch,
      bandHint: item.band,
      ssidHint: item.ssid,
      securityHint: item.sec,
      source: '80211-test-burst',
    })
  );
}

export function aggregateWifiApSummaries(packets: WifiSnifferPacket[]): WifiSnifferApSummary[] {
  const byBssid = new Map<string, WifiSnifferApSummary>();

  for (const pkt of packets) {
    const key = pkt.bssid.toUpperCase();
    const existing = byBssid.get(key);
    const eapolSet = new Set<number>(existing?.eapolMessages ?? []);
    if (pkt.eapolMessageNumber) {
      eapolSet.add(pkt.eapolMessageNumber);
    }
    const eapolMessages = Array.from(eapolSet).sort((a, b) => a - b);
    const hasPairwiseHandshake = eapolSet.has(1) && eapolSet.has(2);
    const hasCompleteHandshake =
      eapolSet.has(1) && eapolSet.has(2) && eapolSet.has(3) && eapolSet.has(4);

    const nextPeakRssi =
      pkt.rssiDbm === null
        ? existing?.peakRssiDbm ?? null
        : existing?.peakRssiDbm === null || existing?.peakRssiDbm === undefined
          ? pkt.rssiDbm
          : Math.max(existing.peakRssiDbm, pkt.rssiDbm);

    const nextSsid =
      pkt.ssid && pkt.ssid !== '<hidden>'
        ? pkt.ssid
        : existing?.ssid || '<hidden>';

    const nextSec =
      pkt.frameKind === 'BEACON' || pkt.frameKind === 'PROBE_RESP'
        ? pkt.security
        : existing?.security || pkt.security;

    byBssid.set(key, {
      bssid: key,
      ssid: nextSsid,
      channel: pkt.channel,
      band: pkt.band,
      freqMhz: pkt.freqMhz,
      security: nextSec,
      vendorHint: inferOuiVendorHint(key),
      peakRssiDbm: nextPeakRssi,
      lastRssiDbm: pkt.rssiDbm ?? existing?.lastRssiDbm ?? null,
      frameCount: (existing?.frameCount ?? 0) + 1,
      beaconCount: (existing?.beaconCount ?? 0) + (pkt.frameKind === 'BEACON' ? 1 : 0),
      handshakeCount: (existing?.handshakeCount ?? 0) + (pkt.category === 'handshake' ? 1 : 0),
      eapolMessages,
      hasCompleteHandshake,
      hasPairwiseHandshake,
      deauthCount: (existing?.deauthCount ?? 0) + (pkt.category === 'deauth' ? 1 : 0),
      lastSeenIso: pkt.timestampIso,
    });
  }

  return Array.from(byBssid.values()).sort((a, b) => {
    if (b.handshakeCount !== a.handshakeCount) return b.handshakeCount - a.handshakeCount;
    const ra = a.peakRssiDbm ?? -120;
    const rb = b.peakRssiDbm ?? -120;
    return rb - ra;
  });
}

export function filterWifiSnifferPackets(
  packets: WifiSnifferPacket[],
  filter: WifiSnifferFilter
): WifiSnifferPacket[] {
  const q = filter.query.trim().toLowerCase();
  return packets.filter((pkt) => {
    if (filter.category !== 'all' && pkt.category !== filter.category) return false;
    if (filter.channel !== 'all' && pkt.channel !== filter.channel) return false;
    if (filter.selectedBssid && pkt.bssid.toUpperCase() !== filter.selectedBssid.toUpperCase()) {
      return false;
    }
    if (!q) return true;
    return (
      pkt.ssid.toLowerCase().includes(q) ||
      pkt.bssid.toLowerCase().includes(q) ||
      pkt.sourceMac.toLowerCase().includes(q) ||
      pkt.destMac.toLowerCase().includes(q) ||
      pkt.frameKind.toLowerCase().includes(q) ||
      pkt.decodedSummary.toLowerCase().includes(q) ||
      pkt.security.toLowerCase().includes(q)
    );
  });
}

export function computeWifiSnifferStats(
  packets: WifiSnifferPacket[],
  aps: WifiSnifferApSummary[]
): WifiSnifferStats {
  let beaconCount = 0;
  let handshakeCount = 0;
  let deauthCount = 0;
  let totalBytes = 0;
  let rssiSum = 0;
  let rssiCount = 0;

  for (const pkt of packets) {
    if (pkt.frameKind === 'BEACON' || pkt.frameKind === 'PROBE_RESP') beaconCount += 1;
    if (pkt.category === 'handshake') handshakeCount += 1;
    if (pkt.category === 'deauth') deauthCount += 1;
    totalBytes += pkt.byteLength;
    if (typeof pkt.rssiDbm === 'number') {
      rssiSum += pkt.rssiDbm;
      rssiCount += 1;
    }
  }

  return {
    totalCount: packets.length,
    beaconCount,
    handshakeCount,
    deauthCount,
    apCount: aps.length,
    totalBytes,
    avgRssiDbm: rssiCount > 0 ? Math.round(rssiSum / rssiCount) : null,
  };
}

export function buildWifiSnifferPcapBytes(packets: WifiSnifferPacket[]): Uint8Array {
  const decoded: DecodedPacket[] = packets.map((pkt) => ({
    number: pkt.seq,
    timestampSec: Math.floor(new Date(pkt.timestampIso).getTime() / 1000) || Math.floor(Date.now() / 1000),
    relativeTimeSec: pkt.relativeMs / 1000,
    capturedLen: pkt.rawBytes.length,
    originalLen: pkt.rawBytes.length,
    linkType: 105,
    category:
      pkt.category === 'handshake'
        ? 'handshake'
        : pkt.category === 'deauth'
          ? 'deauth'
          : pkt.category === 'management'
            ? 'management'
            : 'data',
    protocol: pkt.category === 'handshake' ? 'EAPOL' : '802.11',
    source: pkt.sourceMac,
    destination: pkt.destMac,
    bssid: pkt.bssid,
    ssid: pkt.ssid,
    channel: pkt.channel,
    frequencyMhz: pkt.freqMhz,
    rssiDbm: pkt.rssiDbm,
    frameTypeLabel: pkt.frameKind,
    info: pkt.decodedSummary,
    eapol: null,
    hexPreview: pkt.rawHex.slice(0, 48),
    rawBytes: new Uint8Array(pkt.rawBytes),
  }));
  return buildPcapBytes(decoded, 105);
}

export function buildWifiSnifferCaptureRecord(
  packets: WifiSnifferPacket[],
  aps: WifiSnifferApSummary[],
  sourceLabel = 'Platygotchi Real-Time Wi-Fi / AP Sniffer'
): CaptureRecord {
  const pcapBytes = buildWifiSnifferPcapBytes(packets);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const hsCount = packets.filter((p) => p.category === 'handshake').length;
  const topAp = aps[0];
  const hasHandshakes = hsCount > 0;
  const filename = hasHandshakes
    ? `handshake_wifi_sniffer_${stamp}.pcap`
    : `wifi_ap_sniffer_${stamp}.pcap`;

  return {
    id: `cap-wifi-sniffer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    filename,
    folder: hasHandshakes ? '/captures/handshakes' : '/captures/wifi',
    protocol: 'Wi-Fi',
    dataKind: hasHandshakes ? 'handshakes' : 'packets',
    summary: `Wi-Fi Sniffer (${packets.length} frame(s), ${aps.length} AP(s)${hsCount > 0 ? `, ${hsCount} EAPOL` : ''})`,
    timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
    sizeBytes: pcapBytes.length,
    frequency: topAp ? `${(topAp.freqMhz / 1000).toFixed(3)} GHz (Ch ${topAp.channel})` : '2.4 / 5 / 6 GHz',
    sourceLabel,
    framePreview: packets
      .slice(0, 5)
      .map((p) => `#${p.seq} ${p.frameKind} ${p.bssid} "${p.ssid}" · ${p.decodedSummary}`)
      .join('\n'),
    wiresharkFilter: hasHandshakes ? 'eapol || wlan.fc.type == 0' : 'wlan.fc.type == 0 || wlan.fc.type == 2',
    educationalNotes:
      'Captured by the Platygotchi Real-Time Wi-Fi / AP Sniffer module and saved to /captures with simultaneous pentest format exports.',
    rawPcapBase64: encodeUint8ArrayToBase64(pcapBytes),
    handshakeCount: hsCount,
    ssid: topAp?.ssid,
    bssid: topAp?.bssid,
    channel: topAp?.channel,
    rssiDbm: topAp?.peakRssiDbm ?? undefined,
  };
}
