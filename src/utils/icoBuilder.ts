/**
 * Loads the multi-resolution Windows .ICO (16x16, 32x32, 48x48 32-bit BGRA DIB + 256x256 PNG)
 * generated from the PlatyPi Firmware Crest (`public/platypi.ico`), with a deterministic
 * 32x32 32-bit BGRA DIB fallback if no prebuilt .ico is present on disk or in non-Node runtimes.
 */
function resolveBakedIcoBuffer(): Uint8Array | null {
  if (typeof window !== 'undefined' || typeof process === 'undefined' || !process.versions?.node) {
    return null;
  }
  const getBuiltin = (
    process as unknown as { getBuiltinModule?: (id: string) => unknown }
  ).getBuiltinModule;
  if (typeof getBuiltin !== 'function') {
    return null;
  }
  const fsMod = getBuiltin('fs') as typeof import('node:fs') | undefined;
  const pathMod = getBuiltin('path') as typeof import('node:path') | undefined;
  if (!fsMod || !pathMod) {
    return null;
  }

  const baseDir = process.cwd();
  const candidates = [
    pathMod.resolve(baseDir, 'public/platypi.ico'),
    pathMod.resolve(baseDir, 'dist/platypi.ico'),
    pathMod.resolve(baseDir, 'platypi.ico'),
  ];
  for (const candidate of candidates) {
    try {
      if (fsMod.existsSync(candidate)) {
        const data = fsMod.readFileSync(candidate);
        if (data.length >= 22 && data.readUInt16LE(0) === 0 && data.readUInt16LE(2) === 1) {
          return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        }
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

export function buildPlatyPiIcoBytes(): Uint8Array {
  const baked = resolveBakedIcoBuffer();
  if (baked) {
    return baked;
  }
  const width = 32;
  const height = 32;
  const xorSize = width * height * 4; // 32-bit BGRA
  const andRowBytes = Math.ceil(width / 32) * 4; // 4 bytes per row (32-bit aligned)
  const andSize = andRowBytes * height;
  const dibHeaderSize = 40;
  const imageSize = dibHeaderSize + xorSize + andSize;

  const iconDirSize = 6;
  const iconDirEntrySize = 16;
  const totalSize = iconDirSize + iconDirEntrySize + imageSize;

  const buf = new Uint8Array(totalSize);
  const view = new DataView(buf.buffer);

  // ICONDIR (6 bytes)
  view.setUint16(0, 0, true); // Reserved
  view.setUint16(2, 1, true); // Type = 1 (ICO)
  view.setUint16(4, 1, true); // Count = 1 image

  // ICONDIRENTRY (16 bytes)
  buf[6] = width; // Width (32)
  buf[7] = height; // Height (32)
  buf[8] = 0; // Color count
  buf[9] = 0; // Reserved
  view.setUint16(10, 1, true); // Color planes
  view.setUint16(12, 32, true); // Bits per pixel
  view.setUint32(14, imageSize, true); // Size of DIB + masks
  view.setUint32(18, iconDirSize + iconDirEntrySize, true); // Offset to DIB

  // BITMAPINFOHEADER (40 bytes)
  const dibOffset = iconDirSize + iconDirEntrySize;
  view.setUint32(dibOffset + 0, dibHeaderSize, true);
  view.setInt32(dibOffset + 4, width, true);
  view.setInt32(dibOffset + 8, height * 2, true); // Height * 2 (XOR + AND)
  view.setUint16(dibOffset + 12, 1, true); // Planes
  view.setUint16(dibOffset + 14, 32, true); // 32 bpp
  view.setUint32(dibOffset + 16, 0, true); // BI_RGB (uncompressed)
  view.setUint32(dibOffset + 20, xorSize + andSize, true); // Image size

  const pixelOffset = dibOffset + dibHeaderSize;

  // Draw crisp 32x32 cyber-badge: dark obsidian rounded tile, burnt-ochre outer ring,
  // electric-teal radar ring & stylized "P" emblem (DIB rows are stored bottom-to-top)
  const setPixel = (x: number, y: number, r: number, g: number, b: number, a: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const rowFromBottom = height - 1 - y;
    const idx = pixelOffset + (rowFromBottom * width + x) * 4;
    buf[idx] = b;
    buf[idx + 1] = g;
    buf[idx + 2] = r;
    buf[idx + 3] = a;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Rounded square mask (radius 6)
      const cx = Math.min(Math.max(x, 6), width - 7);
      const cy = Math.min(Math.max(y, 6), height - 7);
      const cornerDist = Math.hypot(x - cx, y - cy);
      if (cornerDist > 6.3) {
        setPixel(x, y, 0, 0, 0, 0);
        continue;
      }

      // Outer burnt-ochre tactical border (#E65C2E)
      if (cornerDist > 4.4 || x <= 1 || x >= width - 2 || y <= 1 || y >= height - 2) {
        setPixel(x, y, 0xe6, 0x5c, 0x2e, 255);
        continue;
      }

      // Inner dark obsidian field (#0B0F14)
      let r = 0x0b;
      let g = 0x0f;
      let b = 0x14;

      // Electric-teal radar ring (#14B8A6)
      const dCenter = Math.hypot(x - 15.5, y - 15.5);
      if (dCenter >= 9.4 && dCenter <= 11.4) {
        r = 0x14;
        g = 0xb8;
        b = 0xa6;
      }

      // Bright cyan-teal stylized "P" emblem with burnt-ochre radar node
      const inPStem = x >= 11 && x <= 13 && y >= 9 && y <= 22;
      const inPTop = y >= 9 && y <= 11 && x >= 11 && x <= 19;
      const inPMid = y >= 15 && y <= 17 && x >= 11 && x <= 19;
      const inPRight = x >= 18 && x <= 20 && y >= 10 && y <= 16;
      const inOchreDot = Math.hypot(x - 19.5, y - 20.5) <= 2.1;
      if (inPStem || inPTop || inPMid || inPRight) {
        r = 0x5e;
        g = 0xea;
        b = 0xd4;
      } else if (inOchreDot) {
        r = 0xe6;
        g = 0x5c;
        b = 0x2e;
      }

      setPixel(x, y, r, g, b, 255);
    }
  }

  // AND mask remains all 0x00 (alpha channel controls transparency for 32-bit icons)
  return buf;
}
