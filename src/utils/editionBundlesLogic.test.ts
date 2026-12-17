import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEditionManifestJson,
  buildEditionPullAiBat,
  buildEditionPullAiSh,
  buildEditionStartHereText,
  getEditionSpec,
  normalizePlatyPiEditionId,
  PLATYPI_EDITION_ORDER,
  PLATYPI_EDITIONS,
  recommendEditionForCapacityGb,
  shouldIncludeMasterEntryInEdition,
} from './editionBundlesLogic';

test('defines all 3 ordered folder editions (PlatyPi Lite, PlatyPi OS, PlatyPi Beast) with distinct tiers and OS boot support', () => {
  assert.deepEqual([...PLATYPI_EDITION_ORDER], ['lite', 'os', 'beast']);

  const lite = getEditionSpec('lite');
  const os = getEditionSpec('os');
  const beast = getEditionSpec('beast');

  assert.equal(lite.folderName, 'PlatyPi-Lite');
  assert.equal(os.folderName, 'PlatyPi-OS');
  assert.equal(beast.folderName, 'PlatyPi-Beast');

  assert.equal(lite.aiPackId, 'edge-4b');
  assert.equal(os.aiPackId, 'hybrid-14b');
  assert.equal(beast.aiPackId, 'hybrid-27b');

  // Lite boots on Android, macOS, Windows, Kali, and Parrot from a USB stick
  for (const targetOs of ['Android', 'macOS', 'Windows', 'Kali', 'Parrot OS']) {
    assert.ok(lite.bootOsList.includes(targetOs), `Lite must support ${targetOs}`);
    assert.ok(os.bootOsList.includes(targetOs), `OS must support ${targetOs}`);
    assert.ok(beast.bootOsList.includes(targetOs), `Beast must support ${targetOs}`);
  }
  assert.ok(os.bootOsList.includes('Pi OS'));
  assert.ok(beast.bootOsList.includes('Pi OS'));
  assert.ok(beast.aiSizeGb > os.aiSizeGb && os.aiSizeGb > lite.aiSizeGb);
});

test('normalizePlatyPiEditionId strictly allowlists valid edition names and rejects unsafe input', () => {
  assert.equal(normalizePlatyPiEditionId('lite'), 'lite');
  assert.equal(normalizePlatyPiEditionId('PlatyPi-Lite'), 'lite');
  assert.equal(normalizePlatyPiEditionId('PlatyPi OS'), 'os');
  assert.equal(normalizePlatyPiEditionId('PLATYPI_BEAST'), 'beast');
  assert.equal(normalizePlatyPiEditionId('../etc/passwd'), null);
  assert.equal(normalizePlatyPiEditionId('pro-ultra'), null);
  assert.equal(normalizePlatyPiEditionId(null), null);
});

test('recommendEditionForCapacityGb picks Lite for 16 GB, OS for 32 GB, and Beast for 64+ GB drives', () => {
  assert.equal(recommendEditionForCapacityGb(16), 'lite');
  assert.equal(recommendEditionForCapacityGb(32), 'os');
  assert.equal(recommendEditionForCapacityGb(64), 'beast');
  assert.equal(recommendEditionForCapacityGb(128), 'beast');
});

test('shouldIncludeMasterEntryInEdition trims heavy files for Lite, keeps Pi & drivers for OS, and keeps everything for Beast', () => {
  // Core boot files present across all 3 editions
  for (const coreFile of [
    'PlatyPi.exe',
    'PlatyPi-macOS.command',
    'PlatyPi-Kali.run',
    'PlatyPi-Parrot.run',
    'PlatyPi-Termux.sh',
    'PlatyPi.apk',
    'Launch-PlatyPi.sh',
    'Launch-PlatyPi.bat',
    'platypi_system/portable-server.mjs',
    'platypi_system/USB-QUICKSTART.txt',
    'SHA256SUMS.txt',
  ]) {
    assert.equal(shouldIncludeMasterEntryInEdition(coreFile, 'lite'), true, `Lite includes ${coreFile}`);
    assert.equal(shouldIncludeMasterEntryInEdition(coreFile, 'os'), true, `OS includes ${coreFile}`);
    assert.equal(shouldIncludeMasterEntryInEdition(coreFile, 'beast'), true, `Beast includes ${coreFile}`);
  }

  // Lite skips Pi SD kit, PiOS.run, Wireshark drivers, 3D raw image archive, and Android Gradle source kit
  assert.equal(shouldIncludeMasterEntryInEdition('PlatyPi-PiOS.run', 'lite'), false);
  assert.equal(shouldIncludeMasterEntryInEdition('downloads/PlatyPi-Pi4-Pi5-SD-Kit.zip', 'lite'), false);
  assert.equal(shouldIncludeMasterEntryInEdition('downloads/PlatyPi-Android-APK-Kit.zip', 'lite'), false);
  assert.equal(shouldIncludeMasterEntryInEdition('wireshark/install_wireshark_npcap_win.bat', 'lite'), false);

  // PlatyPi OS includes Pi SD kit & Wireshark scripts, skips Android Gradle source kit
  assert.equal(shouldIncludeMasterEntryInEdition('PlatyPi-PiOS.run', 'os'), true);
  assert.equal(shouldIncludeMasterEntryInEdition('downloads/PlatyPi-Pi4-Pi5-SD-Kit.zip', 'os'), true);
  assert.equal(shouldIncludeMasterEntryInEdition('wireshark/install_wireshark_npcap_win.bat', 'os'), true);
  assert.equal(shouldIncludeMasterEntryInEdition('downloads/PlatyPi-Android-APK-Kit.zip', 'os'), false);

  // PlatyPi Beast includes every single file for 100% offline disk execution
  assert.equal(shouldIncludeMasterEntryInEdition('downloads/PlatyPi-Android-APK-Kit.zip', 'beast'), true);
  assert.equal(shouldIncludeMasterEntryInEdition('downloads/PlatyPi-Pi4-Pi5-SD-Kit.zip', 'beast'), true);
  assert.equal(shouldIncludeMasterEntryInEdition('images/gotchi-3d/platygotchi.png', 'beast'), true);
});

test('edition starter docs, AI pull scripts, and manifest JSON match each edition tier', () => {
  for (const id of PLATYPI_EDITION_ORDER) {
    const spec = PLATYPI_EDITIONS[id];
    const startHere = buildEditionStartHereText(id, '1.1.0');
    assert.ok(startHere.includes(spec.folderName));
    assert.ok(startHere.includes('PlatyPi.apk'));
    assert.ok(startHere.includes('PlatyPi.exe'));

    const bat = buildEditionPullAiBat(id);
    assert.ok(bat.includes('\r\n'));
    const sh = buildEditionPullAiSh(id);
    assert.ok(sh.startsWith('#!/usr/bin/env bash'));
    assert.ok(sh.includes(spec.aiPackId));

    const manifest = JSON.parse(buildEditionManifestJson(id, '1.1.0', 29952229, '2026-12-13T00:00:00Z'));
    assert.equal(manifest.editionId, id);
    assert.equal(manifest.folderName, spec.folderName);
    assert.equal(manifest.aiPackId, spec.aiPackId);
  }
});
