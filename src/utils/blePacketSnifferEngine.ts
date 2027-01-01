/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Real-Time Bluetooth Low Energy (BLE) Packet Capture Sniffer Engine
 *
 * Pure TypeScript module for normalizing, dissecting, filtering, summarizing,
 * and exporting live BLE Advertisement payloads (ADV_IND / SCAN_RSP / ADV_NONCONN_IND)
 * and GATT Characteristic Reads (GATT_READ / GATT_NOTIFY) captured from Web Bluetooth,
 * host OS HCI controllers, Ubertooth / Heltec T114, or operator hex/btmon feeds.
 */

import { buildBleGattPcapBytes } from './gotchiModulesEngine.ts';
import { classifyRealSignalDevice } from './liveSignalEngine.ts';
import {
  BLE_ADV_CHANNEL_FREQ,
  type BleAdStructure,
  decodeBleLinkLayerHex,
  parseUbertoothBtleOutput,
} from './ubertoothEngine.ts';

export type BlePacketKind =
  | 'ADV_IND'
  | 'ADV_NONCONN_IND'
  | 'ADV_SCAN_IND'
  | 'SCAN_RSP'
  | 'GATT_READ'
  | 'GATT_NOTIFY';

export type BlePacketCategory = 'advertisement' | 'gatt-read';

export type BleSnifferSource =
  | 'web-bluetooth-scan'
  | 'web-bluetooth-gatt'
  | 'host-hci'
  | 'btmon-ingest'
  | 'hex-ingest'
  | 'sig-test-vector';

export interface BleSnifferPacket {
  id: string;
  seq: number;
  timestampIso: string;
  relativeMs: number;
  category: BlePacketCategory;
  pduType: BlePacketKind;
  source: BleSnifferSource;
  deviceName: string;
  macOrDeviceId: string;
  channel: number | null;
  freqMhz: number | null;
  rssiDbm: number | null;
  txPowerDbm: number | null;
  serviceUuid: string | null;
  characteristicUuid: string | null;
  attHandle: string | null;
  properties: string[];
  rawHex: string;
  byteLength: number;
  decodedSummary: string;
  adStructures: BleAdStructure[];
  utf8Preview: string;
  decimalBytes: number[];
  vendorHint: string | null;
  notes: string | null;
}

export interface BleSnifferFilter {
  category: 'all' | BlePacketCategory;
  channel: 'all' | 37 | 38 | 39 | 'gatt-link';
  query: string;
}

export interface BleSnifferStats {
  totalCount: number;
  advCount: number;
  gattReadCount: number;
  uniqueDevices: number;
  avgRssiDbm: number | null;
  totalBytes: number;
  channelCounts: {
    ch37: number;
    ch38: number;
    ch39: number;
    gattLink: number;
  };
}

export interface HexAsciiRow {
  offsetHex: string;
  hexCols: string;
  ascii: string;
}

const SIG_SERVICE_NAMES: Record<string, string> = {
  '0x1800': 'Generic Access',
  '0x1801': 'Generic Attribute',
  '0x180A': 'Device Information',
  '0x180D': 'Heart Rate Service',
  '0x180F': 'Battery Service',
  '0x1812': 'Human Interface Device',
  '0x181A': 'Environmental Sensing',
  '0x184E': 'Audio Stream Control (LE Audio)',
  '0xFE9F': 'Google Fast Pair',
  '0xFD6F': 'Exposure Notification',
  '0xFFFA': 'ASTM F3411 Drone Remote ID',
};

const SIG_CHAR_NAMES: Record<string, string> = {
  '0x2A00': 'Device Name',
  '0x2A01': 'Appearance',
  '0x2A19': 'Battery Level',
  '0x2A24': 'Model Number String',
  '0x2A25': 'Serial Number String',
  '0x2A26': 'Firmware Revision String',
  '0x2A27': 'Hardware Revision String',
  '0x2A28': 'Software Revision String',
  '0x2A29': 'Manufacturer Name String',
  '0x2A37': 'Heart Rate Measurement',
  '0x2A6E': 'Temperature',
  '0x2A6F': 'Humidity',
  '0x2B7D': 'Volume Control State',
  '0x2BC4': 'Sink ASE State',
};

const UTF8_TEXT_CHARS = new Set([
  '0x2A00',
  '0x2A24',
  '0x2A25',
  '0x2A26',
  '0x2A27',
  '0x2A28',
  '0x2A29',
]);

export function formatBytesToSpacedHex(bytes: number[] | Uint8Array): string {
  return Array.from(bytes)
    .map((b) => (b & 0xff).toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
}

export function decodeBytesToAsciiPreview(bytes: number[] | Uint8Array): string {
  const arr = Array.from(bytes);
  if (arr.length === 0) return '(empty)';
  return arr
    .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
    .join('');
}

export function normalizeHexPayload(raw: string): {
  valid: boolean;
  bytes: number[];
  spacedHex: string;
  compactHex: string;
  error?: string;
} {
  const stripped = String(raw ?? '')
    .replace(/0x/gi, ' ')
    .replace(/[^0-9a-fA-F]/g, '');

  if (!stripped) {
    return {
      valid: false,
      bytes: [],
      spacedHex: '',
      compactHex: '',
      error: 'Enter at least one hex byte (e.g. 02 01 06 09 09 4B 6F 61 6C 61).',
    };
  }
  if (stripped.length % 2 !== 0) {
    return {
      valid: false,
      bytes: [],
      spacedHex: '',
      compactHex: '',
      error: 'Hex input must contain an even number of hex digits.',
    };
  }

  const bytes: number[] = [];
  for (let i = 0; i < stripped.length; i += 2) {
    bytes.push(parseInt(stripped.slice(i, i + 2), 16));
  }

  return {
    valid: true,
    bytes,
    spacedHex: formatBytesToSpacedHex(bytes),
    compactHex: stripped.toUpperCase(),
  };
}

export function normalizeBleUuid(uuid: string | null | undefined): string | null {
  if (!uuid) return null;
  const trimmed = uuid.trim();
  if (!trimmed) return null;

  const baseMatch = /^0000([0-9a-fA-F]{4})-0000-1000-8000-00805f9b34fb$/i.exec(trimmed);
  if (baseMatch) {
    return `0x${baseMatch[1].toUpperCase()}`;
  }

  const shortMatch = /^(?:0x)?([0-9a-fA-F]{4})$/i.exec(trimmed);
  if (shortMatch) {
    return `0x${shortMatch[1].toUpperCase()}`;
  }

  const named: Record<string, string> = {
    generic_access: '0x1800',
    generic_attribute: '0x1801',
    device_information: '0x180A',
    heart_rate: '0x180D',
    battery_service: '0x180F',
    human_interface_device: '0x1812',
    environmental_sensing: '0x181A',
    battery_level: '0x2A19',
    manufacturer_name_string: '0x2A29',
    firmware_revision_string: '0x2A26',
    heart_rate_measurement: '0x2A37',
  };
  if (named[trimmed.toLowerCase()]) {
    return named[trimmed.toLowerCase()];
  }

  return trimmed.toUpperCase();
}

export function decodeBluetoothSigGattValue(
  serviceUuid: string | null,
  charUuid: string | null,
  bytes: number[]
): {
  serviceName: string;
  characteristicName: string;
  formattedValue: string;
  utf8: string;
  decimal: number[];
} {
  const normSvc = normalizeBleUuid(serviceUuid);
  const normChar = normalizeBleUuid(charUuid);
  const serviceName = (normSvc && SIG_SERVICE_NAMES[normSvc]) || normSvc || 'Custom Service';
  const characteristicName =
    (normChar && SIG_CHAR_NAMES[normChar]) || normChar || 'GATT Characteristic';
  const utf8 = decodeBytesToAsciiPreview(bytes);

  if (bytes.length === 0) {
    return {
      serviceName,
      characteristicName,
      formattedValue: '(0 bytes)',
      utf8: '(empty)',
      decimal: [],
    };
  }

  if (normChar === '0x2A19') {
    const pct = bytes[0];
    return {
      serviceName,
      characteristicName,
      formattedValue: `${pct}% Battery`,
      utf8,
      decimal: [...bytes],
    };
  }

  if (normChar && UTF8_TEXT_CHARS.has(normChar)) {
    const text = bytes
      .filter((b) => b >= 32 && b <= 126)
      .map((b) => String.fromCharCode(b))
      .join('')
      .trim();
    return {
      serviceName,
      characteristicName,
      formattedValue: text ? `"${text}"` : formatBytesToSpacedHex(bytes),
      utf8,
      decimal: [...bytes],
    };
  }

  if (normChar === '0x2A37') {
    const flags = bytes[0];
    const is16Bit = (flags & 0x01) !== 0;
    const bpm =
      is16Bit && bytes.length >= 3
        ? bytes[1] | (bytes[2] << 8)
        : bytes.length >= 2
          ? bytes[1]
          : bytes[0];
    const contact = (flags & 0x06) === 0x06 ? ' · Contact OK' : '';
    return {
      serviceName,
      characteristicName,
      formattedValue: `${bpm} bpm${contact}`,
      utf8,
      decimal: [...bytes],
    };
  }

  if (normChar === '0x2A6E' && bytes.length >= 2) {
    const raw = (bytes[1] << 8) | bytes[0];
    const signed = raw > 0x7fff ? raw - 0x10000 : raw;
    return {
      serviceName,
      characteristicName,
      formattedValue: `${(signed / 100).toFixed(2)} °C`,
      utf8,
      decimal: [...bytes],
    };
  }

  if (normChar === '0x2A6F' && bytes.length >= 2) {
    const raw = (bytes[1] << 8) | bytes[0];
    return {
      serviceName,
      characteristicName,
      formattedValue: `${(raw / 100).toFixed(2)} % RH`,
      utf8,
      decimal: [...bytes],
    };
  }

  if (normChar === '0x2B7D' && bytes.length >= 1) {
    const vol = bytes[0];
    const muted = bytes.length >= 2 && bytes[1] === 1 ? ' (Muted)' : '';
    return {
      serviceName,
      characteristicName,
      formattedValue: `Volume ${vol}/255${muted}`,
      utf8,
      decimal: [...bytes],
    };
  }

  const printableCount = bytes.filter((b) => b >= 32 && b <= 126).length;
  const mostlyAscii = bytes.length >= 3 && printableCount / bytes.length >= 0.8;
  return {
    serviceName,
    characteristicName,
    formattedValue: mostlyAscii
      ? `"${utf8}"`
      : `[${bytes.join(', ')}] (${bytes.length}B)`,
    utf8,
    decimal: [...bytes],
  };
}

export interface WebBleAdvLike {
  device?: { id?: string; name?: string };
  rssi?: number;
  txPower?: number;
  uuids?: string[];
  manufacturerData?: Map<number, DataView>;
  serviceData?: Map<string, DataView>;
}

/**
 * Reconstructs authentic BLE Advertising Data (AD TLV) bytes from a browser
 * Web Bluetooth `advertisementreceived` event so it dissects identically to RF captures.
 */
export function serializeWebBleAdvertisementToAdBytes(evt: WebBleAdvLike): number[] {
  const out: number[] = [];

  // Flags AD structure (0x01: LE General Discoverable | BR/EDR Not Supported)
  out.push(0x02, 0x01, 0x06);

  const name = evt.device?.name?.trim();
  if (name) {
    const nameBytes = Array.from(new TextEncoder().encode(name)).slice(0, 26);
    if (nameBytes.length > 0) {
      out.push(1 + nameBytes.length, 0x09, ...nameBytes);
    }
  }

  if (typeof evt.txPower === 'number' && Number.isFinite(evt.txPower)) {
    const signedByte = evt.txPower < 0 ? 256 + Math.round(evt.txPower) : Math.round(evt.txPower);
    out.push(0x02, 0x0a, signedByte & 0xff);
  }

  if (Array.isArray(evt.uuids) && evt.uuids.length > 0) {
    const uuid16Pairs: number[] = [];
    for (const u of evt.uuids) {
      const norm = normalizeBleUuid(u);
      if (norm && /^0x[0-9A-F]{4}$/.test(norm)) {
        const val = parseInt(norm.slice(2), 16);
        uuid16Pairs.push(val & 0xff, (val >> 8) & 0xff);
      }
    }
    if (uuid16Pairs.length > 0) {
      out.push(1 + uuid16Pairs.length, 0x03, ...uuid16Pairs);
    }
  }

  if (evt.serviceData && typeof evt.serviceData.forEach === 'function') {
    evt.serviceData.forEach((dv, uuid) => {
      const norm = normalizeBleUuid(uuid);
      if (!norm || !/^0x[0-9A-F]{4}$/.test(norm)) return;
      const val = parseInt(norm.slice(2), 16);
      const dataBytes = Array.from(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength)).slice(
        0,
        24
      );
      out.push(3 + dataBytes.length, 0x16, val & 0xff, (val >> 8) & 0xff, ...dataBytes);
    });
  }

  if (evt.manufacturerData && typeof evt.manufacturerData.forEach === 'function') {
    evt.manufacturerData.forEach((dv, companyId) => {
      const dataBytes = Array.from(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength)).slice(
        0,
        24
      );
      out.push(3 + dataBytes.length, 0xff, companyId & 0xff, (companyId >> 8) & 0xff, ...dataBytes);
    });
  }

  return out;
}

export function createAdvertisementPacket(input: {
  seq: number;
  timestampIso?: string;
  relativeMs?: number;
  deviceName?: string;
  macOrDeviceId?: string;
  channel?: 37 | 38 | 39 | null;
  rssiDbm?: number | null;
  txPowerDbm?: number | null;
  pduType?: 'ADV_IND' | 'ADV_NONCONN_IND' | 'ADV_SCAN_IND' | 'SCAN_RSP';
  serviceUuid?: string | null;
  rawHex: string;
  source: BleSnifferSource;
  notes?: string | null;
}): BleSnifferPacket {
  const timestampIso = input.timestampIso ?? new Date().toISOString();
  const norm = normalizeHexPayload(input.rawHex);
  const decoded = norm.valid ? decodeBleLinkLayerHex(norm.compactHex) : null;

  const resolvedMac = (
    input.macOrDeviceId ||
    decoded?.advertiserMac ||
    'UNSPECIFIED'
  ).toUpperCase();

  const resolvedName =
    input.deviceName?.trim() ||
    decoded?.localName ||
    (resolvedMac !== 'UNSPECIFIED' ? `BLE ${resolvedMac.slice(-8)}` : 'Unnamed BLE Advertiser');

  const resolvedServiceUuid =
    normalizeBleUuid(input.serviceUuid) ||
    normalizeBleUuid(decoded?.serviceUuids[0]) ||
    null;

  const classified = classifyRealSignalDevice({
    transport: 'BLE',
    nameOrSsid: resolvedName,
    mac: resolvedMac,
    serviceUuid: resolvedServiceUuid ?? undefined,
  });

  const resolvedChannel =
    input.channel === 37 || input.channel === 38 || input.channel === 39
      ? input.channel
      : null;

  const summaryParts: string[] = [];
  if (decoded?.adStructures.length) {
    for (const ad of decoded.adStructures.slice(0, 3)) {
      summaryParts.push(`${ad.typeName}: ${ad.decoded}`);
    }
  } else if (resolvedServiceUuid) {
    summaryParts.push(
      `Service ${resolvedServiceUuid} (${SIG_SERVICE_NAMES[resolvedServiceUuid] ?? 'BLE Peripheral'})`
    );
  } else if (norm.bytes.length > 0) {
    summaryParts.push(`${norm.bytes.length}B advertising payload`);
  } else {
    summaryParts.push('BLE Advertisement observation');
  }

  return {
    id: `ble-pkt-${input.seq}-${Date.now().toString(36)}`,
    seq: input.seq,
    timestampIso,
    relativeMs: Math.max(0, Math.round(input.relativeMs ?? 0)),
    category: 'advertisement',
    pduType:
      input.pduType ??
      ((decoded?.pduTypeName === 'SCAN_RSP' ||
      decoded?.pduTypeName === 'ADV_NONCONN_IND' ||
      decoded?.pduTypeName === 'ADV_SCAN_IND'
        ? decoded.pduTypeName
        : 'ADV_IND') as BlePacketKind),
    source: input.source,
    deviceName: resolvedName,
    macOrDeviceId: resolvedMac,
    channel: resolvedChannel,
    freqMhz: resolvedChannel ? BLE_ADV_CHANNEL_FREQ[resolvedChannel] : null,
    rssiDbm: typeof input.rssiDbm === 'number' ? input.rssiDbm : null,
    txPowerDbm: typeof input.txPowerDbm === 'number' ? input.txPowerDbm : null,
    serviceUuid: resolvedServiceUuid,
    characteristicUuid: null,
    attHandle: null,
    properties: [],
    rawHex: norm.spacedHex,
    byteLength: norm.bytes.length,
    decodedSummary: summaryParts.join(' · '),
    adStructures: decoded?.adStructures ?? [],
    utf8Preview: decodeBytesToAsciiPreview(norm.bytes),
    decimalBytes: norm.bytes,
    vendorHint: decoded?.manufacturerHint || classified.vendorHint || null,
    notes: input.notes ?? null,
  };
}

export function createGattReadPacket(input: {
  seq: number;
  timestampIso?: string;
  relativeMs?: number;
  deviceName: string;
  macOrDeviceId: string;
  serviceUuid: string;
  characteristicUuid: string;
  attHandle?: string | null;
  properties?: string[];
  bytes: number[];
  rssiDbm?: number | null;
  pduType?: 'GATT_READ' | 'GATT_NOTIFY';
  source: BleSnifferSource;
  notes?: string | null;
}): BleSnifferPacket {
  const timestampIso = input.timestampIso ?? new Date().toISOString();
  const normSvc = normalizeBleUuid(input.serviceUuid) ?? input.serviceUuid;
  const normChar = normalizeBleUuid(input.characteristicUuid) ?? input.characteristicUuid;
  const decoded = decodeBluetoothSigGattValue(normSvc, normChar, input.bytes);
  const classified = classifyRealSignalDevice({
    transport: 'BLE',
    nameOrSsid: input.deviceName,
    mac: input.macOrDeviceId,
    serviceUuid: normSvc,
  });

  return {
    id: `ble-pkt-${input.seq}-${Date.now().toString(36)}`,
    seq: input.seq,
    timestampIso,
    relativeMs: Math.max(0, Math.round(input.relativeMs ?? 0)),
    category: 'gatt-read',
    pduType: input.pduType ?? 'GATT_READ',
    source: input.source,
    deviceName: input.deviceName.trim() || 'BLE GATT Peripheral',
    macOrDeviceId: input.macOrDeviceId.toUpperCase(),
    channel: null,
    freqMhz: null,
    rssiDbm: typeof input.rssiDbm === 'number' ? input.rssiDbm : null,
    txPowerDbm: null,
    serviceUuid: normSvc,
    characteristicUuid: normChar,
    attHandle: input.attHandle ?? null,
    properties: input.properties && input.properties.length > 0 ? [...input.properties] : ['Read'],
    rawHex: formatBytesToSpacedHex(input.bytes),
    byteLength: input.bytes.length,
    decodedSummary: `${decoded.characteristicName}: ${decoded.formattedValue}`,
    adStructures: [],
    utf8Preview: decoded.utf8,
    decimalBytes: [...input.bytes],
    vendorHint: classified.vendorHint || null,
    notes: input.notes ?? `${decoded.serviceName} (${normSvc})`,
  };
}

/**
 * Parses operator-pasted or streamed BLE sniffer lines:
 * - Heltec/Platypus: PLATYPUS|BLE|MAC|RSSI|CH|PHY|NAME|UUID|HEX
 * - GATT pipe:       GATT|DEV_NAME|MAC|SERVICE_UUID|CHAR_UUID|HEX[|HANDLE]
 * - GATT kv:         GATT_READ service=0x180F char=0x2A19 hex=54 dev=HeartBand mac=AA:BB:...
 * - Ubertooth / btmon output (delegates to parseUbertoothBtleOutput)
 * - Raw AD / BLE LL hex payload (e.g. 02 01 06 09 09 50 6C 61 74 79 50 69)
 */
export function parseSnifferIngestText(
  rawText: string,
  startSeq: number,
  sessionStartMs: number,
  nowMs: number = Date.now()
): BleSnifferPacket[] {
  const trimmed = String(rawText ?? '').trim();
  if (!trimmed) return [];

  const packets: BleSnifferPacket[] = [];
  let nextSeq = startSeq;
  const relMs = Math.max(0, nowMs - sessionStartMs);
  const nowIso = new Date(nowMs).toISOString();

  // Check if entire text is Ubertooth / btmon multi-line block
  if (/freq=\d+|systime=|AdvA:/i.test(trimmed)) {
    const utPackets = parseUbertoothBtleOutput(trimmed, nowIso);
    for (const ut of utPackets) {
      packets.push(
        createAdvertisementPacket({
          seq: nextSeq++,
          timestampIso: ut.timestampIso,
          relativeMs: relMs,
          deviceName: ut.deviceName,
          macOrDeviceId: ut.mac,
          channel: ut.channel,
          rssiDbm: ut.rssiDbm,
          pduType:
            ut.pduType === 'SCAN_RSP' ||
            ut.pduType === 'ADV_NONCONN_IND' ||
            ut.pduType === 'ADV_SCAN_IND'
              ? ut.pduType
              : 'ADV_IND',
          serviceUuid: ut.serviceUuid,
          rawHex: ut.payloadHex,
          source: 'btmon-ingest',
          notes: `Parsed from btmon/ubertooth stream (AA ${ut.accessAddress})`,
        })
      );
    }
    if (packets.length > 0) return packets;
  }

  for (const rawLine of trimmed.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    // 1. Structured GATT pipe: GATT|Device|MAC|Service|Char|Hex[|Handle]
    if (/^GATT\|/i.test(line)) {
      const parts = line.split('|').map((p) => p.trim());
      if (parts.length >= 6) {
        const normHex = normalizeHexPayload(parts[5]);
        if (normHex.valid) {
          packets.push(
            createGattReadPacket({
              seq: nextSeq++,
              timestampIso: nowIso,
              relativeMs: relMs,
              deviceName: parts[1] || 'GATT Peripheral',
              macOrDeviceId: parts[2] || 'UNSPECIFIED',
              serviceUuid: parts[3] || '0x1800',
              characteristicUuid: parts[4] || '0x2A00',
              attHandle: parts[6] || null,
              bytes: normHex.bytes,
              source: 'hex-ingest',
            })
          );
        }
      }
      continue;
    }

    // 2. Structured GATT key=value line
    if (/^GATT_(?:READ|NOTIFY)\b/i.test(line)) {
      const isNotify = /^GATT_NOTIFY\b/i.test(line);
      const svcM = /service=([^\s]+)/i.exec(line);
      const charM = /char=([^\s]+)/i.exec(line);
      const hexM = /hex="([^"]+)"|hex=([0-9a-fA-F:\s-]+)/i.exec(line);
      const devM = /dev="([^"]+)"|dev=([^\s]+)/i.exec(line);
      const macM = /mac=([0-9A-Fa-f:]{17})/i.exec(line);
      const handleM = /handle=(0x[0-9a-fA-F]+)/i.exec(line);
      const normHex = normalizeHexPayload(hexM?.[1] || hexM?.[2] || '');
      if (svcM && charM && normHex.valid) {
        packets.push(
          createGattReadPacket({
            seq: nextSeq++,
            timestampIso: nowIso,
            relativeMs: relMs,
            deviceName: devM?.[1] || devM?.[2] || 'GATT Peripheral',
            macOrDeviceId: macM?.[1] || 'UNSPECIFIED',
            serviceUuid: svcM[1],
            characteristicUuid: charM[1],
            attHandle: handleM?.[1] || null,
            bytes: normHex.bytes,
            pduType: isNotify ? 'GATT_NOTIFY' : 'GATT_READ',
            source: 'hex-ingest',
          })
        );
      }
      continue;
    }

    // 3. PLATYPUS|BLE|MAC|RSSI|CH|PHY|NAME|UUID|HEX or NPC_BLE|...
    if (/^(?:PLATYPUS\|BLE|NPC_BLE)\|/i.test(line)) {
      const parts = line.split('|').map((p) => p.trim());
      const offset = parts[0].toUpperCase() === 'PLATYPUS' ? 2 : 1;
      const mac = parts[offset] || '00:00:00:00:00:00';
      const rssi = Number(parts[offset + 1]);
      const ch = Number(parts[offset + 2]);
      const name = parts[offset + 4] || 'BLE Frame';
      const uuid = parts[offset + 5] || '0x1800';
      const hex = parts[offset + 6] || '020106';
      packets.push(
        createAdvertisementPacket({
          seq: nextSeq++,
          timestampIso: nowIso,
          relativeMs: relMs,
          deviceName: name,
          macOrDeviceId: mac,
          channel: ch === 37 || ch === 38 || ch === 39 ? ch : 37,
          rssiDbm: Number.isFinite(rssi) ? rssi : -70,
          serviceUuid: uuid,
          rawHex: hex,
          source: 'btmon-ingest',
        })
      );
      continue;
    }

    // 4. Raw hex AD / LL payload
    const hexCheck = normalizeHexPayload(line);
    if (hexCheck.valid) {
      packets.push(
        createAdvertisementPacket({
          seq: nextSeq++,
          timestampIso: nowIso,
          relativeMs: relMs,
          channel: 37,
          rawHex: hexCheck.spacedHex,
          source: 'hex-ingest',
        })
      );
    }
  }

  return packets;
}

export function filterSnifferPackets(
  packets: BleSnifferPacket[],
  filter: BleSnifferFilter
): BleSnifferPacket[] {
  const q = filter.query.trim().toLowerCase();
  return packets.filter((pkt) => {
    if (filter.category !== 'all' && pkt.category !== filter.category) return false;
    if (filter.channel === 'gatt-link' && pkt.category !== 'gatt-read') return false;
    if (
      (filter.channel === 37 || filter.channel === 38 || filter.channel === 39) &&
      pkt.channel !== filter.channel
    ) {
      return false;
    }
    if (!q) return true;
    return (
      pkt.deviceName.toLowerCase().includes(q) ||
      pkt.macOrDeviceId.toLowerCase().includes(q) ||
      pkt.pduType.toLowerCase().includes(q) ||
      pkt.decodedSummary.toLowerCase().includes(q) ||
      pkt.rawHex.toLowerCase().includes(q) ||
      (pkt.serviceUuid ?? '').toLowerCase().includes(q) ||
      (pkt.characteristicUuid ?? '').toLowerCase().includes(q) ||
      (pkt.vendorHint ?? '').toLowerCase().includes(q)
    );
  });
}

export function computeSnifferStats(packets: BleSnifferPacket[]): BleSnifferStats {
  let advCount = 0;
  let gattReadCount = 0;
  let totalBytes = 0;
  let rssiSum = 0;
  let rssiCount = 0;
  const devices = new Set<string>();
  const channelCounts = { ch37: 0, ch38: 0, ch39: 0, gattLink: 0 };

  for (const pkt of packets) {
    if (pkt.category === 'advertisement') advCount += 1;
    else gattReadCount += 1;

    totalBytes += pkt.byteLength;
    devices.add(`${pkt.macOrDeviceId}|${pkt.deviceName}`);

    if (typeof pkt.rssiDbm === 'number' && pkt.rssiDbm < 0) {
      rssiSum += pkt.rssiDbm;
      rssiCount += 1;
    }

    if (pkt.channel === 37) channelCounts.ch37 += 1;
    else if (pkt.channel === 38) channelCounts.ch38 += 1;
    else if (pkt.channel === 39) channelCounts.ch39 += 1;
    else channelCounts.gattLink += 1;
  }

  return {
    totalCount: packets.length,
    advCount,
    gattReadCount,
    uniqueDevices: devices.size,
    avgRssiDbm: rssiCount > 0 ? Math.round(rssiSum / rssiCount) : null,
    totalBytes,
    channelCounts,
  };
}

export function formatHexAsciiRows(bytes: number[], bytesPerRow: number = 8): HexAsciiRow[] {
  if (bytes.length === 0) return [];
  const step = Math.max(4, Math.min(16, Math.round(bytesPerRow)));
  const rows: HexAsciiRow[] = [];
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.slice(i, i + step);
    const hexCols = slice
      .map((b) => (b & 0xff).toString(16).padStart(2, '0').toUpperCase())
      .join(' ')
      .padEnd(step * 3 - 1, ' ');
    const ascii = slice
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
      .join('');
    rows.push({
      offsetHex: i.toString(16).padStart(4, '0').toUpperCase(),
      hexCols,
      ascii,
    });
  }
  return rows;
}

export function buildSnifferPcapBytes(packets: BleSnifferPacket[]): Uint8Array {
  const frames = packets
    .map((pkt) => {
      const payload =
        pkt.decimalBytes.length > 0
          ? new Uint8Array(pkt.decimalBytes)
          : new TextEncoder().encode(`${pkt.pduType}:${pkt.macOrDeviceId}`);
      const ts = Date.parse(pkt.timestampIso);
      return {
        timestampMs: Number.isFinite(ts) ? ts : Date.now(),
        payload,
      };
    })
    .filter((f) => f.payload.length > 0);
  return buildBleGattPcapBytes(frames);
}

export function formatSnifferExportJson(packets: BleSnifferPacket[]): string {
  return JSON.stringify(
    {
      module: 'BleAudioLab Real-Time BLE Packet Capture Sniffer',
      exportedAt: new Date().toISOString(),
      packetCount: packets.length,
      packets,
    },
    null,
    2
  );
}

function escapeCsv(val: string | number | null): string {
  const s = val === null ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function formatSnifferExportCsv(packets: BleSnifferPacket[]): string {
  const header = [
    'Seq',
    'Timestamp',
    'RelativeMs',
    'Category',
    'PduType',
    'Source',
    'DeviceName',
    'MacOrId',
    'Channel',
    'FreqMhz',
    'RssiDbm',
    'ServiceUuid',
    'CharacteristicUuid',
    'ByteLength',
    'DecodedSummary',
    'RawHex',
  ].join(',');
  const rows = packets.map((p) =>
    [
      p.seq,
      p.timestampIso,
      p.relativeMs,
      p.category,
      p.pduType,
      p.source,
      p.deviceName,
      p.macOrDeviceId,
      p.channel,
      p.freqMhz,
      p.rssiDbm,
      p.serviceUuid,
      p.characteristicUuid,
      p.byteLength,
      p.decodedSummary,
      p.rawHex,
    ]
      .map(escapeCsv)
      .join(',')
  );
  return [header, ...rows].join('\n') + '\n';
}

/**
 * Generates deterministic Bluetooth SIG specification reference packets ONLY when
 * explicitly requested by the operator to test AD TLV and GATT Characteristic Read decoding.
 */
export function createSigReferenceBurstPackets(
  startSeq: number,
  sessionStartMs: number,
  nowMs: number = Date.now()
): BleSnifferPacket[] {
  const relBase = Math.max(0, nowMs - sessionStartMs);
  return [
    createAdvertisementPacket({
      seq: startSeq,
      timestampIso: new Date(nowMs).toISOString(),
      relativeMs: relBase,
      deviceName: 'KoalaBeacon-ENV',
      macOrDeviceId: 'D8:3A:DD:10:44:9B',
      channel: 37,
      rssiDbm: -54,
      txPowerDbm: -8,
      pduType: 'ADV_IND',
      serviceUuid: '0x181A',
      // Flags + Local Name "KoalaBeacon" + 16-bit UUIDs (0x180F, 0x181A) + TX Power -8 dBm
      rawHex: '02 01 06 0C 09 4B 6F 61 6C 61 42 65 61 63 6F 6E 05 03 0F 18 1A 18 02 0A F8',
      source: 'sig-test-vector',
      notes: 'Bluetooth SIG AD TLV reference advertisement (CH 37)',
    }),
    createAdvertisementPacket({
      seq: startSeq + 1,
      timestampIso: new Date(nowMs + 45).toISOString(),
      relativeMs: relBase + 45,
      deviceName: 'NordicAudio-T114',
      macOrDeviceId: 'E4:5F:01:88:2C:10',
      channel: 38,
      rssiDbm: -61,
      pduType: 'SCAN_RSP',
      serviceUuid: '0x184E',
      // Manufacturer Specific Data (0x0059 Nordic Semiconductor) + Service Data 0x184E
      rawHex: '02 01 06 08 FF 59 00 4E 50 43 32 34 07 16 4E 18 01 04 30 00',
      source: 'sig-test-vector',
      notes: 'Bluetooth SIG SCAN_RSP with Nordic Manufacturer Data (0x0059)',
    }),
    createGattReadPacket({
      seq: startSeq + 2,
      timestampIso: new Date(nowMs + 95).toISOString(),
      relativeMs: relBase + 95,
      deviceName: 'KoalaBeacon-ENV',
      macOrDeviceId: 'D8:3A:DD:10:44:9B',
      serviceUuid: '0x180F',
      characteristicUuid: '0x2A19',
      attHandle: '0x0014',
      properties: ['Read', 'Notify'],
      bytes: [0x54], // 84%
      rssiDbm: -54,
      pduType: 'GATT_READ',
      source: 'sig-test-vector',
      notes: 'Battery Service (0x180F) characteristic read',
    }),
    createGattReadPacket({
      seq: startSeq + 3,
      timestampIso: new Date(nowMs + 140).toISOString(),
      relativeMs: relBase + 140,
      deviceName: 'KoalaBeacon-ENV',
      macOrDeviceId: 'D8:3A:DD:10:44:9B',
      serviceUuid: '0x180A',
      characteristicUuid: '0x2A29',
      attHandle: '0x001C',
      properties: ['Read'],
      bytes: [0x4b, 0x6f, 0x61, 0x6c, 0x61, 0x4c, 0x61, 0x62, 0x73], // KoalaLabs
      rssiDbm: -54,
      pduType: 'GATT_READ',
      source: 'sig-test-vector',
      notes: 'Device Information (0x180A) Manufacturer Name read',
    }),
  ];
}
