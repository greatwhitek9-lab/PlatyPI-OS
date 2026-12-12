import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterFusedDetectionsBySource,
  fuseGpsFixes,
  fuseMultiSourceDetections,
  heltecFrameToFusedDetection,
  heltecGpsToFusedGps,
  liveDetectionToFusedDetection,
  summarizeFusionSources,
  type FusedGpsFix,
} from './sensorFusionEngine.ts';
import { parseHeltecGpsTelemetryLine, parseHeltecSerialTelemetryLine } from './heltecT114Logic.ts';

test('fuseMultiSourceDetections correlates same BLE MAC across Phone Internal BLE and Heltec T114 v2 Platypus', () => {
  const nowIso = '2026-12-10T12:00:00.000Z';
  const phoneBle = liveDetectionToFusedDetection(
    {
      id: 'phone-ble-1',
      transport: 'BLE',
      category: 'ble-device',
      label: 'Unnamed BLE Peripheral',
      identifier: 'd4:25:8b:41:90:12',
      vendor: 'BLE Peripheral',
      band: 'BLE 2.4 GHz',
      channelOrUuid: 'Host WebBLE',
      securityOrClass: 'BLE',
      rssiDbm: -74,
      matchedSignature: null,
      source: 'web-bluetooth',
      observedAtIso: nowIso,
    },
    'host-internal-ble',
    'Phone Internal BLE'
  );

  const parsedT114 = parseHeltecSerialTelemetryLine(
    'PLATYPUS|BLE|D4:25:8B:41:90:12|-51|37|2M|T114-Field-Sensor|0x181A|02010603031A18',
    '2026-12-10T12:00:02.000Z'
  );
  assert.ok(parsedT114);
  const t114Det = heltecFrameToFusedDetection(parsedT114, 'platypus-ble-adapter');

  const fused = fuseMultiSourceDetections([phoneBle], [t114Det]);
  assert.equal(fused.length, 1);
  assert.equal(fused[0].identifier, 'D4:25:8B:41:90:12');
  assert.equal(fused[0].rssiDbm, -51);
  assert.equal(fused[0].label, 'T114-Field-Sensor');
  assert.equal(fused[0].primarySource, 'heltec-t114-platypus');
  assert.equal(fused[0].sources.length, 2);
  assert.ok(fused[0].sources.includes('host-internal-ble'));
  assert.ok(fused[0].sources.includes('heltec-t114-platypus'));
  assert.equal(fused[0].sourceReadings.length, 2);

  const summary = summarizeFusionSources(fused);
  assert.equal(summary.totalUnique, 1);
  assert.equal(summary.phoneInternalCount, 1);
  assert.equal(summary.heltecT114Count, 1);
  assert.equal(summary.multiAdapterCorrelated, 1);
});

test('fuseGpsFixes prefers fresh Heltec T114 v2 L76K GNSS over manual coordinates and falls back cleanly', () => {
  const nowMs = Date.parse('2026-12-10T12:05:00.000Z');
  const manualFix: FusedGpsFix = {
    lat: 34.0522,
    lon: -118.2437,
    altitudeM: null,
    accuracyM: null,
    satellites: null,
    source: 'manual',
    label: 'Manual Coordinates',
    updatedAtIso: '2026-12-10T12:04:50.000Z',
  };
  const phoneFix: FusedGpsFix = {
    lat: 37.7745,
    lon: -122.419,
    altitudeM: 20,
    accuracyM: 12,
    satellites: null,
    source: 'phone-internal-gps',
    label: 'Phone GPS',
    updatedAtIso: '2026-12-10T12:04:55.000Z',
  };
  const rawGps = parseHeltecGpsTelemetryLine(
    'GPS|37.7749|-122.4194|22|10|2.8',
    '2026-12-10T12:04:58.000Z'
  );
  assert.ok(rawGps);
  const t114Gps = heltecGpsToFusedGps(rawGps, 'naughty-platypus-companion');

  const best = fuseGpsFixes([manualFix, phoneFix, t114Gps], nowMs);
  assert.ok(best);
  assert.equal(best.source, 'heltec-t114-gps');
  assert.equal(best.lat, 37.7749);
  assert.match(best.label, /NaughtyPlatypusCompanion/);

  // Stale T114 fix (> 120s old) loses to fresh Phone GPS
  const staleT114: FusedGpsFix = {
    ...t114Gps,
    updatedAtIso: '2026-12-10T11:50:00.000Z',
  };
  const bestFresh = fuseGpsFixes([manualFix, phoneFix, staleT114], nowMs);
  assert.ok(bestFresh);
  assert.equal(bestFresh.source, 'phone-internal-gps');
});

test('filterFusedDetectionsBySource isolates Phone Internal, USB Adapters, Heltec T114 v2, and Multi-Radio', () => {
  const nowIso = '2026-12-10T12:00:00.000Z';
  const usbWifi = liveDetectionToFusedDetection(
    {
      id: 'usb-wifi-1',
      transport: 'WIFI',
      category: 'wifi-ap',
      label: 'USB-Adapter-AP',
      identifier: 'AA:BB:CC:00:11:22',
      vendor: 'TP-Link',
      band: '5 GHz',
      channelOrUuid: 'CH 36',
      securityOrClass: 'WPA3',
      rssiDbm: -58,
      matchedSignature: null,
      source: 'os-wifi-scan',
      observedAtIso: nowIso,
    },
    'usb-wifi-adapter',
    'External USB Wi-Fi (wlan1)'
  );
  const npcFrame = parseHeltecSerialTelemetryLine(
    'NPC_BLE|11:22:33:44:55:66|-64|38|1M|Companion-Tag|0x180F|02010603030F18',
    nowIso
  );
  assert.ok(npcFrame);
  const t114Det = heltecFrameToFusedDetection(npcFrame, 'naughty-platypus-companion');

  const list = fuseMultiSourceDetections([], [usbWifi, t114Det]);
  assert.equal(filterFusedDetectionsBySource(list, 'all').length, 2);
  assert.equal(filterFusedDetectionsBySource(list, 'usb-adapters').length, 1);
  assert.equal(filterFusedDetectionsBySource(list, 'heltec-t114').length, 1);
  assert.equal(filterFusedDetectionsBySource(list, 'phone-internal').length, 0);
  assert.equal(filterFusedDetectionsBySource(list, 'multi-source').length, 0);
});
