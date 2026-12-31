import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBssidInventoryCsv,
  buildChannelOccupancyBuckets,
  buildSurveyGeoJson,
  classifyBeaconSecurity,
  computeCoverageStats,
  computeSurveyBounds,
  createDefaultSurveyNodes,
  importSurveyLogText,
  parseBleAdvertisementLine,
  parseMgmtFrameLine,
  projectGeoPoint,
  RF_SURVEY_NODE_CATALOG,
} from './mobileRfSurveyEngine.ts';

describe('mobileRfSurveyEngine', () => {
  it('catalogs Naughty Platypus T114 and researched mobile wardriving hardware accurately', () => {
    const np = RF_SURVEY_NODE_CATALOG.find((n) => n.id === 'heltec-t114-naughty-platypus');
    assert.ok(np, 'Missing Naughty Platypus T114 node');
    assert.equal(np.hasBle, true);
    assert.equal(np.hasLora, true);
    assert.equal(np.hasWifi, false, 'nRF52840 T114 does not have native Wi-Fi');
    assert.equal(np.hasIntegratedGps, true);

    assert.ok(RF_SURVEY_NODE_CATALOG.length >= 10);
    for (const expectedId of [
      'biscuit-pro-ultra',
      'awok-dual-c5',
      'midwest-piglet-c5',
      'lilygo-t-deck-plus',
      'm5stack-cardputer-adv',
      'flipper-zero-wifi-dev',
      'hak5-wifi-coconut',
      'pi5-kismet-panda-pau0f',
      'ubertooth-one-ble',
    ]) {
      assert.ok(
        RF_SURVEY_NODE_CATALOG.some((n) => n.id === expectedId),
        `Missing node: ${expectedId}`
      );
    }
    const defaults = createDefaultSurveyNodes();
    assert.equal(defaults.length, 2);
  });

  it('parses passive BLE advertisements from Platypus and Naughty Platypus streams', () => {
    const ad = parseBleAdvertisementLine(
      'NPC_BLE|AA:BB:CC:DD:EE:01|-58|38|Coded-LR|PlatyNode-01|6e400001-b5a3-f393-e0a9-e50e24dcca9e|5900AABB',
      'Naughty Platypus #1',
      { lat: 45.52, lon: -122.67 }
    );
    assert.ok(ad);
    assert.equal(ad.mac, 'AA:BB:CC:DD:EE:01');
    assert.equal(ad.channel, 38);
    assert.equal(ad.phy, 'Coded-LR');
    assert.equal(ad.rssiDbm, -58);
    assert.equal(ad.classification, 'Survey Companion (NUS)');

    const platypus = parseBleAdvertisementLine(
      'PLATYPUS|BLE|11:22:33:44:55:66|-72|39|2M|TrackerX|fd6f|4C001219',
      'Platypus T114',
      { lat: 45.52, lon: -122.67 }
    );
    assert.ok(platypus);
    assert.equal(platypus.channel, 39);
    assert.equal(platypus.phy, '2M');
    assert.equal(platypus.classification, 'Item Tracker / Beacon');
  });

  it('parses passive 802.11 management frames and classifies beacon security', () => {
    const frame = parseMgmtFrameLine(
      'Beacon (0x08) BSSID=A4:2B:8C:11:22:33 SA=A4:2B:8C:11:22:33 CH=149 -61dBm SSID="FieldLab5G" WPA3-SAE BI=100',
      'Pi 5 + PAU0F',
      { lat: 45.52, lon: -122.67 }
    );
    assert.ok(frame);
    assert.equal(frame.subtype, 'BEACON');
    assert.equal(frame.band, '5ghz');
    assert.equal(frame.channel, 149);
    assert.equal(frame.rssiDbm, -61);
    assert.equal(frame.authSummary, 'WPA3-SAE');
    assert.equal(frame.beaconIntervalMs, 100);

    assert.equal(classifyBeaconSecurity('[WEP][ESS]').tier, 'legacy');
    assert.equal(classifyBeaconSecurity('[OPEN][ESS]').tier, 'open');
    assert.equal(classifyBeaconSecurity('[WPA2-PSK-CCMP]').tier, 'wpa2');
    assert.equal(classifyBeaconSecurity('[WPA3-SAE]').tier, 'wpa3');
  });

  it('imports mixed WiGLE v1.4 CSV, BLE telemetry, and management frames cleanly', () => {
    const mixed = [
      'WigleWifi-1.4,appRelease=1.0,model=BiscuitPro',
      'MAC,SSID,AuthMode,FirstSeen,Channel,RSSI,CurrentLatitude,CurrentLongitude,AltitudeMeters,AccuracyMeters,Type',
      '00:11:22:33:44:55,CampusMesh,[WPA3-SAE][ESS],2026-12-30 12:00:00,6,-54,45.520100,-122.670200,25.0,4.5,WIFI',
      '00:11:22:33:44:66,OpenLobby,[OPEN][ESS],2026-12-30 12:00:05,149,-82,45.520300,-122.670500,25.0,6.0,WIFI',
      'NPC_BLE|DE:AD:BE:EF:00:01|-66|37|1M|BeaconTag|180f|5900',
      'Probe Request SA=DE:AD:BE:EF:00:02 BSSID=FF:FF:FF:FF:FF:FF CH=1 -77dBm SSID="CorpWiFi"',
    ].join('\n');

    const imported = importSurveyLogText(mixed, 'Imported Node', { lat: 45.52, lon: -122.67 });
    assert.equal(imported.entries.length, 3);
    assert.equal(imported.bleAds.length, 1);
    assert.equal(imported.mgmtFrames.length, 1);

    const stats = computeCoverageStats(imported.entries, imported.bleAds, [
      {
        id: 'wp1',
        label: 'WP-1',
        lat: 45.5201,
        lon: -122.6702,
        altitudeM: 25,
        accuracyM: 5,
        speedKmh: 42,
        headingDeg: 90,
        peakRssiDbm: -86,
        apCount: 1,
        bleCount: 0,
        capturedAtIso: new Date().toISOString(),
      },
    ]);
    assert.equal(stats.totalAps, 2);
    assert.equal(stats.openNetworkCount, 1);
    assert.equal(stats.wpa3Count, 1);
    assert.equal(stats.deadZoneWaypoints, 1);

    const ch24 = buildChannelOccupancyBuckets(imported.entries, imported.bleAds, '2.4ghz');
    const ch6 = ch24.find((b) => b.channel === 6);
    assert.equal(ch6?.count, 1);
    assert.equal(ch6?.peakRssiDbm, -54);

    const geoJson = JSON.parse(
      buildSurveyGeoJson({ entries: imported.entries, waypoints: [], nodes: [] })
    );
    assert.equal(geoJson.type, 'FeatureCollection');
    assert.equal(geoJson.features.length, 3);

    const csv = buildBssidInventoryCsv(imported.entries);
    assert.ok(csv.includes('CampusMesh'));
    assert.ok(csv.includes('WPA3-SAE'));
  });

  it('projects geospatial points deterministically inside SVG bounds', () => {
    const bounds = computeSurveyBounds(
      [
        { lat: 45.52, lon: -122.67 },
        { lat: 45.53, lon: -122.66 },
      ],
      { lat: 45.52, lon: -122.67 },
      1
    );
    const p = projectGeoPoint(45.525, -122.665, bounds, 800, 460, 32);
    assert.ok(p.x > 100 && p.x < 700);
    assert.ok(p.y > 100 && p.y < 360);
  });
});
