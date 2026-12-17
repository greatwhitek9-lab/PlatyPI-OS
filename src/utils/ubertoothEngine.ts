/**
 * PlatyPiOS — Great Scott Gadgets Ubertooth One (1D50:6002) Engine
 *
 * Pure TypeScript hardware specifications, safe CLI command builders,
 * real output parsers (ubertooth-util, ubertooth-btle, ubertooth-rx, ubertooth-specan),
 * BLE Link Layer / Advertising Channel PDU hex dissector, and Sensor Fusion mappers.
 *
 * Strictly zero emulation: parsers process only real hardware or operator-supplied data.
 */

import type { HeltecBleFrame } from './heltecT114Logic.ts';
import { classifyRealSignalDevice } from './liveSignalEngine.ts';
import type { FusedGpsFix, FusedRfDetection } from './sensorFusionEngine.ts';

export type UbertoothActionMode =
  | 'util-version'
  | 'ble-follow'
  | 'ble-promiscuous'
  | 'bt-lap-survey'
  | 'specan-sweep'
  | 'reset';

export type UbertoothAdvChannel = 37 | 38 | 39;

export interface UbertoothUsbFilter {
  vendorId: number;
  productId: number;
  vendorHex: string;
  productHex: string;
  label: string;
  role: 'operational' | 'bootloader' | 'legacy';
}

export const UBERTOOTH_USB_FILTERS: readonly UbertoothUsbFilter[] = [
  {
    vendorId: 0x1d50,
    productId: 0x6002,
    vendorHex: '1d50',
    productHex: '6002',
    label: 'Great Scott Gadgets Ubertooth One (Runtime)',
    role: 'operational',
  },
  {
    vendorId: 0x1d50,
    productId: 0x6003,
    vendorHex: '1d50',
    productHex: '6003',
    label: 'Great Scott Gadgets Ubertooth One (DFU Bootloader)',
    role: 'bootloader',
  },
  {
    vendorId: 0x1d50,
    productId: 0x6000,
    vendorHex: '1d50',
    productHex: '6000',
    label: 'Ubertooth Zero (Legacy Runtime)',
    role: 'legacy',
  },
  {
    vendorId: 0x1d50,
    productId: 0x6001,
    vendorHex: '1d50',
    productHex: '6001',
    label: 'Ubertooth Zero (DFU Bootloader)',
    role: 'bootloader',
  },
] as const;

export const UBERTOOTH_BOARD_SPECS = {
  model: 'Great Scott Gadgets Ubertooth One',
  usbId: '1d50:6002',
  vendorDecimal: 7504,
  productDecimal: 24578,
  rfChip: 'TI CC2400 2.4 GHz RF Transceiver (2400–2483.5 MHz)',
  mcu: 'NXP LPC175x ARM Cortex-M3 @ 100 MHz + RF Front-End Amplifier',
  capabilities: [
    'Passive BLE Ch 37/38/39 advertising & connection-following (ubertooth-btle)',
    'Classic Bluetooth BR/EDR LAP & UAP discovery (ubertooth-rx)',
    'Real-time 2.4 GHz ISM Band Spectrum Analyzer (ubertooth-specan)',
    'Direct Wireshark DLT 256 (BLE LL) & DLT 255 (BT BB) PCAP capture',
  ],
  wiresharkBleDlt: 256,
  wiresharkBtDlt: 255,
  bleAdvertisingAccessAddress: '8E89BED6',
} as const;

export const UBERTOOTH_UDEV_RULES = `# Great Scott Gadgets Ubertooth One (1D50:6002 / 1D50:6003) non-root USB access
ACTION=="add", SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="6002", MODE="0666", GROUP="plugdev", SYMLINK+="ubertooth%n"
ACTION=="add", SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="6003", MODE="0666", GROUP="plugdev"
ACTION=="add", SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="6000", MODE="0666", GROUP="plugdev"
ACTION=="add", SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="6001", MODE="0666", GROUP="plugdev"
`;

export const UBERTOOTH_BINARIES = [
  'ubertooth-util',
  'ubertooth-btle',
  'ubertooth-rx',
  'ubertooth-specan',
] as const;

export interface UbertoothCliOptions {
  action: UbertoothActionMode;
  advChannel?: UbertoothAdvChannel;
  targetMac?: string;
  lowMhz?: number;
  highMhz?: number;
  pcapFilename?: string;
  timeoutSec?: number;
}

export interface UbertoothUtilInfo {
  firmwareVersion: string | null;
  apiVersion: string | null;
  partId: string | null;
  serialNumber: string | null;
  boardId: string | null;
  rawLines: string[];
}

export interface UbertoothBlePacket {
  id: string;
  timestampIso: string;
  channel: UbertoothAdvChannel;
  freqMhz: number;
  accessAddress: string;
  pduType: string;
  mac: string;
  rssiDbm: number;
  deviceName: string;
  serviceUuid: string;
  payloadHex: string;
  rawLine: string;
}

export interface UbertoothLapObservation {
  id: string;
  timestampIso: string;
  lap: string;
  uap: string | null;
  channel: number | null;
  snrDb: number | null;
  signalDbm: number | null;
  noiseDbm: number | null;
  clkOffset: number | null;
  errorBits: number | null;
}

export interface UbertoothSpecanPoint {
  freqMhz: number;
  rssiDbm: number;
  wifiOverlap: string;
  bleChannel: string | null;
}

export interface BleAdStructure {
  length: number;
  typeHex: string;
  typeName: string;
  valueHex: string;
  decoded: string;
}

export interface DecodedBleLinkLayerPacket {
  valid: boolean;
  error?: string;
  byteLength: number;
  hasAccessAddress: boolean;
  accessAddressHex: string | null;
  pduTypeCode: number | null;
  pduTypeName: string;
  txAddRandom: boolean | null;
  rxAddRandom: boolean | null;
  declaredPayloadLen: number | null;
  advertiserMac: string | null;
  adStructures: BleAdStructure[];
  localName: string | null;
  serviceUuids: string[];
  manufacturerHint: string | null;
  normalizedPayloadHex: string;
}

export const BLE_ADV_CHANNEL_FREQ: Record<UbertoothAdvChannel, number> = {
  37: 2402,
  38: 2426,
  39: 2480,
};

export function bleFreqMhzToChannel(freqMhz: number): number | null {
  if (freqMhz === 2402) return 37;
  if (freqMhz === 2426) return 38;
  if (freqMhz === 2480) return 39;
  if (freqMhz >= 2404 && freqMhz <= 2424 && freqMhz % 2 === 0) {
    return (freqMhz - 2404) / 2;
  }
  if (freqMhz >= 2428 && freqMhz <= 2478 && freqMhz % 2 === 0) {
    return (freqMhz - 2428) / 2 + 11;
  }
  return null;
}

export function describe24GhzCoexistence(freqMhz: number): {
  wifiOverlap: string;
  bleChannel: string | null;
} {
  let wifiOverlap = 'ISM 2.4 GHz';
  if (freqMhz >= 2401 && freqMhz <= 2423) {
    wifiOverlap = 'Wi-Fi CH 1';
  } else if (freqMhz >= 2424 && freqMhz <= 2426) {
    wifiOverlap = 'CH 1 / BLE Adv 38';
  } else if (freqMhz >= 2427 && freqMhz <= 2448) {
    wifiOverlap = 'Wi-Fi CH 6';
  } else if (freqMhz >= 2449 && freqMhz <= 2451) {
    wifiOverlap = 'CH 6 / CH 11 Guard';
  } else if (freqMhz >= 2452 && freqMhz <= 2473) {
    wifiOverlap = 'Wi-Fi CH 11';
  } else if (freqMhz >= 2474) {
    wifiOverlap = 'Upper Guard / BLE Adv 39';
  }

  const bleCh = bleFreqMhzToChannel(freqMhz);
  const bleChannel =
    bleCh === 37 || bleCh === 38 || bleCh === 39
      ? `BLE ADV CH ${bleCh}`
      : bleCh !== null
        ? `BLE Data CH ${bleCh}`
        : null;

  return { wifiOverlap, bleChannel };
}

export function validateUbertoothTargetMac(raw: string): {
  valid: boolean;
  normalized: string | null;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, normalized: null };
  }
  const clean = trimmed.replace(/-/g, ':').toUpperCase();
  if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(clean)) {
    return {
      valid: false,
      normalized: null,
      error: 'Target BD_ADDR must be 6 colon-separated hex bytes (e.g. AA:BB:CC:11:22:33).',
    };
  }
  return { valid: true, normalized: clean };
}

export function validateSpecanBounds(
  lowMhz: number,
  highMhz: number
): { valid: boolean; lowMhz: number; highMhz: number; error?: string } {
  const low = Math.round(lowMhz);
  const high = Math.round(highMhz);
  if (!Number.isFinite(low) || !Number.isFinite(high)) {
    return { valid: false, lowMhz: 2402, highMhz: 2480, error: 'Frequency bounds must be numbers.' };
  }
  if (low < 2400 || high > 2485 || low >= high) {
    return {
      valid: false,
      lowMhz: 2402,
      highMhz: 2480,
      error: 'Ubertooth SpecAn range must stay within 2400–2485 MHz with low < high.',
    };
  }
  return { valid: true, lowMhz: low, highMhz: high };
}

export function sanitizePcapName(raw: string | undefined): string {
  const cleaned = String(raw ?? 'ubertooth_capture.pcap')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 64);
  if (!cleaned) return 'ubertooth_capture.pcap';
  return cleaned.endsWith('.pcap') ? cleaned : `${cleaned}.pcap`;
}

export function buildUbertoothArgv(options: UbertoothCliOptions): {
  binary: (typeof UBERTOOTH_BINARIES)[number];
  args: string[];
  commandLine: string;
} {
  const advChannel: UbertoothAdvChannel =
    options.advChannel === 37 || options.advChannel === 38 || options.advChannel === 39
      ? options.advChannel
      : 37;

  if (options.action === 'util-version') {
    return {
      binary: 'ubertooth-util',
      args: ['-v'],
      commandLine: 'ubertooth-util -v',
    };
  }

  if (options.action === 'reset') {
    return {
      binary: 'ubertooth-util',
      args: ['-r'],
      commandLine: 'ubertooth-util -r',
    };
  }

  if (options.action === 'ble-follow' || options.action === 'ble-promiscuous') {
    const args: string[] = [options.action === 'ble-follow' ? '-f' : '-p', '-A', String(advChannel)];
    if (options.targetMac) {
      const macCheck = validateUbertoothTargetMac(options.targetMac);
      if (macCheck.valid && macCheck.normalized) {
        args.push('-t', macCheck.normalized);
      }
    }
    if (options.pcapFilename) {
      args.push('-c', sanitizePcapName(options.pcapFilename));
    }
    return {
      binary: 'ubertooth-btle',
      args,
      commandLine: `ubertooth-btle ${args.join(' ')}`,
    };
  }

  if (options.action === 'bt-lap-survey') {
    const args = ['-z'];
    return {
      binary: 'ubertooth-rx',
      args,
      commandLine: 'ubertooth-rx -z',
    };
  }

  // specan-sweep
  const bounds = validateSpecanBounds(options.lowMhz ?? 2402, options.highMhz ?? 2480);
  const args = ['-l', String(bounds.lowMhz), '-u', String(bounds.highMhz)];
  return {
    binary: 'ubertooth-specan',
    args,
    commandLine: `ubertooth-specan ${args.join(' ')}`,
  };
}

export function parseUbertoothUtilOutput(stdout: string): UbertoothUtilInfo {
  const rawLines = stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let firmwareVersion: string | null = null;
  let apiVersion: string | null = null;
  let partId: string | null = null;
  let serialNumber: string | null = null;
  let boardId: string | null = null;

  for (const line of rawLines) {
    const fwMatch = line.match(/Firmware version:\s*(.+)$/i);
    if (fwMatch) firmwareVersion = fwMatch[1].trim();
    const apiMatch = line.match(/API version:\s*(.+)$/i);
    if (apiMatch) apiVersion = apiMatch[1].trim();
    const partMatch = line.match(/Part ID:\s*(.+)$/i);
    if (partMatch) partId = partMatch[1].trim();
    const serMatch = line.match(/Serial No:\s*(.+)$/i);
    if (serMatch) serialNumber = serMatch[1].trim();
    const boardMatch = line.match(/Board ID:\s*(.+)$/i);
    if (boardMatch) boardId = boardMatch[1].trim();
  }

  return {
    firmwareVersion,
    apiVersion,
    partId,
    serialNumber,
    boardId,
    rawLines,
  };
}

export function parseUbertoothBtleOutput(
  stdout: string,
  nowIso: string = new Date().toISOString()
): UbertoothBlePacket[] {
  const packets: UbertoothBlePacket[] = [];
  const lines = stdout.split(/\r?\n/);

  let currentFreq = 2402;
  let currentAccessAddr = '8E89BED6';
  let currentRssi = -72;
  let currentMac = '';
  let currentPduType = 'ADV_IND';
  let currentRawLine = '';

  const flushPacket = (hexBytes: string) => {
    const cleanHex = hexBytes.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
    if (!cleanHex && !currentMac) return;

    const chGuess = bleFreqMhzToChannel(currentFreq);
    const channel: UbertoothAdvChannel =
      chGuess === 38 ? 38 : chGuess === 39 ? 39 : 37;

    const decoded = cleanHex.length >= 16 ? decodeBleLinkLayerHex(cleanHex) : null;
    const resolvedMac =
      (decoded?.advertiserMac || currentMac || '00:00:00:00:00:00').toUpperCase();
    const resolvedPdu = decoded?.pduTypeName && decoded.pduTypeName !== 'UNKNOWN'
      ? decoded.pduTypeName
      : currentPduType;
    const deviceName = decoded?.localName || `BLE ${resolvedMac.slice(-8)}`;
    const serviceUuid = decoded?.serviceUuids[0] || '0x1800';

    packets.push({
      id: `ut-ble-${packets.length + 1}-${resolvedMac.replace(/:/g, '').toLowerCase()}`,
      timestampIso: nowIso,
      channel,
      freqMhz: currentFreq,
      accessAddress: decoded?.accessAddressHex || currentAccessAddr,
      pduType: resolvedPdu,
      mac: resolvedMac,
      rssiDbm: currentRssi,
      deviceName,
      serviceUuid,
      payloadHex: cleanHex,
      rawLine: currentRawLine || cleanHex,
    });

    currentMac = '';
    currentPduType = 'ADV_IND';
    currentRawLine = '';
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    // Example ubertooth-btle header line:
    // systime=1700000000 freq=2402 addr=8e89bed6 delta_t=1.234 ms rssi=-56
    if (/freq=\d+/i.test(line) || /systime=/i.test(line)) {
      currentRawLine = line;
      const freqM = line.match(/freq=(\d{4})/i);
      if (freqM) currentFreq = Number(freqM[1]);
      const addrM = line.match(/addr=([0-9a-fA-F]{8})/i);
      if (addrM) currentAccessAddr = addrM[1].toUpperCase();
      const rssiM = line.match(/rssi=(-?\d+)/i);
      if (rssiM) currentRssi = Math.max(-110, Math.min(-10, Number(rssiM[1])));

      // Single-line compact format with hex=... or mac=...
      const inlineMac = line.match(/(?:mac|AdvA)=([0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2}){5})/i);
      if (inlineMac) currentMac = inlineMac[1].toUpperCase();
      const inlineData = line.match(/(?:data|hex)=([0-9a-fA-F\s]{12,})/i);
      if (inlineData) {
        flushPacket(inlineData[1]);
      }
      continue;
    }

    const advAMatch = line.match(/AdvA:\s*([0-9a-fA-F]{2}(?::[0-9a-fA-F]{2}){5})/i);
    if (advAMatch) {
      currentMac = advAMatch[1].toUpperCase();
      continue;
    }

    const typeMatch = line.match(/Type:\s*(ADV_IND|ADV_DIRECT_IND|ADV_NONCONN_IND|SCAN_REQ|SCAN_RSP|CONNECT_IND|ADV_SCAN_IND)/i);
    if (typeMatch) {
      currentPduType = typeMatch[1].toUpperCase();
      continue;
    }

    const dataLineMatch = line.match(/^Data:\s*([0-9a-fA-F\s]+)$/i);
    if (dataLineMatch) {
      flushPacket(dataLineMatch[1]);
      continue;
    }

    // Raw contiguous spaced hex line from ubertooth-btle (e.g. "00 18 66 55 44 33 22 11 02 01 06 ...")
    if (/^([0-9a-fA-F]{2}\s+){5,}[0-9a-fA-F]{2}$/.test(line)) {
      flushPacket(line);
    }
  }

  return packets;
}

export function parseUbertoothRxOutput(
  stdout: string,
  nowIso: string = new Date().toISOString()
): UbertoothLapObservation[] {
  const results: UbertoothLapObservation[] = [];
  const lines = stdout.split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    // Example ubertooth-rx output:
    // systime=1700000005 ch=39 LAP=9e8b33 err=0 clk100ns=123456 clk_offset=1234 s=-54 n=-89 snr=35
    // or: systime=... ch=12 LAP=3a4f12 UAP=0x4c err=1 ...
    const lapMatch = line.match(/\bLAP=(?:0x)?([0-9a-fA-F]{6})\b/i);
    if (!lapMatch) continue;

    const lap = lapMatch[1].toUpperCase();
    const uapM = line.match(/\bUAP=(?:0x)?([0-9a-fA-F]{2})\b/i);
    const chM = line.match(/\bch=(\d+)\b/i);
    const errM = line.match(/\berr=(\d+)\b/i);
    const offsetM = line.match(/\bclk_offset=(\d+)\b/i);
    const sigM = line.match(/\bs=(-?\d+)\b/i);
    const noiseM = line.match(/\bn=(-?\d+)\b/i);
    const snrM = line.match(/\bsnr=(-?\d+)\b/i);

    results.push({
      id: `ut-lap-${results.length + 1}-${lap.toLowerCase()}`,
      timestampIso: nowIso,
      lap,
      uap: uapM ? uapM[1].toUpperCase() : null,
      channel: chM ? Number(chM[1]) : null,
      snrDb: snrM ? Number(snrM[1]) : null,
      signalDbm: sigM ? Number(sigM[1]) : null,
      noiseDbm: noiseM ? Number(noiseM[1]) : null,
      clkOffset: offsetM ? Number(offsetM[1]) : null,
      errorBits: errM ? Number(errM[1]) : null,
    });
  }

  return results;
}

export function parseUbertoothSpecanOutput(stdout: string): UbertoothSpecanPoint[] {
  const byFreq = new Map<number, number[]>();
  const lines = stdout.split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;

    // Matches:
    // "2402 MHz: -68 dBm"
    // "2402,-68" or "2402 -68"
    // "freq=2402 rssi=-68"
    let freq: number | null = null;
    let rssi: number | null = null;

    const kvMatch = line.match(/freq=(\d{4})\b.*?rssi=(-?\d+(?:\.\d+)?)/i);
    if (kvMatch) {
      freq = Number(kvMatch[1]);
      rssi = Number(kvMatch[2]);
    } else {
      const mhzMatch = line.match(/^(\d{4})(?:\s*MHz)?\s*[:,\s]\s*(-?\d+(?:\.\d+)?)(?:\s*dBm)?/i);
      if (mhzMatch) {
        freq = Number(mhzMatch[1]);
        rssi = Number(mhzMatch[2]);
      }
    }

    if (freq !== null && rssi !== null && freq >= 2400 && freq <= 2485 && rssi <= 10 && rssi >= -125) {
      const existing = byFreq.get(freq) ?? [];
      existing.push(rssi);
      byFreq.set(freq, existing);
    }
  }

  return Array.from(byFreq.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([freqMhz, vals]) => {
      const avg = Math.round((vals.reduce((acc, v) => acc + v, 0) / vals.length) * 10) / 10;
      const coex = describe24GhzCoexistence(freqMhz);
      return {
        freqMhz,
        rssiDbm: avg,
        wifiOverlap: coex.wifiOverlap,
        bleChannel: coex.bleChannel,
      };
    });
}

const BLE_PDU_TYPES: Record<number, string> = {
  0x0: 'ADV_IND',
  0x1: 'ADV_DIRECT_IND',
  0x2: 'ADV_NONCONN_IND',
  0x3: 'SCAN_REQ',
  0x4: 'SCAN_RSP',
  0x5: 'CONNECT_IND',
  0x6: 'ADV_SCAN_IND',
};

const BLE_AD_TYPES: Record<number, string> = {
  0x01: 'Flags',
  0x02: 'Incomplete 16-bit Service UUIDs',
  0x03: 'Complete 16-bit Service UUIDs',
  0x06: 'Incomplete 128-bit Service UUIDs',
  0x07: 'Complete 128-bit Service UUIDs',
  0x08: 'Shortened Local Name',
  0x09: 'Complete Local Name',
  0x0a: 'TX Power Level',
  0x16: 'Service Data (16-bit UUID)',
  0xff: 'Manufacturer Specific Data',
};

const BLE_COMPANY_IDS: Record<number, string> = {
  0x004c: 'Apple, Inc.',
  0x0006: 'Microsoft',
  0x0059: 'Nordic Semiconductor ASA',
  0x0075: 'Samsung Electronics',
  0x00e0: 'Google',
  0x0157: 'Anhui Huami / Amazfit',
  0x038f: 'Xiaomi Inc.',
  0x067c: 'Tile / Life360',
  0x0960: 'Axon Enterprise',
  0x01d1: 'August Home',
};

function decodeAsciiBytes(bytes: number[]): string {
  return bytes
    .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
    .join('');
}

/**
 * Dissects a raw BLE Advertising Channel Link-Layer PDU (with or without the 4-byte
 * 0x8E89BED6 advertising access address) per Bluetooth Core Spec v5.x.
 */
export function decodeBleLinkLayerHex(hexInput: string): DecodedBleLinkLayerPacket {
  const clean = hexInput.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (clean.length < 4 || clean.length % 2 !== 0) {
    return {
      valid: false,
      error: 'Enter an even number of hex characters (at least 2 bytes).',
      byteLength: 0,
      hasAccessAddress: false,
      accessAddressHex: null,
      pduTypeCode: null,
      pduTypeName: 'UNKNOWN',
      txAddRandom: null,
      rxAddRandom: null,
      declaredPayloadLen: null,
      advertiserMac: null,
      adStructures: [],
      localName: null,
      serviceUuids: [],
      manufacturerHint: null,
      normalizedPayloadHex: '',
    };
  }

  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 2) {
    bytes.push(parseInt(clean.slice(i, i + 2), 16));
  }

  // Detect optional Access Address prefix (little-endian D6 BE 89 8E or big-endian 8E 89 BE D6)
  let offset = 0;
  let hasAccessAddress = false;
  let accessAddressHex: string | null = null;

  if (
    bytes.length >= 6 &&
    ((bytes[0] === 0xd6 && bytes[1] === 0xbe && bytes[2] === 0x89 && bytes[3] === 0x8e) ||
      (bytes[0] === 0x8e && bytes[1] === 0x89 && bytes[2] === 0xbe && bytes[3] === 0xd6))
  ) {
    hasAccessAddress = true;
    accessAddressHex = '8E89BED6';
    offset = 4;
  }

  // Check if buffer starts with 2-byte LL Advertising Header + 6-byte AdvA MAC
  let pduTypeCode: number | null = null;
  let pduTypeName = 'AD Payload Only';
  let txAddRandom: boolean | null = null;
  let rxAddRandom: boolean | null = null;
  let declaredPayloadLen: number | null = null;
  let advertiserMac: string | null = null;

  const remaining = bytes.length - offset;
  const headerByte0 = bytes[offset];
  const candidatePduType = headerByte0 & 0x0f;
  const candidatePayloadLen = remaining >= 2 ? bytes[offset + 1] & 0xff : 0;

  const looksLikeFullLlPdu =
    hasAccessAddress ||
    (remaining >= 8 &&
      BLE_PDU_TYPES[candidatePduType] !== undefined &&
      candidatePayloadLen >= 6 &&
      candidatePayloadLen <= 37 &&
      remaining <= 42);

  if (looksLikeFullLlPdu && remaining >= 8) {
    pduTypeCode = candidatePduType;
    pduTypeName = BLE_PDU_TYPES[candidatePduType] ?? `PDU_0x${candidatePduType.toString(16)}`;
    txAddRandom = (headerByte0 & 0x40) !== 0;
    rxAddRandom = (headerByte0 & 0x80) !== 0;
    declaredPayloadLen = candidatePayloadLen;
    offset += 2;

    // Advertiser Address is 6 bytes little-endian on the air
    const macBytes = bytes.slice(offset, offset + 6).reverse();
    advertiserMac = macBytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
    offset += 6;
  }

  // Parse BLE AD Structures (Length, Type, Value...)
  const adStructures: BleAdStructure[] = [];
  let localName: string | null = null;
  const serviceUuids: string[] = [];
  let manufacturerHint: string | null = null;

  let cursor = offset;
  while (cursor < bytes.length) {
    const len = bytes[cursor];
    if (len === 0 || cursor + 1 >= bytes.length) break;
    const end = Math.min(bytes.length, cursor + 1 + len);
    const adType = bytes[cursor + 1];
    const data = bytes.slice(cursor + 2, end);
    const valueHex = data.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
    const typeName = BLE_AD_TYPES[adType] ?? `AD Type 0x${adType.toString(16).padStart(2, '0').toUpperCase()}`;

    let decoded = valueHex || '(empty)';
    if (adType === 0x01 && data.length >= 1) {
      const f = data[0];
      const bits: string[] = [];
      if (f & 0x01) bits.push('LE Limited');
      if (f & 0x02) bits.push('LE General');
      if (f & 0x04) bits.push('BR/EDR Not Supported');
      decoded = bits.length > 0 ? bits.join(', ') : `0x${f.toString(16).padStart(2, '0')}`;
    } else if ((adType === 0x08 || adType === 0x09) && data.length > 0) {
      localName = decodeAsciiBytes(data);
      decoded = `"${localName}"`;
    } else if ((adType === 0x02 || adType === 0x03) && data.length >= 2) {
      const uuids: string[] = [];
      for (let i = 0; i + 1 < data.length; i += 2) {
        const u = ((data[i + 1] << 8) | data[i]).toString(16).padStart(4, '0').toUpperCase();
        uuids.push(`0x${u}`);
        serviceUuids.push(`0x${u}`);
      }
      decoded = uuids.join(', ');
    } else if (adType === 0x0a && data.length >= 1) {
      const signed = data[0] > 127 ? data[0] - 256 : data[0];
      decoded = `${signed} dBm`;
    } else if (adType === 0x16 && data.length >= 2) {
      const u = ((data[1] << 8) | data[0]).toString(16).padStart(4, '0').toUpperCase();
      serviceUuids.push(`0x${u}`);
      decoded = `UUID 0x${u} (${data.length - 2}B payload)`;
    } else if (adType === 0xff && data.length >= 2) {
      const companyId = (data[1] << 8) | data[0];
      const vendor = BLE_COMPANY_IDS[companyId] ?? `Company 0x${companyId.toString(16).padStart(4, '0').toUpperCase()}`;
      manufacturerHint = vendor;
      decoded = `${vendor} (${data.length - 2}B data)`;
    }

    adStructures.push({
      length: len,
      typeHex: `0x${adType.toString(16).padStart(2, '0').toUpperCase()}`,
      typeName,
      valueHex,
      decoded,
    });

    cursor = end;
  }

  return {
    valid: true,
    byteLength: bytes.length,
    hasAccessAddress,
    accessAddressHex,
    pduTypeCode,
    pduTypeName,
    txAddRandom,
    rxAddRandom,
    declaredPayloadLen,
    advertiserMac,
    adStructures,
    localName,
    serviceUuids: Array.from(new Set(serviceUuids)),
    manufacturerHint,
    normalizedPayloadHex: clean,
  };
}

export function ubertoothPacketToHeltecFrame(pkt: UbertoothBlePacket): HeltecBleFrame {
  const classified = classifyRealSignalDevice({
    transport: 'BLE',
    nameOrSsid: pkt.deviceName,
    mac: pkt.mac,
    serviceUuid: pkt.serviceUuid,
  });
  const pduType: HeltecBleFrame['pduType'] =
    pkt.pduType === 'ADV_NONCONN_IND' ||
    pkt.pduType === 'ADV_SCAN_IND' ||
    pkt.pduType === 'SCAN_RSP'
      ? pkt.pduType
      : 'ADV_IND';

  return {
    id: pkt.id,
    timestampIso: pkt.timestampIso,
    mac: pkt.mac,
    rssiDbm: pkt.rssiDbm,
    channel: pkt.channel,
    phy: '1M',
    deviceName: pkt.deviceName,
    serviceUuid: pkt.serviceUuid,
    pduType,
    companyHint: classified.matchedSignature
      ? `${classified.vendorHint} · ${classified.matchedSignature}`
      : `${classified.vendorHint} · Ubertooth One`,
    payloadHex: pkt.payloadHex || '020106',
    source: 'lab-capture',
  };
}

export function ubertoothPacketToFusedDetection(
  pkt: UbertoothBlePacket,
  geoFix: FusedGpsFix | null = null
): FusedRfDetection {
  const classified = classifyRealSignalDevice({
    transport: 'BLE',
    nameOrSsid: pkt.deviceName,
    mac: pkt.mac,
    serviceUuid: pkt.serviceUuid,
  });
  const normalizedMac = pkt.mac.trim().toUpperCase();

  return {
    id: `fused-ble-${normalizedMac.replace(/[^A-F0-9]/g, '').toLowerCase()}`,
    transport: 'BLE',
    category: classified.category,
    label: pkt.deviceName || 'Ubertooth BLE Node',
    identifier: normalizedMac,
    vendor: classified.vendorHint,
    band: 'BLE 2.4 GHz (Ubertooth One)',
    channelOrUuid: `CH ${pkt.channel} (${pkt.freqMhz} MHz) · ${pkt.serviceUuid}`,
    securityOrClass: classified.matchedSignature || `${pkt.pduType} · AA ${pkt.accessAddress}`,
    rssiDbm: pkt.rssiDbm,
    matchedSignature: classified.matchedSignature,
    source: 'web-bluetooth',
    observedAtIso: pkt.timestampIso,
    primarySource: 'ubertooth-one',
    sources: ['ubertooth-one'],
    sourceReadings: [
      {
        source: 'ubertooth-one',
        adapterName: 'Ubertooth One (1D50:6002)',
        rssiDbm: pkt.rssiDbm,
        observedAtIso: pkt.timestampIso,
      },
    ],
    geoFix: geoFix
      ? {
          lat: geoFix.lat,
          lon: geoFix.lon,
          altitudeM: geoFix.altitudeM,
          accuracyM: geoFix.accuracyM,
          gpsSource: geoFix.source,
        }
      : null,
  };
}
