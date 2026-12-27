/**
 * Pure TypeScript ISO/IEC 18004 QR Code matrix & SVG generator (Versions 2–6, Byte mode).
 * Zero external dependencies — works seamlessly offline inside PlatyPi.apk and server/browser UIs.
 */

export interface QrSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecCodewordsPerBlock: number;
  blocks: number;
  ecLevelBits: number; // L=1, M=0
  alignments: number[];
}

// Capacity & RS block specs for Versions 2–6 (ECC Level M=0 and fallback L=1)
const QR_SPECS: QrSpec[] = [
  { version: 2, size: 25, dataCodewords: 28, ecCodewordsPerBlock: 16, blocks: 1, ecLevelBits: 0, alignments: [6, 18] },
  { version: 3, size: 29, dataCodewords: 44, ecCodewordsPerBlock: 26, blocks: 1, ecLevelBits: 0, alignments: [6, 22] },
  { version: 4, size: 33, dataCodewords: 64, ecCodewordsPerBlock: 18, blocks: 2, ecLevelBits: 0, alignments: [6, 26] },
  { version: 5, size: 37, dataCodewords: 86, ecCodewordsPerBlock: 24, blocks: 2, ecLevelBits: 0, alignments: [6, 30] },
  { version: 6, size: 41, dataCodewords: 108, ecCodewordsPerBlock: 16, blocks: 4, ecLevelBits: 0, alignments: [6, 34] },
  { version: 6, size: 41, dataCodewords: 136, ecCodewordsPerBlock: 18, blocks: 2, ecLevelBits: 1, alignments: [6, 34] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data, 0);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

function chooseSpec(byteLen: number): QrSpec {
  for (const spec of QR_SPECS) {
    // 4 bits mode + 8 bits len + 8*byteLen + 4 bits terminator -> fits in dataCodewords - 2 bytes
    if (byteLen + 2 <= spec.dataCodewords) {
      return spec;
    }
  }
  throw new Error(`QR payload too long (${byteLen} bytes; max 134 bytes supported).`);
}

function buildDataCodewords(bytes: Uint8Array, spec: QrSpec): Uint8Array {
  const bits: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };
  // Byte mode indicator (0100) + 8-bit character count (for versions 1-9)
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8);
  }
  const maxBits = spec.dataCodewords * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const out = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < bits.length / 8; i++) {
    let b = 0;
    for (let k = 0; k < 8; k++) {
      b = (b << 1) | bits[i * 8 + k];
    }
    out[i] = b;
  }
  let padToggle = 0;
  for (let i = bits.length / 8; i < spec.dataCodewords; i++) {
    out[i] = padToggle === 0 ? 0xec : 0x11;
    padToggle ^= 1;
  }
  return out;
}

function interleaveBlocks(data: Uint8Array, spec: QrSpec): Uint8Array {
  const blockSize = Math.floor(spec.dataCodewords / spec.blocks);
  const remainder = spec.dataCodewords % spec.blocks;
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let b = 0; b < spec.blocks; b++) {
    const len = blockSize + (b >= spec.blocks - remainder ? 1 : 0);
    const slice = data.subarray(offset, offset + len);
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEc(slice, spec.ecCodewordsPerBlock));
    offset += len;
  }

  const totalBytes = spec.dataCodewords + spec.blocks * spec.ecCodewordsPerBlock;
  const out = new Uint8Array(totalBytes);
  let idx = 0;
  const maxDataLen = blockSize + (remainder > 0 ? 1 : 0);
  for (let i = 0; i < maxDataLen; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      if (i < dataBlocks[b].length) out[idx++] = dataBlocks[b][i];
    }
  }
  for (let i = 0; i < spec.ecCodewordsPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      out[idx++] = ecBlocks[b][i];
    }
  }
  return out;
}

function computeFormatBits(ecLevelBits: number, maskId: number): number {
  const data = (ecLevelBits << 3) | maskId;
  let rem = data << 10;
  const gen = 0x537;
  for (let bit = 14; bit >= 10; bit--) {
    if ((rem >>> bit) & 1) {
      rem ^= gen << (bit - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function maskCondition(maskId: number, r: number, c: number): boolean {
  switch (maskId) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    default:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
  }
}

function evaluatePenalty(modules: boolean[][], size: number): number {
  let penalty = 0;
  for (let r = 0; r < size; r++) {
    let run = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === modules[r][c - 1]) {
        run++;
        if (run === 5) penalty += 3;
        else if (run > 5) penalty += 1;
      } else {
        run = 1;
      }
    }
  }
  for (let c = 0; c < size; c++) {
    let run = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === modules[r - 1][c]) {
        run++;
        if (run === 5) penalty += 3;
        else if (run > 5) penalty += 1;
      } else {
        run = 1;
      }
    }
  }
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }
  return penalty;
}

export interface QrMatrixResult {
  version: number;
  size: number;
  modules: boolean[][];
}

export function generateQrMatrix(text: string): QrMatrixResult {
  const bytes = new TextEncoder().encode(text);
  const spec = chooseSpec(bytes.length);
  const data = buildDataCodewords(bytes, spec);
  const codewords = interleaveBlocks(data, spec);
  const size = spec.size;

  const isFunc: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const baseModules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    isFunc[r][c] = true;
    baseModules[r][c] = dark;
  };

  // Finder patterns + 1-cell white separators
  const placeFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        const inSquare = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        setFunc(r, c, inSquare && (inOuter || inInner));
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Alignment patterns (5x5)
  for (const ar of spec.alignments) {
    for (const ac of spec.alignments) {
      if (isFunc[ar]?.[ac]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setFunc(ar + dr, ac + dc, dark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Reserve format info cells & dark module
  setFunc(size - 8, 8, true);
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      isFunc[8][i] = true;
      isFunc[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    isFunc[8][size - 1 - i] = true;
  }
  for (let i = 0; i < 7; i++) {
    isFunc[size - 1 - i][8] = true;
  }

  // Place interleaved codewords into unmasked zig-zag stream
  let bitIdx = 0;
  const totalDataBits = codewords.length * 8;
  let up = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const r = up ? size - 1 - vert : vert;
      for (let k = 0; k < 2; k++) {
        const c = right - k;
        if (!isFunc[r][c]) {
          let dark = false;
          if (bitIdx < totalDataBits) {
            dark = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          baseModules[r][c] = dark;
        }
      }
    }
    up = !up;
  }

  // Try masks 0..3 and pick lowest penalty
  let bestModules = baseModules;
  let bestPenalty = Infinity;
  for (let maskId = 0; maskId < 4; maskId++) {
    const candidate = baseModules.map((row, r) =>
      row.map((dark, c) => (isFunc[r][c] ? dark : dark !== maskCondition(maskId, r, c)))
    );
    const fmt = computeFormatBits(spec.ecLevelBits, maskId);
    for (let i = 0; i <= 5; i++) {
      const bit = ((fmt >>> i) & 1) === 1;
      candidate[8][i] = bit;
      candidate[size - 1 - i][8] = bit;
    }
    candidate[8][7] = ((fmt >>> 6) & 1) === 1;
    candidate[size - 7][8] = ((fmt >>> 6) & 1) === 1;
    candidate[8][8] = ((fmt >>> 7) & 1) === 1;
    candidate[8][size - 8] = ((fmt >>> 7) & 1) === 1;
    candidate[7][8] = ((fmt >>> 8) & 1) === 1;
    candidate[8][size - 7] = ((fmt >>> 8) & 1) === 1;
    for (let i = 9; i < 15; i++) {
      const bit = ((fmt >>> i) & 1) === 1;
      candidate[14 - i][8] = bit;
      candidate[8][size - 15 + i] = bit;
    }
    candidate[size - 8][8] = true;

    const p = evaluatePenalty(candidate, size);
    if (p < bestPenalty) {
      bestPenalty = p;
      bestModules = candidate;
    }
  }

  return {
    version: spec.version,
    size,
    modules: bestModules,
  };
}

export function renderQrSvg(text: string, quietZone = 4): string {
  const { size, modules } = generateQrMatrix(text);
  const full = size + quietZone * 2;
  const rects: string[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) {
        rects.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges"><rect width="${full}" height="${full}" fill="#ffffff"/><path d="${rects.join('')}" fill="#0B0F14"/></svg>`;
}
