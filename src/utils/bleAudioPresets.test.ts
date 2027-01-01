/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIO_EQ_PRESETS,
  BLE_GATT_PRESETS,
  DEFAULT_KOALA_AUDIO_PREFS,
  getAudioEqPreset,
  getBleGattPreset,
  normalizeKoalaAudioPrefs,
} from './bleAudioPresets.ts';

test('audio and BLE preset catalogs are complete with valid bounds', () => {
  assert.ok(AUDIO_EQ_PRESETS.length >= 5);
  assert.ok(BLE_GATT_PRESETS.length >= 5);

  for (const p of AUDIO_EQ_PRESETS) {
    assert.ok(p.gainPercent >= 0 && p.gainPercent <= 100);
    assert.ok(p.bassDb >= -12 && p.bassDb <= 12);
    assert.ok(p.midDb >= -12 && p.midDb <= 12);
    assert.ok(p.trebleDb >= -12 && p.trebleDb <= 12);
    assert.ok(p.pan >= -1 && p.pan <= 1);
  }

  for (const b of BLE_GATT_PRESETS) {
    assert.ok(b.optionalServices.length >= 2);
  }
});

test('normalizeKoalaAudioPrefs clamps extreme values and falls back cleanly', () => {
  assert.deepEqual(normalizeKoalaAudioPrefs(null), DEFAULT_KOALA_AUDIO_PREFS);

  const clamped = normalizeKoalaAudioPrefs({
    presetId: 'car-stereo',
    gainPercent: 999,
    bassDb: 40,
    midDb: -99,
    trebleDb: 2.34,
    pan: -5,
    loopAudio: 1,
    blePresetId: 'unknown-id',
  });
  assert.equal(clamped.presetId, 'car-stereo');
  assert.equal(clamped.gainPercent, 100);
  assert.equal(clamped.bassDb, 12);
  assert.equal(clamped.midDb, -12);
  assert.equal(clamped.trebleDb, 2.5);
  assert.equal(clamped.pan, -1);
  assert.equal(clamped.loopAudio, true);
  assert.equal(clamped.blePresetId, 'common');
});

test('lookup helpers fall back to default presets when ID is unknown', () => {
  assert.equal(getAudioEqPreset('nope').id, 'flat');
  assert.equal(getBleGattPreset('nope').id, 'common');
});
