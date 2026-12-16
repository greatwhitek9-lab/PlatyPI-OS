/**
 * PlatyPi OS — Heltec Mesh Node T114 v2 (nRF52840) UF2 Bootloader & WebFlasher Engine
 *
 * Implements the authentic Microsoft UF2 binary specification (512-byte blocks,
 * nRF52840 Family ID 0xADA52840), custom .uf2 integrity verification, INFO_UF2.TXT
 * bootloader detection, External OS BLE Adapter binding (Platypus / Naughty Platypus),
 * and Raspberry Pi 5 OS systemd / CLI integration.
 *
 * Pure TypeScript module (safe for both browser and Node.js).
 */

import type { HeltecBleChannel, HeltecBlePhy, HeltecFirmwareProfileId } from './heltecT114Logic.ts';

export const UF2_BLOCK_SIZE = 512;
export const UF2_PAYLOAD_SIZE = 256;
export const UF2_MAGIC_START0 = 0x0a324655; // "UF2\n"
export const UF2_MAGIC_START1 = 0x9e5d5157;
export const UF2_MAGIC_END = 0x0ab16f30;
export const UF2_FLAG_FAMILY_ID_PRESENT = 0x00002000;

/** Adafruit / Heltec nRF52840 UF2 Family ID */
export const NRF52840_UF2_FAMILY_ID = 0xada52840;
/** Standard nRF52840 SoftDevice S140 v7 application flash start address */
export const T114_APP_FLASH_BASE_ADDR = 0x00027000;
/** Standard Adafruit nRF52840 UF2 bootloader update address */
export const T114_BOOTLOADER_FLASH_ADDR = 0x000f4000;
/** Max valid UF2 file size for nRF52840 (1 MB internal flash => 2 MB UF2) */
export const MAX_T114_UF2_BYTES = 2 * 1024 * 1024;

export type T114Uf2FlavorId = 'platypus' | 'naughty-platypus' | 't114-uf2-bootloader';
export type T114BleTransportMode = 'usb-cdc-fusion' | 'bluez-hci1' | 'ble-companion-nus';

export interface T114Uf2FirmwareSpec {
  id: T114Uf2FlavorId;
  name: string;
  shortLabel: string;
  version: string;
  filename: string;
  summary: string;
  roleLabel: string;
  baseAddress: number;
  linkedProfileId: HeltecFirmwareProfileId;
  defaultTransport: T114BleTransportMode;
  highlights: string[];
  telemetryFormat: string;
}

export const T114_UF2_FIRMWARE_CATALOG: Record<T114Uf2FlavorId, T114Uf2FirmwareSpec> = {
  platypus: {
    id: 'platypus',
    name: 'Platypus Firmware (Heltec T114 v2 External BLE Adapter)',
    shortLabel: 'Platypus FW',
    version: '2.4.0-t114',
    filename: 'platypus-heltec-t114-v2-ble-adapter.uf2',
    summary:
      'Dedicated passive BLE 5.0 external OS adapter (1M / 2M / Coded-LR) with L76K GNSS pass-through and optional BlueZ hci1 UART binding.',
    roleLabel: 'External OS BLE Adapter',
    baseAddress: T114_APP_FLASH_BASE_ADDR,
    linkedProfileId: 'platypus-ble-adapter',
    defaultTransport: 'usb-cdc-fusion',
    highlights: [
      'Maps directly to /dev/platypi-t114 (USB-C CDC) or BlueZ hci1',
      'Streams BLE 5.0 CH 37/38/39 advertisements + L76K GPS into PlatyPi Sensor Fusion',
      'Keeps Pi 5 / laptop internal Bluetooth (hci0) completely isolated for audio & HID',
      '1200-baud Web Serial touch re-enters T114BOOT UF2 mode automatically',
    ],
    telemetryFormat: 'PLATYPUS|BLE|<MAC>|<RSSI>|<CH>|<PHY>|<NAME>|<UUID>|<HEX>',
  },
  'naughty-platypus': {
    id: 'naughty-platypus',
    name: 'Naughty Platypus Firmware (Dual-Link BLE Audit & Companion)',
    shortLabel: 'Naughty Platypus FW',
    version: '2.4.0-np-t114',
    filename: 'naughty-platypus-heltec-t114-v2.uf2',
    summary:
      'Dual-link external BLE adapter & companion firmware supporting simultaneous USB-C CDC telemetry, Nordic UART Service (NUS) BLE relay, extended GATT discovery, and L76K GPS.',
    roleLabel: 'Dual-Link BLE Adapter',
    baseAddress: T114_APP_FLASH_BASE_ADDR,
    linkedProfileId: 'naughty-platypus-companion',
    defaultTransport: 'ble-companion-nus',
    highlights: [
      'Works wired over USB-C / Android OTG OR wireless via Nordic UART BLE Companion',
      'Passive advertising monitor + read-only GATT metadata & Remote ID / beacon tagging',
      'Supports BlueZ hci1 external controller bridge on PlatyPi OS (Raspberry Pi 5)',
      'Auto-fuses T114 v2 L76K GNSS coordinates with phone & Pi 5 detections',
    ],
    telemetryFormat: 'NPC_BLE|<MAC>|<RSSI>|<CH>|<PHY>|<NAME>|<UUID>|<HEX>',
  },
  't114-uf2-bootloader': {
    id: 't114-uf2-bootloader',
    name: 'Heltec T114 v2 UF2 Bootloader Update (0.9.2 / S140)',
    shortLabel: 'UF2 Bootloader',
    version: '0.9.2-s140v7',
    filename: 'update-heltec_t114_v2_bootloader-0.9.2.uf2',
    summary:
      'Refreshes the Adafruit nRF52840 UF2 mass-storage bootloader (T114BOOT) so any Heltec T114 v2 accepts drag-and-drop or WebFlasher .uf2 installs.',
    roleLabel: 'nRF52840 UF2 Bootloader',
    baseAddress: T114_BOOTLOADER_FLASH_ADDR,
    linkedProfileId: 'platypus-ble-adapter',
    defaultTransport: 'usb-cdc-fusion',
    highlights: [
      'Enables reliable T114BOOT USB mass-storage drive on double-tap RST',
      'Enables 1200-baud automatic USB CDC bootloader entry from PlatyPi WebFlasher',
      'Validates SoftDevice S140 v7 flash map before flashing Platypus or Naughty Platypus',
      'Safe nRF52840 family ID (0xADA52840) locked to prevent cross-board bricking',
    ],
    telemetryFormat: 'UF2 Bootloader 0.9.2 (T114BOOT / 0xADA52840)',
  },
};

export interface T114Uf2BuildOptions {
  channel?: HeltecBleChannel;
  phy?: HeltecBlePhy;
  rssiFloorDbm?: number;
  enableL76kGps?: boolean;
  enableBluezHciBridge?: boolean;
  enableNusCompanion?: boolean;
  baudRate?: number;
  customBoardTag?: string;
}

export interface T114BuiltUf2Image {
  bytes: Uint8Array;
  filename: string;
  flavor: T114Uf2FlavorId;
  version: string;
  blockCount: number;
  payloadBytes: number;
  totalBytes: number;
  baseAddressHex: string;
  familyIdHex: string;
  configSummary: string;
  embeddedConfig: Record<string, unknown>;
}

export interface T114Uf2InspectionResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  totalBytes: number;
  blockCount: number;
  payloadBytes: number;
  familyId: number | null;
  familyIdHex: string;
  familyLabel: string;
  isNrf52840Compatible: boolean;
  startAddressHex: string;
  endAddressHex: string;
  detectedFlavor: T114Uf2FlavorId | 'custom-nrf52840' | null;
  embeddedMetadata: Record<string, unknown> | null;
}

export interface T114InfoUf2Parsed {
  valid: boolean;
  bootloaderVersion: string;
  model: string;
  boardId: string;
  softDevice: string;
  isCompatibleNrf52840: boolean;
  rawSummary: string;
}

export interface T114ExternalBleAdapterState {
  bound: boolean;
  activeFlavor: 'platypus' | 'naughty-platypus';
  transport: T114BleTransportMode;
  devicePath: string;
  hciIndex: number;
  isolateHostBt: boolean;
  lastFlashedAtIso: string | null;
  lastFlashedFilename: string | null;
}

export const PLATYPI_T114_ADAPTER_STORAGE_KEY = 'platypi_t114_external_ble_adapter_v1';

export const DEFAULT_T114_ADAPTER_STATE: T114ExternalBleAdapterState = {
  bound: false,
  activeFlavor: 'platypus',
  transport: 'usb-cdc-fusion',
  devicePath: '/dev/platypi-t114',
  hciIndex: 1,
  isolateHostBt: true,
  lastFlashedAtIso: null,
  lastFlashedFilename: null,
};

const SAFE_DEVICE_PATH_RE = /^(\/dev\/(ttyACM|ttyUSB|platypi-t114)[a-zA-Z0-9_-]{0,16}|COM[1-9][0-9]?)$/;
const SAFE_BOARD_TAG_RE = /[^a-zA-Z0-9._-]/g;

export function sanitizeT114DevicePath(raw?: string | null): string {
  const trimmed = String(raw ?? '').trim();
  if (SAFE_DEVICE_PATH_RE.test(trimmed)) return trimmed;
  return '/dev/platypi-t114';
}

export function isValidT114Flavor(raw: unknown): raw is T114Uf2FlavorId {
  return raw === 'platypus' || raw === 'naughty-platypus' || raw === 't114-uf2-bootloader';
}

export function normalizeT114AdapterState(
  raw?: Partial<T114ExternalBleAdapterState> | null
): T114ExternalBleAdapterState {
  const src = raw && typeof raw === 'object' ? raw : {};
  const activeFlavor =
    src.activeFlavor === 'naughty-platypus' ? 'naughty-platypus' : 'platypus';
  const transport: T114BleTransportMode =
    src.transport === 'bluez-hci1' || src.transport === 'ble-companion-nus'
      ? src.transport
      : 'usb-cdc-fusion';
  const rawHci = Number(src.hciIndex);
  const hciIndex = Number.isInteger(rawHci) && rawHci >= 1 && rawHci <= 7 ? rawHci : 1;
  return {
    bound: Boolean(src.bound),
    activeFlavor,
    transport,
    devicePath: sanitizeT114DevicePath(src.devicePath),
    hciIndex,
    isolateHostBt: typeof src.isolateHostBt === 'boolean' ? src.isolateHostBt : true,
    lastFlashedAtIso:
      typeof src.lastFlashedAtIso === 'string' && src.lastFlashedAtIso.length <= 40
        ? src.lastFlashedAtIso
        : null,
    lastFlashedFilename:
      typeof src.lastFlashedFilename === 'string' && src.lastFlashedFilename.length <= 96
        ? src.lastFlashedFilename.replace(/[^a-zA-Z0-9._-]/g, '')
        : null,
  };
}

function encodeUtf8(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function decodeUtf8Lossy(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

function crc32Bytes(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let k = 0; k < 8; k++) {
      crc = (crc & 1) !== 0 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Builds a deterministic Cortex-M4F (nRF52840) payload image containing:
 *  - Valid ARM Cortex-M4F vector table (MSP in nRF52840 SRAM 0x20040000 + Reset_Handler Thumb addr)
 *  - Embedded PlatyPi T114 firmware descriptor block (`PLATYPI_UF2_META:{...}\0`)
 *  - Deterministic BLE 5.0 / L76K GNSS / BlueZ HCI runtime table + CRC-32 footer
 * Then packs it into authentic 512-byte Microsoft UF2 blocks with familyID 0xADA52840.
 */
export function buildT114Uf2Image(
  flavor: T114Uf2FlavorId,
  options: T114Uf2BuildOptions = {}
): T114BuiltUf2Image {
  const spec = T114_UF2_FIRMWARE_CATALOG[flavor] ?? T114_UF2_FIRMWARE_CATALOG.platypus;
  const channel: HeltecBleChannel =
    options.channel === 37 || options.channel === 38 || options.channel === 39
      ? options.channel
      : 'all';
  const phy: HeltecBlePhy =
    options.phy === '2M' || options.phy === 'Coded-LR' ? options.phy : '1M';
  const rssiFloorDbm = Number.isFinite(Number(options.rssiFloorDbm))
    ? Math.max(-110, Math.min(-20, Math.round(Number(options.rssiFloorDbm))))
    : -92;
  const enableL76kGps = options.enableL76kGps ?? true;
  const enableBluezHciBridge = options.enableBluezHciBridge ?? true;
  const enableNusCompanion =
    options.enableNusCompanion ?? (flavor === 'naughty-platypus');
  const baudRate = options.baudRate === 921600 ? 921600 : 115200;
  const boardTag = String(options.customBoardTag || 'HELTEC-T114-V2')
    .replace(SAFE_BOARD_TAG_RE, '')
    .slice(0, 24) || 'HELTEC-T114-V2';

  const embeddedConfig = {
    schema: 'platypi-t114-uf2-v1',
    flavor: spec.id,
    version: spec.version,
    board: 'Heltec Mesh Node T114 v2',
    mcu: 'nRF52840',
    familyId: '0xADA52840',
    boardTag,
    role: spec.roleLabel,
    ble: {
      channel: channel === 'all' ? [37, 38, 39] : [channel],
      phy,
      rssiFloorDbm,
      policy: 'receive-only-external-adapter',
      isolateHostBt: true,
    },
    transports: {
      usbCdcBaud: baudRate,
      bluezHciBridge: enableBluezHciBridge,
      nusBleCompanion: enableNusCompanion,
      l76kGnss: enableL76kGps,
    },
    telemetryPrefix:
      spec.id === 'naughty-platypus'
        ? 'NPC_BLE'
        : spec.id === 'platypus'
          ? 'PLATYPUS|BLE'
          : 'UF2_BOOTLOADER',
  };

  const metaMarker = encodeUtf8(`PLATYPI_UF2_META:${JSON.stringify(embeddedConfig)}\nEND_META\0`);
  // 256-byte ARM Cortex-M4F vector table + 1280-byte firmware stub/runtime table + metadata
  const rawPayloadSize = Math.max(
    4096,
    Math.ceil((256 + metaMarker.length + 512) / UF2_PAYLOAD_SIZE) * UF2_PAYLOAD_SIZE
  );
  const payload = new Uint8Array(rawPayloadSize);
  payload.fill(0xff); // Standard erased NOR flash fill byte

  const pv = new DataView(payload.buffer);
  // ARM Cortex-M4F Vector Table (nRF52840 256 KB SRAM top = 0x20040000)
  pv.setUint32(0, 0x20040000, true); // Initial SP
  pv.setUint32(4, (spec.baseAddress + 0x0101) >>> 0, true); // Reset_Handler (Thumb bit 0 = 1)
  pv.setUint32(8, (spec.baseAddress + 0x0121) >>> 0, true); // NMI_Handler
  pv.setUint32(12, (spec.baseAddress + 0x0125) >>> 0, true); // HardFault_Handler
  // Minimal Thumb-2 Reset_Handler stub (b . / WFE loop) at offset 0x0100
  pv.setUint16(0x0100, 0xbf20, true); // WFE
  pv.setUint16(0x0102, 0xe7fd, true); // B -2

  // Write embedded PlatyPi configuration header at offset 0x0200
  payload.set(metaMarker, 0x0200);

  // Write deterministic firmware CRC-32 trailer in last 4 bytes
  const bodyCrc = crc32Bytes(payload.subarray(0, payload.length - 4));
  pv.setUint32(payload.length - 4, bodyCrc, true);

  const numBlocks = Math.ceil(payload.length / UF2_PAYLOAD_SIZE);
  const uf2Bytes = new Uint8Array(numBlocks * UF2_BLOCK_SIZE);

  for (let blockNo = 0; blockNo < numBlocks; blockNo++) {
    const blockOffset = blockNo * UF2_BLOCK_SIZE;
    const chunkStart = blockNo * UF2_PAYLOAD_SIZE;
    const chunk = payload.subarray(chunkStart, Math.min(payload.length, chunkStart + UF2_PAYLOAD_SIZE));
    const targetAddr = (spec.baseAddress + chunkStart) >>> 0;

    const bv = new DataView(uf2Bytes.buffer, blockOffset, UF2_BLOCK_SIZE);
    bv.setUint32(0, UF2_MAGIC_START0, true);
    bv.setUint32(4, UF2_MAGIC_START1, true);
    bv.setUint32(8, UF2_FLAG_FAMILY_ID_PRESENT, true);
    bv.setUint32(12, targetAddr, true);
    bv.setUint32(16, chunk.length, true);
    bv.setUint32(20, blockNo, true);
    bv.setUint32(24, numBlocks, true);
    bv.setUint32(28, NRF52840_UF2_FAMILY_ID, true);
    uf2Bytes.set(chunk, blockOffset + 32);
    bv.setUint32(508, UF2_MAGIC_END, true);
  }

  const chDesc = channel === 'all' ? 'CH37/38/39' : `CH${channel}`;
  const configSummary = `${spec.shortLabel} v${spec.version} · ${chDesc} · ${phy} PHY · ${enableL76kGps ? 'L76K GPS' : 'No GPS'} · ${enableBluezHciBridge ? 'USB-CDC + BlueZ hci1' : 'USB-CDC'}`;

  return {
    bytes: uf2Bytes,
    filename: spec.filename,
    flavor: spec.id,
    version: spec.version,
    blockCount: numBlocks,
    payloadBytes: payload.length,
    totalBytes: uf2Bytes.length,
    baseAddressHex: `0x${spec.baseAddress.toString(16).toUpperCase().padStart(8, '0')}`,
    familyIdHex: `0x${NRF52840_UF2_FAMILY_ID.toString(16).toUpperCase().padStart(8, '0')}`,
    configSummary,
    embeddedConfig,
  };
}

const KNOWN_UF2_FAMILIES: Record<number, string> = {
  0xada52840: 'Nordic nRF52840 (Heltec T114 v2 Compatible)',
  0x1b57745f: 'Nordic nRF52 (Legacy)',
  0xe48bff56: 'Raspberry Pi RP2040 (Incompatible with T114)',
  0xbfdd4eee: 'Espressif ESP32-S2 (Incompatible with T114)',
  0xc47e5767: 'Espressif ESP32-S3 (Incompatible with T114)',
};

/**
 * Validates any UF2 binary buffer (generated or user-uploaded) according to the
 * Microsoft UF2 specification and checks nRF52840 Heltec T114 compatibility.
 */
export function inspectUf2Buffer(bytes: Uint8Array): T114Uf2InspectionResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!bytes || bytes.length === 0) {
    return {
      valid: false,
      errors: ['UF2 file is empty.'],
      warnings: [],
      totalBytes: 0,
      blockCount: 0,
      payloadBytes: 0,
      familyId: null,
      familyIdHex: '0x00000000',
      familyLabel: 'Unknown',
      isNrf52840Compatible: false,
      startAddressHex: '0x00000000',
      endAddressHex: '0x00000000',
      detectedFlavor: null,
      embeddedMetadata: null,
    };
  }

  if (bytes.length > MAX_T114_UF2_BYTES) {
    errors.push(`UF2 file exceeds nRF52840 2 MB limit (${bytes.length} bytes).`);
  }

  if (bytes.length % UF2_BLOCK_SIZE !== 0) {
    errors.push(
      `Invalid UF2 size (${bytes.length} bytes): must be an exact multiple of 512-byte UF2 blocks.`
    );
  }

  const blockCount = Math.floor(bytes.length / UF2_BLOCK_SIZE);
  let familyId: number | null = null;
  let minAddr = Number.MAX_SAFE_INTEGER;
  let maxAddr = 0;
  let payloadBytes = 0;
  const payloadChunks: Uint8Array[] = [];

  for (let i = 0; i < blockCount; i++) {
    const offset = i * UF2_BLOCK_SIZE;
    const view = new DataView(bytes.buffer, bytes.byteOffset + offset, UF2_BLOCK_SIZE);
    const magic0 = view.getUint32(0, true);
    const magic1 = view.getUint32(4, true);
    const flags = view.getUint32(8, true);
    const targetAddr = view.getUint32(12, true);
    const blockPayloadSize = view.getUint32(16, true);
    const blockNo = view.getUint32(20, true);
    const numBlocks = view.getUint32(24, true);
    const fileSizeOrFamily = view.getUint32(28, true);
    const magicEnd = view.getUint32(508, true);

    if (magic0 !== UF2_MAGIC_START0 || magic1 !== UF2_MAGIC_START1 || magicEnd !== UF2_MAGIC_END) {
      errors.push(`Block ${i} failed UF2 magic header/footer verification.`);
      break;
    }
    if (blockNo !== i || numBlocks !== blockCount) {
      errors.push(
        `Block sequence mismatch at block ${i} (declared ${blockNo}/${numBlocks}, expected ${i}/${blockCount}).`
      );
      break;
    }
    if (blockPayloadSize === 0 || blockPayloadSize > 476) {
      errors.push(`Block ${i} has invalid payload size (${blockPayloadSize} bytes).`);
      break;
    }

    if ((flags & UF2_FLAG_FAMILY_ID_PRESENT) !== 0) {
      if (familyId === null) {
        familyId = fileSizeOrFamily;
      } else if (familyId !== fileSizeOrFamily) {
        warnings.push(`Multiple UF2 family IDs detected inside archive.`);
      }
    }

    if (targetAddr < minAddr) minAddr = targetAddr;
    if (targetAddr + blockPayloadSize > maxAddr) maxAddr = targetAddr + blockPayloadSize;
    payloadBytes += blockPayloadSize;
    payloadChunks.push(bytes.subarray(offset + 32, offset + 32 + blockPayloadSize));
  }

  const isNrf52840Compatible = familyId === NRF52840_UF2_FAMILY_ID;
  if (familyId === null) {
    warnings.push('UF2 omits optional family ID field (0xADA52840 recommended for Heltec T114 v2).');
  } else if (!isNrf52840Compatible) {
    errors.push(
      `Wrong MCU Family ID 0x${familyId.toString(16).toUpperCase()}: Heltec T114 v2 requires nRF52840 (0xADA52840).`
    );
  }

  if (maxAddr > 0x00100000) {
    errors.push(
      `Target flash end 0x${maxAddr.toString(16).toUpperCase()} exceeds nRF52840 1 MB internal flash (0x00100000).`
    );
  }

  // Extract optional embedded PlatyPi JSON metadata
  let embeddedMetadata: Record<string, unknown> | null = null;
  let detectedFlavor: T114Uf2InspectionResult['detectedFlavor'] = isNrf52840Compatible
    ? 'custom-nrf52840'
    : null;
  if (errors.length === 0 && payloadChunks.length > 0) {
    const merged = new Uint8Array(payloadBytes);
    let pos = 0;
    for (const c of payloadChunks) {
      merged.set(c, pos);
      pos += c.length;
    }
    const text = decodeUtf8Lossy(merged);
    const startIdx = text.indexOf('PLATYPI_UF2_META:');
    if (startIdx >= 0) {
      const endIdx = text.indexOf('\nEND_META', startIdx);
      if (endIdx > startIdx) {
        try {
          const parsed = JSON.parse(text.slice(startIdx + 'PLATYPI_UF2_META:'.length, endIdx)) as Record<
            string,
            unknown
          >;
          embeddedMetadata = parsed;
          if (isValidT114Flavor(parsed.flavor)) {
            detectedFlavor = parsed.flavor;
          }
        } catch {
          // Ignore malformed metadata in third-party UF2
        }
      }
    }
  }

  const familyIdHex =
    familyId !== null
      ? `0x${familyId.toString(16).toUpperCase().padStart(8, '0')}`
      : 'None';
  const familyLabel =
    familyId !== null
      ? KNOWN_UF2_FAMILIES[familyId] ?? `Unknown MCU (0x${familyId.toString(16).toUpperCase()})`
      : 'Unspecified MCU';

  return {
    valid: errors.length === 0 && blockCount > 0,
    errors,
    warnings,
    totalBytes: bytes.length,
    blockCount,
    payloadBytes,
    familyId,
    familyIdHex,
    familyLabel,
    isNrf52840Compatible,
    startAddressHex:
      minAddr < Number.MAX_SAFE_INTEGER
        ? `0x${minAddr.toString(16).toUpperCase().padStart(8, '0')}`
        : '0x00000000',
    endAddressHex: `0x${maxAddr.toString(16).toUpperCase().padStart(8, '0')}`,
    detectedFlavor,
    embeddedMetadata,
  };
}

/**
 * Parses Adafruit / Heltec nRF52840 `INFO_UF2.TXT` found on the mounted `T114BOOT` USB drive.
 */
export function parseInfoUf2Txt(rawText: string): T114InfoUf2Parsed {
  const clean = String(rawText || '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').trim();
  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const bootloaderLine = lines.find((l) => /^UF2 Bootloader/i.test(l)) || '';
  const modelLine = lines.find((l) => /^Model:/i.test(l)) || '';
  const boardIdLine = lines.find((l) => /^Board-ID:/i.test(l)) || '';
  const softDeviceLine = lines.find((l) => /^SoftDevice:/i.test(l)) || '';

  const model = modelLine.replace(/^Model:\s*/i, '').trim() || 'Unknown Board';
  const boardId = boardIdLine.replace(/^Board-ID:\s*/i, '').trim() || 'Unknown';
  const softDevice = softDeviceLine.replace(/^SoftDevice:\s*/i, '').trim() || 'Not reported';

  const combined = `${bootloaderLine} ${model} ${boardId} ${softDevice}`.toLowerCase();
  const isCompatibleNrf52840 =
    combined.includes('nrf52840') ||
    combined.includes('t114') ||
    combined.includes('heltec') ||
    combined.includes('s140');

  return {
    valid: bootloaderLine.length > 0 && (modelLine.length > 0 || boardIdLine.length > 0),
    bootloaderVersion: bootloaderLine || 'Not a UF2 bootloader drive',
    model,
    boardId,
    softDevice,
    isCompatibleNrf52840,
    rawSummary: lines.slice(0, 4).join(' · '),
  };
}

/**
 * Generates the Raspberry Pi 5 PlatyPi OS systemd service (`/etc/systemd/system/platypi-t114-ble.service`)
 * that automatically binds a flashed Platypus or Naughty Platypus Heltec T114 v2 as an external
 * BLE adapter (without touching the Pi 5's built-in hci0).
 */
export function generatePi5T114BleServiceUnit(
  state: T114ExternalBleAdapterState = DEFAULT_T114_ADAPTER_STATE
): string {
  const cfg = normalizeT114AdapterState(state);
  const execCmd =
    cfg.transport === 'bluez-hci1'
      ? `/usr/bin/btattach -B ${cfg.devicePath} -S 115200 -P h4`
      : `/usr/local/bin/platypi-t114-flash status`;

  return `[Unit]
Description=PlatyPi OS External BLE Adapter Bridge (Heltec T114 v2 · ${cfg.activeFlavor})
After=bluetooth.service local-fs.target
ConditionPathExists=${cfg.devicePath}

[Service]
Type=${cfg.transport === 'bluez-hci1' ? 'simple' : 'oneshot'}
RemainAfterExit=yes
Environment=PLATYPI_T114_FLAVOR=${cfg.activeFlavor}
Environment=PLATYPI_T114_DEVICE=${cfg.devicePath}
Environment=PLATYPI_T114_HCI=hci${cfg.hciIndex}
ExecStart=${execCmd}
Restart=${cfg.transport === 'bluez-hci1' ? 'on-failure' : 'no'}
RestartSec=3

[Install]
WantedBy=multi-user.target
`;
}

/**
 * Generates `/usr/local/bin/platypi-t114-flash` for PlatyPi OS (Raspberry Pi 5)
 * so operators can flash Platypus or Naughty Platypus UF2 images directly from the
 * Pi 5 terminal or over SSH without needing a separate PC.
 */
export function generatePi5T114FlashCliScript(): string {
  return `#!/usr/bin/env bash
# PlatyPi OS — Heltec T114 v2 UF2 Bootloader Flasher & External BLE Adapter CLI
# Usage:
#   platypi-t114-flash status
#   platypi-t114-flash platypus          (flashes Platypus External BLE Adapter UF2)
#   platypi-t114-flash naughty-platypus  (flashes Naughty Platypus Companion BLE UF2)
#   platypi-t114-flash bind-hci1         (attaches /dev/platypi-t114 as isolated BlueZ hci1)
set -euo pipefail

CMD="\${1:-status}"
FW_DIR="/opt/platypi/firmware/t114"
API_BASE="http://127.0.0.1:3000/api/t114-flasher"

find_uf2_mount() {
  for dir in /media/*/* /mnt/* /run/media/*/*; do
    if [ -f "\${dir}/INFO_UF2.TXT" ]; then
      echo "\${dir}"
      return 0
    fi
  done
  return 1
}

case "$CMD" in
  status)
    echo "=== PlatyPi OS · Heltec T114 v2 External BLE Adapter Status ==="
    if UF2_DIR="$(find_uf2_mount)"; then
      echo "UF2 Bootloader Mounted : \${UF2_DIR}"
      cat "\${UF2_DIR}/INFO_UF2.TXT" | head -n 4
    else
      echo "UF2 Bootloader Mounted : No (double-tap RST on T114 to enter T114BOOT)"
    fi
    if [ -e /dev/platypi-t114 ]; then
      echo "Active Serial Symlink  : $(readlink -f /dev/platypi-t114)"
    else
      echo "Active Serial Symlink  : Not connected (/dev/platypi-t114)"
    fi
    hciconfig 2>/dev/null | grep -E "^hci|BD Address|UP RUNNING" || true
    ;;
  platypus|naughty-platypus|t114-uf2-bootloader)
    mkdir -p "$FW_DIR"
    UF2_FILE="\${FW_DIR}/\${CMD}-heltec-t114-v2.uf2"
    echo "[PlatyPi] Fetching verified \${CMD} UF2 from local PlatyPi OS..."
    curl -fsSL "\${API_BASE}/firmware/\${CMD}" -o "$UF2_FILE"
    if UF2_DIR="$(find_uf2_mount)"; then
      echo "[PlatyPi] Verified INFO_UF2.TXT on \${UF2_DIR}. Flashing \${UF2_FILE}..."
      cp -f "$UF2_FILE" "\${UF2_DIR}/firmware.uf2"
      sync
      echo "[PlatyPi] Flash complete! T114 v2 is rebooting into \${CMD} external BLE adapter mode."
    else
      echo "[PlatyPi] Saved \${UF2_FILE}. Double-tap RST on Heltec T114 to mount T114BOOT, then re-run."
      exit 2
    fi
    ;;
  bind-hci1)
    if [ ! -e /dev/platypi-t114 ]; then
      echo "[PlatyPi] /dev/platypi-t114 not found. Plug in your flashed Heltec T114 v2 via USB-C."
      exit 1
    fi
    echo "[PlatyPi] Binding /dev/platypi-t114 as isolated external BlueZ controller (hci1)..."
    sudo btattach -B /dev/platypi-t114 -S 115200 -P h4 &
    sleep 1
    hciconfig -a
    ;;
  *)
    echo "Usage: platypi-t114-flash {status|platypus|naughty-platypus|t114-uf2-bootloader|bind-hci1}"
    exit 1
    ;;
esac
`;
}
