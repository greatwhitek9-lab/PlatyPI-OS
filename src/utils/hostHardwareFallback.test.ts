import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseGpsdSkyOrTpv,
  parseLinuxIwScan,
  parseMacAirportScan,
  parseMacBluetoothProfiler,
  parseMacSystemProfilerAirport,
  parseNmeaGsvGga,
  parsePublicIpGeoResponse,
  parseWinBluetoothPnp,
  parseWinGeoCoordinateOutput,
  resolveHardwareDomainMatrix,
} from './hostHardwareFallback.ts';

test('parseMacAirportScan and parseMacSystemProfilerAirport extract real macOS Wi-Fi rows', () => {
  const airportOut = `
                            SSID BSSID             RSSI CHANNEL HT CC SECURITY (auth/unicast/group)
                   PlatyLab-5GHz aa:bb:cc:11:22:33 -52  149,1   Y  AU WPA2(PSK/AES/AES)
                      GuestCafe 10:20:30:40:50:60 -78  6       Y  -- NONE
  `;
  const apRows = parseMacAirportScan(airportOut);
  assert.equal(apRows.length, 2);
  assert.equal(apRows[0].label, 'PlatyLab-5GHz');
  assert.equal(apRows[0].band, '5 GHz');
  assert.equal(apRows[0].rssiDbm, -52);
  assert.equal(apRows[1].band, '2.4 GHz');

  const spOut = `
      Interfaces:
        en0:
          Current Network Information:
            PlatyHome:
              PHY Mode: 802.11ax
              BSSID: 44:55:66:77:88:99
              Channel: 36 (5GHz, 80MHz)
              Security: WPA3 Personal
              Signal / Noise: -49 dBm / -91 dBm
  `;
  const spRows = parseMacSystemProfilerAirport(spOut);
  assert.equal(spRows.length, 1);
  assert.equal(spRows[0].label, 'PlatyHome');
  assert.equal(spRows[0].band, '5 GHz');
  assert.equal(spRows[0].rssiDbm, -49);
});

test('parseLinuxIwScan parses BSS blocks into LiveRfDetection', () => {
  const iwOut = `
BSS d4:6a:91:aa:bb:cc(on wlan0)
	freq: 5180
	signal: -61.00 dBm
	SSID: LabUplink
	RSN:	 * Version: 1
BSS 00:11:22:33:44:55(on wlan0)
	freq: 2437
	signal: -81.00 dBm
	SSID: OpenLobby
BSS aa:bb:cc:dd:ee:06(on wlan0)
	freq: 6135
	signal: -55.00 dBm
	SSID: Lab6E
	RSN:	 * Version: 1
  `;
  const rows = parseLinuxIwScan(iwOut);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].band, '5 GHz');
  assert.equal(rows[0].channelOrUuid, 'CH 36');
  assert.equal(rows[1].securityOrClass, 'Open / Unencrypted');
  assert.equal(rows[2].band, '6 GHz');
  assert.equal(rows[2].channelOrUuid, 'CH 37');
});

test('parseMacBluetoothProfiler & parseWinBluetoothPnp detect built-in BLE devices', () => {
  const macBt = parseMacBluetoothProfiler(`
      Bluetooth Controller:
          Address: A4:83:E7:11:22:33
          State: AttribOn
      Connected:
          AirPods Pro:
              Address: 12:34:56:78:9A:BC
              Minor Type: Headphones
  `);
  assert.equal(macBt.controllerPresent, true);
  assert.equal(macBt.devices.length, 1);
  assert.equal(macBt.devices[0].connected, true);

  const winBt = parseWinBluetoothPnp(
    'Intel(R) Wireless Bluetooth(R)|USB\\VID_8087&PID_0029\\5&123|OK\nPixel Watch|BTHENUM\\DEV_A1B2C3D4E5F6\\7&1|OK'
  );
  assert.equal(winBt.controllerPresent, true);
  assert.equal(winBt.devices.length, 1);
  assert.equal(winBt.devices[0].address, 'A1:B2:C3:D4:E5:F6');
});

test('parseGpsdSkyOrTpv & parseNmeaGsvGga resolve coordinates and visible GNSS satellites', () => {
  const ndjson = [
    JSON.stringify({ class: 'TPV', lat: -33.8688, lon: 151.2093, epx: 6.4 }),
    JSON.stringify({
      class: 'SKY',
      satellites: [
        { PRN: 12, el: 58, az: 140, ss: 39, used: true, gnssid: 0 },
        { PRN: 71, el: 31, az: 280, ss: 28, used: false, gnssid: 6 },
      ],
    }),
  ].join('\n');
  const parsed = parseGpsdSkyOrTpv(ndjson);
  assert.equal(parsed.fix?.lat, -33.8688);
  assert.equal(parsed.satellites.length, 2);
  assert.equal(parsed.satellites[1].constellation, 'GLONASS');

  const nmea = [
    '$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47',
    '$GPGSV,1,1,02,05,45,120,38,19,22,290,26*7F',
  ].join('\n');
  const nmeaParsed = parseNmeaGsvGga(nmea);
  assert.ok(nmeaParsed.fix && Math.abs(nmeaParsed.fix.lat - 48.1173) < 0.001);
  assert.equal(nmeaParsed.satellites.length, 2);
});

test('parseWinGeoCoordinateOutput, parsePublicIpGeoResponse, and resolveHardwareDomainMatrix work accurately', () => {
  const winFix = parseWinGeoCoordinateOutput('37.774929,-122.419416,25');
  assert.equal(winFix?.source, 'host-os-location');

  const ipFix = parsePublicIpGeoResponse({
    latitude: -33.8688,
    longitude: 151.2093,
    city: 'Sydney',
    country: 'Australia',
  });
  assert.equal(ipFix?.source, 'host-network-geo');
  assert.match(ipFix?.label ?? '', /Sydney, Australia/);

  const matrix = resolveHardwareDomainMatrix({
    osAdapters: [
      {
        id: 'wifi-builtin',
        kind: 'wifi-internal',
        transport: 'WIFI',
        name: 'Built-In WLAN0',
        interfaceOrPort: 'wlan0',
        active: true,
      },
    ],
    hasWebBleActive: false,
    hasSdrExternal: false,
    wifiCount: 4,
    bleCount: 2,
    gpsSource: 'Host Network Geo (Sydney)',
    hasCoordinates: true,
    flightCount: 9,
    flightSource: 'airplanes.live',
    satelliteCount: 18,
    satelliteSource: 'celestrak-gp',
    localGnssCount: 0,
  });
  assert.equal(matrix.length, 5);
  assert.ok(matrix.every((d) => d.mode === 'host-builtin'));
});
