import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceAirborneTrack,
  classifyAirspaceZone,
  estimateDistanceFromRssi,
  filterRfContacts,
  GLOBAL_AIRCRAFT_TRACKS,
  GLOBAL_ANTENNA_SITES,
  latLonAltToCartesian,
  LOCAL_SKY_CONTACTS_BY_AREA,
  MONITORED_AREAS,
  polarToRadarPosition,
  RF_CONTACTS_BY_AREA,
  sampleGreatCircleArc,
  type LocalSkyContact,
  type RfContact,
} from './radarSkymapLogic';

test('estimateDistanceFromRssi increases monotonically as signal weakens', () => {
  const close = estimateDistanceFromRssi(-42);
  const medium = estimateDistanceFromRssi(-62);
  const far = estimateDistanceFromRssi(-82);
  assert.ok(close < medium, 'stronger RSSI should estimate shorter distance');
  assert.ok(medium < far, 'weaker RSSI should estimate greater distance');
  assert.ok(close >= 1, 'distance stays positive');
});

test('polarToRadarPosition maps cardinal azimuths accurately in 3D space', () => {
  const north = polarToRadarPosition(100, 100, 0, 10, 10);
  const east = polarToRadarPosition(100, 100, 90, 10, 10);
  assert.ok(Math.abs(north.x) < 1e-6);
  assert.ok(Math.abs(north.z + 10) < 1e-6, 'North (0 deg) maps to -Z');
  assert.ok(Math.abs(east.x - 10) < 1e-6, 'East (90 deg) maps to +X');
  assert.ok(Math.abs(east.z) < 1e-6);
  assert.ok(north.y > 0);
});

test('latLonAltToCartesian places North Pole on +Y and matches globe radius', () => {
  const radius = 5.4;
  const northPole = latLonAltToCartesian(90, 0, radius, 0);
  assert.ok(Math.abs(northPole.y - radius) < 1e-5);
  assert.ok(Math.abs(northPole.x) < 1e-5);
  assert.ok(Math.abs(northPole.z) < 1e-5);

  const sydney = latLonAltToCartesian(-33.8688, 151.2093, radius, 0.2);
  const dist = Math.hypot(sydney.x, sydney.y, sydney.z);
  assert.ok(Math.abs(dist - (radius + 0.2)) < 1e-4);
  assert.ok(sydney.y < 0, 'Southern hemisphere latitude should have negative Y');
});

test('sampleGreatCircleArc peaks at midpoint altitude and starts/ends on globe surface', () => {
  const r = 5.4;
  const arc = sampleGreatCircleArc(-33.9461, 151.1772, 1.3644, 103.9915, r, 0.9, 24);
  assert.equal(arc.length, 25);

  const startDist = Math.hypot(arc[0].x, arc[0].y, arc[0].z);
  const mid = arc[12];
  const midDist = Math.hypot(mid.x, mid.y, mid.z);
  const endDist = Math.hypot(arc[24].x, arc[24].y, arc[24].z);

  assert.ok(Math.abs(startDist - (r + 0.06)) < 1e-3);
  assert.ok(Math.abs(endDist - (r + 0.06)) < 1e-3);
  assert.ok(midDist > startDist + 0.8, 'midpoint should lift above cruise arc peak');
});

test('advanceAirborneTrack plots exact received coordinates with zero synthetic orbit drift', () => {
  const receivedHeli: LocalSkyContact = {
    id: 'live-heli-1',
    areaId: 'sydney-harbour',
    kind: 'helicopter',
    callsign: 'POLAIR1',
    model: 'Bell 429',
    protocol: 'ADS-B 1090ES',
    altitudeFt: 1200,
    speedKnots: 110,
    orbitRadiusM: 600,
    orbitAngleDeg: 45,
    angularSpeedDegPerSec: 0,
    headingDeg: 225,
    verticalRateFpm: 0,
    linkBand: '1090 MHz',
    operatorOrSquadron: 'Air Wing',
  };
  const t0 = advanceAirborneTrack(receivedHeli, 0);
  const t5 = advanceAirborneTrack(receivedHeli, 5);
  assert.equal(t0.position.x, t5.position.x, 'no fake circular orbit movement over time');
  assert.equal(t0.position.y, t5.position.y, 'no fake vertical sine bobbing over time');
  assert.equal(t0.position.z, t5.position.z, 'no fake circular orbit movement over time');
  assert.ok(Number.isFinite(t5.headingRad));
  assert.ok(t5.position.y > 3.5, 'helicopters plot above the low-altitude drone band');
});

test('classifyAirspaceZone distinguishes low-altitude drones from rotorcraft corridors', () => {
  const uas = classifyAirspaceZone(220, 280);
  const heli = classifyAirspaceZone(1200, 750);
  assert.match(uas.band, /UAS/i);
  assert.match(heli.band, /Rotorcraft/i);
});

test('filterRfContacts filters received RF contacts cleanly by kind and distance', () => {
  const receivedContacts: RfContact[] = [
    {
      id: 'rx-wifi-1',
      areaId: 'sydney-harbour',
      kind: 'wifi-ap',
      label: 'TestAP-5G',
      identifier: '78:8A:20:01:02:03',
      band: '5 GHz',
      channelOrUuid: 'Ch 36',
      rssiDbm: -52,
      rssiMeasured: true,
      distanceM: 18,
      azimuthDeg: 45,
      elevationM: 2,
      hasRealCoordinates: true,
      securityOrClass: 'WPA3-SAE',
      vendor: 'Ubiquiti',
      encryptionSafe: true,
    },
    {
      id: 'rx-ble-1',
      areaId: 'sydney-harbour',
      kind: 'ble-device',
      label: 'BLE-Sensor',
      identifier: 'AA:BB:CC:DD:EE:FF',
      band: '2.4 GHz BLE',
      channelOrUuid: 'Adv 37',
      rssiDbm: -66,
      rssiMeasured: true,
      distanceM: 42,
      azimuthDeg: 180,
      elevationM: 1,
      hasRealCoordinates: false,
      securityOrClass: 'BLE Peripheral',
      vendor: 'Nordic',
      encryptionSafe: true,
    },
  ];
  const wifiOnly = filterRfContacts(receivedContacts, 'wifi-ap', 150);
  const bleOnly = filterRfContacts(receivedContacts, 'ble-device', 150);
  const nearOnly = filterRfContacts(receivedContacts, 'all', 25);
  assert.equal(wifiOnly.length, 1);
  assert.equal(bleOnly.length, 1);
  assert.equal(nearOnly.length, 1);
  assert.equal(nearOnly[0].id, 'rx-wifi-1');
});

test('zero-simulation guarantee: all static simulated RF, sky, aircraft, and antenna catalogs are empty', () => {
  for (const area of MONITORED_AREAS) {
    assert.equal(RF_CONTACTS_BY_AREA[area.id].length, 0, `no simulated RF contacts for ${area.id}`);
    assert.equal(LOCAL_SKY_CONTACTS_BY_AREA[area.id].length, 0, `no simulated sky contacts for ${area.id}`);
  }
  assert.equal(GLOBAL_AIRCRAFT_TRACKS.length, 0, 'no hardcoded simulated global flights');
  assert.equal(GLOBAL_ANTENNA_SITES.length, 0, 'no hardcoded simulated antenna sites');
});
