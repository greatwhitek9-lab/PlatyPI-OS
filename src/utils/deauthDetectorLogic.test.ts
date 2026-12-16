import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeauthIncidentCaptureRecord,
  createInitialDeauthState,
  generateSimulatedMgmtBatch,
  ingestSimulatedFrameBatch,
  injectManualDeauthBurst,
  updateDeauthThreshold,
} from './deauthDetectorLogic';

test('createInitialDeauthState starts with zero counts and clear assessment', () => {
  const state = createInitialDeauthState(4, 10);
  assert.equal(state.totalMgmtFrames, 0);
  assert.equal(state.deauthCount, 0);
  assert.equal(state.disassocCount, 0);
  assert.equal(state.assessment.level, 'clear');
  assert.equal(state.assessment.activeWarning, false);
  assert.equal(state.assessment.ratePerSec, 0);
});

test('baseline profile increments benign management frames without triggering interference warning', () => {
  let state = createInitialDeauthState(4, 10);
  const startMs = 1_700_000_000_000;

  for (let tick = 0; tick < 8; tick += 1) {
    const nowMs = startMs + tick * 1000;
    const batch = generateSimulatedMgmtBatch('baseline', tick, nowMs, state.nextSeq);
    state = ingestSimulatedFrameBatch(state, batch, nowMs);
  }

  assert.ok(state.totalMgmtFrames >= 32, 'should inspect multiple baseline management frames');
  assert.ok(state.benignMgmtCount >= 30, 'should count beacons and probe requests');
  assert.equal(state.assessment.level, 'clear');
  assert.equal(state.assessment.activeWarning, false);
});

test('flood profile trips critical interference warning and separates broadcast vs targeted counts', () => {
  let state = createInitialDeauthState(4, 10);
  const startMs = 1_700_000_000_000;

  for (let tick = 0; tick < 3; tick += 1) {
    const nowMs = startMs + tick * 1000;
    const batch = generateSimulatedMgmtBatch('flood', tick, nowMs, state.nextSeq);
    state = ingestSimulatedFrameBatch(state, batch, nowMs);
  }

  assert.ok(state.deauthCount >= 24, 'should record substantial 0x0C deauth frames');
  assert.ok(state.disassocCount >= 3, 'should record 0x0A disassoc frames');
  assert.ok(state.broadcastDeauthCount > 0, 'should count broadcast FF:FF:FF:FF:FF:FF frames');
  assert.ok(state.targetedDeauthCount > 0, 'should count targeted client frames');
  assert.equal(state.assessment.level, 'critical');
  assert.equal(state.assessment.activeWarning, true);
  assert.equal(state.assessment.affectedChannel, 6);
  assert.ok(state.assessment.affectedBssid !== null);
  assert.ok(state.peakDeauthPerSec >= 10);
});

test('injectManualDeauthBurst immediately triggers warning and sliding window decays back to clear', () => {
  const initial = createInitialDeauthState(4, 10);
  const t0 = 1_700_000_100_000;

  const afterBurst = injectManualDeauthBurst(initial, t0, {
    count: 12,
    channel: 149,
    targetMode: 'client',
  });

  assert.equal(afterBurst.totalMgmtFrames, 12);
  assert.equal(afterBurst.deauthCount + afterBurst.disassocCount, 12);
  assert.equal(afterBurst.targetedDeauthCount, 12);
  assert.equal(afterBurst.broadcastDeauthCount, 0);
  assert.equal(afterBurst.assessment.activeWarning, true);
  assert.equal(afterBurst.assessment.affectedChannel, 149);
  assert.ok(afterBurst.assessment.ratePerSec >= 12);

  // Advance past the 10-second sliding window with only an empty/quiet tick
  const tAfterWindow = t0 + 12_000;
  const decayed = ingestSimulatedFrameBatch(afterBurst, [], tAfterWindow);
  assert.equal(decayed.assessment.windowDeauthCount, 0);
  assert.equal(decayed.assessment.ratePerSec, 0);
  assert.equal(decayed.assessment.level, 'clear');
  assert.equal(decayed.assessment.activeWarning, false);
});

test('updateDeauthThreshold recalculates warning state dynamically', () => {
  const initial = createInitialDeauthState(15, 10);
  const t0 = 1_700_000_200_000;
  const burst = injectManualDeauthBurst(initial, t0, { count: 8 });

  // 8/s is below threshold 15/s
  assert.equal(burst.assessment.activeWarning, false);

  // Lower threshold to 4/s -> should activate warning immediately
  const lowered = updateDeauthThreshold(burst, 4, t0);
  assert.equal(lowered.assessment.activeWarning, true);
  assert.equal(lowered.assessment.level, 'elevated');
});

test('buildDeauthIncidentCaptureRecord formats a Wireshark-ready simulated snapshot', () => {
  const t0 = 1_700_000_300_000;
  const burst = injectManualDeauthBurst(createInitialDeauthState(4, 10), t0, { count: 10 });
  const record = buildDeauthIncidentCaptureRecord(burst, new Date(t0));

  assert.equal(record.protocol, 'Wi-Fi');
  assert.equal(record.wiresharkFilter, 'wlan.fc.type_subtype == 0x0c || wlan.fc.type_subtype == 0x0a');
  assert.ok(record.summary.includes('[Simulated]'));
  assert.ok(record.framePreview.includes('[SIM]'));
  assert.ok(record.folder.includes('deauth'));
});
