import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_ROSTER_COMPANION_IDS,
  buildCompanionStatusLogs,
  CORE_PORTABLE_COMPANION_IDS,
  getCompanionToolsetProfile,
  stepCoreCompanion,
  stepRosterCompanion,
} from './portableDashboardEngine';
import { INITIAL_CAPTURES, INITIAL_DEFENSE_EVENTS } from '../data/seedData';

test('stepCoreCompanion and stepRosterCompanion cycle cleanly across the Core Trio and all 8 Gotchis', () => {
  assert.deepEqual(CORE_PORTABLE_COMPANION_IDS, [
    'platygotchi',
    'koalagotchi',
    'gatorgotchi',
  ]);
  assert.equal(ALL_ROSTER_COMPANION_IDS.length, 8);
  assert.equal(stepCoreCompanion('platygotchi', 'next'), 'koalagotchi');
  assert.equal(stepCoreCompanion('koalagotchi', 'next'), 'gatorgotchi');
  assert.equal(stepCoreCompanion('gatorgotchi', 'next'), 'platygotchi');
  assert.equal(stepCoreCompanion('platygotchi', 'prev'), 'gatorgotchi');
  assert.equal(stepCoreCompanion('dingogotchi', 'next'), 'platygotchi');

  assert.equal(stepRosterCompanion('gatorgotchi', 'next'), 'dingogotchi');
  assert.equal(stepRosterCompanion('cassogotchi', 'next'), 'platygotchi');
  assert.equal(stepRosterCompanion('platygotchi', 'prev'), 'cassogotchi');
});

test('getCompanionToolsetProfile returns distinct toolsets for Core Trio companions', () => {
  const platy = getCompanionToolsetProfile('platygotchi');
  const koala = getCompanionToolsetProfile('koalagotchi');
  const gator = getCompanionToolsetProfile('gatorgotchi');

  assert.equal(platy.tools.length, 4);
  assert.equal(koala.tools.length, 4);
  assert.equal(gator.tools.length, 4);

  assert.ok(platy.tools.some((t) => t.tabId === 'captures'));
  assert.ok(platy.tools.some((t) => t.tabId === 'radar'));
  assert.ok(koala.tools.some((t) => t.tabId === 'ble-audio'));
  assert.ok(koala.tools.some((t) => t.tabId === 'drivers'));
  assert.ok(gator.tools.some((t) => t.tabId === 'defense'));
  assert.ok(gator.tools.some((t) => t.tabId === 'openwrt'));
  assert.ok(gator.tools.some((t) => t.tabId === 'tor'));
});

test('buildCompanionStatusLogs synthesizes telemetry, ops, captures, and defense logs with working filters', () => {
  const sampleCaptures = [
    {
      id: 'cap-1',
      filename: 'wlan0_beacons.pcapng',
      folder: '/captures/wifi',
      protocol: 'Wi-Fi' as const,
      summary: '64 management frames captured on channel 6.',
      timestamp: '17:12:00',
      sizeBytes: 18432,
      frequency: '2.437 GHz',
      sourceLabel: 'wlan0mon',
      framePreview: '80 00 00 00 ff ff ff ff ff ff',
      wiresharkFilter: 'wlan.fc.type_subtype == 0x08',
      educationalNotes: 'Beacon timing study',
    },
  ];
  const sampleEvents = [
    {
      id: 'ev-1',
      timestamp: '17:13:00',
      severity: 'Advisory' as const,
      channel: 'Wi-Fi' as const,
      title: 'Unencrypted Guest SSID Beacon',
      explanation: 'Detected open guest beacon without WPA3-SAE.',
      recommendedAction: 'Verify guest VLAN isolation.',
      resolved: false,
    },
  ];

  const allLogs = buildCompanionStatusLogs({
    companionId: 'platygotchi',
    companionName: 'Platygotchi',
    recentLog: 'Portable runtime ready on port 3000.',
    telemetry: {
      boardModel: 'PlatyPi Portable Desktop (x64)',
      arch: 'x64',
      platform: 'win32',
      isPi5Hardware: false,
      cpuCores: 8,
      uptimeSec: 420,
      cpuLoadPercent: 18,
      cpuTempC: 51,
      memoryUsedMb: 4200,
      memoryTotalMb: 16384,
      memoryUsagePercent: 26,
      discoveriesCount: 3,
      bindUrls: ['http://127.0.0.1:3000'],
      executableVersion: 'v1.1.0',
      recommendedProfile: 'balanced',
      sampledAtIso: '2026-12-22T17:10:00.000Z',
    },
    skillRuns: [
      {
        id: 'run-1',
        companionId: 'platygotchi',
        skillId: 'platy-sweep',
        skillName: 'Multi-Band Frame Sweep',
        stage: 1,
        stageTitle: 'Field Scout',
        executionTimeMs: 920,
        accuracyPercent: 86,
        successRatePercent: 88,
        outcome: 'Success',
        outputSummary: 'Audited 6 captures.',
        timestamp: '17:10:00',
        xpEarned: 22,
      },
    ],
    operationReceipts: [],
    captures: sampleCaptures,
    events: sampleEvents,
    filter: 'all',
    limit: 12,
  });

  assert.ok(allLogs.some((l) => l.category === 'system' && l.message.includes('Portable runtime ready')));
  assert.ok(allLogs.some((l) => l.category === 'system' && l.message.includes('18% CPU')));
  assert.ok(allLogs.some((l) => l.category === 'ops' && l.message.includes('Multi-Band Frame Sweep')));
  assert.ok(allLogs.some((l) => l.category === 'signals' && l.message.includes('wlan0_beacons.pcapng')));

  const opsOnly = buildCompanionStatusLogs({
    companionId: 'platygotchi',
    companionName: 'Platygotchi',
    recentLog: 'Ready',
    telemetry: null,
    skillRuns: [
      {
        id: 'run-1',
        companionId: 'platygotchi',
        skillId: 'platy-sweep',
        skillName: 'Multi-Band Frame Sweep',
        stage: 1,
        stageTitle: 'Field Scout',
        executionTimeMs: 920,
        accuracyPercent: 86,
        successRatePercent: 88,
        outcome: 'Success',
        outputSummary: 'Audited 6 captures.',
        timestamp: '17:10:00',
        xpEarned: 22,
      },
    ],
    operationReceipts: [],
    captures: INITIAL_CAPTURES,
    events: INITIAL_DEFENSE_EVENTS,
    filter: 'ops',
  });

  assert.equal(opsOnly.length, 1);
  assert.equal(opsOnly[0].category, 'ops');
});
