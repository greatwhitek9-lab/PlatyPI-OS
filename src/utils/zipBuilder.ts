import zlib from 'node:zlib';

export interface ZipInputEntry {
  /** Forward-slash relative path inside the ZIP archive, e.g. "PlatyPi/package.json" */
  path: string;
  content: Uint8Array | string;
  /** Set to false for already-compressed binaries (.zip, .apk, .exe, .jpg, .png) to store directly (PKZIP method 0) without slow re-deflation */
  compress?: boolean;
}

// Precomputed IEEE 802.3 CRC-32 table
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Sanitizes an archive entry path to prevent path traversal or absolute paths.
 */
export function sanitizeZipEntryPath(rawPath: string): string {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const safeParts = normalized
    .split('/')
    .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..');
  if (safeParts.length === 0) {
    throw new Error('Invalid empty ZIP entry path.');
  }
  return safeParts.join('/');
}

/**
 * Builds a genuine PKZIP-compatible archive (DEFLATE method 8 or STORE method 0) readable natively by
 * Windows Explorer ("Extract All..."), macOS Archive Utility, 7-Zip, and unzip.
 */
export function buildZipArchive(entries: ZipInputEntry[]): Buffer {
  // Deduplicate normalized paths case-insensitively (last entry wins) so Windows/macOS/Android
  // extractors never fail or prompt on duplicate paths.
  const dedupedByLowerPath = new Map<string, { cleanPath: string; entry: ZipInputEntry }>();
  for (const entry of entries) {
    const cleanPath = sanitizeZipEntryPath(entry.path);
    dedupedByLowerPath.set(cleanPath.toLowerCase(), { cleanPath, entry });
  }
  const uniqueEntries = Array.from(dedupedByLowerPath.values());
  if (uniqueEntries.length > 0xffff) {
    throw new Error(`ZIP entry count (${uniqueEntries.length}) exceeds ZIP32 limit (65535).`);
  }

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  // Fixed deterministic DOS timestamp (2026-12-04 12:00:00)
  const dosTime = (12 << 11) | (0 << 5) | 0;
  const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 4;

  for (const { cleanPath, entry } of uniqueEntries) {
    const nameBytes = Buffer.from(cleanPath, 'utf8');
    const rawBytes =
      typeof entry.content === 'string'
        ? Buffer.from(entry.content, 'utf8')
        : Buffer.from(entry.content);

    const crc = computeCrc32(rawBytes);
    const useDeflate = entry.compress !== false;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? zlib.deflateRawSync(rawBytes, { level: 6 }) : rawBytes;

    if (offset + 30 + nameBytes.length + payload.length >= 0xffffffff) {
      throw new Error('ZIP archive exceeds 4 GiB ZIP32 offset limit.');
    }

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHeader.writeUInt16LE(20, 4); // Version needed to extract (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8); // Compression method: 8 (DEFLATE) or 0 (STORE)
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(rawBytes.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localHeader.writeUInt16LE(0, 28); // Extra field length

    localParts.push(localHeader, nameBytes, payload);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central directory signature
    centralHeader.writeUInt16LE(20, 4); // Version made by
    centralHeader.writeUInt16LE(20, 6); // Version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 filename flag
    centralHeader.writeUInt16LE(method, 10); // Compression method: 8 (DEFLATE) or 0 (STORE)
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(rawBytes.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt16LE(0, 30); // Extra length
    centralHeader.writeUInt16LE(0, 32); // Comment length
    centralHeader.writeUInt16LE(0, 34); // Disk start
    centralHeader.writeUInt16LE(0, 36); // Internal attributes
    centralHeader.writeUInt32LE(0, 38); // External attributes
    centralHeader.writeUInt32LE(offset, 42); // Relative offset of local header

    centralParts.push(centralHeader, nameBytes);
    offset += localHeader.length + nameBytes.length + payload.length;
  }

  const centralDirectory = Buffer.concat(centralParts);

  // End of Central Directory Record (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // EOCD signature
  eocd.writeUInt16LE(0, 4); // Disk number
  eocd.writeUInt16LE(0, 6); // Disk with CD
  eocd.writeUInt16LE(uniqueEntries.length, 8); // Entries on this disk
  eocd.writeUInt16LE(uniqueEntries.length, 10); // Total entries
  eocd.writeUInt32LE(centralDirectory.length, 12); // Size of CD
  eocd.writeUInt32LE(offset, 16); // Offset of CD
  eocd.writeUInt16LE(0, 20); // Comment length

  return Buffer.concat([...localParts, centralDirectory, eocd]);
}

export {
  PLATYPI_LAUNCHER_CS,
  PLATYPI_LINUX_DESKTOP,
  SETUP_PLATYPI_BAT,
  START_PLATYPI_LINUX_SH,
  START_PLATYPI_MACOS_COMMAND,
  toWindowsCrlf,
  USB_QUICKSTART_TXT,
  VENTOY_JSON_TEMPLATE,
  WINDOWS_USB_LAUNCHER_BAT,
} from './portableLauncherTemplates.ts';
export { buildPlatyPiIcoBytes } from './icoBuilder.ts';

