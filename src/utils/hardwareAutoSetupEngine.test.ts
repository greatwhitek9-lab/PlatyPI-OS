/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriverInstallPlanForProfile,
  buildHardwareModeSetupScript,
  HARDWARE_SETUP_PROFILES,
  matchProfileInBusLines,
  parseHciconfigOutput,
  parseIwDevOutput,
  resolveSetupProfileForItem,
} from './hardwareAutoSetupEngine.ts';
import { HARDWARE_INVENTORY_CATEGORIES } from './hardwareInventoryEngine.ts';

test('every catalog hardware item has a mapped auto-setup profile with safe modes', () => {
  for (const cat of HARDWARE_INVENTORY_CATEGORIES) {
    for (const item of cat.items) {
      const profile = HARDWARE_SETUP_PROFILES[item.id];
      assert.ok(profile, `Missing auto-setup profile for ${item.id}`);
      assert.ok(profile.availableModes.length >= 1, `No modes for ${item.id}`);
      assert.ok(
        profile.availableModes.some((m) => m.id === profile.defaultMode),
        `defaultMode ${profile.defaultMode} missing from availableModes for ${item.id}`
      );
    }
  }
});

test('parseIwDevOutput strictly parses valid wireless interfaces and ignores unsafe names', () => {
  const sample = `
phy#1
  Interface wlan1
    ifindex 4
    wdev 0x100000001
    addr aa:bb:cc:dd:ee:ff
    type monitor
phy#0
  Interface wlan0
    type managed
  Interface bad;rm -rf /
    type managed
`;
  const parsed = parseIwDevOutput(sample);
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], { name: 'wlan1', phy: 'phy1', type: 'monitor' });
  assert.deepEqual(parsed[1], { name: 'wlan0', phy: 'phy0', type: 'managed' });
});

test('parseHciconfigOutput detects UP vs DOWN Bluetooth adapters accurately', () => {
  const sample = `
hci1: Type: Primary  Bus: USB
  BD Address: 00:1A:7D:DA:71:13  ACL MTU: 310:10
  UP RUNNING PSCAN
hci0: Type: Primary  Bus: UART
  BD Address: DC:A6:32:01:02:03
  DOWN
`;
  const parsed = parseHciconfigOutput(sample);
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], { name: 'hci1', isUp: true });
  assert.deepEqual(parsed[1], { name: 'hci0', isUp: false });
});

test('matchProfileInBusLines returns detected=false when hardware is absent (zero false positives)', () => {
  const profile = resolveSetupProfileForItem('wifi-rtl8812au');
  const unrelatedUsb = ['Bus 001 Device 002: ID 046d:c52b Logitech, Inc. Unifying Receiver'];
  const miss = matchProfileInBusLines(profile, unrelatedUsb, []);
  assert.equal(miss.detected, false);
  assert.equal(miss.via, 'none');
  assert.equal(miss.matchedLine, null);

  const realUsb = ['Bus 002 Device 004: ID 0bda:8812 Realtek Semiconductor Corp. RTL8812AU'];
  const hit = matchProfileInBusLines(profile, realUsb, []);
  assert.equal(hit.detected, true);
  assert.equal(hit.via, 'usb');
  assert.match(hit.matchedLine ?? '', /0bda:8812/);
});

test('buildDriverInstallPlanForProfile and buildHardwareModeSetupScript produce safe scripts', () => {
  const profile = resolveSetupProfileForItem('wifi-rtl8812au');
  const plan = buildDriverInstallPlanForProfile(
    profile,
    'kali-debian',
    ['88XXau'],
    ['realtek-rtl88xxau-dkms']
  );
  assert.ok(plan);
  assert.equal(plan.driverId, 'rtl8812au-8821au');
  assert.ok(plan.packages.length > 0);
  assert.match(plan.installCommandSummary, /apt-get/);

  const script = buildHardwareModeSetupScript({
    profile,
    mode: profile.availableModes[0],
    interfaceName: 'wlan1',
    driverPlan: plan,
  });
  assert.match(script.filename, /wifi-rtl8812au-monitor\.sh$/);
  assert.match(script.content, /iw dev "\$IFACE" set type monitor/);
  assert.match(script.commandPreview, /wlan1/);
});

test('custom hardware item fallback safely resolves modes without throwing', () => {
  const profile = resolveSetupProfileForItem({
    id: 'custom-wifi-123',
    name: 'Panda PAU09 Dual Band',
    chipset: 'RT5572',
    category: 'wifi',
  });
  assert.equal(profile.defaultMode, 'monitor');
  assert.equal(profile.availableModes.length, 3);
  assert.deepEqual(
    profile.availableModes.map((m) => m.id),
    ['monitor', 'managed', 'promiscuous']
  );
});

test('isModeAvailableForProfile accurately assesses monitor, regular, and promiscuous mode', async () => {
  const { isModeAvailableForProfile } = await import('./hardwareAutoSetupEngine.ts');
  const wifiProfile = { itemId: 'wifi-rtl8812au', category: 'wifi' as const, chipset: 'RTL8812AU' };
  assert.equal(isModeAvailableForProfile(wifiProfile, 'monitor', 'linux').available, true);
  assert.equal(isModeAvailableForProfile(wifiProfile, 'managed', 'linux').available, true);
  assert.equal(isModeAvailableForProfile(wifiProfile, 'promiscuous', 'linux').available, true);
  assert.equal(isModeAvailableForProfile(wifiProfile, 'monitor', 'darwin').available, false);

  const bleDongle = { itemId: 'ble-csr40', category: 'ble' as const, chipset: 'CSR8510' };
  assert.equal(isModeAvailableForProfile(bleDongle, 'hci-up', 'linux').available, true);
  assert.equal(isModeAvailableForProfile(bleDongle, 'passive-ble', 'linux').available, true);
  const csrPromisc = isModeAvailableForProfile(bleDongle, 'promiscuous', 'linux');
  assert.equal(csrPromisc.available, false);
  assert.match(csrPromisc.reason ?? '', /Ubertooth One/i);

  const ubertooth = { itemId: 'ble-ubertooth', category: 'ble' as const, chipset: 'CC2400' };
  assert.equal(isModeAvailableForProfile(ubertooth, 'promiscuous', 'linux').available, true);
});

test('detectAndConfigureHardwareItem strictly reports Device not found when USB adapter is absent', async () => {
  const { detectAndConfigureHardwareItem } = await import('./hardwareAutoSetupServer.ts');
  const res = await detectAndConfigureHardwareItem({
    itemId: 'wifi-rtl8812au',
    requestedMode: 'monitor',
    executeModeSwitch: true,
    confirmedDriverInstall: false,
  });
  assert.equal(res.ok, true);
  assert.equal(res.detected, false);
  assert.equal(res.modeApplied, false);
  assert.match(res.message, /^Device not found/i);
  assert.doesNotMatch(res.message, /Device connected|Device found/i);
  assert.equal(res.steps.find((s) => s.id === 'detect')?.status, 'error');
});

test('ble-heltec-t114 profile is configured for passive-ble mode and resolves safely', () => {
  const profile = resolveSetupProfileForItem('ble-heltec-t114');
  assert.equal(profile.itemId, 'ble-heltec-t114');
  assert.equal(profile.category, 'ble');
  assert.equal(profile.defaultMode, 'passive-ble');
  assert.match(profile.displayName, /Heltec T114/i);
  assert.match(profile.chipset, /nRF52840/i);
  assert.ok(profile.usbMatchHints.includes('platypus'));
  assert.ok(profile.usbMatchHints.includes('naughty'));
});

test('scanAllHostAttachedHardware returns array of results on host bus scan without errors', async () => {
  const { scanAllHostAttachedHardware } = await import('./hardwareAutoSetupServer.ts');
  const results = await scanAllHostAttachedHardware({ targetOs: 'pi-os' });
  assert.ok(Array.isArray(results));
});

test('sdr-pandwarf profile matches CC1111 USB IDs and defaults to passive Sub-1 GHz inspection', () => {
  const profile = resolveSetupProfileForItem('sdr-pandwarf');
  assert.equal(profile.itemId, 'sdr-pandwarf');
  assert.equal(profile.driverId, 'pandwarf-cc1111');
  assert.equal(profile.category, 'sdr');
  assert.equal(profile.defaultMode, 'subghz-rx-audit');

  const hit = matchProfileInBusLines(
    profile,
    ['Bus 001 Device 007: ID 1d50:60ff OpenMoko, Inc. PandwaRF'],
    []
  );
  assert.equal(hit.detected, true);
  assert.equal(hit.via, 'usb');

  const fallback = resolveSetupProfileForItem({
    id: 'custom-pandwarf',
    name: 'PandwaRF Marauder',
    chipset: 'TI CC1111',
    category: 'sdr',
  });
  assert.equal(fallback.driverId, 'pandwarf-cc1111');
});

