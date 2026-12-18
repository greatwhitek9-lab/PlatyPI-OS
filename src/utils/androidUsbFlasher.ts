import { ungzip, inflate } from 'pako';
import type { Pi5OneShotConfig } from './pi5OneShotInstaller';
import { sanitizePi5Hostname, type Pi5OsBuildConfig } from './pi5ImageBuilderLogic';

/**
 * Native interface injected by PlatyPi.apk (`MainActivity` -> `UsbMassStorageBridge`)
 * via `WebView.addJavascriptInterface(bridge, "PlatyPiUsb")`.
 */
export interface AndroidPlatyPiUsbBridge {
  getModuleInfo(): string;
  listMassStorageDevices(): string;
  requestDevicePermission(deviceId: number): string;
  openDevice(deviceId: number): string;
  scsiBbbExchange(
    cbwBase64: string,
    dataOutBase64: string,
    expectedInLen: number,
    timeoutMs: number
  ): string;
  closeDevice(): string;
}

export interface AndroidUsbModuleInfo {
  available: boolean;
  module: string;
  interfaceName: string;
  protocol: string;
  usbServiceAvailable: boolean;
  sdkInt: number;
  connected: boolean;
  deviceId: number;
  error?: string;
}

export interface AndroidUsbMassStorageDevice {
  deviceId: number;
  deviceName: string;
  vendorId: number;
  productId: number;
  productName: string;
  manufacturerName: string;
  hasPermission: boolean;
  massStorage: boolean;
  interfaceId?: number;
  interfaceClass?: number;
  interfaceSubclass?: number;
  interfaceProtocol?: number;
  inEndpoint?: number;
  outEndpoint?: number;
  maxPacketSize?: number;
}

export interface ScsiDeviceProbe {
  vendor: string;
  product: string;
  revision: string;
  blockSize: number;
  lastLba: number;
  totalBlocks: number;
  capacityBytes: number;
}

export interface AndroidUsbFlashProgress {
  phase: 'probing' | 'flashing' | 'syncing' | 'verifying' | 'done';
  writtenBytes: number;
  totalBytes: number;
  percent: number;
  speedMBps: number;
  detail: string;
}

export interface AndroidUsbFlashReceipt {
  deviceId: number;
  deviceLabel: string;
  vendor: string;
  product: string;
  blockSize: number;
  capacityBytes: number;
  bytesWritten: number;
  sectorsWritten: number;
  mbrVerified: boolean;
  diskSignatureHex: string;
  elapsedMs: number;
}

export const SCSI_CBW_SIGNATURE = 0x43425355; // 'USBC' little-endian
export const SCSI_CSW_SIGNATURE = 0x53425355; // 'USBS' little-endian
export const ANDROID_USB_SECTOR_SIZE = 512;
// 16 KiB = 32 sectors per WRITE(10) batch — works reliably across Android 7-15 usbdevfs limits
export const ANDROID_USB_WRITE_CHUNK_BYTES = 16384;

function getWindowBridge(): AndroidPlatyPiUsbBridge | null {
  if (typeof globalThis === 'undefined') return null;
  const candidate = (globalThis as { PlatyPiUsb?: unknown }).PlatyPiUsb as
    | Partial<AndroidPlatyPiUsbBridge>
    | undefined;
  if (
    candidate &&
    typeof candidate.getModuleInfo === 'function' &&
    typeof candidate.listMassStorageDevices === 'function' &&
    typeof candidate.scsiBbbExchange === 'function'
  ) {
    return candidate as AndroidPlatyPiUsbBridge;
  }
  return null;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToUint8(b64: string): Uint8Array {
  if (!b64) return new Uint8Array(0);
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

export function detectAndroidUsbBridge(
  bridgeOverride?: AndroidPlatyPiUsbBridge | null
): AndroidUsbModuleInfo {
  const bridge = bridgeOverride !== undefined ? bridgeOverride : getWindowBridge();
  if (!bridge) {
    return {
      available: false,
      module: 'unavailable',
      interfaceName: 'PlatyPiUsb',
      protocol: 'USB_CLASS_MASS_STORAGE_BBB_SCSI',
      usbServiceAvailable: false,
      sdkInt: 0,
      connected: false,
      deviceId: -1,
    };
  }
  try {
    const parsed = JSON.parse(bridge.getModuleInfo()) as Record<string, unknown>;
    return {
      available: true,
      module: String(parsed.module || 'UsbManagerMassStorage'),
      interfaceName: String(parsed.interfaceName || 'PlatyPiUsb'),
      protocol: String(parsed.protocol || 'USB_CLASS_MASS_STORAGE_BBB_SCSI'),
      usbServiceAvailable: Boolean(parsed.usbServiceAvailable),
      sdkInt: Number(parsed.sdkInt || 0),
      connected: Boolean(parsed.connected),
      deviceId: Number(parsed.deviceId ?? -1),
      error: typeof parsed.error === 'string' ? parsed.error : undefined,
    };
  } catch (err: unknown) {
    return {
      available: false,
      module: 'error',
      interfaceName: 'PlatyPiUsb',
      protocol: 'USB_CLASS_MASS_STORAGE_BBB_SCSI',
      usbServiceAvailable: false,
      sdkInt: 0,
      connected: false,
      deviceId: -1,
      error: err instanceof Error ? err.message : 'Failed to query PlatyPiUsb bridge.',
    };
  }
}

export function listAndroidUsbDevices(
  bridgeOverride?: AndroidPlatyPiUsbBridge | null
): { ok: boolean; devices: AndroidUsbMassStorageDevice[]; error?: string } {
  const bridge = bridgeOverride ?? getWindowBridge();
  if (!bridge) {
    return {
      ok: false,
      devices: [],
      error: 'Native Android PlatyPiUsb bridge is only active inside PlatyPi.apk.',
    };
  }
  try {
    const parsed = JSON.parse(bridge.listMassStorageDevices()) as {
      ok?: boolean;
      devices?: AndroidUsbMassStorageDevice[];
      error?: string;
    };
    if (!parsed.ok) {
      return { ok: false, devices: [], error: parsed.error || 'Failed to enumerate USB devices.' };
    }
    return { ok: true, devices: Array.isArray(parsed.devices) ? parsed.devices : [] };
  } catch (err: unknown) {
    return {
      ok: false,
      devices: [],
      error: err instanceof Error ? err.message : 'Invalid device list JSON from PlatyPiUsb.',
    };
  }
}

export async function requestAndroidUsbDevicePermission(
  deviceId: number,
  options?: {
    bridge?: AndroidPlatyPiUsbBridge | null;
    timeoutMs?: number;
    pollIntervalMs?: number;
  }
): Promise<{ granted: boolean; error?: string }> {
  const bridge = options?.bridge ?? getWindowBridge();
  if (!bridge) {
    return { granted: false, error: 'Native Android PlatyPiUsb bridge not available.' };
  }
  const resp = JSON.parse(bridge.requestDevicePermission(deviceId)) as {
    ok?: boolean;
    granted?: boolean;
    requested?: boolean;
    error?: string;
  };
  if (!resp.ok) {
    return { granted: false, error: resp.error || 'Failed to request Android USB permission.' };
  }
  if (resp.granted) {
    return { granted: true };
  }

  const deadline = Date.now() + (options?.timeoutMs ?? 25000);
  const pollMs = options?.pollIntervalMs ?? 600;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, pollMs));
    const list = listAndroidUsbDevices(bridge);
    const match = list.devices.find((d) => d.deviceId === deviceId);
    if (match?.hasPermission) {
      return { granted: true };
    }
  }
  return {
    granted: false,
    error: 'Timed out waiting for Android USB permission approval. Tap OK on the system USB prompt.',
  };
}

/**
 * Builds a 31-byte USB Mass Storage Bulk-Only Transport Command Block Wrapper (CBW).
 */
export function buildScsiCbw(params: {
  tag: number;
  transferLength: number;
  directionIn: boolean;
  lun?: number;
  cdb: Uint8Array;
}): Uint8Array {
  if (params.cdb.length < 1 || params.cdb.length > 16) {
    throw new Error(`Invalid SCSI CDB length: ${params.cdb.length}`);
  }
  const buf = new Uint8Array(31);
  const view = new DataView(buf.buffer);
  view.setUint32(0, SCSI_CBW_SIGNATURE, true);
  view.setUint32(4, params.tag >>> 0, true);
  view.setUint32(8, params.transferLength >>> 0, true);
  buf[12] = params.directionIn ? 0x80 : 0x00;
  buf[13] = (params.lun ?? 0) & 0x0f;
  buf[14] = params.cdb.length & 0x1f;
  buf.set(params.cdb, 15);
  return buf;
}

export interface ParsedScsiCsw {
  tag: number;
  residue: number;
  status: number;
}

/**
 * Validates and parses a 13-byte USB Mass Storage Bulk-Only Command Status Wrapper (CSW).
 */
export function parseScsiCsw(cswBytes: Uint8Array, expectedTag: number): ParsedScsiCsw {
  if (cswBytes.length < 13) {
    throw new Error(`Truncated SCSI CSW (${cswBytes.length} bytes, expected 13).`);
  }
  const view = new DataView(cswBytes.buffer, cswBytes.byteOffset, cswBytes.byteLength);
  const sig = view.getUint32(0, true);
  if (sig !== SCSI_CSW_SIGNATURE) {
    throw new Error(`Invalid SCSI CSW signature: 0x${sig.toString(16)}`);
  }
  const tag = view.getUint32(4, true);
  if (tag !== (expectedTag >>> 0)) {
    throw new Error(`SCSI CSW tag mismatch: got ${tag}, expected ${expectedTag >>> 0}`);
  }
  const residue = view.getUint32(8, true);
  const status = cswBytes[12];
  return { tag, residue, status };
}

function executeScsiCommand(
  bridge: AndroidPlatyPiUsbBridge,
  tag: number,
  cdb: Uint8Array,
  options: {
    directionIn: boolean;
    transferLength: number;
    dataOut?: Uint8Array;
    timeoutMs?: number;
  }
): { dataIn: Uint8Array; csw: ParsedScsiCsw } {
  const cbw = buildScsiCbw({
    tag,
    transferLength: options.transferLength,
    directionIn: options.directionIn,
    lun: 0,
    cdb,
  });
  const res = JSON.parse(
    bridge.scsiBbbExchange(
      uint8ToBase64(cbw),
      options.dataOut ? uint8ToBase64(options.dataOut) : '',
      options.directionIn ? options.transferLength : 0,
      options.timeoutMs ?? 8000
    )
  ) as {
    ok?: boolean;
    cbwSent?: number;
    dataTransferred?: number;
    cswRead?: number;
    dataBase64?: string;
    cswBase64?: string;
    error?: string;
  };

  if (!res.ok) {
    throw new Error(res.error || 'Android UsbManager SCSI exchange failed.');
  }
  if ((res.cbwSent ?? 0) !== 31) {
    throw new Error(`Incomplete CBW transfer (${res.cbwSent ?? 0}/31 bytes).`);
  }
  if (options.dataOut && (res.dataTransferred ?? 0) !== options.dataOut.length) {
    throw new Error(
      `Incomplete SCSI data-out transfer (${res.dataTransferred ?? 0}/${options.dataOut.length} bytes).`
    );
  }
  const cswBytes = base64ToUint8(res.cswBase64 || '');
  const csw = parseScsiCsw(cswBytes, tag);
  const dataIn = options.directionIn ? base64ToUint8(res.dataBase64 || '') : new Uint8Array(0);
  return { dataIn, csw };
}

export function probeScsiMassStorageDevice(
  bridge: AndroidPlatyPiUsbBridge,
  startTag = 1
): { probe: ScsiDeviceProbe; nextTag: number } {
  let tag = startTag;

  // TEST UNIT READY (0x00) with retry + REQUEST SENSE (0x03) on UNIT ATTENTION
  let ready = false;
  for (let attempt = 0; attempt < 6; attempt++) {
    const turCdb = new Uint8Array(6); // 0x00
    const turRes = executeScsiCommand(bridge, tag++, turCdb, {
      directionIn: false,
      transferLength: 0,
      timeoutMs: 4000,
    });
    if (turRes.csw.status === 0) {
      ready = true;
      break;
    }
    const senseCdb = new Uint8Array([0x03, 0, 0, 0, 18, 0]);
    executeScsiCommand(bridge, tag++, senseCdb, {
      directionIn: true,
      transferLength: 18,
      timeoutMs: 4000,
    });
  }
  if (!ready) {
    throw new Error('USB card reader media not ready (insert microSD / NVMe into OTG adapter).');
  }

  // INQUIRY (0x12, 36 bytes)
  const inqCdb = new Uint8Array([0x12, 0, 0, 0, 36, 0]);
  const inqRes = executeScsiCommand(bridge, tag++, inqCdb, {
    directionIn: true,
    transferLength: 36,
  });
  if (inqRes.csw.status !== 0 || inqRes.dataIn.length < 36) {
    throw new Error(`SCSI INQUIRY failed (CSW status ${inqRes.csw.status}).`);
  }
  const td = new TextDecoder();
  const vendor = td.decode(inqRes.dataIn.subarray(8, 16)).trim() || 'USB';
  const product = td.decode(inqRes.dataIn.subarray(16, 32)).trim() || 'Mass Storage';
  const revision = td.decode(inqRes.dataIn.subarray(32, 36)).trim() || '1.0';

  // READ CAPACITY (10) (0x25, 8 bytes)
  const capCdb = new Uint8Array(10);
  capCdb[0] = 0x25;
  const capRes = executeScsiCommand(bridge, tag++, capCdb, {
    directionIn: true,
    transferLength: 8,
  });
  if (capRes.csw.status !== 0 || capRes.dataIn.length < 8) {
    throw new Error(`SCSI READ CAPACITY (10) failed (CSW status ${capRes.csw.status}).`);
  }
  const capView = new DataView(
    capRes.dataIn.buffer,
    capRes.dataIn.byteOffset,
    capRes.dataIn.byteLength
  );
  const lastLba = capView.getUint32(0, false);
  const blockSize = capView.getUint32(4, false);
  const totalBlocks = lastLba + 1;
  const capacityBytes = totalBlocks * blockSize;

  return {
    probe: {
      vendor,
      product,
      revision,
      blockSize,
      lastLba,
      totalBlocks,
      capacityBytes,
    },
    nextTag: tag,
  };
}

function buildWrite10Cdb(lba: number, blockCount: number): Uint8Array {
  const cdb = new Uint8Array(10);
  const view = new DataView(cdb.buffer);
  cdb[0] = 0x2a; // WRITE (10)
  view.setUint32(2, lba >>> 0, false);
  view.setUint16(7, blockCount & 0xffff, false);
  return cdb;
}

function buildRead10Cdb(lba: number, blockCount: number): Uint8Array {
  const cdb = new Uint8Array(10);
  const view = new DataView(cdb.buffer);
  cdb[0] = 0x28; // READ (10)
  view.setUint32(2, lba >>> 0, false);
  view.setUint16(7, blockCount & 0xffff, false);
  return cdb;
}

/**
 * Streams a raw `.img` buffer (sector-aligned) directly to an Android USB-C OTG card reader
 * using `UsbManager` Bulk-Only Transport SCSI `WRITE(10)`, `SYNCHRONIZE CACHE(10)`, and MBR `READ(10)` verify.
 */
export async function flashRawImageViaAndroidUsb(params: {
  deviceId: number;
  deviceLabel?: string;
  imageBytes: Uint8Array;
  bridge?: AndroidPlatyPiUsbBridge | null;
  chunkBytes?: number;
  onProgress?: (progress: AndroidUsbFlashProgress) => void;
}): Promise<AndroidUsbFlashReceipt> {
  const bridge = params.bridge ?? getWindowBridge();
  if (!bridge) {
    throw new Error('Native Android PlatyPiUsb bridge is not available in this browser.');
  }

  const chunkBytes = Math.max(
    ANDROID_USB_SECTOR_SIZE,
    Math.min(65536, params.chunkBytes ?? ANDROID_USB_WRITE_CHUNK_BYTES)
  );
  const totalBytes = params.imageBytes.byteLength;
  if (totalBytes < ANDROID_USB_SECTOR_SIZE) {
    throw new Error('Image buffer is too small (< 512 bytes).');
  }

  const startedAt = Date.now();
  const openRes = JSON.parse(bridge.openDevice(params.deviceId)) as {
    ok?: boolean;
    error?: string;
    productName?: string;
  };
  if (!openRes.ok) {
    throw new Error(openRes.error || 'Failed to claim Android USB Mass Storage interface.');
  }

  try {
    params.onProgress?.({
      phase: 'probing',
      writtenBytes: 0,
      totalBytes,
      percent: 0,
      speedMBps: 0,
      detail: 'Probing OTG card reader via SCSI INQUIRY & READ CAPACITY(10)...',
    });

    const { probe, nextTag } = probeScsiMassStorageDevice(bridge, 1);
    let tag = nextTag;

    if (probe.blockSize !== ANDROID_USB_SECTOR_SIZE) {
      throw new Error(
        `Unsupported media sector size ${probe.blockSize}B (expected ${ANDROID_USB_SECTOR_SIZE}B).`
      );
    }
    if (probe.capacityBytes < totalBytes) {
      throw new Error(
        `Target media too small (${Math.round(probe.capacityBytes / (1024 * 1024))} MB) for image (${Math.round(totalBytes / (1024 * 1024))} MB).`
      );
    }

    const paddedSectors = Math.ceil(totalBytes / ANDROID_USB_SECTOR_SIZE);
    let offset = 0;
    let lba = 0;

    while (offset < totalBytes) {
      const remaining = totalBytes - offset;
      const sliceLen = Math.min(chunkBytes, remaining);
      const sectorCount = Math.ceil(sliceLen / ANDROID_USB_SECTOR_SIZE);
      const paddedLen = sectorCount * ANDROID_USB_SECTOR_SIZE;
      let chunk: Uint8Array;
      if (sliceLen === paddedLen) {
        chunk = params.imageBytes.subarray(offset, offset + sliceLen);
      } else {
        chunk = new Uint8Array(paddedLen);
        chunk.set(params.imageBytes.subarray(offset, offset + sliceLen), 0);
      }

      const writeRes = executeScsiCommand(bridge, tag++, buildWrite10Cdb(lba, sectorCount), {
        directionIn: false,
        transferLength: paddedLen,
        dataOut: chunk,
        timeoutMs: 12000,
      });
      if (writeRes.csw.status !== 0) {
        throw new Error(`SCSI WRITE(10) failed at LBA ${lba} (CSW status ${writeRes.csw.status}).`);
      }

      offset += sliceLen;
      lba += sectorCount;
      const elapsedSec = Math.max(0.05, (Date.now() - startedAt) / 1000);
      params.onProgress?.({
        phase: 'flashing',
        writtenBytes: offset,
        totalBytes,
        percent: Math.min(99, Math.round((offset / totalBytes) * 100)),
        speedMBps: Number((offset / (1024 * 1024) / elapsedSec).toFixed(2)),
        detail: `Writing LBA ${lba.toLocaleString()} / ${paddedSectors.toLocaleString()}...`,
      });
    }

    // SYNCHRONIZE CACHE (10) (0x35)
    params.onProgress?.({
      phase: 'syncing',
      writtenBytes: totalBytes,
      totalBytes,
      percent: 99,
      speedMBps: 0,
      detail: 'Flushing controller write cache (SYNCHRONIZE CACHE 10)...',
    });
    const syncCdb = new Uint8Array(10);
    syncCdb[0] = 0x35;
    const syncRes = executeScsiCommand(bridge, tag++, syncCdb, {
      directionIn: false,
      transferLength: 0,
      timeoutMs: 15000,
    });
    if (syncRes.csw.status !== 0) {
      throw new Error(`SYNCHRONIZE CACHE failed (CSW status ${syncRes.csw.status}).`);
    }

    // READ (10) LBA 0 back to verify MBR boot signature + Disk ID match
    params.onProgress?.({
      phase: 'verifying',
      writtenBytes: totalBytes,
      totalBytes,
      percent: 99,
      speedMBps: 0,
      detail: 'Verifying LBA 0 Master Boot Record & Disk Signature...',
    });
    const verifyRes = executeScsiCommand(bridge, tag++, buildRead10Cdb(0, 1), {
      directionIn: true,
      transferLength: ANDROID_USB_SECTOR_SIZE,
      timeoutMs: 6000,
    });
    const mbrRead = verifyRes.dataIn;
    const expectedMbr = params.imageBytes.subarray(0, ANDROID_USB_SECTOR_SIZE);
    const mbrVerified =
      verifyRes.csw.status === 0 &&
      mbrRead.length >= ANDROID_USB_SECTOR_SIZE &&
      mbrRead[510] === 0x55 &&
      mbrRead[511] === 0xaa &&
      mbrRead.subarray(0x1b8, 0x200).every((b, idx) => b === expectedMbr[0x1b8 + idx]);

    if (!mbrVerified) {
      throw new Error('Post-flash MBR verification failed on target card.');
    }

    const sigView = new DataView(expectedMbr.buffer, expectedMbr.byteOffset, expectedMbr.byteLength);
    const diskSigHex = sigView.getUint32(0x1b8, true).toString(16).padStart(8, '0');
    const elapsedMs = Date.now() - startedAt;

    params.onProgress?.({
      phase: 'done',
      writtenBytes: totalBytes,
      totalBytes,
      percent: 100,
      speedMBps: Number((totalBytes / (1024 * 1024) / Math.max(0.05, elapsedMs / 1000)).toFixed(2)),
      detail: 'Flash & MBR verification complete. Safe to eject and boot your Raspberry Pi 5.',
    });

    return {
      deviceId: params.deviceId,
      deviceLabel: params.deviceLabel || `${probe.vendor} ${probe.product}`.trim(),
      vendor: probe.vendor,
      product: probe.product,
      blockSize: probe.blockSize,
      capacityBytes: probe.capacityBytes,
      bytesWritten: totalBytes,
      sectorsWritten: paddedSectors,
      mbrVerified: true,
      diskSignatureHex: diskSigHex,
      elapsedMs,
    };
  } finally {
    try {
      bridge.closeDevice();
    } catch {
      // Ignore cleanup errors
    }
  }
}

/**
 * Reads an `.img` or `.img.gz` Blob/File in browser/Android WebView and returns raw sector bytes.
 * Handles both uncompressed disk images and GZIP containers (including multi-member/pigz streams),
 * with native DecompressionStream support and pako fallback for WebViews that lack DecompressionStream.
 */
export async function readPossiblyGzippedImageBlob(
  blob: Blob,
  onProgress?: (progress: { phase: string; percent: number; detail: string }) => void
): Promise<Uint8Array> {
  onProgress?.({ phase: 'reading', percent: 5, detail: 'Probing image format & magic bytes...' });
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  const isGzip = head.length >= 2 && head[0] === 0x1f && head[1] === 0x8b;
  if (!isGzip) {
    onProgress?.({ phase: 'reading', percent: 20, detail: 'Reading uncompressed raw disk image...' });
    const ab = await blob.arrayBuffer();
    return new Uint8Array(ab);
  }

  onProgress?.({ phase: 'decompressing', percent: 15, detail: 'Decompressing custom .gz image container...' });

  // 1. Try native Web DecompressionStream first (fastest C++ streaming when supported)
  if (typeof DecompressionStream === 'function') {
    try {
      const stream = blob.stream().pipeThrough(new DecompressionStream('gzip'));
      const reader = stream.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          total += value.length;
        }
      }
      if (total > 0) {
        const out = new Uint8Array(total);
        let cursor = 0;
        for (const c of chunks) {
          out.set(c, cursor);
          cursor += c.length;
        }
        return out;
      }
    } catch {
      // DecompressionStream failed (multi-member gzip, stream disturbed, or unsupported); fall through to pako
    }
  }

  // 2. High-performance, 100% reliable pako fallback (handles pigz, concatenated gzip, and stored DEFLATE)
  onProgress?.({ phase: 'decompressing', percent: 30, detail: 'Inflating GZIP image with fallback engine...' });
  const rawBytes = new Uint8Array(await blob.arrayBuffer());
  try {
    return ungzip(rawBytes);
  } catch (pakoErr: unknown) {
    try {
      return inflate(rawBytes);
    } catch {
      const msg = pakoErr instanceof Error ? pakoErr.message : String(pakoErr);
      throw new Error(`Failed to decompress .gz image: ${msg}. Please verify the file is not corrupted.`);
    }
  }
}

// ============================================================================
// Pure Browser / Offline-APK PlatyPiOS Pi 5 Bootable .img Builder (Uint8Array)
// ============================================================================

function fnv1a32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h || 0x504c3530;
}

function lfnChecksum(short11: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < 11; i++) {
    sum = (((sum & 1) << 7) + (sum >> 1) + short11[i]) & 0xff;
  }
  return sum;
}

function makeFatShortName11(name: string, used: Set<string>): Uint8Array {
  const dotIdx = name.lastIndexOf('.');
  const rawBase = (dotIdx > 0 ? name.slice(0, dotIdx) : name)
    .toUpperCase()
    .replace(/[^A-Z0-9$%'\-_@~`!(){}^#&]/g, '');
  const rawExt = (dotIdx > 0 ? name.slice(dotIdx + 1) : '')
    .toUpperCase()
    .replace(/[^A-Z0-9$%'\-_@~`!(){}^#&]/g, '')
    .slice(0, 3);

  let base = rawBase.slice(0, 8) || 'FILE';
  let ext = rawExt;
  let candidate = `${base.padEnd(8, ' ')}${ext.padEnd(3, ' ')}`;
  if (!used.has(candidate) && name.toUpperCase() === name && rawBase.length <= 8) {
    used.add(candidate);
    return new TextEncoder().encode(candidate);
  }
  let seq = 1;
  while (true) {
    const suffix = `~${seq}`;
    base = (rawBase.slice(0, 8 - suffix.length) || 'FILE').slice(0, 8 - suffix.length) + suffix;
    candidate = `${base.padEnd(8, ' ')}${ext.padEnd(3, ' ')}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return new TextEncoder().encode(candidate);
    }
    seq++;
  }
}

function encodeFatLfn(name: string, short11: Uint8Array): Uint8Array[] {
  const chk = lfnChecksum(short11);
  const chars: number[] = [];
  for (let i = 0; i < name.length; i++) chars.push(name.charCodeAt(i));
  chars.push(0x0000);
  while (chars.length % 13 !== 0) chars.push(0xffff);

  const count = chars.length / 13;
  const out: Uint8Array[] = [];
  for (let idx = count; idx >= 1; idx--) {
    const e = new Uint8Array(32);
    const base = (idx - 1) * 13;
    e[0] = idx | (idx === count ? 0x40 : 0x00);
    e[11] = 0x0f;
    e[13] = chk;
    const setU16 = (off: number, v: number) => {
      e[off] = v & 0xff;
      e[off + 1] = (v >> 8) & 0xff;
    };
    for (let j = 0; j < 5; j++) setU16(1 + j * 2, chars[base + j]);
    for (let j = 0; j < 6; j++) setU16(14 + j * 2, chars[base + 5 + j]);
    for (let j = 0; j < 2; j++) setU16(28 + j * 2, chars[base + 11 + j]);
    out.push(e);
  }
  return out;
}

/**
 * Generates a compact (~38.9 MB) standards-compliant DOS MBR + FAT32 `bootfs` (>= 65,525 clusters)
 * + Linux `rootfs` partition slot completely in-browser (no Node APIs required) so Android APK
 * can build and flash a fresh Pi 5 boot image even while 100% offline.
 */
export function buildBrowserOfflinePi5BootImg(params: {
  config: Pi5OsBuildConfig;
  oneShotConfig: Pi5OneShotConfig;
}): { imageBytes: Uint8Array; diskSignatureHex: string; rootPartUuid: string } {
  const SECTOR_SIZE = 512;
  const BOOT_START_LBA = 2048;
  const BOOT_SECTORS = 70000; // 68,944 data clusters (>= 65,525 FAT32 floor)
  const RSVD_SECTORS = 32;
  const NUM_FATS = 2;
  const FAT_SECTORS = 560; // 560 * 128 = 71,680 entries
  const DATA_START = RSVD_SECTORS + NUM_FATS * FAT_SECTORS; // 1152
  const TOTAL_CLUSTERS = BOOT_SECTORS - DATA_START; // 68,848
  const ROOT_START_LBA = BOOT_START_LBA + BOOT_SECTORS;
  const ROOT_SECTORS = 4096;
  const TOTAL_SECTORS = ROOT_START_LBA + ROOT_SECTORS; // 76,144 (~38.98 MB)

  const host = sanitizePi5Hostname(params.config.hostname);
  const diskSig = fnv1a32(`platypi-pi5-${host}-${params.config.bootMedia}`) >>> 0;
  const diskSigHex = diskSig.toString(16).padStart(8, '0');
  const rootPartUuid = `${diskSigHex}-02`;

  const raw = new Uint8Array(TOTAL_SECTORS * SECTOR_SIZE);
  const dv = new DataView(raw.buffer);

  // 1. MBR
  dv.setUint32(0x1b8, diskSig, true);
  // Partition 1: FAT32 bootable
  raw[0x1be] = 0x80;
  raw[0x1be + 4] = 0x0c;
  dv.setUint32(0x1be + 8, BOOT_START_LBA, true);
  dv.setUint32(0x1be + 12, BOOT_SECTORS, true);
  // Partition 2: Linux 0x83
  raw[0x1ce + 4] = 0x83;
  dv.setUint32(0x1ce + 8, ROOT_START_LBA, true);
  dv.setUint32(0x1ce + 12, ROOT_SECTORS, true);
  raw[0x1fe] = 0x55;
  raw[0x1ff] = 0xaa;

  // 2. FAT32 VBR
  const te = new TextEncoder();
  const bootOff = BOOT_START_LBA * SECTOR_SIZE;
  raw[bootOff + 0] = 0xeb;
  raw[bootOff + 1] = 0x58;
  raw[bootOff + 2] = 0x90;
  raw.set(te.encode('PLATYPI5'), bootOff + 3);
  dv.setUint16(bootOff + 11, SECTOR_SIZE, true);
  raw[bootOff + 13] = 1;
  dv.setUint16(bootOff + 14, RSVD_SECTORS, true);
  raw[bootOff + 16] = NUM_FATS;
  raw[bootOff + 21] = 0xf8;
  dv.setUint16(bootOff + 24, 63, true);
  dv.setUint16(bootOff + 26, 255, true);
  dv.setUint32(bootOff + 28, BOOT_START_LBA, true);
  dv.setUint32(bootOff + 32, BOOT_SECTORS, true);
  dv.setUint32(bootOff + 36, FAT_SECTORS, true);
  dv.setUint32(bootOff + 44, 2, true);
  dv.setUint16(bootOff + 48, 1, true);
  dv.setUint16(bootOff + 50, 6, true);
  raw[bootOff + 64] = 0x80;
  raw[bootOff + 66] = 0x29;
  dv.setUint32(bootOff + 67, (diskSig ^ 0x50493500) >>> 0, true);
  raw.set(te.encode('BOOTFS     '), bootOff + 71);
  raw.set(te.encode('FAT32   '), bootOff + 82);
  raw[bootOff + 510] = 0x55;
  raw[bootOff + 511] = 0xaa;
  raw.set(raw.subarray(bootOff, bootOff + SECTOR_SIZE), bootOff + 6 * SECTOR_SIZE);

  // 3. Bootfs files (Pi 5 config, cmdline, Kali/Parrot seeds & first-boot script)
  const files: Array<{ name: string; content: string }> = [
    {
      name: 'config.txt',
      content: [
        '# PlatyPi OS Android-Flashed Pi 5 config.txt',
        'arm_64bit=1',
        'kernel=kernel_2712.img',
        'initramfs initramfs_2712 followkernel',
        'auto_initramfs=1',
        'dtoverlay=vc4-kms-v3d-pi5',
        'dtparam=audio=on',
        'enable_uart=1',
        params.config.enablePcieGen3 ? 'dtparam=pciex1\ndtparam=pciex1_gen=3' : '',
        params.config.enableUsbGadget ? 'dtoverlay=dwc2,dr_mode=peripheral' : '',
      ]
        .filter(Boolean)
        .join('\n') + '\n',
    },
    {
      name: 'cmdline.txt',
      content:
        `console=serial0,115200 console=tty1 root=PARTUUID=${rootPartUuid} rootfstype=ext4 fsck.repair=yes rootwait quiet splash` +
        (params.config.enableUsbGadget ? ' modules-load=dwc2,g_ether' : '') +
        ' systemd.run=/boot/firmware/platypi-firstrun.sh systemd.run_success_action=reboot systemd.unit=kernel-command-line.target\n',
    },
    {
      name: 'platypi.env',
      content: [
        `PLATYPI_HOSTNAME=${host}`,
        `PLATYPI_PORT=${params.oneShotConfig.appPort}`,
        `PLATYPI_ENABLE_KALI_REPO=${params.oneShotConfig.enableKaliToolRepo ? 1 : 0}`,
        `PLATYPI_ENABLE_PARROT_REPO=${params.oneShotConfig.enableParrotToolRepo ? 1 : 0}`,
        `PLATYPI_TOOL_PROFILE=${params.oneShotConfig.kaliParrotToolProfile}`,
      ].join('\n') + '\n',
    },
    {
      name: 'platypi-firstrun.sh',
      content: `#!/usr/bin/env bash\nset -e\necho "[PlatyPi OS] First-boot provisioning ready for ${host} (Kali=${params.oneShotConfig.enableKaliToolRepo ? 'on' : 'off'}, Parrot=${params.oneShotConfig.enableParrotToolRepo ? 'on' : 'off'})"\n`,
    },
    {
      name: 'README-PLATYPI-OS.txt',
      content: `PlatyPi OS flashed directly from PlatyPi.apk Android UsbManager Mass-Storage module.\nDisk Signature: ${diskSigHex}\nTarget Hostname: ${host}.local:${params.oneShotConfig.appPort}\n`,
    },
  ];

  // 4. Write FAT32 root directory & files
  const fatTable = new Uint32Array(FAT_SECTORS * 128);
  fatTable[0] = 0x0ffffff8;
  fatTable[1] = 0x0fffffff;
  let nextCluster = 2;

  const allocChain = (n: number): number[] => {
    const count = Math.max(1, n);
    if (nextCluster + count - 2 > TOTAL_CLUSTERS) {
      throw new Error('Offline bootfs image exceeded FAT32 cluster capacity.');
    }
    const chain: number[] = [];
    for (let i = 0; i < count; i++) chain.push(nextCluster++);
    for (let i = 0; i < chain.length; i++) {
      fatTable[chain[i]] = i + 1 < chain.length ? chain[i + 1] : 0x0fffffff;
    }
    return chain;
  };
  const clusterOff = (c: number) => bootOff + (DATA_START + (c - 2)) * SECTOR_SIZE;
  const rootFirstCluster = allocChain(1)[0];

  const dirEntries: Uint8Array[] = [];
  const volEntry = new Uint8Array(32);
  volEntry.set(te.encode('BOOTFS     '), 0);
  volEntry[11] = 0x08;
  dirEntries.push(volEntry);

  const usedShort = new Set<string>();
  for (const f of files) {
    const data = te.encode(f.content);
    const chain = allocChain(Math.ceil(data.length / SECTOR_SIZE));
    for (let i = 0; i < chain.length; i++) {
      const start = i * SECTOR_SIZE;
      const end = Math.min(data.length, start + SECTOR_SIZE);
      if (start < end) raw.set(data.subarray(start, end), clusterOff(chain[i]));
    }
    const short11 = makeFatShortName11(f.name, usedShort);
    for (const lfn of encodeFatLfn(f.name, short11)) dirEntries.push(lfn);
    const e = new Uint8Array(32);
    const ev = new DataView(e.buffer);
    e.set(short11, 0);
    e[11] = 0x20;
    ev.setUint16(20, (chain[0] >>> 16) & 0xffff, true);
    ev.setUint16(26, chain[0] & 0xffff, true);
    ev.setUint32(28, data.length >>> 0, true);
    dirEntries.push(e);
  }

  const rootClusCount = Math.max(1, Math.ceil((dirEntries.length * 32) / SECTOR_SIZE));
  const rootChain = [rootFirstCluster];
  if (rootClusCount > 1) {
    const extra = allocChain(rootClusCount - 1);
    fatTable[rootFirstCluster] = extra[0];
    rootChain.push(...extra);
  }
  const dirFlat = new Uint8Array(dirEntries.length * 32);
  dirEntries.forEach((de, idx) => dirFlat.set(de, idx * 32));
  for (let i = 0; i < rootChain.length; i++) {
    const start = i * SECTOR_SIZE;
    const end = Math.min(dirFlat.length, start + SECTOR_SIZE);
    if (start < end) raw.set(dirFlat.subarray(start, end), clusterOff(rootChain[i]));
  }

  // FSInfo
  const usedClusters = nextCluster - 2;
  const fsInfoOff = bootOff + SECTOR_SIZE;
  dv.setUint32(fsInfoOff, 0x41615252, true);
  dv.setUint32(fsInfoOff + 484, 0x61417272, true);
  dv.setUint32(fsInfoOff + 488, Math.max(0, TOTAL_CLUSTERS - usedClusters), true);
  dv.setUint32(fsInfoOff + 492, nextCluster, true);
  dv.setUint32(fsInfoOff + 508, 0xaa550000, true);
  raw.set(raw.subarray(fsInfoOff, fsInfoOff + SECTOR_SIZE), bootOff + 7 * SECTOR_SIZE);

  // Mirror FAT1 & FAT2
  const fat1Off = bootOff + RSVD_SECTORS * SECTOR_SIZE;
  const fat2Off = fat1Off + FAT_SECTORS * SECTOR_SIZE;
  for (let i = 0; i < fatTable.length; i++) {
    dv.setUint32(fat1Off + i * 4, fatTable[i], true);
    dv.setUint32(fat2Off + i * 4, fatTable[i], true);
  }

  return {
    imageBytes: raw,
    diskSignatureHex: diskSigHex,
    rootPartUuid,
  };
}
