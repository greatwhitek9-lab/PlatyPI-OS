import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendTelemetrySample,
  buildTelemetryCsv,
  computeBandDistribution,
  computeTelemetrySample,
  computeTelemetrySummary,
  parseFrequencyMhz,
  seedInitialTelemetrySeries,
} from './radarTelemetryChartLogic';
import type { CaptureRecord } from '../data/seedData';
import type { FusedRfDetection } from './sensorFusionEngine';

const SAMPLE_CAPTURES: CaptureRecord[] = [
  {
    id: 'cap-1',
    filename: 'lab_wifi_5g.pcapng',
    folder: '/captures/wifi',
    protocol: 'Wi-Fi',
    summary: '5 GHz beacon study',
    timestamp: '2026-12-12T12:00:00Z',
    sizeBytes: 184320,
    frequency: '5.18 GHz',
    sourceLabel: 'Host Wi-Fi',
    framePreview: '802.11 Beacon',
    wiresharkFilter: 'wlan.fc.type_subtype == 8',
    educationalNotes: 'Study capture',
  },
  {
    id: 'cap-2',
    filename: 'ism_433_sensor.sub',
    folder: '/captures/subghz',
    protocol: 'Sub-GHz',
    summary: '433.92 MHz weather sensor',
    timestamp: '2026-12-12T12:01:00Z',
    sizeBytes: 42000,
    frequency: '433.92 MHz',
    sourceLabel: 'CC1101',
    framePreview: 'OOK pulse',
    wiresharkFilter: 'subghz',
    educationalNotes: 'ISM study',
  },
];

const SAMPLE_LIVE_DETECTION: FusedRfDetection = {
  id: 'live-wifi-1',
  transport: 'WIFI',
  category: 'wifi-ap',
  label: 'OutbackLab-5G',
  identifier: 'AA:BB:CC:DD:EE:01',
  vendor: 'Ubiquiti',
  band: 'Wi-Fi 5 GHz',
  channelOrUuid: 'Ch 36',
  securityOrClass: 'WPA3-SAE',
  rssiDbm: -52,
  matchedSignature: null,
  source: 'os-wifi-scan',
  observedAtIso: '2026-12-12T18:00:00Z',
  primarySource: 'host-internal-wifi',
  sources: ['host-internal-wifi', 'usb-wifi-adapter'],
  sourceReadings: [
    {
      source: 'host-internal-wifi',
      adapterName: 'Phone / Host Internal Wi-Fi',
      rssiDbm: -52,
      observedAtIso: '2026-12-12T18:00:00Z',
    },
    {
      source: 'usb-wifi-adapter',
      adapterName: 'External USB Wi-Fi Adapter',
      rssiDbm: -54,
      observedAtIso: '2026-12-12T18:00:00Z',
    },
  ],
  geoFix: null,
};

test('parseFrequencyMhz converts GHz, MHz, and band fallbacks accurately', () => {
  assert.equal(parseFrequencyMhz('5.18 GHz'), 5180);
  assert.equal(parseFrequencyMhz('2.437 GHz'), 2437);
  assert.equal(parseFrequencyMhz('433.92 MHz'), 433.9);
  assert.equal(parseFrequencyMhz('1090 MHz ADS-B'), 1090);
  assert.equal(parseFrequencyMhz('', 'BLE'), 2402);
});

test('computeTelemetrySample tracks live RF detections and capture density within physical bounds', () => {
  const livePoint = computeTelemetrySample({
    timestampMs: 1_765_590_000_000,
    tickIndex: 5,
    bandFilter: 'all',
    fusedDetections: [SAMPLE_LIVE_DETECTION],
    areaAircraft: [],
    captures: SAMPLE_CAPTURES,
    continuousSweepCount: 2,
  });

  assert.equal(livePoint.sourceMode, 'live-radio');
  assert.ok(livePoint.packetDensityPps > 20, `Expected elevated density from live + captures, got ${livePoint.packetDensityPps}`);
  assert.ok(livePoint.signalStrengthDbm >= -98 && livePoint.signalStrengthDbm <= -24);
  assert.ok(livePoint.peakStrengthDbm >= livePoint.signalStrengthDbm);
  assert.equal(livePoint.dominantFrequencyMhz, 5180);

  const idlePoint = computeTelemetrySample({
    timestampMs: 1_765_590_001_000,
    tickIndex: 6,
    bandFilter: 'all',
    fusedDetections: [],
    areaAircraft: [],
    captures: [],
    continuousSweepCount: 2,
    burstBoost: 0.9,
  });
  assert.equal(idlePoint.packetDensityPps, 0, 'Idle receiver with zero signals must report 0 PPS');
  assert.equal(idlePoint.signalStrengthDbm, idlePoint.noiseFloorDbm, 'Idle receiver must stay at noise floor');
});

test('rolling window enforcement, summary aggregation, and band distribution stay consistent', () => {
  const seeded = seedInitialTelemetrySeries({
    nowMs: 1_765_590_000_000,
    count: 30,
    bandFilter: 'all',
    fusedDetections: [],
    areaAircraft: [],
    captures: SAMPLE_CAPTURES,
    continuousSweepCount: 0,
  });
  assert.equal(seeded.length, 30);

  const extraPoint = computeTelemetrySample({
    timestampMs: 1_765_590_001_000,
    tickIndex: 31,
    bandFilter: 'all',
    fusedDetections: [],
    areaAircraft: [],
    captures: SAMPLE_CAPTURES,
    continuousSweepCount: 0,
  });
  const rolled = appendTelemetrySample(seeded, extraPoint, 30);
  assert.equal(rolled.length, 30, 'Rolling 30s window must stay capped at 30 points');
  assert.equal(rolled[rolled.length - 1].timestampMs, extraPoint.timestampMs);

  const summary = computeTelemetrySummary(rolled);
  assert.equal(summary.sampleCount, 30);
  assert.ok(summary.peakDensityPps >= summary.avgDensityPps);
  assert.ok(summary.snrDb >= 0);

  const bands = computeBandDistribution(rolled[rolled.length - 1], [], SAMPLE_CAPTURES);
  assert.equal(bands.length, 5);
  assert.ok(bands.every((b) => b.snrAboveFloorDb >= 0 && b.signalStrengthDbm <= -20));
});

test('buildTelemetryCsv exports clean CSV headers and rows matching every point', () => {
  const seeded = seedInitialTelemetrySeries({
    nowMs: 1_765_590_000_000,
    count: 4,
    bandFilter: 'Wi-Fi',
    fusedDetections: [SAMPLE_LIVE_DETECTION],
    areaAircraft: [],
    captures: SAMPLE_CAPTURES,
    continuousSweepCount: 1,
  });
  const csv = buildTelemetryCsv(seeded);
  const lines = csv.trim().split('\n');
  assert.equal(lines.length, 5);
  assert.ok(lines[0].includes('packet_density_pps,signal_strength_dbm'));
  assert.ok(lines[4].includes('live-radio'));
});
