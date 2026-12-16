import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrackFromWhereTheIss,
  buildTracksFromLocalGnss,
  classifySatelliteMission,
  computeObserverLookAngles,
  geodeticToEcefKm,
  interpretSatellitePass,
  propagateCelesTrakGpRecord,
} from './satelliteTrackerEngine.ts';

test('propagateCelesTrakGpRecord resolves ISS position, velocity, and observer angles', () => {
  const issGp = {
    OBJECT_NAME: 'ISS (ZARYA)',
    NORAD_CAT_ID: 25544,
    EPOCH: '2026-01-01T00:00:00.000000',
    MEAN_MOTION: 15.495,
    ECCENTRICITY: 0.00045,
    INCLINATION: 51.6416,
    RA_OF_ASC_NODE: 120.5,
    ARG_OF_PERICENTER: 45.2,
    MEAN_ANOMALY: 110.0,
  };
  const nowMs = Date.parse('2026-01-01T00:12:00.000Z');
  const track = propagateCelesTrakGpRecord(issGp, -33.8688, 151.2093, nowMs, 'stations');
  assert.ok(track);
  assert.equal(track.noradId, 25544);
  assert.equal(track.category, 'Station');
  assert.ok(track.altitudeKm > 380 && track.altitudeKm < 460);
  assert.ok(track.speedKms > 7.3 && track.speedKms < 7.9);
  assert.ok(track.azimuthDeg >= 0 && track.azimuthDeg < 360);
  assert.ok(track.elevationDeg >= -90 && track.elevationDeg <= 90);
  assert.ok(track.slantRangeKm >= track.altitudeKm);
  assert.match(track.downlinkLabel, /145\.80 MHz/);
});

test('computeObserverLookAngles yields near-90 deg elevation when satellite is directly overhead', () => {
  const obsLat = 37.7749;
  const obsLon = -122.4194;
  const overheadEcef = geodeticToEcefKm(obsLat, obsLon, 550);
  const look = computeObserverLookAngles(obsLat, obsLon, overheadEcef);
  assert.ok(look.elevationDeg >= 88.5);
  assert.ok(look.slantRangeKm >= 545 && look.slantRangeKm <= 555);
});

test('classifySatelliteMission identifies GNSS, Weather APT, and Satcom missions', () => {
  const gps = classifySatelliteMission('GPS BIIR-2 (PRN 13)');
  assert.equal(gps.category, 'GNSS');
  assert.equal(gps.nominalFreqMhz, 1575.42);

  const noaa = classifySatelliteMission('NOAA 19');
  assert.equal(noaa.category, 'Weather');
  assert.equal(noaa.nominalFreqMhz, 137.62);

  const pass = interpretSatellitePass(52, 420, 'Station');
  assert.equal(pass.visibility, 'overhead-high-gain');
});

test('buildTrackFromWhereTheIss and buildTracksFromLocalGnss normalize live feeds cleanly', () => {
  const issTrack = buildTrackFromWhereTheIss(
    {
      id: 25544,
      name: 'iss',
      latitude: 20.5,
      longitude: -80.2,
      altitude: 418,
      velocity: 27580,
    },
    20.5,
    -80.2
  );
  assert.ok(issTrack);
  assert.ok(issTrack.elevationDeg >= 85);

  const gnss = buildTracksFromLocalGnss(
    [{ prn: 14, constellation: 'GPS', elevationDeg: 64, azimuthDeg: 215, snrDb: 41, usedInFix: true }],
    -33.8688,
    151.2093
  );
  assert.equal(gnss.length, 1);
  assert.equal(gnss[0].visibility, 'overhead-high-gain');
  assert.equal(gnss[0].snrDb, 41);
  assert.match(gnss[0].interpretation, /Used in active GNSS fix/);
});
