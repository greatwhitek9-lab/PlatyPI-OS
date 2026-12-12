import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildActiveCaptiveCommandBundle,
  CAPTIVE_WIFI_COMMANDS,
  classifyCaptiveWifiCandidate,
  mergeContinuousWifiSweep,
  parsePersistedContinuousState,
  togglePersistentCommandId,
} from './continuousWifiLogic';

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
  assert.ok(CAPTIVE_WIFI_COMMANDS.length >= 4);
});

test('parsePersistedContinuousState restores enabled=true and armed commands safely', () => {
  const saved = JSON.stringify({
    config: {
      enabled: true,
      intervalSec: 5,
      autoSaveToCaptures: true,
      activeCommandIds: ['win-captive-ncsi', 'pi5-nmcli-captive', 'unknown-id'],
    },
    records: [],
    sweepCount: 4,
  });

  const restored = parsePersistedContinuousState(saved);
  assert.equal(restored.config.enabled, true);
  assert.equal(restored.config.intervalSec, 5);
  assert.deepEqual(restored.config.activeCommandIds, ['win-captive-ncsi', 'pi5-nmcli-captive']);
  assert.equal(restored.sweepCount, 4);
});
