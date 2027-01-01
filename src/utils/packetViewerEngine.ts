/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure defensive binary `.pcap` reader/writer, IEEE 802.11 / Radiotap / Ethernet
 * decoder, and passive EAPOL 4-way handshake (M1–M4) frame detector.
 * Zero Node-only dependencies — runs identically in browser, APK, and Node tests.
 */

export const PCAP_MAGIC_MICRO_BE = 0xa1b2c3d4;
export const PCAP_MAGIC_MICRO_LE = 0xd4c3b2a1;
export const PCAP_MAGIC_NANO_BE = 0xa1b23c4d;
export const PCAP_MAGIC_NANO_LE = 0x4d3cb2a1;

export const LINKTYPE_ETHERNET = 1;
export const LINKTYPE_RAW_IP = 101;
export const LINKTYPE_IEEE802_11 = 105;
export const LINKTYPE_IEEE802_11_RADIOTAP = 127;

export type PacketCategory =
  | 'handshake'
  | 'management'
  | 'control'
  | 'data'
  | 'deauth'
  | 'ip';

export type EapolMessageNumber = 1 | 2 | 3 | 4;

export interface EapolHandshakeInfo {
  eapolVersion: number;
  eapolType: number; // 3 = Key
  keyDescriptorType: number; // 2 = RSN/WPA2, 254 = WPA1
  keyInfoRaw: number;
  isPairwise: boolean;
  hasInstall: boolean;
  hasAck: boolean;
  hasMic: boolean;
  isSecure: boolean;
  isEncryptedKeyData: boolean;
  replayCounter: string;
  nonceHexPrefix: string; // first 8 bytes (16 hex chars) — ANonce or SNonce indicator
  hasMicBytes: boolean;
  keyDataLength: number;
  messageNumber: EapolMessageNumber | null;
  roleLabel: string; // e.g. "M1/4 (AP→STA ANonce)"
}

export interface DecodedPacket {
  number: number;
  timestampSec: number;
  relativeTimeSec: number;
  capturedLen: number;
  originalLen: number;
  linkType: number;
  category: PacketCategory;
  protocol: string;
  source: string;
  destination: string;
  bssid: string | null;
  ssid: string | null;
  channel: number | null;
  frequencyMhz: number | null;
  rssiDbm: number | null;
  frameTypeLabel: string;
  info: string;
  eapol: EapolHandshakeInfo | null;
  hexPreview: string;
  rawBytes?: Uint8Array;
}

export interface HandshakeSessionSummary {
  id: string;
  bssid: string;
  station: string;
  ssid: string | null;
  channel: number | null;
  messagesSeen: EapolMessageNumber[];
  complete4Way: boolean;
  hasPairwiseMinimum: boolean; // M1+M2 or M2+M3 observed
  frameNumbers: number[];
  firstSeenRelSec: number;
  lastSeenRelSec: number;
}

export interface ParsedPcapResult {
  ok: boolean;
  error?: string;
  linkType: number;
  linkTypeLabel: string;
  isNanosecond: boolean;
  littleEndian: boolean;
  snapLen: number;
  versionMajor: number;
  versionMinor: number;
  packets: DecodedPacket[];
  handshakes: HandshakeSessionSummary[];
  stats: PacketCaptureStats;
}

export interface PacketCaptureStats {
  total: number;
  handshakes: number;
  handshakeSessions: number;
  complete4WayCount: number;
  management: number;
  beacons: number;
  data: number;
  deauthAlerts: number;
  ipPackets: number;
}

export type PacketFilterMode =
  | 'all'
  | 'handshake'
  | 'management'
  | 'data'
  | 'deauth'
  | 'ip';

export type UnifiedWifiMonitorView = 'packets' | 'handshakes' | 'deauth';

export const PACKET_VIEWER_STORAGE_KEY = 'platypi_packet_viewer_window_v1';
export const PACKET_VIEWER_OPEN_EVENT = 'platypi:packet-viewer-open';

export interface PacketViewerOpenDetail {
  interfaceName?: string | null;
  adapterLabel?: string | null;
  currentMode?: string | null;
  autoCapture?: boolean;
  pcapBase64?: string | null;
  pcapLabel?: string | null;
  initialFilter?: PacketFilterMode | null;
  initialView?: UnifiedWifiMonitorView | null;
}

export function openPacketViewerWindow(detail?: PacketViewerOpenDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<PacketViewerOpenDetail>(PACKET_VIEWER_OPEN_EVENT, {
      detail: detail ?? {},
    })
  );
}

export function getLinkTypeLabel(linkType: number): string {
  switch (linkType) {
    case LINKTYPE_ETHERNET:
      return 'Ethernet II (DLT 1)';
    case LINKTYPE_RAW_IP:
      return 'Raw IP (DLT 101)';
    case LINKTYPE_IEEE802_11:
      return 'IEEE 802.11 (DLT 105)';
    case LINKTYPE_IEEE802_11_RADIOTAP:
      return 'Radiotap + 802.11 (DLT 127)';
    default:
      return `DLT ${linkType}`;
  }
}

export function frequencyMhzToChannel(freqMhz: number): number | null {
  if (!Number.isFinite(freqMhz) || freqMhz <= 0) return null;
  if (freqMhz === 2484) return 14;
  if (freqMhz >= 2412 && freqMhz <= 2472) return Math.round((freqMhz - 2407) / 5);
  if (freqMhz >= 5180 && freqMhz <= 5885) return Math.round((freqMhz - 5000) / 5);
  if (freqMhz >= 5955 && freqMhz <= 7115) return Math.round((freqMhz - 5950) / 5);
  return null;
}

function formatMac(bytes: Uint8Array, offset: number): string {
  if (offset < 0 || offset + 6 > bytes.length) return '??:??:??:??:??:??';
  let out = '';
  for (let i = 0; i < 6; i++) {
    if (i > 0) out += ':';
    out += bytes[offset + i].toString(16).padStart(2, '0');
  }
  return out;
}

function formatIpv4(bytes: Uint8Array, offset: number): string {
  if (offset < 0 || offset + 4 > bytes.length) return '0.0.0.0';
  return `${bytes[offset]}.${bytes[offset + 1]}.${bytes[offset + 2]}.${bytes[offset + 3]}`;
}

function formatIpv6Short(bytes: Uint8Array, offset: number): string {
  if (offset < 0 || offset + 16 > bytes.length) return '::';
  const parts: string[] = [];
  for (let i = 0; i < 16; i += 2) {
    parts.push(((bytes[offset + i] << 8) | bytes[offset + i + 1]).toString(16));
  }
  return parts.join(':').replace(/(^|:)(0:)+0(:|$)/, '::');
}

function toHex(bytes: Uint8Array, start: number, len: number): string {
  const end = Math.min(bytes.length, start + len);
  let out = '';
  for (let i = start; i < end; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function formatHexPreview(bytes: Uint8Array, maxBytes = 96): string {
  const limit = Math.min(bytes.length, maxBytes);
  const parts: string[] = [];
  for (let i = 0; i < limit; i++) {
    parts.push(bytes[i].toString(16).padStart(2, '0'));
  }
  if (bytes.length > maxBytes) {
    parts.push(`… (+${bytes.length - maxBytes}B)`);
  }
  return parts.join(' ');
}

function readU16LE(b: Uint8Array, o: number): number {
  return b[o] | (b[o + 1] << 8);
}

function readU16BE(b: Uint8Array, o: number): number {
  return (b[o] << 8) | b[o + 1];
}

function readU32LE(b: Uint8Array, o: number): number {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}

function readU32BE(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}

function readU64BEHex(b: Uint8Array, o: number): string {
  if (o + 8 > b.length) return '0';
  let high = readU32BE(b, o);
  let low = readU32BE(b, o + 4);
  if (high === 0) return String(low);
  const big = (BigInt(high) << 32n) | BigInt(low);
  return big.toString(10);
}

function alignOffset(offset: number, alignment: number): number {
  const rem = offset % alignment;
  return rem === 0 ? offset : offset + (alignment - rem);
}

/**
 * Parses a Radiotap header to locate the 802.11 payload start, channel frequency,
 * and antenna signal RSSI (dBm).
 */
function parseRadiotapHeader(frame: Uint8Array): {
  headerLen: number;
  frequencyMhz: number | null;
  channel: number | null;
  rssiDbm: number | null;
} {
  if (frame.length < 8 || frame[0] !== 0) {
    return { headerLen: 0, frequencyMhz: null, channel: null, rssiDbm: null };
  }
  const headerLen = readU16LE(frame, 2);
  if (headerLen < 8 || headerLen > frame.length) {
    return { headerLen: 0, frequencyMhz: null, channel: null, rssiDbm: null };
  }

  const presentWords: number[] = [];
  let cursor = 4;
  while (cursor + 4 <= headerLen) {
    const word = readU32LE(frame, cursor);
    presentWords.push(word);
    cursor += 4;
    if ((word & 0x80000000) === 0) break;
    if (presentWords.length >= 8) break;
  }

  const firstPresent = presentWords[0] ?? 0;
  let fieldOff = cursor;
  let frequencyMhz: number | null = null;
  let rssiDbm: number | null = null;

  // Standard Radiotap bitfields 0..5 in exact wire order
  if (firstPresent & (1 << 0)) {
    // TSFT (8 bytes, align 8)
    fieldOff = alignOffset(fieldOff, 8) + 8;
  }
  if (firstPresent & (1 << 1)) {
    // Flags (1 byte)
    fieldOff += 1;
  }
  if (firstPresent & (1 << 2)) {
    // Rate (1 byte)
    fieldOff += 1;
  }
  if (firstPresent & (1 << 3)) {
    // Channel (2 bytes freq + 2 bytes flags, align 2)
    fieldOff = alignOffset(fieldOff, 2);
    if (fieldOff + 4 <= headerLen) {
      frequencyMhz = readU16LE(frame, fieldOff);
    }
    fieldOff += 4;
  }
  if (firstPresent & (1 << 4)) {
    // FHSS (2 bytes, align 2)
    fieldOff = alignOffset(fieldOff, 2) + 2;
  }
  if (firstPresent & (1 << 5)) {
    // Antenna signal (signed int8 dBm)
    if (fieldOff + 1 <= headerLen) {
      const raw = frame[fieldOff];
      rssiDbm = raw > 127 ? raw - 256 : raw;
    }
    fieldOff += 1;
  }

  return {
    headerLen,
    frequencyMhz,
    channel: frequencyMhz ? frequencyMhzToChannel(frequencyMhz) : null,
    rssiDbm,
  };
}

/**
 * Decodes an IEEE 802.1X EAPOL-Key frame and classifies 4-way handshake message M1–M4.
 */
export function parseEapolKeyFrame(bytes: Uint8Array, offset: number): EapolHandshakeInfo | null {
  // Minimum EAPOL header (4 bytes) + EAPOL-Key body (95 bytes) = 99 bytes
  if (offset + 4 > bytes.length) return null;
  const eapolVersion = bytes[offset];
  const eapolType = bytes[offset + 1];
  const eapolLen = readU16BE(bytes, offset + 2);
  if (eapolType !== 3 || eapolLen < 95 || offset + 4 + 95 > bytes.length) {
    return null;
  }

  const keyDescStart = offset + 4;
  const keyDescriptorType = bytes[keyDescStart]; // 2 = RSN/WPA2, 254 = WPA
  const keyInfoRaw = readU16BE(bytes, keyDescStart + 1);
  const isPairwise = (keyInfoRaw & 0x0008) !== 0; // bit 3
  const hasInstall = (keyInfoRaw & 0x0040) !== 0; // bit 6
  const hasAck = (keyInfoRaw & 0x0080) !== 0; // bit 7
  const hasMic = (keyInfoRaw & 0x0100) !== 0; // bit 8
  const isSecure = (keyInfoRaw & 0x0200) !== 0; // bit 9
  const isEncryptedKeyData = (keyInfoRaw & 0x1000) !== 0; // bit 12

  const replayCounter = readU64BEHex(bytes, keyDescStart + 5);
  const nonceHexPrefix = toHex(bytes, keyDescStart + 13, 8);
  const micBytesStart = keyDescStart + 77;
  let hasMicBytes = false;
  for (let i = 0; i < 16 && micBytesStart + i < bytes.length; i++) {
    if (bytes[micBytesStart + i] !== 0) {
      hasMicBytes = true;
      break;
    }
  }
  const keyDataLength = keyDescStart + 95 <= bytes.length ? readU16BE(bytes, keyDescStart + 93) : 0;

  let messageNumber: EapolMessageNumber | null = null;
  let roleLabel = isPairwise ? 'EAPOL-Key (Pairwise)' : 'EAPOL-Key (Group)';

  if (isPairwise) {
    if (hasAck && !hasMic && !hasInstall) {
      messageNumber = 1;
      roleLabel = 'Message 1 of 4 (AP→STA ANonce)';
    } else if (!hasAck && hasMic && !isSecure && !hasInstall) {
      messageNumber = 2;
      roleLabel = 'Message 2 of 4 (STA→AP SNonce+MIC)';
    } else if (hasAck && hasMic && hasInstall && isSecure) {
      messageNumber = 3;
      roleLabel = 'Message 3 of 4 (AP→STA Install+GTK)';
    } else if (!hasAck && hasMic && isSecure && !hasInstall) {
      messageNumber = 4;
      roleLabel = 'Message 4 of 4 (STA→AP ACK)';
    } else if (!hasAck && hasMic && !hasInstall && keyDataLength > 0) {
      messageNumber = 2;
      roleLabel = 'Message 2 of 4 (STA→AP SNonce+MIC)';
    } else if (!hasAck && hasMic && !hasInstall && keyDataLength === 0) {
      messageNumber = 4;
      roleLabel = 'Message 4 of 4 (STA→AP ACK)';
    }
  }

  return {
    eapolVersion,
    eapolType,
    keyDescriptorType,
    keyInfoRaw,
    isPairwise,
    hasInstall,
    hasAck,
    hasMic,
    isSecure,
    isEncryptedKeyData,
    replayCounter,
    nonceHexPrefix,
    hasMicBytes,
    keyDataLength,
    messageNumber,
    roleLabel,
  };
}

function extractSsidFromMgmt(bytes: Uint8Array, ieStart: number): string | null {
  let off = ieStart;
  while (off + 2 <= bytes.length) {
    const tagId = bytes[off];
    const tagLen = bytes[off + 1];
    off += 2;
    if (off + tagLen > bytes.length) break;
    if (tagId === 0) {
      if (tagLen === 0) return '<hidden>';
      let str = '';
      for (let i = 0; i < tagLen; i++) {
        const c = bytes[off + i];
        str += c >= 32 && c <= 126 ? String.fromCharCode(c) : '.';
      }
      return str;
    }
    off += tagLen;
  }
  return null;
}

function decodeIpPayload(
  bytes: Uint8Array,
  ipOff: number,
  etherType: number
): { protocol: string; source: string; destination: string; info: string } {
  if (etherType === 0x0806 && ipOff + 28 <= bytes.length) {
    const op = readU16BE(bytes, ipOff + 6);
    const spa = formatIpv4(bytes, ipOff + 14);
    const tpa = formatIpv4(bytes, ipOff + 24);
    return {
      protocol: 'ARP',
      source: spa,
      destination: tpa,
      info: op === 1 ? `Who has ${tpa}? Tell ${spa}` : op === 2 ? `${spa} is at ${formatMac(bytes, ipOff + 8)}` : `ARP opcode ${op}`,
    };
  }
  if (etherType === 0x0800 && ipOff + 20 <= bytes.length) {
    const ihl = (bytes[ipOff] & 0x0f) * 4;
    const protoNum = bytes[ipOff + 9];
    const src = formatIpv4(bytes, ipOff + 12);
    const dst = formatIpv4(bytes, ipOff + 16);
    const l4 = ipOff + Math.max(20, ihl);
    if (protoNum === 6 && l4 + 4 <= bytes.length) {
      const sp = readU16BE(bytes, l4);
      const dp = readU16BE(bytes, l4 + 2);
      const proto = sp === 443 || dp === 443 ? 'TLS/TCP' : sp === 80 || dp === 80 ? 'HTTP/TCP' : 'TCP';
      return { protocol: proto, source: `${src}:${sp}`, destination: `${dst}:${dp}`, info: `${sp} → ${dp}` };
    }
    if (protoNum === 17 && l4 + 4 <= bytes.length) {
      const sp = readU16BE(bytes, l4);
      const dp = readU16BE(bytes, l4 + 2);
      const proto = sp === 53 || dp === 53 ? 'DNS' : sp === 67 || dp === 68 || sp === 68 || dp === 67 ? 'DHCP' : sp === 5353 || dp === 5353 ? 'mDNS' : 'UDP';
      return { protocol: proto, source: `${src}:${sp}`, destination: `${dst}:${dp}`, info: `${sp} → ${dp}` };
    }
    if (protoNum === 1) {
      return { protocol: 'ICMP', source: src, destination: dst, info: 'ICMP packet' };
    }
    return { protocol: 'IPv4', source: src, destination: dst, info: `IP proto ${protoNum}` };
  }
  if (etherType === 0x86dd && ipOff + 40 <= bytes.length) {
    const nextHdr = bytes[ipOff + 6];
    const src = formatIpv6Short(bytes, ipOff + 8);
    const dst = formatIpv6Short(bytes, ipOff + 24);
    const proto = nextHdr === 6 ? 'TCPv6' : nextHdr === 17 ? 'UDPv6' : nextHdr === 58 ? 'ICMPv6' : 'IPv6';
    return { protocol: proto, source: src, destination: dst, info: `Next header ${nextHdr}` };
  }
  return {
    protocol: `0x${etherType.toString(16).padStart(4, '0')}`,
    source: '—',
    destination: '—',
    info: `EtherType 0x${etherType.toString(16).padStart(4, '0')}`,
  };
}

function decode80211Frame(
  bytes: Uint8Array,
  frameStart: number,
  meta: { channel: number | null; frequencyMhz: number | null; rssiDbm: number | null }
): Omit<DecodedPacket, 'number' | 'timestampSec' | 'relativeTimeSec' | 'capturedLen' | 'originalLen' | 'linkType' | 'hexPreview' | 'rawBytes'> {
  const remaining = bytes.length - frameStart;
  if (remaining < 10) {
    return {
      category: 'control',
      protocol: '802.11',
      source: '—',
      destination: '—',
      bssid: null,
      ssid: null,
      channel: meta.channel,
      frequencyMhz: meta.frequencyMhz,
      rssiDbm: meta.rssiDbm,
      frameTypeLabel: 'Short Frame',
      info: `Truncated 802.11 frame (${remaining}B)`,
      eapol: null,
    };
  }

  const fc = readU16LE(bytes, frameStart);
  const frameType = (fc >> 2) & 0x03; // 0=mgmt, 1=ctrl, 2=data
  const subtype = (fc >> 4) & 0x0f;
  const toDs = (fc & 0x0100) !== 0;
  const fromDs = (fc & 0x0200) !== 0;
  const isProtected = (fc & 0x4000) !== 0;

  const addr1 = formatMac(bytes, frameStart + 4);
  const addr2 = remaining >= 16 ? formatMac(bytes, frameStart + 10) : '—';
  const addr3 = remaining >= 22 ? formatMac(bytes, frameStart + 16) : null;

  // Management Frames
  if (frameType === 0) {
    const mgmtNames: Record<number, string> = {
      0: 'Assoc Req',
      1: 'Assoc Resp',
      2: 'Reassoc Req',
      3: 'Reassoc Resp',
      4: 'Probe Req',
      5: 'Probe Resp',
      8: 'Beacon',
      9: 'ATIM',
      10: 'Disassoc',
      11: 'Auth',
      12: 'Deauth',
      13: 'Action',
    };
    const label = mgmtNames[subtype] ?? `Mgmt-${subtype}`;
    const bssid = addr3 ?? addr2;
    let ssid: string | null = null;
    if (subtype === 8 || subtype === 5) {
      ssid = extractSsidFromMgmt(bytes, frameStart + 24 + 12);
    } else if (subtype === 4) {
      ssid = extractSsidFromMgmt(bytes, frameStart + 24);
    } else if (subtype === 0 || subtype === 2) {
      ssid = extractSsidFromMgmt(bytes, frameStart + 24 + 4);
    }

    const isDeauth = subtype === 10 || subtype === 12;
    let reasonSuffix = '';
    if (isDeauth && frameStart + 26 <= bytes.length) {
      reasonSuffix = ` (reason ${readU16LE(bytes, frameStart + 24)})`;
    }

    return {
      category: isDeauth ? 'deauth' : 'management',
      protocol: '802.11',
      source: addr2,
      destination: addr1,
      bssid,
      ssid,
      channel: meta.channel,
      frequencyMhz: meta.frequencyMhz,
      rssiDbm: meta.rssiDbm,
      frameTypeLabel: label,
      info: ssid
        ? `${label}, SSID="${ssid}"${meta.channel ? `, Ch ${meta.channel}` : ''}`
        : `${label}${reasonSuffix}${meta.channel ? `, Ch ${meta.channel}` : ''}`,
      eapol: null,
    };
  }

  // Control Frames
  if (frameType === 1) {
    const ctrlNames: Record<number, string> = {
      8: 'BlockAck Req',
      9: 'BlockAck',
      10: 'PS-Poll',
      11: 'RTS',
      12: 'CTS',
      13: 'ACK',
    };
    const label = ctrlNames[subtype] ?? `Ctrl-${subtype}`;
    return {
      category: 'control',
      protocol: '802.11',
      source: addr2,
      destination: addr1,
      bssid: null,
      ssid: null,
      channel: meta.channel,
      frequencyMhz: meta.frequencyMhz,
      rssiDbm: meta.rssiDbm,
      frameTypeLabel: label,
      info: `${label}`,
      eapol: null,
    };
  }

  // Data Frames (type === 2)
  const isQos = (subtype & 0x08) !== 0;
  const isNull = (subtype & 0x04) !== 0;
  let hdrLen = 24;
  if (toDs && fromDs) hdrLen += 6; // Addr4
  if (isQos) hdrLen += 2; // QoS Control
  if (fc & 0x8000) hdrLen += 4; // HT Control (order bit)

  // Map addresses per IEEE 802.11 ToDS/FromDS table
  let src = addr2;
  let dst = addr1;
  let bssid = addr3;
  if (toDs && !fromDs) {
    bssid = addr1;
    src = addr2;
    dst = addr3 ?? addr1;
  } else if (!toDs && fromDs) {
    dst = addr1;
    bssid = addr2;
    src = addr3 ?? addr2;
  } else if (!toDs && !fromDs) {
    dst = addr1;
    src = addr2;
    bssid = addr3;
  }

  // Inspect LLC/SNAP header for EAPOL (0x888E) or IP on unprotected Data frames
  const payloadOff = frameStart + hdrLen;
  if (!isNull && !isProtected && payloadOff + 8 <= bytes.length) {
    const isSnap =
      bytes[payloadOff] === 0xaa &&
      bytes[payloadOff + 1] === 0xaa &&
      bytes[payloadOff + 2] === 0x03;
    if (isSnap) {
      const etherType = readU16BE(bytes, payloadOff + 6);
      if (etherType === 0x888e) {
        const eapol = parseEapolKeyFrame(bytes, payloadOff + 8);
        return {
          category: 'handshake',
          protocol: 'EAPOL',
          source: src,
          destination: dst,
          bssid,
          ssid: null,
          channel: meta.channel,
          frequencyMhz: meta.frequencyMhz,
          rssiDbm: meta.rssiDbm,
          frameTypeLabel: eapol?.messageNumber ? `EAPOL M${eapol.messageNumber}/4` : 'EAPOL-Key',
          info: eapol
            ? `Key (${eapol.roleLabel})`
            : 'IEEE 802.1X Authentication / EAPOL',
          eapol,
        };
      }
      if (etherType === 0x0800 || etherType === 0x0806 || etherType === 0x86dd) {
        const ip = decodeIpPayload(bytes, payloadOff + 8, etherType);
        return {
          category: 'ip',
          protocol: ip.protocol,
          source: ip.source,
          destination: ip.destination,
          bssid,
          ssid: null,
          channel: meta.channel,
          frequencyMhz: meta.frequencyMhz,
          rssiDbm: meta.rssiDbm,
          frameTypeLabel: isQos ? 'QoS Data' : 'Data',
          info: ip.info,
          eapol: null,
        };
      }
    }
  }

  const label = isNull ? (isQos ? 'QoS Null' : 'Null Data') : isQos ? 'QoS Data' : 'Data';
  return {
    category: 'data',
    protocol: '802.11',
    source: src,
    destination: dst,
    bssid,
    ssid: null,
    channel: meta.channel,
    frequencyMhz: meta.frequencyMhz,
    rssiDbm: meta.rssiDbm,
    frameTypeLabel: label,
    info: isProtected ? `${label} (Encrypted WPA/RSN payload)` : `${label}`,
    eapol: null,
  };
}

function decodeEthernetFrame(
  bytes: Uint8Array
): Omit<DecodedPacket, 'number' | 'timestampSec' | 'relativeTimeSec' | 'capturedLen' | 'originalLen' | 'linkType' | 'hexPreview' | 'rawBytes'> {
  if (bytes.length < 14) {
    return {
      category: 'data',
      protocol: 'ETH',
      source: '—',
      destination: '—',
      bssid: null,
      ssid: null,
      channel: null,
      frequencyMhz: null,
      rssiDbm: null,
      frameTypeLabel: 'Short Frame',
      info: `Truncated Ethernet frame (${bytes.length}B)`,
      eapol: null,
    };
  }
  const dstMac = formatMac(bytes, 0);
  const srcMac = formatMac(bytes, 6);
  let etherType = readU16BE(bytes, 12);
  let l3Off = 14;
  // Handle single 802.1Q VLAN tag
  if (etherType === 0x8100 && bytes.length >= 18) {
    etherType = readU16BE(bytes, 16);
    l3Off = 18;
  }

  if (etherType === 0x888e) {
    const eapol = parseEapolKeyFrame(bytes, l3Off);
    return {
      category: 'handshake',
      protocol: 'EAPOL',
      source: srcMac,
      destination: dstMac,
      bssid: null,
      ssid: null,
      channel: null,
      frequencyMhz: null,
      rssiDbm: null,
      frameTypeLabel: eapol?.messageNumber ? `EAPOL M${eapol.messageNumber}/4` : 'EAPOL-Key',
      info: eapol ? `Key (${eapol.roleLabel})` : 'IEEE 802.1X Authentication / EAPOL',
      eapol,
    };
  }

  const ip = decodeIpPayload(bytes, l3Off, etherType);
  return {
    category: 'ip',
    protocol: ip.protocol,
    source: ip.source === '—' ? srcMac : ip.source,
    destination: ip.destination === '—' ? dstMac : ip.destination,
    bssid: null,
    ssid: null,
    channel: null,
    frequencyMhz: null,
    rssiDbm: null,
    frameTypeLabel: 'Ethernet II',
    info: ip.info,
    eapol: null,
  };
}

/**
 * Decodes a single raw frame buffer into a structured DecodedPacket.
 */
export function decodeRawFrame(
  rawBytes: Uint8Array,
  linkType: number,
  number: number,
  timestampSec: number,
  firstTimestampSec: number,
  originalLen = rawBytes.length
): DecodedPacket {
  let decoded: Omit<
    DecodedPacket,
    'number' | 'timestampSec' | 'relativeTimeSec' | 'capturedLen' | 'originalLen' | 'linkType' | 'hexPreview' | 'rawBytes'
  >;

  if (linkType === LINKTYPE_IEEE802_11_RADIOTAP) {
    const rt = parseRadiotapHeader(rawBytes);
    decoded = decode80211Frame(rawBytes, rt.headerLen, rt);
  } else if (linkType === LINKTYPE_IEEE802_11) {
    decoded = decode80211Frame(rawBytes, 0, {
      channel: null,
      frequencyMhz: null,
      rssiDbm: null,
    });
  } else if (linkType === LINKTYPE_RAW_IP) {
    const version = rawBytes.length > 0 ? (rawBytes[0] >> 4) & 0x0f : 0;
    const etherType = version === 6 ? 0x86dd : 0x0800;
    const ip = decodeIpPayload(rawBytes, 0, etherType);
    decoded = {
      category: 'ip',
      protocol: ip.protocol,
      source: ip.source,
      destination: ip.destination,
      bssid: null,
      ssid: null,
      channel: null,
      frequencyMhz: null,
      rssiDbm: null,
      frameTypeLabel: 'Raw IP',
      info: ip.info,
      eapol: null,
    };
  } else {
    decoded = decodeEthernetFrame(rawBytes);
  }

  return {
    ...decoded,
    number,
    timestampSec,
    relativeTimeSec: Math.max(0, timestampSec - firstTimestampSec),
    capturedLen: rawBytes.length,
    originalLen,
    linkType,
    hexPreview: formatHexPreview(rawBytes),
    rawBytes,
  };
}

/**
 * Groups decoded EAPOL handshake frames into `{ bssid ↔ station }` sessions and matches SSIDs
 * observed from beacons/probe responses in the same capture.
 */
export function buildHandshakeSummaries(packets: DecodedPacket[]): HandshakeSessionSummary[] {
  const ssidByBssid = new Map<string, string>();
  for (const p of packets) {
    if (p.bssid && p.ssid && p.ssid !== '<hidden>' && !ssidByBssid.has(p.bssid.toLowerCase())) {
      ssidByBssid.set(p.bssid.toLowerCase(), p.ssid);
    }
  }

  const sessions = new Map<string, HandshakeSessionSummary>();
  for (const p of packets) {
    if (p.category !== 'handshake' || !p.eapol) continue;
    const bssid = (p.bssid ?? p.source).toLowerCase();
    const other = p.source.toLowerCase() === bssid ? p.destination.toLowerCase() : p.source.toLowerCase();
    const station = other || p.destination.toLowerCase();
    const id = `${bssid}__${station}`;

    let entry = sessions.get(id);
    if (!entry) {
      entry = {
        id,
        bssid,
        station,
        ssid: ssidByBssid.get(bssid) ?? null,
        channel: p.channel,
        messagesSeen: [],
        complete4Way: false,
        hasPairwiseMinimum: false,
        frameNumbers: [],
        firstSeenRelSec: p.relativeTimeSec,
        lastSeenRelSec: p.relativeTimeSec,
      };
      sessions.set(id, entry);
    }
    entry.frameNumbers.push(p.number);
    entry.lastSeenRelSec = Math.max(entry.lastSeenRelSec, p.relativeTimeSec);
    if (!entry.channel && p.channel) entry.channel = p.channel;
    if (!entry.ssid && ssidByBssid.has(bssid)) entry.ssid = ssidByBssid.get(bssid) ?? null;

    if (p.eapol.messageNumber && !entry.messagesSeen.includes(p.eapol.messageNumber)) {
      entry.messagesSeen.push(p.eapol.messageNumber);
      entry.messagesSeen.sort((a, b) => a - b);
    }
    entry.complete4Way =
      entry.messagesSeen.includes(1) &&
      entry.messagesSeen.includes(2) &&
      entry.messagesSeen.includes(3) &&
      entry.messagesSeen.includes(4);
    entry.hasPairwiseMinimum =
      (entry.messagesSeen.includes(1) && entry.messagesSeen.includes(2)) ||
      (entry.messagesSeen.includes(2) && entry.messagesSeen.includes(3));
  }

  return Array.from(sessions.values()).sort((a, b) => {
    if (a.complete4Way !== b.complete4Way) return a.complete4Way ? -1 : 1;
    return b.messagesSeen.length - a.messagesSeen.length;
  });
}

export function computePacketStats(
  packets: DecodedPacket[],
  handshakes: HandshakeSessionSummary[]
): PacketCaptureStats {
  let management = 0;
  let beacons = 0;
  let data = 0;
  let deauthAlerts = 0;
  let ipPackets = 0;
  let handshakeFrames = 0;

  for (const p of packets) {
    if (p.category === 'handshake') handshakeFrames++;
    else if (p.category === 'management') {
      management++;
      if (p.frameTypeLabel === 'Beacon') beacons++;
    } else if (p.category === 'deauth') {
      deauthAlerts++;
      management++;
    } else if (p.category === 'data') {
      data++;
    } else if (p.category === 'ip') {
      ipPackets++;
    }
  }

  return {
    total: packets.length,
    handshakes: handshakeFrames,
    handshakeSessions: handshakes.length,
    complete4WayCount: handshakes.filter((h) => h.complete4Way).length,
    management,
    beacons,
    data,
    deauthAlerts,
    ipPackets,
  };
}

/**
 * Parses a classic binary libpcap (`.pcap`) file (little-endian or big-endian,
 * microsecond or nanosecond timestamps).
 */
export function parsePcapBuffer(buffer: Uint8Array, maxPackets = 2500): ParsedPcapResult {
  const emptyStats: PacketCaptureStats = {
    total: 0,
    handshakes: 0,
    handshakeSessions: 0,
    complete4WayCount: 0,
    management: 0,
    beacons: 0,
    data: 0,
    deauthAlerts: 0,
    ipPackets: 0,
  };

  if (!buffer || buffer.length < 24) {
    return {
      ok: false,
      error: 'File is too small to be a valid .pcap capture (minimum 24-byte global header).',
      linkType: 0,
      linkTypeLabel: 'Unknown',
      isNanosecond: false,
      littleEndian: true,
      snapLen: 0,
      versionMajor: 0,
      versionMinor: 0,
      packets: [],
      handshakes: [],
      stats: emptyStats,
    };
  }

  const magicBE = readU32BE(buffer, 0);
  let littleEndian = true;
  let isNanosecond = false;

  if (magicBE === PCAP_MAGIC_MICRO_BE) {
    littleEndian = false;
    isNanosecond = false;
  } else if (magicBE === PCAP_MAGIC_MICRO_LE) {
    littleEndian = true;
    isNanosecond = false;
  } else if (magicBE === PCAP_MAGIC_NANO_BE) {
    littleEndian = false;
    isNanosecond = true;
  } else if (magicBE === PCAP_MAGIC_NANO_LE) {
    littleEndian = true;
    isNanosecond = true;
  } else if (magicBE === 0x0a0d0d0a) {
    return {
      ok: false,
      error: 'This file uses pcapng format. Export or save it as classic .pcap (libpcap) in Wireshark/tshark to open directly offline.',
      linkType: 0,
      linkTypeLabel: 'pcapng (unsupported offline)',
      isNanosecond: false,
      littleEndian: true,
      snapLen: 0,
      versionMajor: 0,
      versionMinor: 0,
      packets: [],
      handshakes: [],
      stats: emptyStats,
    };
  } else {
    return {
      ok: false,
      error: `Unrecognized .pcap magic header (0x${magicBE.toString(16).padStart(8, '0')}).`,
      linkType: 0,
      linkTypeLabel: 'Unknown',
      isNanosecond: false,
      littleEndian: true,
      snapLen: 0,
      versionMajor: 0,
      versionMinor: 0,
      packets: [],
      handshakes: [],
      stats: emptyStats,
    };
  }

  const r16 = littleEndian ? readU16LE : readU16BE;
  const r32 = littleEndian ? readU32LE : readU32BE;

  const versionMajor = r16(buffer, 4);
  const versionMinor = r16(buffer, 6);
  const snapLen = r32(buffer, 16);
  const linkType = r32(buffer, 20);

  const packets: DecodedPacket[] = [];
  let offset = 24;
  let firstTs: number | null = null;
  let idx = 0;

  while (offset + 16 <= buffer.length && idx < maxPackets) {
    const tsSec = r32(buffer, offset);
    const tsSub = r32(buffer, offset + 4);
    const inclLen = r32(buffer, offset + 8);
    const origLen = r32(buffer, offset + 12);
    offset += 16;

    if (inclLen > buffer.length - offset || inclLen > 16 * 1024 * 1024) {
      break;
    }

    const rawBytes = buffer.slice(offset, offset + inclLen);
    offset += inclLen;

    const timestampSec = tsSec + tsSub / (isNanosecond ? 1_000_000_000 : 1_000_000);
    if (firstTs === null) firstTs = timestampSec;
    idx++;
    packets.push(decodeRawFrame(rawBytes, linkType, idx, timestampSec, firstTs, origLen));
  }

  const handshakes = buildHandshakeSummaries(packets);
  const stats = computePacketStats(packets, handshakes);

  return {
    ok: true,
    linkType,
    linkTypeLabel: getLinkTypeLabel(linkType),
    isNanosecond,
    littleEndian,
    snapLen,
    versionMajor,
    versionMinor,
    packets,
    handshakes,
    stats,
  };
}

/**
 * Serializes decoded packets containing raw frame bytes back into a valid classic
 * little-endian libpcap (`.pcap`) file readable by Wireshark/tshark/aircrack-ng.
 */
export function buildPcapBytes(packets: DecodedPacket[], linkType = LINKTYPE_IEEE802_11_RADIOTAP): Uint8Array {
  const valid = packets.filter((p): p is DecodedPacket & { rawBytes: Uint8Array } =>
    Boolean(p.rawBytes && p.rawBytes.length > 0)
  );
  const resolvedLinkType = valid[0]?.linkType ?? linkType;

  let totalBytes = 24;
  for (const p of valid) {
    totalBytes += 16 + p.rawBytes.length;
  }

  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);
  // Global header (24 bytes, little-endian microsecond pcap)
  view.setUint32(0, PCAP_MAGIC_MICRO_BE, true);
  view.setUint16(4, 2, true);
  view.setUint16(6, 4, true);
  view.setInt32(8, 0, true);
  view.setUint32(12, 0, true);
  view.setUint32(16, 65535, true);
  view.setUint32(20, resolvedLinkType, true);

  let off = 24;
  for (const p of valid) {
    const sec = Math.floor(Math.max(0, p.timestampSec));
    const usec = Math.min(999_999, Math.round((Math.max(0, p.timestampSec) - sec) * 1_000_000));
    view.setUint32(off, sec, true);
    view.setUint32(off + 4, usec, true);
    view.setUint32(off + 8, p.rawBytes.length, true);
    view.setUint32(off + 12, p.originalLen || p.rawBytes.length, true);
    off += 16;
    out.set(p.rawBytes, off);
    off += p.rawBytes.length;
  }

  return out;
}

export function filterPackets(
  packets: DecodedPacket[],
  mode: PacketFilterMode,
  searchQuery: string
): DecodedPacket[] {
  const q = searchQuery.trim().toLowerCase();
  return packets.filter((p) => {
    if (mode !== 'all') {
      if (mode === 'management') {
        if (p.category !== 'management' && p.category !== 'deauth') return false;
      } else if (p.category !== mode) {
        return false;
      }
    }
    if (!q) return true;
    const hay = `${p.protocol} ${p.source} ${p.destination} ${p.bssid ?? ''} ${p.ssid ?? ''} ${p.frameTypeLabel} ${p.info} ${p.channel ?? ''}`.toLowerCase();
    return hay.includes(q);
  });
}

export function decodeBase64ToUint8Array(base64: string): Uint8Array {
  const binary =
    typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
