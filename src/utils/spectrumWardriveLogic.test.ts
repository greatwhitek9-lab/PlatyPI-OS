import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWardriftPayload,
  buildWigleCsv,
  computePeakHold,
  createMobileWardriveSighting,
  dedupeWardriveEntries,
  escapeSafeCsvField,
  generateSimulatedDriveWaypoint,
  generateSpectrumFrame,
  haversineDistanceKm,
  inspectSpectrumBin,
  SPECTRUM_BANDS,
} from './spectrumWardriveLogic';
import { MONITORED_AREAS } from './radarSkymapLogic';

test('generateSpectrumFrame produces bounded dBm bins across all 6 wireless bands', () => {
  assert.equal(SPECTRUM_BANDS.length, 6);
  for (const band of SPECTRUM_BANDS) {
    const frame = generateSpectrumFrame(band, 1.5, 128);
    assert.equal(frame.length, 128);
    assert.ok(frame.every((v) => v >= -118 && v <= -22));
    const peak = Math.max(...frame);
    assert.ok(peak > band.noiseFloorDbm + 10, `${band.id} should show clear signal peaks above noise floor`);
  }
});

test('computePeakHold keeps maximum per bin and inspectSpectrumBin reports accurate frequency', () => {
  const band = SPECTRUM_BANDS.find((b) => b.id === 'subghz-ism')!;
  const f1 = generateSpectrumFrame(band, 0.5, 100);
  const f2 = generateSpectrumFrame(band, 2.5, 100);
  const hold = computePeakHold(f2, f1);
  assert.equal(hold.length, 100);
  for (let i = 0; i < 100; i++) {
    assert.ok(hold[i] >= f1[i] && hold[i] >= f2[i]);
  }
  const info = inspectSpectrumBin(band, 20, f2, hold);
  assert.ok(info.freqMhz >= band.startMhz && info.freqMhz <= band.endMhz);
  assert.ok(info.snrDb >= 0);
});

test('haversineDistanceKm computes realistic Sydney-to-Melbourne distance', () => {
  const dist = haversineDistanceKm(-33.8688, 151.2093, -37.8136, 144.9631);
  assert.ok(dist > 700 && dist < 740, `Expected ~714 km, got ${dist}`);
});

test('escapeSafeCsvField prevents CSV formula injection and quotes commas', () => {
  assert.equal(escapeSafeCsvField('=CMD()'), "'=CMD()");
  assert.equal(escapeSafeCsvField('Hello, World'), '"Hello, World"');
});

test('buildWigleCsv and buildWardriftPayload emit valid WiGLE v1.4 and Wardrift structures', () => {
  const area = MONITORED_AREAS[0];
  const wp = generateSimulatedDriveWaypoint(area, 2);
  const e1 = createMobileWardriveSighting(area.id, 2, wp.lat, wp.lon, area.elevationM);
  const e2 = createMobileWardriveSighting(area.id, 3, wp.lat, wp.lon, area.elevationM);

  const csv = buildWigleCsv([e1, e2], 'Alfa AWUS036ACM');
  const lines = csv.split('\n');
  assert.ok(lines[0].startsWith('WigleWifi-1.4,'));
  assert.equal(
    lines[1],
    'MAC,SSID,AuthMode,FirstSeen,Channel,RSSI,CurrentLatitude,CurrentLongitude,AltitudeMeters,AccuracyMeters,Type'
  );
  assert.equal(lines.length, 4);
  assert.ok(lines[2].endsWith(',WIFI'));
  assert.ok(lines[3].endsWith(',BLE'));

  const wardriftJson = JSON.parse(
    buildWardriftPayload({
      entries: [e1, e2],
      areaName: area.name,
      adapterName: 'Alfa AWUS036ACM',
      distanceKm: 1.45,
    })
  );
  assert.equal(wardriftJson.schema, 'wardrift.passive.v1');
  assert.equal(wardriftJson.summary.wifiAccessPoints, 1);
  assert.equal(wardriftJson.summary.bleDevices, 1);
});

test('dedupeWardriveEntries merges repeated MAC sightings and keeps strongest RSSI', () => {
  const first = createMobileWardriveSighting('sydney-harbour', 2, -33.86, 151.2, 19);
  first.rssiDbm = -72;
  const second = { ...first, rssiDbm: -54, lat: -33.861 };
  const merged = dedupeWardriveEntries([first], second);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].rssiDbm, -54);
  assert.equal(merged[0].sightings, 2);
});
