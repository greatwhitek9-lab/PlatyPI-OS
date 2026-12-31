import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyRealSignalDevice,
  parseNetshWlanNetworks,
  parseNmcliWifiList,
  parseAdsbAircraftList,
  parseOpenSkyStates,
  parseRtlPowerCsv,
  liveDetectionToRfContact,
  liveAircraftToLocalSkyContact,
  liveAircraftToGlobalTrack,
} from './liveSignalEngine.ts';

test('classifyRealSignalDevice accurately classifies drones, Flock ALPR cameras, body-cams, and APs', () => {
  const drone = classifyRealSignalDevice({
    transport: 'BLE',
    nameOrSsid: 'RID-1581F5B2',
    mac: '60:60:1F:11:22:33',
    serviceUuid: '0xFFFA',
  });
  assert.equal(drone.category, 'drone');
  assert.match(drone.matchedSignature ?? '', /0xFFFA/);

  const flock = classifyRealSignalDevice({
    transport: 'BLE',
    nameOrSsid: 'FS Ext Battery',
    mac: '58:96:1D:AA:BB:CC',
  });
  assert.equal(flock.category, 'flock-camera');

  const bodyCam = classifyRealSignalDevice({
    transport: 'WIFI',
    nameOrSsid: 'AXON-AB4-9912',
    mac: '00:25:DF:44:55:66',
  });
  assert.equal(bodyCam.category, 'body-cam');

  const regularAp = classifyRealSignalDevice({
    transport: 'WIFI',
    nameOrSsid: 'HomeFiber5G',
    mac: '78:8A:20:01:02:03',
  });
  assert.equal(regularAp.category, 'wifi-ap');
  assert.equal(regularAp.vendorHint, 'Ubiquiti Networks');
});

test('parseNetshWlanNetworks parses real Windows netsh wlan BSSID output', () => {
  const sampleNetsh = `
Interface name : Wi-Fi
There are 2 networks currently visible.

SSID 1 : AXON-AB3-1024
    Network type            : Infrastructure
    Authentication          : WPA2-Personal
    Encryption              : CCMP
    BSSID 1                 : 00:25:df:11:22:33
         Signal             : 84%
         Radio type         : 802.11ac
         Channel            : 36

SSID 2 : DJI-MINI4-8821
    Network type            : Infrastructure
    Authentication          : WPA2-Personal
    Encryption              : CCMP
    BSSID 1                 : 60:60:1f:aa:bb:cc
         Signal             : 62%
         Radio type         : 802.11ax
         Channel            : 6
`;
  const parsed = parseNetshWlanNetworks(sampleNetsh, '2026-12-04T12:00:00.000Z');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].category, 'body-cam');
  assert.equal(parsed[0].band, '5 GHz');
  assert.equal(parsed[0].rssiDbm, -58);
  assert.equal(parsed[1].category, 'drone');
  assert.equal(parsed[1].band, '2.4 GHz');
  assert.equal(liveDetectionToRfContact(parsed[0], 'sydney-harbour').securityOrClass, 'Body-Worn Camera');
});

test('parseNmcliWifiList parses real Linux nmcli escaped BSSID rows', () => {
  const sampleNmcli = `Flock-Cam-04:58\\:96\\:1D\\:10\\:20\\:30:76:11:2462 MHz:WPA2\nCafeGuest:EC\\:08\\:6B\\:99\\:88\\:77:54:149:5745 MHz:WPA3\nWiFi6E-Lab:10\\:20\\:30\\:40\\:50\\:60:88:37:6135 MHz:WPA3`;
  const parsed = parseNmcliWifiList(sampleNmcli);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].identifier, '58:96:1D:10:20:30');
  assert.equal(parsed[0].category, 'flock-camera');
  assert.equal(parsed[1].band, '5 GHz');
  assert.equal(parsed[2].band, '6 GHz');
  assert.equal(parsed[2].channelOrUuid, 'CH 37');
});

test('parseNetshWlanNetworks detects Windows 11 explicit Band: 6 GHz on low channel numbers', () => {
  const sample = `
SSID 1 : Corp-WiFi6E
    Authentication          : WPA3-Personal
    BSSID 1                 : aa:11:22:33:44:55
         Signal             : 90%
         Radio type         : 802.11ax
         Band               : 6 GHz
         Channel            : 5
`;
  const parsed = parseNetshWlanNetworks(sample);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].band, '6 GHz');
  assert.equal(parsed[0].channelOrUuid, 'CH 5');
});

test('parseAdsbAircraftList and parseOpenSkyStates classify real helicopters and aircraft', () => {
  const adsb = parseAdsbAircraftList(
    [
      {
        hex: '7c4ef2',
        flight: 'POLAIR1 ',
        t: 'B429',
        category: 'A7',
        lat: -33.86,
        lon: 151.21,
        alt_baro: 1200,
        gs: 112,
        track: 245,
        baro_rate: 120,
        squawk: '4102',
      },
      {
        hex: '7c6b31',
        flight: 'QFA422  ',
        t: 'B738',
        category: 'A3',
        lat: -33.92,
        lon: 151.18,
        alt_baro: 8400,
        gs: 265,
        track: 180,
        squawk: '2211',
      },
    ],
    -33.8688,
    151.2093,
    'airplanes.live'
  );
  assert.equal(adsb.length, 2);
  assert.equal(adsb[0].category, 'helicopter');
  assert.equal(adsb[0].callsign, 'POLAIR1');
  assert.equal(adsb[1].category, 'aircraft');

  const opensky = parseOpenSkyStates(
    [['7c1234', 'MEDEVAC1 ', 'Australia', 0, 0, 151.22, -33.87, 450, false, 55, 90, 2, null, 460, '1200', false, 0, 8]],
    -33.8688,
    151.2093
  );
  assert.equal(opensky.length, 1);
  assert.equal(opensky[0].category, 'helicopter');
});

test('parseRtlPowerCsv parses real rtl_power dBm sweeps cleanly', () => {
  const csv = `2026-12-04, 15:00:00, 915000000, 928000000, 250000, 10, -88.2, -87.1, -54.0, -86.5`;
  const frames = parseRtlPowerCsv(csv);
  assert.equal(frames.length, 1);
  assert.equal(frames[0].startMhz, 915);
  assert.equal(frames[0].endMhz, 928);
  assert.deepEqual(frames[0].binsDbm, [-88.2, -87.1, -54, -86.5]);
});

test('zero-simulation mappers: never synthesize bearings, circular orbits, or projected routes', () => {
  const noGpsContact = liveDetectionToRfContact(
    {
      id: 'rx-1',
      transport: 'WIFI',
      category: 'wifi-ap',
      label: 'RealAP',
      identifier: 'AA:BB:CC:11:22:33',
      vendor: 'Ubiquiti',
      band: '5 GHz',
      channelOrUuid: 'Ch 36',
      securityOrClass: 'WPA3',
      rssiDbm: -55,
      matchedSignature: null,
      source: 'os-wifi-scan',
      observedAtIso: '2026-12-11T08:00:00Z',
    },
    'sydney-harbour',
    37.6213,
    -122.379
  );
  assert.equal(noGpsContact.hasRealCoordinates, false);
  assert.equal(noGpsContact.rssiMeasured, true);

  const geoContact = liveDetectionToRfContact(
    {
      id: 'rx-2',
      transport: 'BLE',
      category: 'drone',
      label: 'RID-TEST',
      identifier: '60:60:1F:11:22:33',
      vendor: 'DJI',
      band: '2.4 GHz BLE',
      channelOrUuid: 'Adv 37',
      securityOrClass: 'Remote ID',
      rssiDbm: 0,
      matchedSignature: '0xFFFA',
      source: 'web-bluetooth',
      observedAtIso: '2026-12-11T08:00:00Z',
      gpsLat: 37.625,
      gpsLon: -122.379,
    },
    'sydney-harbour',
    37.6213,
    -122.379
  );
  assert.equal(geoContact.hasRealCoordinates, true);
  assert.equal(geoContact.rssiMeasured, false);
  assert.ok(geoContact.distanceM > 350 && geoContact.distanceM < 450);

  const parsedAc = parseAdsbAircraftList(
    [
      {
        hex: 'a1b2c3',
        flight: 'N123AB ',
        t: 'B429',
        category: 'A7',
        lat: 37.65,
        lon: -122.35,
        alt_baro: 1400,
        gs: 95,
        track: 180,
      },
    ],
    37.6213,
    -122.379,
    'airplanes.live'
  )[0];

  const sky = liveAircraftToLocalSkyContact(parsedAc, 'sydney-harbour', 15);
  assert.equal(sky.angularSpeedDegPerSec, 0, 'must never invent circular orbit speed');
  assert.equal(sky.lat, parsedAc.lat);
  assert.equal(sky.lon, parsedAc.lon);

  const globe = liveAircraftToGlobalTrack(parsedAc);
  assert.equal(globe.routeSpeed, 0, 'must never animate fake dead-reckoned arc');
  assert.equal(globe.destLat, parsedAc.lat, 'must never fabricate destination latitude');
  assert.equal(globe.destLon, parsedAc.lon, 'must never fabricate destination longitude');
});

