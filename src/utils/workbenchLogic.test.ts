import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLevelFromXp,
  computeCompanionStats,
  computeDefenseReadiness,
  containsRestrictedOffensiveIntent,
  countEquippedTier2Gear,
  decodeHexToUtf8AndDecimal,
  filterCaptures,
  formatCaptureExport,
  getEvolutionStage,
  matchDefensiveTemplate,
  parseWorkspaceBackup,
  serializeWorkspaceBackup,
} from './workbenchLogic';
import {
  COMPANION_PROFILES,
  INITIAL_CAPTURES,
  INITIAL_DEFENSE_CHECKLIST,
  INITIAL_DEFENSE_EVENTS,
  INITIAL_EQUIPPED_GEAR,
  type CaptureRecord,
  type DefenseEvent,
} from '../data/seedData';

test('calculateLevelFromXp computes progressive level thresholds accurately', () => {
  assert.deepEqual(calculateLevelFromXp(0), {
    level: 1,
    currentLevelXp: 0,
    nextLevelXp: 120,
    progressPercent: 0,
  });
  // Level 1 needs 120, Level 2 needs 160 (total 280) -> 300 XP is Level 3 with 20/200
  assert.deepEqual(calculateLevelFromXp(300), {
    level: 3,
    currentLevelXp: 20,
    nextLevelXp: 200,
    progressPercent: 10,
  });
  assert.equal(calculateLevelFromXp(-50).level, 1);
});

test('getEvolutionStage respects explicit unlockedStage and higher tightened XP milestones', () => {
  const platy = COMPANION_PROFILES[0];
  // Even with high XP, explicit unlockedStage=1 keeps companion at Stage 1 until gates are met
  const gatedStage1 = getEvolutionStage(platy, 500, 1);
  assert.equal(gatedStage1.current.stage, 1);
  assert.equal(gatedStage1.activeImage, platy.baseImage);
  assert.equal(gatedStage1.next?.stage, 2);

  const stage3 = getEvolutionStage(platy, 650, 3);
  assert.equal(stage3.current.stage, 3);
  assert.equal(stage3.activeImage, platy.apexImage);
  assert.equal(stage3.next?.stage, 4);

  const stage4 = getEvolutionStage(platy, 900, 4);
  assert.equal(stage4.current.stage, 4);
  assert.equal(stage4.activeImage, platy.apexImage);
  assert.equal(stage4.next?.stage, 5);

  const stage5 = getEvolutionStage(platy, 1300, 5);
  assert.equal(stage5.current.stage, 5);
  assert.equal(stage5.activeImage, platy.kaijuImage);
  assert.equal(stage5.next?.stage, 6);

  const stage6 = getEvolutionStage(platy, 1900, 6);
  assert.equal(stage6.current.stage, 6);
  assert.equal(stage6.activeImage, platy.kaijuImage);
  assert.equal(stage6.next, null);
});

test('computeCompanionStats and countEquippedTier2Gear reflect Tier 2 & Tier 3 upgrades and stage 6 bonus', () => {
  const starterStats = computeCompanionStats('platygotchi', 30, INITIAL_EQUIPPED_GEAR.platygotchi, 1);
  assert.equal(countEquippedTier2Gear('platygotchi', INITIAL_EQUIPPED_GEAR.platygotchi), 0);

  const tier2Gear = {
    head: 'platy-head-2',
    rig: 'platy-rig-2',
    module: 'platy-mod-2',
  };
  assert.equal(countEquippedTier2Gear('platygotchi', tier2Gear), 3);

  const tier3Gear = {
    head: 'platy-head-3',
    rig: 'platy-rig-3',
    module: 'platy-mod-3',
  };
  assert.equal(countEquippedTier2Gear('platygotchi', tier3Gear), 3);

  const tier2Stats = computeCompanionStats('platygotchi', 1250, tier2Gear, 4);
  const tier3Stage6Stats = computeCompanionStats('platygotchi', 1900, tier3Gear, 6);
  assert.ok(tier2Stats.analysis > starterStats.analysis);
  assert.ok(tier3Stage6Stats.analysis > tier2Stats.analysis);
  assert.ok(tier3Stage6Stats.wireless > tier2Stats.wireless);
  assert.ok(tier3Stage6Stats.powerRating > tier2Stats.powerRating);
});

test('zero-simulation seed guarantee: initial captures and wireless alerts start empty', () => {
  assert.equal(INITIAL_CAPTURES.length, 0);
  assert.equal(INITIAL_DEFENSE_EVENTS.length, 0);
});

const SAMPLE_TEST_CAPTURES: CaptureRecord[] = [
  {
    id: 'test-cap-wifi-1',
    filename: 'home_ap_beacon_80211.cap',
    folder: '/captures/wifi',
    protocol: 'Wi-Fi',
    frequency: '2.437 GHz (Ch 6)',
    sizeBytes: 42180,
    timestamp: '2026-12-11 08:00',
    sourceLabel: 'Live Host Wi-Fi',
    summary: 'Captured 802.11 management frames',
    educationalNotes: 'Real capture fixture for unit tests.',
    wiresharkFilter: 'wlan.fc.type_subtype == 0x08',
    framePreview: 'Beacon SSID=TestLab',
  },
  {
    id: 'test-cap-sdr-1',
    filename: 'noaa_apt_137mhz.iq',
    folder: '/captures/sdr',
    protocol: 'SDR',
    frequency: '137.100 MHz',
    sizeBytes: 128000,
    timestamp: '2026-12-11 08:05',
    sourceLabel: 'RTL-SDR v4',
    summary: 'NOAA weather downlink IQ',
    educationalNotes: 'Real SDR capture fixture for unit tests.',
    wiresharkFilter: 'frame',
    framePreview: 'IQ 137.100 MHz',
  },
];

test('filterCaptures filters by protocol and search query', () => {
  const wifiOnly = filterCaptures(SAMPLE_TEST_CAPTURES, 'Wi-Fi', '');
  assert.equal(wifiOnly.length, 1);
  assert.ok(wifiOnly.every((c) => c.protocol === 'Wi-Fi'));

  const searchMatches = filterCaptures(SAMPLE_TEST_CAPTURES, 'All', 'noaa');
  assert.equal(searchMatches.length, 1);
  assert.equal(searchMatches[0].protocol, 'SDR');
});

test('formatCaptureExport produces only checked safe formats', () => {
  const sample = [SAMPLE_TEST_CAPTURES[0]];
  const bundle = formatCaptureExport(sample, {
    wiresharkFilter: true,
    jsonLog: false,
    csvTable: true,
    studyReport: false,
  });

  assert.equal(bundle.length, 2);
  assert.equal(bundle[0].filename, 'captures_wireshark_filters.txt');
  assert.ok(bundle[0].content.includes('wlan.fc.type_subtype'));
  assert.equal(bundle[1].filename, 'captures_inventory.csv');
  assert.ok(bundle[1].content.includes('home_ap_beacon_80211.cap'));
});

test('decodeHexToUtf8AndDecimal decodes GATT characteristic hex values', () => {
  const decoded = decodeHexToUtf8AndDecimal('4B 6F 61 6C 61');
  assert.equal(decoded.utf8, 'Koala');
  assert.deepEqual(decoded.decimal, [75, 111, 97, 108, 97]);
  assert.equal(decoded.bitLength, 40);
});

test('matchDefensiveTemplate matches benign goals and redirects offensive requests', () => {
  const fw = matchDefensiveTemplate('check my windows firewall status');
  assert.equal(fw.status, 'matched');
  assert.equal(fw.template?.id, 'tpl-firewall');

  assert.equal(containsRestrictedOffensiveIntent('run wifi deauth attack'), true);
  const redirected = matchDefensiveTemplate('run wifi deauth and crack password with hashcat');
  assert.equal(redirected.status, 'defensive-redirect');
  assert.ok(redirected.notice?.includes('strictly defensive'));
});

test('computeDefenseReadiness computes checklist completion and open alerts', () => {
  const sampleEvents: DefenseEvent[] = [
    {
      id: 'evt-test-1',
      severity: 'Alert',
      title: 'Open AP detected',
      channel: 'Wi-Fi',
      timestamp: '08:10',
      explanation: 'Live scan found an open AP.',
      recommendedAction: 'Avoid unencrypted network.',
      resolved: false,
    },
    {
      id: 'evt-test-2',
      severity: 'Nominal',
      title: 'Resolved check',
      channel: 'BLE',
      timestamp: '08:11',
      explanation: 'Verified personal beacon.',
      recommendedAction: 'No action required.',
      resolved: true,
    },
  ];
  const readiness = computeDefenseReadiness(INITIAL_DEFENSE_CHECKLIST, sampleEvents);
  assert.equal(readiness.totalCount, INITIAL_DEFENSE_CHECKLIST.length);
  assert.equal(readiness.completedCount, 2);
  assert.equal(readiness.openAlerts, 1);
  assert.equal(readiness.resolvedAlerts, 1);
});

test('workspace USB backup serializes and validates round-trip', () => {
  const raw = serializeWorkspaceBackup({
    version: '1.0',
    exportedAt: '2026-12-04T12:00:00Z',
    activeCompanion: 'platygotchi',
    companionXp: {
      platygotchi: 120,
      koalagotchi: 80,
      gatorgotchi: 95,
      dingogotchi: 60,
      echidnagotchi: 70,
      wombatgotchi: 65,
      tassiegotchi: 85,
      cassogotchi: 50,
      netgotchi: 50,
    },
    equippedGear: INITIAL_EQUIPPED_GEAR,
    captures: SAMPLE_TEST_CAPTURES,
    checklist: INITIAL_DEFENSE_CHECKLIST,
    events: INITIAL_DEFENSE_EVENTS,
  });

  const parsed = parseWorkspaceBackup(raw);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.activeCompanion, 'platygotchi');
    assert.equal(parsed.data.captures.length, SAMPLE_TEST_CAPTURES.length);
  }

  const invalid = parseWorkspaceBackup('{bad json');
  assert.equal(invalid.ok, false);
});
