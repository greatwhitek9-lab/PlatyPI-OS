/**
 * PlatyPi OS — Desktop Boot Splash, Passphrase Lock & Persistent Memory Engine
 *
 * Pure TypeScript, works identically in:
 *  - Chromium / Android WebView / Pi 5 Wayland Kiosk (HTTPS and plain HTTP LAN/Hotspot)
 *  - Node.js OS image builders & release tests
 *
 * Never stores plaintext passphrases; uses PBKDF2-HMAC-SHA256 (100,000 iterations,
 * 16-byte random salt) via Web Crypto when available and an RFC 2898 pure-TS
 * SHA-256 + HMAC-SHA256 fallback on non-secure HTTP origins (e.g. http://10.42.0.1:3000).
 */

export type BootSplashTheme = 'cyber-rain' | 'holo-bill' | 'arcade-grid';
export type AutoLockMinutes = 0 | 5 | 15 | 30;

export interface DesktopSecurityConfig {
  bootSplashEnabled: boolean;
  bootSplashDurationMs: number;
  bootSplashTheme: BootSplashTheme;
  passwordProtectEnabled: boolean;
  passwordHashHex: string | null;
  passwordSaltHex: string | null;
  passwordIterations: number;
  passwordHint: string;
  autoLockMinutes: AutoLockMinutes;
  persistentMemoryEnabled: boolean;
}

export interface OsImageBootConfigPayload {
  schema: 'platypi.desktop-boot.v1';
  bootSplashEnabled: boolean;
  bootSplashDurationMs: number;
  bootSplashTheme: BootSplashTheme;
  passwordProtectEnabled: boolean;
  passwordHashHex: string | null;
  passwordSaltHex: string | null;
  passwordIterations: number;
  passwordHint: string;
  autoLockMinutes: AutoLockMinutes;
  persistentMemoryEnabled: boolean;
  generatedAtIso: string;
}

export const PLATYPI_DESKTOP_SECURITY_STORAGE_KEY = 'platypi_desktop_security_v1';
export const PBKDF2_ITERATIONS = 100_000;
export const MIN_PASSPHRASE_LENGTH = 6;
export const MAX_PASSPHRASE_LENGTH = 128;

export const WORKSPACE_PERSISTENT_MEMORY_KEYS: readonly string[] = [
  'platypi_portable_state_v3',
  'platypi_cyber_bond_v1',
  'platypi_monthly_ctf_v1',
  'platypi_gotchi_squad_v1',
  'platypi_appearance_v1',
  'platypi_cyberpunk_theme_v1',
  'platypi_permissions_policy_v1',
  'platypi_safe_mode_v1',
  'platypi_continuous_wifi_v1',
  'platypi_evidence_workspace_v1',
];

export const DEFAULT_DESKTOP_SECURITY_CONFIG: DesktopSecurityConfig = {
  bootSplashEnabled: true,
  bootSplashDurationMs: 2800,
  bootSplashTheme: 'cyber-rain',
  passwordProtectEnabled: false,
  passwordHashHex: null,
  passwordSaltHex: null,
  passwordIterations: PBKDF2_ITERATIONS,
  passwordHint: '',
  autoLockMinutes: 15,
  persistentMemoryEnabled: true,
};

let ephemeralMemoryModeOverride: boolean | null = null;

export function setEphemeralMemorySessionOverride(persistent: boolean | null): void {
  ephemeralMemoryModeOverride = persistent;
}

export function isPersistentMemoryActive(config?: Pick<DesktopSecurityConfig, 'persistentMemoryEnabled'>): boolean {
  if (ephemeralMemoryModeOverride !== null) {
    return ephemeralMemoryModeOverride;
  }
  return config ? Boolean(config.persistentMemoryEnabled) : true;
}

function isValidHex(raw: unknown, expectedLength: number): raw is string {
  return (
    typeof raw === 'string' &&
    raw.length === expectedLength &&
    /^[0-9a-f]+$/i.test(raw)
  );
}

function clampDurationMs(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_DESKTOP_SECURITY_CONFIG.bootSplashDurationMs;
  return Math.max(1200, Math.min(8000, Math.round(n)));
}

function normalizeTheme(raw: unknown): BootSplashTheme {
  if (raw === 'cyber-rain' || raw === 'holo-bill' || raw === 'arcade-grid') {
    return raw;
  }
  return 'cyber-rain';
}

function normalizeAutoLockMinutes(raw: unknown): AutoLockMinutes {
  const n = Number(raw);
  if (n === 0 || n === 5 || n === 15 || n === 30) return n;
  return 15;
}

function sanitizeHint(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\r\n\t\0<>]/g, ' ')
    .trim()
    .slice(0, 64);
}

export function normalizeDesktopSecurityConfig(
  raw?: Partial<DesktopSecurityConfig> | null
): DesktopSecurityConfig {
  const src = raw ?? {};
  const hasValidHash = isValidHex(src.passwordHashHex, 64);
  const hasValidSalt = isValidHex(src.passwordSaltHex, 32);
  const passwordProtectEnabled = Boolean(src.passwordProtectEnabled && hasValidHash && hasValidSalt);
  const rawIterations = Number(src.passwordIterations);
  const passwordIterations =
    Number.isFinite(rawIterations) && rawIterations >= PBKDF2_ITERATIONS
      ? Math.min(500_000, Math.round(rawIterations))
      : PBKDF2_ITERATIONS;

  return {
    bootSplashEnabled:
      typeof src.bootSplashEnabled === 'boolean'
        ? src.bootSplashEnabled
        : DEFAULT_DESKTOP_SECURITY_CONFIG.bootSplashEnabled,
    bootSplashDurationMs: clampDurationMs(src.bootSplashDurationMs),
    bootSplashTheme: normalizeTheme(src.bootSplashTheme),
    passwordProtectEnabled,
    passwordHashHex: passwordProtectEnabled && hasValidHash ? src.passwordHashHex!.toLowerCase() : null,
    passwordSaltHex: passwordProtectEnabled && hasValidSalt ? src.passwordSaltHex!.toLowerCase() : null,
    passwordIterations,
    passwordHint: sanitizeHint(src.passwordHint),
    autoLockMinutes: normalizeAutoLockMinutes(src.autoLockMinutes),
    persistentMemoryEnabled:
      typeof src.persistentMemoryEnabled === 'boolean'
        ? src.persistentMemoryEnabled
        : DEFAULT_DESKTOP_SECURITY_CONFIG.persistentMemoryEnabled,
  };
}

export function loadDesktopSecurityConfig(): DesktopSecurityConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_DESKTOP_SECURITY_CONFIG };
    }
    const raw = window.localStorage.getItem(PLATYPI_DESKTOP_SECURITY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DESKTOP_SECURITY_CONFIG };
    return normalizeDesktopSecurityConfig(JSON.parse(raw) as Partial<DesktopSecurityConfig>);
  } catch {
    return { ...DEFAULT_DESKTOP_SECURITY_CONFIG };
  }
}

export function saveDesktopSecurityConfig(
  raw: Partial<DesktopSecurityConfig> | DesktopSecurityConfig
): DesktopSecurityConfig {
  const normalized = normalizeDesktopSecurityConfig(raw);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        PLATYPI_DESKTOP_SECURITY_STORAGE_KEY,
        JSON.stringify(normalized)
      );
    }
  } catch {
    // Ignore storage quota errors
  }
  return normalized;
}

export function clearPersistentWorkspaceMemory(storage?: Pick<Storage, 'removeItem'>): number {
  let target: Pick<Storage, 'removeItem'> | null = storage ?? null;
  if (!target) {
    try {
      target =
        typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
    } catch {
      target = null;
    }
  }
  if (!target) return 0;
  let cleared = 0;
  for (const key of WORKSPACE_PERSISTENT_MEMORY_KEYS) {
    try {
      target.removeItem(key);
      cleared += 1;
    } catch {
      // ignore per-key removal failure
    }
  }
  return cleared;
}

export function validateNewPassphrase(passphrase: string): { valid: boolean; error?: string } {
  if (typeof passphrase !== 'string' || passphrase.trim().length === 0) {
    return { valid: false, error: 'Enter a desktop passphrase.' };
  }
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
    return {
      valid: false,
      error: `Passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters long.`,
    };
  }
  if (passphrase.length > MAX_PASSPHRASE_LENGTH) {
    return {
      valid: false,
      error: `Passphrase cannot exceed ${MAX_PASSPHRASE_LENGTH} characters.`,
    };
  }
  return { valid: true };
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(Math.floor(hex.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16) & 0xff;
  }
  return out;
}

function generateRandomSaltBytes(length = 16): Uint8Array {
  const buf = new Uint8Array(length);
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(buf);
    return buf;
  }
  for (let i = 0; i < length; i += 1) {
    buf[i] = Math.floor(Math.random() * 256);
  }
  return buf;
}

// ============================================================================
// Pure-TS RFC 6234 SHA-256 + RFC 2104 HMAC-SHA256 + RFC 2898 PBKDF2-SHA256
// Used cleanly when window.crypto.subtle is unavailable (plain HTTP on Pi 5 AP/LAN)
// ============================================================================
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256Bytes(msg: Uint8Array): Uint8Array {
  const l = msg.length;
  const bitLenHi = Math.floor((l * 8) / 0x100000000);
  const bitLenLo = (l * 8) >>> 0;
  const paddedLen = Math.ceil((l + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(msg, 0);
  padded[l] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, bitLenHi, false);
  view.setUint32(paddedLen - 4, bitLenLo, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

function hmacSha256Bytes(key: Uint8Array, data: Uint8Array): Uint8Array {
  const blockSize = 64;
  const k = key.length > blockSize ? sha256Bytes(key) : key;
  const inner = new Uint8Array(blockSize + data.length);
  const outer = new Uint8Array(blockSize + 32);
  for (let i = 0; i < blockSize; i += 1) {
    const kb = i < k.length ? k[i] : 0;
    inner[i] = kb ^ 0x36;
    outer[i] = kb ^ 0x5c;
  }
  inner.set(data, blockSize);
  const innerHash = sha256Bytes(inner);
  outer.set(innerHash, blockSize);
  return sha256Bytes(outer);
}

function pbkdf2Sha256Fallback(
  passwordBytes: Uint8Array,
  saltBytes: Uint8Array,
  iterations: number
): Uint8Array {
  const saltBlock = new Uint8Array(saltBytes.length + 4);
  saltBlock.set(saltBytes, 0);
  saltBlock[saltBytes.length] = 0;
  saltBlock[saltBytes.length + 1] = 0;
  saltBlock[saltBytes.length + 2] = 0;
  saltBlock[saltBytes.length + 3] = 1;

  let u = hmacSha256Bytes(passwordBytes, saltBlock);
  const t = new Uint8Array(u);
  for (let i = 1; i < iterations; i += 1) {
    u = hmacSha256Bytes(passwordBytes, u);
    for (let j = 0; j < 32; j += 1) {
      t[j] ^= u[j];
    }
  }
  return t;
}

async function derivePbkdf2Hex(
  passphrase: string,
  saltBytes: Uint8Array,
  iterations: number
): Promise<string> {
  const passwordBytes = new TextEncoder().encode(passphrase);
  const subtle =
    typeof globalThis !== 'undefined' ? globalThis.crypto?.subtle : undefined;

  if (subtle && typeof subtle.importKey === 'function' && typeof subtle.deriveBits === 'function') {
    try {
      const keyMaterial = await subtle.importKey(
        'raw',
        passwordBytes,
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
      );
      const saltCopy = new Uint8Array(saltBytes.length);
      saltCopy.set(saltBytes);
      const derivedBits = await subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: saltCopy.buffer,
          iterations,
          hash: 'SHA-256',
        },
        keyMaterial,
        256
      );
      return bytesToHex(new Uint8Array(derivedBits));
    } catch {
      // Fall through cleanly to pure-TS PBKDF2-SHA256 implementation
    }
  }

  return bytesToHex(pbkdf2Sha256Fallback(passwordBytes, saltBytes, iterations));
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashDesktopPassphrase(
  passphrase: string,
  saltHexOverride?: string
): Promise<{ hashHex: string; saltHex: string; iterations: number }> {
  const saltBytes =
    saltHexOverride && isValidHex(saltHexOverride, 32)
      ? hexToBytes(saltHexOverride)
      : generateRandomSaltBytes(16);
  const saltHex = bytesToHex(saltBytes);
  const hashHex = await derivePbkdf2Hex(passphrase, saltBytes, PBKDF2_ITERATIONS);
  return { hashHex, saltHex, iterations: PBKDF2_ITERATIONS };
}

export async function verifyDesktopPassphrase(
  candidate: string,
  config: Pick<
    DesktopSecurityConfig,
    'passwordProtectEnabled' | 'passwordHashHex' | 'passwordSaltHex' | 'passwordIterations'
  >
): Promise<boolean> {
  if (
    !config.passwordProtectEnabled ||
    !isValidHex(config.passwordHashHex, 64) ||
    !isValidHex(config.passwordSaltHex, 32)
  ) {
    return false;
  }
  if (typeof candidate !== 'string' || candidate.length === 0) {
    return false;
  }
  const iterations = Math.max(PBKDF2_ITERATIONS, config.passwordIterations || PBKDF2_ITERATIONS);
  const derivedHex = await derivePbkdf2Hex(
    candidate,
    hexToBytes(config.passwordSaltHex),
    iterations
  );
  return constantTimeEqualHex(derivedHex, config.passwordHashHex.toLowerCase());
}

export function buildOsDesktopBootConfigPayload(
  rawCfg?: Partial<DesktopSecurityConfig> | null
): OsImageBootConfigPayload {
  const cfg = normalizeDesktopSecurityConfig(rawCfg);
  return {
    schema: 'platypi.desktop-boot.v1',
    bootSplashEnabled: cfg.bootSplashEnabled,
    bootSplashDurationMs: cfg.bootSplashDurationMs,
    bootSplashTheme: cfg.bootSplashTheme,
    passwordProtectEnabled: cfg.passwordProtectEnabled,
    passwordHashHex: cfg.passwordHashHex,
    passwordSaltHex: cfg.passwordSaltHex,
    passwordIterations: cfg.passwordIterations,
    passwordHint: cfg.passwordHint,
    autoLockMinutes: cfg.autoLockMinutes,
    persistentMemoryEnabled: cfg.persistentMemoryEnabled,
    generatedAtIso: new Date().toISOString(),
  };
}

export const PLATYPI_ENCRYPTED_SNAPSHOT_SCHEMA = 'platypi.encrypted-snapshot.v1' as const;

export interface EncryptedWorkspaceSnapshotEnvelope {
  schema: typeof PLATYPI_ENCRYPTED_SNAPSHOT_SCHEMA;
  cipher: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  saltHex: string;
  ivHex: string;
  ciphertextBase64: string;
  createdAtIso: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveAesGcmSnapshotKey(
  passphrase: string,
  saltBytes: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const subtle = typeof globalThis !== 'undefined' ? globalThis.crypto?.subtle : undefined;
  if (!subtle) {
    throw new Error(
      'AES-GCM encryption requires a secure browser context (HTTPS or localhost) or Node.js.'
    );
  }
  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  const saltCopy = new Uint8Array(saltBytes.length);
  saltCopy.set(saltBytes);
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltCopy.buffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptWorkspaceSnapshot(
  plaintextJson: string,
  passphrase: string
): Promise<EncryptedWorkspaceSnapshotEnvelope> {
  const check = validateNewPassphrase(passphrase);
  if (!check.valid) {
    throw new Error(check.error || 'Enter a valid snapshot passphrase.');
  }
  const subtle = typeof globalThis !== 'undefined' ? globalThis.crypto?.subtle : undefined;
  if (!subtle) {
    throw new Error(
      'AES-GCM encryption requires HTTPS, localhost, or a compatible desktop runtime.'
    );
  }
  const saltBytes = generateRandomSaltBytes(16);
  const ivBytes = generateRandomSaltBytes(12);
  const key = await deriveAesGcmSnapshotKey(passphrase, saltBytes, PBKDF2_ITERATIONS);
  const ivCopy = new Uint8Array(ivBytes.length);
  ivCopy.set(ivBytes);
  const encoded = new TextEncoder().encode(plaintextJson);
  const ciphertext = await subtle.encrypt(
    { name: 'AES-GCM', iv: ivCopy.buffer },
    key,
    encoded
  );

  return {
    schema: PLATYPI_ENCRYPTED_SNAPSHOT_SCHEMA,
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    saltHex: bytesToHex(saltBytes),
    ivHex: bytesToHex(ivBytes),
    ciphertextBase64: bytesToBase64(new Uint8Array(ciphertext)),
    createdAtIso: new Date().toISOString(),
  };
}

export async function decryptWorkspaceSnapshot(
  rawEnvelopeJson: string,
  passphrase: string
): Promise<{ ok: true; plaintextJson: string; createdAtIso: string } | { ok: false; error: string }> {
  if (typeof passphrase !== 'string' || passphrase.length === 0) {
    return { ok: false, error: 'Enter the passphrase used to encrypt this snapshot.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawEnvelopeJson);
  } catch {
    return { ok: false, error: 'Snapshot file is not valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Snapshot envelope is malformed.' };
  }
  const env = parsed as Partial<EncryptedWorkspaceSnapshotEnvelope>;
  if (
    env.schema !== PLATYPI_ENCRYPTED_SNAPSHOT_SCHEMA ||
    env.cipher !== 'AES-256-GCM' ||
    env.kdf !== 'PBKDF2-SHA256' ||
    !isValidHex(env.saltHex, 32) ||
    !isValidHex(env.ivHex, 24) ||
    typeof env.ciphertextBase64 !== 'string' ||
    env.ciphertextBase64.length < 24 ||
    typeof env.iterations !== 'number' ||
    !Number.isFinite(env.iterations) ||
    env.iterations < PBKDF2_ITERATIONS ||
    env.iterations > 500_000
  ) {
    return { ok: false, error: 'File is not a valid PlatyPi encrypted snapshot envelope.' };
  }

  const subtle = typeof globalThis !== 'undefined' ? globalThis.crypto?.subtle : undefined;
  if (!subtle) {
    return {
      ok: false,
      error: 'Decrypting snapshots requires HTTPS, localhost, or a compatible desktop runtime.',
    };
  }

  try {
    const saltBytes = hexToBytes(env.saltHex);
    const ivBytes = hexToBytes(env.ivHex);
    const cipherBytes = base64ToBytes(env.ciphertextBase64);
    const key = await deriveAesGcmSnapshotKey(passphrase, saltBytes, Math.round(env.iterations));
    const ivCopy = new Uint8Array(ivBytes.length);
    ivCopy.set(ivBytes);
    const cipherCopy = new Uint8Array(cipherBytes.length);
    cipherCopy.set(cipherBytes);
    const decrypted = await subtle.decrypt(
      { name: 'AES-GCM', iv: ivCopy.buffer },
      key,
      cipherCopy.buffer
    );
    const plaintextJson = new TextDecoder().decode(new Uint8Array(decrypted));
    return {
      ok: true,
      plaintextJson,
      createdAtIso: typeof env.createdAtIso === 'string' ? env.createdAtIso : '',
    };
  } catch {
    return {
      ok: false,
      error: 'Could not decrypt snapshot. Verify the passphrase and ensure the file is intact.',
    };
  }
}

