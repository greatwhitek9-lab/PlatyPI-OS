/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHardwareManagerItems,
  classifyWebUsbDevice,
  getHardwareManagerSnapshot,
  mergeDetectedAdaptersIntoInventory,
  setHardwareManagerMinimized,
  setHardwareManagerOpen,
  setHardwareManagerSelectedItem,
} from './hardwareManagerLogic.ts';
import {
  createEmptyHardwareInventory,
  HARDWARE_INVENTORY_CATEGORIES,
  type HardwareItemDefinition,
} from './hardwareInventoryEngine.ts';
import type { HardwareAutoSetupResult } from './hardwareAutoSetupEngine.ts';

test('hardwareManager window state toggles open, minimized, and selected item correctly', () => {
  const initial = getHardwareManagerSnapshot();
  assert.equal(typeof initial.isOpen, 'boolean');

  setHardwareManagerOpen(true, 'wifi-rtl8812au', { isAutoOpened: true });
  const openSnap = getHardwareManagerSnapshot();
  assert.equal(openSnap.isOpen, true);
  assert.equal(openSnap.isMinimized, false);
  assert.equal(openSnap.selectedItemId, 'wifi-rtl8812au');
  assert.equal(openSnap.lastAutoOpenedAdapterId, 'wifi-rtl8812au');

  setHardwareManagerMinimized(true);
  const minSnap = getHardwareManagerSnapshot();
  assert.equal(minSnap.isMinimized, true);

  setHardwareManagerSelectedItem('ble-ubertooth');
  const selSnap = getHardwareManagerSnapshot();
  assert.equal(selSnap.selectedItemId, 'ble-ubertooth');

  setHardwareManagerOpen(false);
  const closedSnap = getHardwareManagerSnapshot();
  assert.equal(closedSnap.isOpen, false);
});

test('classifyWebUsbDevice matches known catalog adapter by VID:PID', () => {
  const allCatalog = HARDWARE_INVENTORY_CATEGORIES.flatMap((c) => c.items);
  const rtl8812Device = {
    vendorId: 0x0bda,
    productId: 0x8812,
    productName: 'Realtek 802.11ac NIC',
    manufacturerName: 'Realtek',
  };

  const match = classifyWebUsbDevice(rtl8812Device, allCatalog);
  assert.equal(match.isCatalogMatch, true);
  assert.equal(match.item.id, 'wifi-rtl8812au');
  assert.equal(match.item.category, 'wifi');
});

test('classifyWebUsbDevice generates valid unlisted item for unknown BLE dongle', () => {
  const allCatalog = HARDWARE_INVENTORY_CATEGORIES.flatMap((c) => c.items);
  const unknownBle = {
    vendorId: 0x1234,
    productId: 0x5678,
    productName: 'Custom Low-Energy Bluetooth Dongle',
    manufacturerName: 'GenericMaker',
  };

  const unlisted = classifyWebUsbDevice(unknownBle, allCatalog);
  assert.equal(unlisted.isCatalogMatch, false);
  assert.equal(unlisted.item.category, 'ble');
  assert.match(unlisted.item.id, /^webusb-1234-5678$/);
  assert.match(unlisted.item.name, /Custom Low-Energy Bluetooth Dongle/);
});

test('mergeDetectedAdaptersIntoInventory automatically enables category and checklist', () => {
  const initial = createEmptyHardwareInventory();
  assert.equal(initial.enabledCategories['wifi'], undefined);
  assert.equal(initial.ownedItemIds['wifi-rtl8812au'], undefined);

  const mockRes: HardwareAutoSetupResult = {
    ok: true,
    itemId: 'wifi-rtl8812au',
    displayName: 'Alfa AWUS036ACH',
    chipset: 'RTL8812AU',
    category: 'wifi',
    state: 'detected-ready',
    detected: true,
    detectedVia: 'usb',
    matchedDeviceLine: 'Bus 001 Device 004: ID 0bda:8812 Realtek',
    interfaceName: 'wlan1',
    currentMode: 'monitor',
    targetMode: 'monitor',
    targetModeLabel: 'Monitor',
    modeApplied: true,
    needsElevation: false,
    driverStatus: 'installed',
    needsDriverConfirmation: false,
    driverInstallPlan: null,
    hostPlatform: 'linux',
    hostSupportsDirectUsb: true,
    isElevated: true,
    message: 'Active in monitor mode',
    steps: [],
    setupScriptFilename: 'setup.sh',
    setupScriptContent: '#!/bin/bash',
    modeCommandPreview: 'sudo iw dev wlan1 set type monitor',
    checkedAt: new Date().toISOString(),
  };

  const { updatedInventory, newlyAddedItems } = mergeDetectedAdaptersIntoInventory(initial, [
    mockRes,
  ]);

  assert.equal(updatedInventory.enabledCategories['wifi'], true);
  assert.equal(updatedInventory.ownedItemIds['wifi-rtl8812au'], true);
  assert.equal(newlyAddedItems.length, 1);
  assert.equal(newlyAddedItems[0].id, 'wifi-rtl8812au');

  // Second merge with same item returns empty newlyAddedItems (no duplicates)
  const second = mergeDetectedAdaptersIntoInventory(updatedInventory, [mockRes]);
  assert.equal(second.newlyAddedItems.length, 0);
});

test('buildHardwareManagerItems places physically connected adapters first with valid mode controls', () => {
  const inv = createEmptyHardwareInventory();
  inv.enabledCategories['wifi'] = true;
  inv.ownedItemIds['wifi-rtl8812au'] = true;
  inv.ownedItemIds['wifi-ar9271'] = true;

  const mockStatuses: Record<string, HardwareAutoSetupResult> = {
    'wifi-rtl8812au': {
      ok: true,
      itemId: 'wifi-rtl8812au',
      displayName: 'Alfa AWUS036ACH',
      chipset: 'RTL8812AU',
      category: 'wifi',
      state: 'detected-ready',
      detected: true,
      detectedVia: 'usb',
      matchedDeviceLine: 'Bus 001 Device 004: ID 0bda:8812',
      interfaceName: 'wlan1',
      currentMode: 'monitor',
      targetMode: 'monitor',
      targetModeLabel: 'Monitor',
      modeApplied: true,
      needsElevation: false,
      driverStatus: 'installed',
      needsDriverConfirmation: false,
      driverInstallPlan: null,
      hostPlatform: 'linux',
      hostSupportsDirectUsb: true,
      isElevated: true,
      message: 'Active in monitor mode',
      steps: [],
      setupScriptFilename: 'setup.sh',
      setupScriptContent: '',
      modeCommandPreview: 'iw dev wlan1 info',
      checkedAt: new Date().toISOString(),
      officialDriverUrl: 'https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS036ACH/Windows',
    },
  };

  const entries = buildHardwareManagerItems(inv, mockStatuses, 'linux');
  assert.ok(entries.length >= 2);
  const first = entries[0];
  assert.equal(first.item.id, 'wifi-rtl8812au');
  assert.equal(first.isPhysicallyConnected, true);
  assert.equal(first.interfaceName, 'wlan1');
  assert.equal(first.currentMode, 'monitor');
  assert.equal(
    first.officialDriverUrl,
    'https://files.alfa.com.tw/?dir=%5B1%5D%20WiFi%20USB%20adapter/AWUS036ACH/Windows'
  );

  // Check mode options (Monitor, Regular, Promiscuous)
  const modeIds = first.modeOptions.map((m) => m.id);
  assert.ok(modeIds.includes('monitor'));
  assert.ok(modeIds.includes('managed'));
  assert.ok(modeIds.includes('promiscuous'));

  const monitorOpt = first.modeOptions.find((m) => m.id === 'monitor');
  assert.ok(monitorOpt);
  assert.equal(monitorOpt.available, true);
  assert.equal(monitorOpt.isActive, true);

  const promiscOpt = first.modeOptions.find((m) => m.id === 'promiscuous');
  assert.ok(promiscOpt);
  assert.equal(promiscOpt.available, true);
  assert.equal(promiscOpt.shortLabel, 'Promiscuous');
});
