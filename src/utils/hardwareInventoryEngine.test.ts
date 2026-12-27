/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HARDWARE_INVENTORY_CATEGORIES,
  computeSuggestedActions,
  derivePhysicalAdaptersFromInventory,
  getAllItemsForCategory,
  type SavedHardwareInventoryState,
} from './hardwareInventoryEngine';

test('hardware inventory categories are defined and structured', () => {
  assert.ok(Array.isArray(HARDWARE_INVENTORY_CATEGORIES));
  assert.ok(HARDWARE_INVENTORY_CATEGORIES.length >= 5);
  const wifiCat = HARDWARE_INVENTORY_CATEGORIES.find((c) => c.categoryId === 'wifi');
  const bleCat = HARDWARE_INVENTORY_CATEGORIES.find((c) => c.categoryId === 'ble');
  assert.ok(wifiCat);
  assert.ok(bleCat);
  assert.ok(wifiCat.items.length >= 5);
  assert.ok(bleCat.items.length >= 4);
});

test('computeSuggestedActions returns default recommendation when empty', () => {
  const state: SavedHardwareInventoryState = {
    enabledCategories: {},
    ownedItemIds: {},
    notes: '',
    updatedAt: new Date().toISOString(),
  };
  const suggestions = computeSuggestedActions(state);
  assert.ok(suggestions.length > 0);
  assert.equal(suggestions[0].id, 'sug-default');
});

test('computeSuggestedActions recommends WiFi tools only when category Yes AND RTL8812AU is owned', () => {
  const disabledState: SavedHardwareInventoryState = {
    enabledCategories: { wifi: false },
    ownedItemIds: { 'wifi-rtl8812au': true },
    notes: '',
    updatedAt: new Date().toISOString(),
  };
  assert.equal(
    computeSuggestedActions(disabledState).some((s) => s.id === 'sug-wifi-monitor'),
    false
  );

  const enabledState: SavedHardwareInventoryState = {
    enabledCategories: { wifi: true },
    ownedItemIds: { 'wifi-rtl8812au': true },
    notes: 'Testing rig',
    updatedAt: new Date().toISOString(),
  };
  const suggestions = computeSuggestedActions(enabledState);
  const wifiSug = suggestions.find((s) => s.id === 'sug-wifi-monitor');
  assert.ok(wifiSug);
  assert.equal(wifiSug.priority, 'high');
});

test('computeSuggestedActions recommends BLE tools when Ubertooth is owned', () => {
  const state: SavedHardwareInventoryState = {
    enabledCategories: { ble: true },
    ownedItemIds: { 'ble-ubertooth': true },
    notes: '',
    updatedAt: new Date().toISOString(),
  };
  const suggestions = computeSuggestedActions(state);
  const bleSug = suggestions.find((s) => s.id === 'sug-ble-sniff');
  assert.ok(bleSug);
  assert.equal(bleSug.triggeredByHardwareName, 'Ubertooth One');
});

test('derivePhysicalAdaptersFromInventory accurately gates adapters by Yes/No and checked versions', () => {
  const emptyAdapters = derivePhysicalAdaptersFromInventory({
    enabledCategories: {},
    ownedItemIds: {},
    notes: '',
    updatedAt: new Date().toISOString(),
  });
  assert.equal(emptyAdapters.wifiAdapterBound, false);
  assert.equal(emptyAdapters.bleUbertoothConnected, false);
  assert.equal(emptyAdapters.sdrHackRfConnected, false);
  assert.equal(emptyAdapters.loraNodeConnected, false);

  const populated = derivePhysicalAdaptersFromInventory({
    enabledCategories: { wifi: true, ble: true, sdr: true },
    ownedItemIds: {
      'wifi-ar9271': true,
      'ble-ubertooth': true,
      'sdr-heltect114': true,
      'sdr-hackrf': true,
    },
    notes: '',
    updatedAt: new Date().toISOString(),
  });
  assert.equal(populated.wifiAdapterBound, true);
  assert.equal(populated.bleUbertoothConnected, true);
  assert.equal(populated.sdrHackRfConnected, true);
  assert.equal(populated.loraNodeConnected, true);
  assert.equal(populated.activeAdapterNames.length, 4);
});

test('getAllItemsForCategory appends custom items for matching category', () => {
  const state: SavedHardwareInventoryState = {
    enabledCategories: { ble: true },
    ownedItemIds: { 'custom-ble-1': true },
    customItems: [
      {
        id: 'custom-ble-1',
        name: 'Custom BLE Sniffer Pro',
        chipset: 'nRF5340',
        category: 'ble',
        description: 'User added dongle',
        recommendedLabTab: 'ble-audio',
        recommendedLabLabel: 'BLE Audio Lab',
        isCustom: true,
      },
    ],
    notes: '',
    updatedAt: new Date().toISOString(),
  };
  const bleItems = getAllItemsForCategory('ble', state);
  assert.ok(bleItems.some((i) => i.id === 'custom-ble-1'));
  const derived = derivePhysicalAdaptersFromInventory(state);
  assert.equal(derived.bleAdapterConnected, true);
});

test('Heltec T114 Platypus/Naughty Platypus BLE Dongle is in BLE category and triggers sniffing recommendations', () => {
  const bleCat = HARDWARE_INVENTORY_CATEGORIES.find((c) => c.categoryId === 'ble');
  assert.ok(bleCat);
  const t114 = bleCat.items.find((i) => i.id === 'ble-heltec-t114');
  assert.ok(t114, 'ble-heltec-t114 must be present in Bluetooth & BLE items');
  assert.match(t114.name, /Platypus/i);
  assert.match(t114.chipset, /nRF52840/i);

  const state: SavedHardwareInventoryState = {
    enabledCategories: { ble: true },
    ownedItemIds: { 'ble-heltec-t114': true },
    notes: '',
    updatedAt: new Date().toISOString(),
  };
  const suggestions = computeSuggestedActions(state);
  const bleSug = suggestions.find((s) => s.id === 'sug-ble-sniff');
  assert.ok(bleSug);
  assert.match(bleSug.triggeredByHardwareName, /Heltec T114/i);

  const adapters = derivePhysicalAdaptersFromInventory(state);
  assert.equal(adapters.bleUbertoothConnected, true);
  assert.equal(adapters.bleAdapterConnected, true);
});

test('PandwaRF is registered in SDR/Sub-GHz category and triggers authorized Sub-GHz inspection recommendation', () => {
  const sdrCat = HARDWARE_INVENTORY_CATEGORIES.find((c) => c.categoryId === 'sdr');
  assert.ok(sdrCat);
  const pandwarf = sdrCat.items.find((i) => i.id === 'sdr-pandwarf');
  assert.ok(pandwarf, 'sdr-pandwarf must be present in SDR & Sub-GHz items');
  assert.match(pandwarf.name, /PandwaRF/i);
  assert.match(pandwarf.chipset, /CC1111/i);

  const state: SavedHardwareInventoryState = {
    enabledCategories: { sdr: true },
    ownedItemIds: { 'sdr-pandwarf': true },
    notes: '',
    updatedAt: new Date().toISOString(),
  };
  const suggestions = computeSuggestedActions(state);
  const radarSug = suggestions.find((s) => s.id === 'sug-radar');
  assert.ok(radarSug);
  assert.match(radarSug.triggeredByHardwareName, /PandwaRF/i);
  assert.match(radarSug.description, /udev|1d50:60ff/i);
  assert.match(radarSug.recommendedCliCommand ?? '', /1d50/);

  const adapters = derivePhysicalAdaptersFromInventory(state);
  assert.equal(adapters.sdrHackRfConnected, true);
});

