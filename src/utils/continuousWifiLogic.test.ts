import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildActiveCaptiveCommandBundle,
  buildWifiBandSweepPlan,
  CAPTIVE_WIFI_COMMANDS,
  classifyCaptiveWifiCandidate,
  filterContinuousRecordsByBands,
  mergeContinuousWifiSweep,
  normalizeWifiBandList,
  parsePersistedContinuousState,
  resolveWifiBandAndFrequency,
  summarizeWifiBandCounts,
  togglePersistentCommandId,
  wifiChannelToFrequencyMhz,
} from './continuousWifiLogic.ts';

test('classifyCaptiveWifiCandidate flags open guest hotspots and unencrypted APs', () => {
  const hotel = classifyCaptiveWifiCandidate('Marriott_Guest_WiFi', 'Open');
  assert.equal(hotel.status, 'likely-captive');

  const openOnly = classifyCaptiveWifiCandidate('CoffeeShop5G', 'None');
  assert.equal(openOnly.status, 'open-unencrypted');

  const secured = classifyCaptiveWifiCandidate('OutbackLab-5G', 'WPA3-Personal');
  assert.equal(secured.status, 'standard-secured');
});

test('mergeContinuousWifiSweep deduplicates BSSIDs, tracks peak RSSI, and sorts captive APs first', () => {
  const sweep1 = mergeContinuousWifiSweep(
    [],
    [
      {
        label: 'HomeWPA3',
        identifier: 'aa:bb:cc:11:22:33',
        securityOrClass: 'WPA3-Personal',
        band: '5 GHz',
        channelOrUuid: 'CH 36',
        rssiDbm: -50,
      },
      {
        label: 'Airport_Free_WiFi',
        identifier: 'dd:ee:ff:44:55:66',
        securityOrClass: 'Open',
        band: '2.4 GHz',
        channelOrUuid: 'CH 6',
        rssiDbm: -68,
      },
    ],
    '2026-12-05T15:30:00.000Z'
  );

  assert.equal(sweep1.records.length, 2);
  assert.equal(sweep1.newlyDiscovered.length, 2);
  assert.equal(sweep1.captiveCount, 1);
  // Captive hotspot sorted first
  assert.equal(sweep1.records[0].ssid, 'Airport_Free_WiFi');
  assert.equal(sweep1.records[0].captiveStatus, 'likely-captive');

  const sweep2 = mergeContinuousWifiSweep(
    sweep1.records,
    [
      {
        label: 'Airport_Free_WiFi',
        identifier: 'DD:EE:FF:44:55:66',
        securityOrClass: 'Open',
        band: '2.4 GHz',
        channelOrUuid: 'CH 6',
        rssiDbm: -59,
      },
    ],
    '2026-12-05T15:30:10.000Z'
  );

  assert.equal(sweep2.records.length, 2);
  assert.equal(sweep2.newlyDiscovered.length, 0);
  assert.equal(sweep2.records[0].seenCount, 2);
  assert.equal(sweep2.records[0].peakRssiDbm, -59);
});

test('togglePersistentCommandId and buildActiveCaptiveCommandBundle preserve ON/OFF command state', () => {
  const initial = ['win-continuous-bssid'];
  const added = togglePersistentCommandId(initial, 'tshark-captive-watch');
  assert.deepEqual(added, ['win-continuous-bssid', 'tshark-captive-watch']);

  const removed = togglePersistentCommandId(added, 'win-continuous-bssid');
  assert.deepEqual(removed, ['tshark-captive-watch']);

  const bundle = buildActiveCaptiveCommandBundle(removed);
  assert.match(bundle, /tshark -i 1/);
  assert.doesNotMatch(bundle, /netsh wlan show networks/);

  const emptyBundle = buildActiveCaptiveCommandBundle([]);
  assert.match(emptyBundle, /No captive Wi-Fi commands are currently toggled ON/);
  assert.ok(CAPTIVE_WIFI_COMMANDS.some((c) => c.id === 'openwrt-triband-sweep'));
});

test('parsePersistedContinuousState restores enabled=true, sweepBands, and armed commands safely', () => {
  const saved = JSON.stringify({
    config: {
      enabled: true,
      intervalSec: 5,
      autoSaveToCaptures: true,
      activeCommandIds: ['win-captive-ncsi', 'pi5-nmcli-captive', 'unknown-id'],
      sweepBands: ['5ghz', '6ghz'],
      pscOnly6Ghz: false,
      includeDfs5Ghz: false,
    },
    records: [],
    sweepCount: 4,
  });

  const restored = parsePersistedContinuousState(saved);
  assert.equal(restored.config.enabled, true);
  assert.equal(restored.config.intervalSec, 5);
  assert.deepEqual(restored.config.activeCommandIds, ['win-captive-ncsi', 'pi5-nmcli-captive']);
  assert.deepEqual(restored.config.sweepBands, ['5ghz', '6ghz']);
  assert.equal(restored.config.pscOnly6Ghz, false);
  assert.equal(restored.config.includeDfs5Ghz, false);
  assert.equal(restored.sweepCount, 4);
});

test('5 GHz and 6 GHz channel frequency resolution and sweep plan generation work accurately', () => {
  assert.equal(wifiChannelToFrequencyMhz(36, '5ghz'), 5180);
  assert.equal(wifiChannelToFrequencyMhz(149, '5ghz'), 5745);
  assert.equal(wifiChannelToFrequencyMhz(37, '6ghz'), 6135);
  assert.equal(wifiChannelToFrequencyMhz(229, '6ghz'), 7095);

  const res6e = resolveWifiBandAndFrequency({ channel: 5, bandHint: '6 GHz' });
  assert.equal(res6e.bandId, '6ghz');
  assert.equal(res6e.bandLabel, '6 GHz');
  assert.equal(res6e.frequencyMhz, 5975);

  assert.deepEqual(normalizeWifiBandList('5,6e'), ['5ghz', '6ghz']);

  const pscPlan = buildWifiBandSweepPlan(['5ghz', '6ghz'], {
    pscOnly6Ghz: true,
    includeDfs5Ghz: false,
    interfaceName: 'phy0-ap0',
  });
  assert.equal(pscPlan.bandBreakdown['2.4ghz'], 0);
  assert.equal(pscPlan.bandBreakdown['5ghz'], 12);
  assert.equal(pscPlan.bandBreakdown['6ghz'], 15);
  assert.match(pscPlan.iwScanCommand, /^iw dev phy0-ap0 scan freq /);
  assert.ok(pscPlan.frequenciesMhz.includes(5180));
  assert.ok(pscPlan.frequenciesMhz.includes(6135));
  assert.ok(!pscPlan.frequenciesMhz.includes(5260)); // DFS excluded

  const fullPlan = buildWifiBandSweepPlan(['5ghz', '6ghz'], {
    pscOnly6Ghz: false,
    includeDfs5Ghz: true,
  });
  assert.equal(fullPlan.bandBreakdown['5ghz'], 28);
  assert.equal(fullPlan.bandBreakdown['6ghz'], 59);
});

test('mergeContinuousWifiSweep filters by allowedBands and summarizes counts across 2.4/5/6 GHz', () => {
  const merged = mergeContinuousWifiSweep(
    [],
    [
      { label: 'Legacy24', identifier: '00:11:22:33:44:01', band: '2.4 GHz', channelOrUuid: 'CH 1', rssiDbm: -60 },
      { label: 'Office5G', identifier: '00:11:22:33:44:02', band: '5 GHz', channelOrUuid: 'CH 149', rssiDbm: -55 },
      { label: 'Fast6E', identifier: '00:11:22:33:44:03', band: '6 GHz', channelOrUuid: 'CH 37', frequencyMhz: 6135, rssiDbm: -52 },
    ],
    '2026-12-27T14:50:00.000Z',
    ['5ghz', '6ghz']
  );

  assert.equal(merged.records.length, 2);
  assert.deepEqual(merged.bandCounts, { '2.4ghz': 0, '5ghz': 1, '6ghz': 1 });
  const counts = summarizeWifiBandCounts(merged.records);
  assert.equal(counts['6ghz'], 1);
  assert.equal(filterContinuousRecordsByBands(merged.records, ['6ghz']).length, 1);
});
