import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildT114Uf2Image,
  generatePi5T114BleServiceUnit,
  generatePi5T114FlashCliScript,
  inspectUf2Buffer,
  normalizeT114AdapterState,
  NRF52840_UF2_FAMILY_ID,
  parseInfoUf2Txt,
  T114_APP_FLASH_BASE_ADDR,
  T114_BOOTLOADER_FLASH_ADDR,
  UF2_BLOCK_SIZE,
  UF2_MAGIC_END,
  UF2_MAGIC_START0,
  UF2_MAGIC_START1,
} from './t114Uf2FlasherEngine';

test('buildT114Uf2Image builds spec-compliant nRF52840 UF2 binaries for Platypus, Naughty Platypus, and Bootloader', () => {
  const platypus = buildT114Uf2Image('platypus', {
    channel: 'all',
    phy: '2M',
    rssiFloorDbm: -88,
    enableL76kGps: true,
    enableBluezHciBridge: true,
  });

  assert.equal(platypus.bytes.length % UF2_BLOCK_SIZE, 0);
  assert.ok(platypus.blockCount >= 16);
  assert.equal(platypus.familyIdHex, '0xADA52840');
  assert.equal(platypus.baseAddressHex, '0x00027000');

  // Verify raw binary UF2 magic headers & nRF52840 family ID on block 0
  const v0 = new DataView(platypus.bytes.buffer, 0, UF2_BLOCK_SIZE);
  assert.equal(v0.getUint32(0, true), UF2_MAGIC_START0);
  assert.equal(v0.getUint32(4, true), UF2_MAGIC_START1);
  assert.equal(v0.getUint32(12, true), T114_APP_FLASH_BASE_ADDR);
  assert.equal(v0.getUint32(28, true), NRF52840_UF2_FAMILY_ID);
  assert.equal(v0.getUint32(508, true), UF2_MAGIC_END);

  const inspectedP = inspectUf2Buffer(platypus.bytes);
  assert.equal(inspectedP.valid, true);
  assert.equal(inspectedP.isNrf52840Compatible, true);
  assert.equal(inspectedP.detectedFlavor, 'platypus');
  assert.equal(inspectedP.errors.length, 0);

  const naughty = buildT114Uf2Image('naughty-platypus', {
    channel: 37,
    phy: 'Coded-LR',
    enableNusCompanion: true,
  });
  const inspectedN = inspectUf2Buffer(naughty.bytes);
  assert.equal(inspectedN.valid, true);
  assert.equal(inspectedN.detectedFlavor, 'naughty-platypus');
  assert.equal(inspectedN.familyId, NRF52840_UF2_FAMILY_ID);

  const boot = buildT114Uf2Image('t114-uf2-bootloader');
  const bv = new DataView(boot.bytes.buffer, 0, UF2_BLOCK_SIZE);
  assert.equal(bv.getUint32(12, true), T114_BOOTLOADER_FLASH_ADDR);
  const inspectedB = inspectUf2Buffer(boot.bytes);
  assert.equal(inspectedB.valid, true);
  assert.equal(inspectedB.detectedFlavor, 't114-uf2-bootloader');
});

test('inspectUf2Buffer rejects corrupted files and wrong MCU family IDs (e.g. RP2040)', () => {
  // Non-512-byte garbage
  const badSize = inspectUf2Buffer(new Uint8Array([1, 2, 3, 4, 5]));
  assert.equal(badSize.valid, false);
  assert.ok(badSize.errors.some((e) => e.includes('multiple of 512')));

  // Patch valid T114 UF2 to RP2040 family ID (0xE48BFF56)
  const built = buildT114Uf2Image('platypus');
  const patched = new Uint8Array(built.bytes);
  for (let i = 0; i < built.blockCount; i++) {
    const view = new DataView(patched.buffer, i * UF2_BLOCK_SIZE, UF2_BLOCK_SIZE);
    view.setUint32(28, 0xe48bff56, true);
  }
  const wrongMcu = inspectUf2Buffer(patched);
  assert.equal(wrongMcu.valid, false);
  assert.equal(wrongMcu.isNrf52840Compatible, false);
  assert.ok(wrongMcu.errors.some((e) => e.includes('0xADA52840')));
});

test('parseInfoUf2Txt recognizes Heltec T114 nRF52840 UF2 bootloader drives and rejects unrelated drives', () => {
  const sample = `UF2 Bootloader 0.9.2 lib/nrfx (v2.0.0-1-g9c86137) lib/tinyusb (0.12.0-203-ga4cfd1c69)
Model: Heltec Mesh Node T114 v2
Board-ID: nRF52840-HeltecT114-v2
SoftDevice: S140 version 7.3.0`;

  const parsed = parseInfoUf2Txt(sample);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.isCompatibleNrf52840, true);
  assert.match(parsed.model, /Heltec Mesh Node T114/);
  assert.match(parsed.softDevice, /S140/);

  const unrelated = parseInfoUf2Txt('hello world');
  assert.equal(unrelated.valid, false);
  assert.equal(unrelated.isCompatibleNrf52840, false);
});

test('external BLE adapter normalization, systemd unit, and Pi 5 CLI generator sanitize inputs safely', () => {
  const normalized = normalizeT114AdapterState({
    bound: true,
    activeFlavor: 'naughty-platypus',
    transport: 'bluez-hci1',
    devicePath: '/dev/platypi-t114; rm -rf /',
    hciIndex: 99,
  });
  assert.equal(normalized.devicePath, '/dev/platypi-t114');
  assert.equal(normalized.hciIndex, 1);
  assert.equal(normalized.activeFlavor, 'naughty-platypus');

  const unit = generatePi5T114BleServiceUnit(normalized);
  assert.match(unit, /btattach -B \/dev\/platypi-t114 -S 115200 -P h4/);
  assert.match(unit, /PLATYPI_T114_FLAVOR=naughty-platypus/);

  const cli = generatePi5T114FlashCliScript();
  assert.match(cli, /INFO_UF2\.TXT/);
  assert.match(cli, /platypus\|naughty-platypus\|t114-uf2-bootloader/);
  assert.match(cli, /bind-hci1/);
});
