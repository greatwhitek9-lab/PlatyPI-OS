/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { CaptureRecord } from '../data/seedData.ts';
import {
  deriveDefenseEventFromCapture,
  routeCaptureToGotchiSquad,
} from './gotchiCaptureRewardEngine.ts';

function makeCap(overrides: Partial<CaptureRecord>): CaptureRecord {
  return {
    id: 'cap-test-1',
    filename: 'sample.pcap',
    folder: '/captures/wifi',
    protocol: 'Wi-Fi',
    summary: 'Routine capture',
    timestamp: '12:00',
    sizeBytes: 128,
    frequency: '2.4 GHz',
    sourceLabel: 'Test Source',
    framePreview: '',
    wiresharkFilter: 'wlan',
    educationalNotes: '',
    ...overrides,
  };
}

test('routeCaptureToGotchiSquad routes BLE captures to Koalagotchi lead with assist XP', () => {
  const result = routeCaptureToGotchiSquad(
    makeCap({ protocol: 'BLE', filename: 'koalagotchi_ble.pcap', summary: 'GATT inspection' })
  );
  assert.equal(result.domainLabel, 'Bluetooth & Audio');
  assert.equal(result.awards[0].companionId, 'koalagotchi');
  assert.equal(result.awards[0].xp, 20);
  assert.equal(result.awards[1].companionId, 'platygotchi');
  assert.match(result.summaryText, /Koalagotchi \+20 XP/);
});

test('routeCaptureToGotchiSquad routes threat Wi-Fi and network captures to Gatorgotchi/CassoGotchi', () => {
  const deauth = routeCaptureToGotchiSquad(
    makeCap({ summary: 'Detected deauth flood burst on ch 6' })
  );
  assert.equal(deauth.awards[0].companionId, 'platygotchi');
  assert.equal(deauth.awards[1].companionId, 'gatorgotchi');

  const net = routeCaptureToGotchiSquad(
    makeCap({ protocol: 'Wi-Fi', filename: 'vlan_arp.pcap', summary: 'ARP table conflict check' })
  );
  assert.equal(net.awards[0].companionId, 'cassogotchi');
  assert.equal(net.awards[1].companionId, 'gatorgotchi');
});

test('routeCaptureToGotchiSquad routes firmware captures to Wombatgotchi & Echidnagotchi', () => {
  const fw = routeCaptureToGotchiSquad(
    makeCap({ protocol: 'SDR', filename: 'router_squashfs.bin', summary: 'Firmware image triage' })
  );
  assert.equal(fw.awards[0].companionId, 'wombatgotchi');
  assert.equal(fw.awards[1].companionId, 'echidnagotchi');
});

test('deriveDefenseEventFromCapture emits real advisories only when risk keywords exist', () => {
  assert.equal(deriveDefenseEventFromCapture(makeCap({ summary: 'Normal beacon sweep' })), null);

  const deauthEvt = deriveDefenseEventFromCapture(
    makeCap({ summary: 'Spike of deauth frames on office AP' })
  );
  assert.ok(deauthEvt);
  assert.equal(deauthEvt.severity, 'Alert');

  const openEvt = deriveDefenseEventFromCapture(
    makeCap({ summary: 'Connected to open Wi-Fi hotspot in cafe' })
  );
  assert.ok(openEvt);
  assert.equal(openEvt.severity, 'Advisory');
});
