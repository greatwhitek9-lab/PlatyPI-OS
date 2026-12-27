import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import {
  buildOsDesktopBootConfigPayload,
  clearPersistentWorkspaceMemory,
  constantTimeEqualHex,
  decryptWorkspaceSnapshot,
  DEFAULT_DESKTOP_SECURITY_CONFIG,
  encryptWorkspaceSnapshot,
  hashDesktopPassphrase,
  normalizeDesktopSecurityConfig,
  PLATYPI_ENCRYPTED_SNAPSHOT_SCHEMA,
  validateNewPassphrase,
  verifyDesktopPassphrase,
  WORKSPACE_PERSISTENT_MEMORY_KEYS,
} from './desktopBootSecurity.ts';
import {
  generateLinuxDesktopBootSetupSh,
  generateOsDesktopBootJson,
  generatePlymouthThemeManifest,
  generatePlymouthThemeScript,
  PLATYPI_PLYMOUTH_THEME_NAME,
} from './osBootSplashAssets.ts';
import { buildPi5DirectFlashImageSync } from './pi5DirectImageBuilder.ts';
import { PI5_PRESETS } from './pi5ImageBuilderLogic.ts';
import { buildLinuxUsbKitZipSync } from './linuxUsbImageBuilder.ts';
import { DEFAULT_LINUX_USB_CONFIG } from './linuxUsbImageLogic.ts';
import { buildWindowsUsbKitZipSync } from './windowsUsbImageBuilder.ts';
import { DEFAULT_WINDOWS_USB_CONFIG } from './windowsUsbImageLogic.ts';

test('validateNewPassphrase enforces min/max bounds and rejects blank inputs', () => {
  assert.equal(validateNewPassphrase('').valid, false);
  assert.equal(validateNewPassphrase('     ').valid, false);
  assert.equal(validateNewPassphrase('abc12').valid, false);
  assert.equal(validateNewPassphrase('a'.repeat(129)).valid, false);
  assert.equal(validateNewPassphrase('platypi-99').valid, true);
});

test('PBKDF2 passphrase hashing verifies correct passphrase and rejects mismatches', async () => {
  const { hashHex, saltHex, iterations } = await hashDesktopPassphrase('cyber-platypus-2026');
  assert.equal(hashHex.length, 64);
  assert.equal(saltHex.length, 32);
  assert.equal(iterations, 100_000);

  const cfg = normalizeDesktopSecurityConfig({
    ...DEFAULT_DESKTOP_SECURITY_CONFIG,
    passwordProtectEnabled: true,
    passwordHashHex: hashHex,
    passwordSaltHex: saltHex,
    passwordIterations: iterations,
    passwordHint: 'Outback crest <ignore>',
  });

  assert.equal(cfg.passwordProtectEnabled, true);
  assert.equal(cfg.passwordHint, 'Outback crest  ignore');
  assert.equal(await verifyDesktopPassphrase('cyber-platypus-2026', cfg), true);
  assert.equal(await verifyDesktopPassphrase('wrong-passphrase', cfg), false);
  assert.equal(await verifyDesktopPassphrase('', cfg), false);
  assert.equal(constantTimeEqualHex(hashHex, hashHex), true);
  assert.equal(constantTimeEqualHex(hashHex, `${hashHex.slice(0, 62)}00`), false);
});

test('malformed hash or salt disables passwordProtectEnabled safely during normalization', () => {
  const normalized = normalizeDesktopSecurityConfig({
    passwordProtectEnabled: true,
    passwordHashHex: 'not-valid-hex',
    passwordSaltHex: '1234',
    bootSplashDurationMs: 99999,
  });
  assert.equal(normalized.passwordProtectEnabled, false);
  assert.equal(normalized.passwordHashHex, null);
  assert.equal(normalized.passwordSaltHex, null);
  assert.equal(normalized.bootSplashDurationMs, 8000);
});

test('clearPersistentWorkspaceMemory removes all workspace storage keys', () => {
  const removed: string[] = [];
  const count = clearPersistentWorkspaceMemory({
    removeItem: (k: string) => {
      removed.push(k);
    },
  });
  assert.equal(count, WORKSPACE_PERSISTENT_MEMORY_KEYS.length);
  for (const key of WORKSPACE_PERSISTENT_MEMORY_KEYS) {
    assert.ok(removed.includes(key));
  }
});

test('Plymouth & OS desktop boot JSON generators produce valid PlatyPi assets', () => {
  const manifest = generatePlymouthThemeManifest();
  assert.match(manifest, /\[Plymouth Theme\]/);
  assert.ok(manifest.includes(PLATYPI_PLYMOUTH_THEME_NAME));

  const script = generatePlymouthThemeScript({ bootSplashTheme: 'holo-bill' });
  assert.match(script, /gotchi-bootsplash\.png/);
  assert.match(script, /PLATYPI OS 1\.1/);

  const json = generateOsDesktopBootJson({
    bootSplashEnabled: true,
    persistentMemoryEnabled: false,
  });
  const parsed = JSON.parse(json) as ReturnType<typeof buildOsDesktopBootConfigPayload>;
  assert.equal(parsed.schema, 'platypi.desktop-boot.v1');
  assert.equal(parsed.persistentMemoryEnabled, false);

  const setupSh = generateLinuxDesktopBootSetupSh({
    bootSplashEnabled: true,
    passwordProtectEnabled: false,
    persistentMemoryEnabled: true,
  });
  assert.match(setupSh, /plymouth-set-default-theme "platypi-gotchi"/);
});

test('Pi 5 direct image, Linux USB kit, and Windows USB kit embed Gotchi bootsplash assets cleanly', async () => {
  const rootDir = path.resolve('.');
  const { hashHex, saltHex, iterations } = await hashDesktopPassphrase('platypi-os-lock');
  const bootConfig = {
    bootSplashEnabled: true,
    bootSplashTheme: 'cyber-rain' as const,
    passwordProtectEnabled: true,
    passwordHashHex: hashHex,
    passwordSaltHex: saltHex,
    passwordIterations: iterations,
    persistentMemoryEnabled: false,
  };

  const pi5Img = buildPi5DirectFlashImageSync({
    config: PI5_PRESETS['pi5-field'].defaultConfig,
    versionName: '1.1.0-test',
    rootDir,
    bootConfig,
  });
  assert.ok(pi5Img.freeClusters > 0, `Expected free FAT32 clusters > 0, got ${pi5Img.freeClusters}`);
  assert.ok(pi5Img.filesWritten > 15);

  const linuxKit = buildLinuxUsbKitZipSync({
    config: DEFAULT_LINUX_USB_CONFIG,
    versionName: '1.1.0-test',
    rootDir,
    bootConfig,
  });
  const linuxZipStr = linuxKit.zipBuffer.toString('latin1');
  assert.ok(linuxZipStr.includes('platypi_os/desktop-boot.json'));
  assert.ok(linuxZipStr.includes('platypi_os/platypi-gotchi.plymouth'));
  assert.ok(linuxZipStr.includes('platypi_os/gotchi-bootsplash.jpg'));

  const windowsKit = buildWindowsUsbKitZipSync({
    config: DEFAULT_WINDOWS_USB_CONFIG,
    versionName: '1.1.0-test',
    rootDir,
    bootConfig,
  });
  const winZipStr = windowsKit.zipBuffer.toString('latin1');
  assert.ok(winZipStr.includes('platypi_os/desktop-boot.json'));
  assert.ok(winZipStr.includes('platypi_win/desktop-boot.json'));
  assert.ok(winZipStr.includes('platypi_os/gotchi-bootsplash.jpg'));
});

test('AES-GCM-256 encrypted workspace snapshots round-trip and reject wrong passphrases or tampering', async () => {
  const samplePayload = JSON.stringify({
    companion: 'platygotchi',
    xp: 420,
    notes: 'Offline-first local snapshot test',
  });

  const envelope = await encryptWorkspaceSnapshot(samplePayload, 'vault-pass-2026!');
  assert.equal(envelope.schema, PLATYPI_ENCRYPTED_SNAPSHOT_SCHEMA);
  assert.equal(envelope.cipher, 'AES-256-GCM');
  assert.equal(envelope.saltHex.length, 32);
  assert.equal(envelope.ivHex.length, 24);
  assert.equal(envelope.ciphertextBase64.includes('platygotchi'), false);

  const okRes = await decryptWorkspaceSnapshot(JSON.stringify(envelope), 'vault-pass-2026!');
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.plaintextJson, samplePayload);
  }

  const wrongPass = await decryptWorkspaceSnapshot(JSON.stringify(envelope), 'wrong-pass-2026!');
  assert.equal(wrongPass.ok, false);

  const tampered = {
    ...envelope,
    ciphertextBase64: `${envelope.ciphertextBase64.slice(0, -4)}AAAA`,
  };
  const tamperedRes = await decryptWorkspaceSnapshot(JSON.stringify(tampered), 'vault-pass-2026!');
  assert.equal(tamperedRes.ok, false);

  const badEnvelope = await decryptWorkspaceSnapshot('{"hello":"world"}', 'vault-pass-2026!');
  assert.equal(badEnvelope.ok, false);

  const badJson = await decryptWorkspaceSnapshot('not-json', 'vault-pass-2026!');
  assert.equal(badJson.ok, false);
});

