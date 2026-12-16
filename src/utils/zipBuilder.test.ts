import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {
  buildPlatyPiIcoBytes,
  buildZipArchive,
  computeCrc32,
  PLATYPI_LAUNCHER_CS,
  PLATYPI_LINUX_DESKTOP,
  sanitizeZipEntryPath,
  SETUP_PLATYPI_BAT,
  START_PLATYPI_LINUX_SH,
  START_PLATYPI_MACOS_COMMAND,
  toWindowsCrlf,
  VENTOY_JSON_TEMPLATE,
} from './zipBuilder';

test('START_PLATYPI_LINUX_SH & START_PLATYPI_MACOS_COMMAND use Unix LF endings and valid Ventoy JSON', () => {
  assert.ok(START_PLATYPI_LINUX_SH.startsWith('#!/usr/bin/env bash\n'));
  assert.equal(/\r\n/.test(START_PLATYPI_LINUX_SH), false);
  assert.ok(START_PLATYPI_LINUX_SH.includes('/etc/os-release'));
  assert.ok(START_PLATYPI_LINUX_SH.includes('portable-server.mjs'));
  assert.ok(PLATYPI_LINUX_DESKTOP.includes('[Desktop Entry]'));

  assert.ok(START_PLATYPI_MACOS_COMMAND.startsWith('#!/usr/bin/env bash\n'));
  assert.equal(/\r\n/.test(START_PLATYPI_MACOS_COMMAND), false);
  assert.ok(START_PLATYPI_MACOS_COMMAND.includes('darwin'));

  const parsedVentoy = JSON.parse(VENTOY_JSON_TEMPLATE);
  assert.ok(Array.isArray(parsedVentoy.control));
  assert.ok(Array.isArray(parsedVentoy.persistence));
});

test('computeCrc32 matches standard IEEE 802.3 test vector "123456789"', () => {
  const crc = computeCrc32(Buffer.from('123456789', 'utf8'));
  assert.equal(crc, 0xcbf43926);
});

test('sanitizeZipEntryPath strips path traversal and leading slashes', () => {
  assert.equal(sanitizeZipEntryPath('/../../PlatyPi\\src\\App.tsx'), 'PlatyPi/src/App.tsx');
  assert.throws(() => sanitizeZipEntryPath('/../..'));
});

test('toWindowsCrlf normalizes LF and mixed endings to Windows CRLF for 1-SETUP-PLATYPI.bat and PlatyPiLauncher.cs', () => {
  const crlf = toWindowsCrlf(SETUP_PLATYPI_BAT);
  assert.ok(crlf.startsWith('@echo off\r\n'));
  assert.equal(/(?<!\r)\n/.test(crlf), false);
  assert.ok(crlf.includes('platypi_system'));
  assert.ok(crlf.includes('%SYS_DIR%\\PlatyPiLauncher.cs'));
  assert.ok(crlf.includes('/target:winexe'));
  assert.ok(crlf.includes('PlatyPi.exe'));

  assert.ok(PLATYPI_LAUNCHER_CS.includes('NotifyIcon'));
  assert.ok(PLATYPI_LAUNCHER_CS.includes('/api/health'));
  assert.ok(PLATYPI_LAUNCHER_CS.includes('portable-server.mjs'));
});

test('buildZipArchive emits valid PKZIP headers and round-trips DEFLATE content', () => {
  const crlfBat = toWindowsCrlf(SETUP_PLATYPI_BAT);
  const ico = buildPlatyPiIcoBytes();
  const archive = buildZipArchive([
    { path: '1-SETUP-PLATYPI.bat', content: crlfBat },
    { path: 'platypi_system/platypi.ico', content: ico },
  ]);

  // Verify local file header signature PK\x03\x04
  assert.equal(archive.readUInt32LE(0), 0x04034b50);

  // Verify EOCD signature PK\x05\x06 at the end (last 22 bytes)
  const eocdOffset = archive.length - 22;
  assert.equal(archive.readUInt32LE(eocdOffset), 0x06054b50);
  assert.equal(archive.readUInt16LE(eocdOffset + 10), 2);

  // Decompress first entry and confirm exact text match
  const compSize = archive.readUInt32LE(18);
  const nameLen = archive.readUInt16LE(26);
  const dataStart = 30 + nameLen;
  const inflated = zlib.inflateRawSync(archive.subarray(dataStart, dataStart + compSize));
  assert.equal(inflated.toString('utf8'), crlfBat);
});

test('buildZipArchive supports STORE (method 0) when compress is false and round-trips exact bytes', () => {
  const rawPayload = Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5, 6, 7, 8]);
  const archive = buildZipArchive([
    { path: 'downloads/sample.bin', content: rawPayload, compress: false },
  ]);

  assert.equal(archive.readUInt32LE(0), 0x04034b50);
  assert.equal(archive.readUInt16LE(8), 0); // Method 0 = STORE
  const compSize = archive.readUInt32LE(18);
  const uncompSize = archive.readUInt32LE(22);
  assert.equal(compSize, rawPayload.length);
  assert.equal(uncompSize, rawPayload.length);
  const nameLen = archive.readUInt16LE(26);
  const storedSlice = archive.subarray(30 + nameLen, 30 + nameLen + compSize);
  assert.deepEqual(storedSlice, rawPayload);
});

test('buildZipArchive deduplicates normalized paths case-insensitively keeping the latest entry', () => {
  const archive = buildZipArchive([
    { path: 'PlatyPi/README.txt', content: 'old-version' },
    { path: '/platypi/readme.txt', content: 'new-version' },
    { path: 'platypi\\other.txt', content: 'second-file' },
  ]);

  const eocdOffset = archive.length - 22;
  assert.equal(archive.readUInt32LE(eocdOffset), 0x06054b50);
  // 2 unique case-insensitive entries, not 3
  assert.equal(archive.readUInt16LE(eocdOffset + 10), 2);

  const compSize = archive.readUInt32LE(18);
  const nameLen = archive.readUInt16LE(26);
  const dataStart = 30 + nameLen;
  const inflated = zlib.inflateRawSync(archive.subarray(dataStart, dataStart + compSize));
  assert.equal(inflated.toString('utf8'), 'new-version');
});

