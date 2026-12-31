/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  HARDWARE_INVENTORY_CATEGORIES,
  getAllItemsForCategory,
  type HardwareCategoryId,
  type HardwareItemDefinition,
  type SavedHardwareInventoryState,
} from './hardwareInventoryEngine.ts';
import {
  getDriverById,
} from './driverManagerEngine.ts';
import {
  HARDWARE_SETUP_PROFILES,
  isModeAvailableForProfile,
  resolveSetupProfileForItem,
  type HardwareAutoSetupProfile,
  type HardwareAutoSetupResult,
  type HardwareTaskModeId,
} from './hardwareAutoSetupEngine.ts';

export const PLATYPI_HARDWARE_MANAGER_STORAGE_KEY = 'platypi_hardware_manager_window_v1';
export const PLATYPI_HARDWARE_MANAGER_CHANGED_EVENT = 'platypi:hardware-manager-changed';

export interface HardwareManagerWindowState {
  isOpen: boolean;
  isMinimized: boolean;
  selectedItemId: string | null;
  lastAutoOpenedAdapterId: string | null;
}

let cachedManagerState: HardwareManagerWindowState = {
  isOpen: false,
  isMinimized: false,
  selectedItemId: null,
  lastAutoOpenedAdapterId: null,
};

export function getHardwareManagerSnapshot(): HardwareManagerWindowState {
  if (typeof window === 'undefined') return cachedManagerState;
  try {
    const raw = window.localStorage.getItem(PLATYPI_HARDWARE_MANAGER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        cachedManagerState = {
          isOpen: Boolean(parsed.isOpen),
          isMinimized: Boolean(parsed.isMinimized),
          selectedItemId: typeof parsed.selectedItemId === 'string' ? parsed.selectedItemId : null,
          lastAutoOpenedAdapterId:
            typeof parsed.lastAutoOpenedAdapterId === 'string'
              ? parsed.lastAutoOpenedAdapterId
              : null,
        };
      }
    }
  } catch {
    // Ignore storage parsing error
  }
  return cachedManagerState;
}

function persistHardwareManagerState(state: HardwareManagerWindowState): void {
  cachedManagerState = state;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLATYPI_HARDWARE_MANAGER_STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(
      new CustomEvent(PLATYPI_HARDWARE_MANAGER_CHANGED_EVENT, { detail: state })
    );
  } catch {
    // Ignore storage quota error
  }
}

export function setHardwareManagerOpen(
  isOpen: boolean,
  targetItemId?: string | null,
  options?: { isAutoOpened?: boolean }
): void {
  const current = getHardwareManagerSnapshot();
  const next: HardwareManagerWindowState = {
    ...current,
    isOpen,
    isMinimized: isOpen ? false : current.isMinimized,
    selectedItemId: targetItemId !== undefined ? targetItemId : current.selectedItemId,
    lastAutoOpenedAdapterId: options?.isAutoOpened && targetItemId ? targetItemId : current.lastAutoOpenedAdapterId,
  };
  persistHardwareManagerState(next);
}

export function setHardwareManagerMinimized(isMinimized: boolean): void {
  const current = getHardwareManagerSnapshot();
  persistHardwareManagerState({ ...current, isMinimized });
}

export function setHardwareManagerSelectedItem(itemId: string | null): void {
  const current = getHardwareManagerSnapshot();
  persistHardwareManagerState({ ...current, selectedItemId: itemId });
}

export function subscribeHardwareManagerWindow(
  callback: (state: HardwareManagerWindowState) => void
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const handler = (e: Event) => {
    const custom = e as CustomEvent<HardwareManagerWindowState>;
    if (custom.detail) {
      callback(custom.detail);
    } else {
      callback(getHardwareManagerSnapshot());
    }
  };
  window.addEventListener(PLATYPI_HARDWARE_MANAGER_CHANGED_EVENT, handler);
  return () => {
    window.removeEventListener(PLATYPI_HARDWARE_MANAGER_CHANGED_EVENT, handler);
  };
}

export interface WebUsbDeviceInspection {
  vendorId: number;
  productId: number;
  productName?: string;
  manufacturerName?: string;
  deviceClass?: number;
}

/**
 * Classifies a plugged WebUSB device against catalog hardware or dynamically
 * generates a structured HardwareItemDefinition for unlisted external adapters.
 */
export function classifyWebUsbDevice(
  device: WebUsbDeviceInspection,
  catalogItems: HardwareItemDefinition[]
): { item: HardwareItemDefinition; isCatalogMatch: boolean } {
  const hexVid = device.vendorId.toString(16).padStart(4, '0').toLowerCase();
  const hexPid = device.productId.toString(16).padStart(4, '0').toLowerCase();
  const vidPid = `${hexVid}:${hexPid}`;
  const prodName = (device.productName ?? '').toLowerCase();
  const mfgName = (device.manufacturerName ?? '').toLowerCase();
  const searchStr = `${vidPid} ${prodName} ${mfgName}`;

  for (const item of catalogItems) {
    const profile = resolveSetupProfileForItem(item);
    if (profile.usbIds.some((id) => id.toLowerCase() === vidPid)) {
      return { item, isCatalogMatch: true };
    }
    if (
      profile.usbMatchHints.some(
        (hint) => hint.length >= 3 && (searchStr.includes(hint) || prodName.includes(hint))
      )
    ) {
      return { item, isCatalogMatch: true };
    }
  }

  // Infer category for unlisted adapter
  let category: HardwareCategoryId = 'wifi';
  let chipset = 'External USB Device';

  if (/bluetooth|btusb|csr|bcm20|rtl8761|ub500|ubertooth|nordic|nrf52/i.test(searchStr)) {
    category = 'ble';
    chipset = prodName.includes('ubertooth')
      ? 'Ubertooth CC2400'
      : prodName.includes('nrf52')
      ? 'Nordic nRF52840'
      : 'HCI Bluetooth Dongle';
  } else if (/hackrf|rtl-sdr|rtlsdr|sdr|subghz|flipper|pandwarf|cc1111/i.test(searchStr)) {
    category = 'sdr';
    chipset = prodName.includes('hackrf')
      ? 'HackRF One'
      : prodName.includes('pandwarf')
      ? 'PandwaRF CC1111'
      : 'USB SDR Transceiver';
  } else if (/gps|gnss|ublox|u-blox|nmea|pl2303/i.test(searchStr)) {
    category = 'gps';
    chipset = 'USB GNSS Receiver';
  } else if (/cp210|ch340|ft232|serial|uart|esp32|marauder|biscuit/i.test(searchStr)) {
    category = 'mcu';
    chipset = 'USB-UART Serial Bridge';
  } else if (/8812|8814|8821|7612|7921|7601|ath9k|ar9271|rt5370|wifi|wireless|wlan/i.test(searchStr)) {
    category = 'wifi';
    chipset = prodName.includes('8812')
      ? 'RTL8812AU'
      : prodName.includes('ar9271')
      ? 'AR9271'
      : prodName.includes('7612')
      ? 'MT7612U'
      : 'USB Wi-Fi Adapter';
  }

  const name =
    device.productName ||
    (device.manufacturerName ? `${device.manufacturerName} ${chipset}` : `External USB (${vidPid})`);

  const unlistedItem: HardwareItemDefinition = {
    id: `webusb-${vidPid.replace(':', '-')}`,
    name,
    chipset,
    category,
    description: `Plugged external USB device [${vidPid}] ${device.manufacturerName ?? ''}`.trim(),
    recommendedLabTab:
      category === 'wifi' ? 'radar' : category === 'ble' ? 'ble-audio' : 'drivers',
    recommendedLabLabel:
      category === 'wifi' ? 'Radar Skymap & Wardrive' : 'Audio & BLE Lab',
    isCustom: true,
  };

  return { item: unlistedItem, isCatalogMatch: false };
}

/**
 * Merges physically detected adapters into the user's SavedHardwareInventoryState.
 * Automatically marks the category as enabled (`enabledCategories[cat] = true`),
 * marks `ownedItemIds[item.id] = true`, and appends custom items if unlisted.
 */
export function mergeDetectedAdaptersIntoInventory(
  inventory: SavedHardwareInventoryState,
  detectedResults: Array<HardwareAutoSetupResult | HardwareItemDefinition>
): {
  updatedInventory: SavedHardwareInventoryState;
  newlyAddedItems: HardwareItemDefinition[];
} {
  const allCatalog = HARDWARE_INVENTORY_CATEGORIES.flatMap((c) => c.items);
  const existingCustom = [...(inventory.customItems ?? [])];
  const updatedOwned = { ...inventory.ownedItemIds };
  const updatedCategories = { ...inventory.enabledCategories };
  const newlyAddedItems: HardwareItemDefinition[] = [];

  for (const entry of detectedResults) {
    let item: HardwareItemDefinition | undefined;
    const itemId = 'id' in entry ? entry.id : entry.itemId;
    const category = entry.category;

    // Check catalog items
    item = allCatalog.find((c) => c.id === itemId);
    if (!item) {
      item = existingCustom.find((c) => c.id === itemId);
    }

    if (!item) {
      // Dynamic item definition from setup result
      const res = entry as HardwareAutoSetupResult;
      item = {
        id: itemId,
        name: res.displayName || itemId,
        chipset: res.chipset || 'External Adapter',
        category: category,
        description: res.matchedDeviceLine || 'Physically connected external USB adapter',
        recommendedLabTab:
          category === 'wifi' ? 'radar' : category === 'ble' ? 'ble-audio' : 'drivers',
        recommendedLabLabel:
          category === 'wifi' ? 'Radar Skymap & Wardrive' : 'Audio & BLE Lab',
        isCustom: true,
      };
      existingCustom.push(item);
    }

    const wasAlreadyOwned = Boolean(updatedOwned[item.id]);
    if (!wasAlreadyOwned) {
      updatedOwned[item.id] = true;
      newlyAddedItems.push(item);
    }

    updatedCategories[category] = true;
  }

  const updatedInventory: SavedHardwareInventoryState = {
    ...inventory,
    enabledCategories: updatedCategories,
    ownedItemIds: updatedOwned,
    customItems: existingCustom,
    updatedAt: new Date().toISOString(),
  };

  return { updatedInventory, newlyAddedItems };
}

export interface HardwareManagerModeOptionEntry {
  id: HardwareTaskModeId;
  label: string;
  shortLabel: string;
  description: string;
  available: boolean;
  unavailableReason?: string;
  isActive: boolean;
  cliPreview: string;
}

export interface HardwareManagerItemEntry {
  item: HardwareItemDefinition;
  profile: HardwareAutoSetupProfile;
  result: HardwareAutoSetupResult | null;
  isPhysicallyConnected: boolean;
  isInChecklist: boolean;
  currentMode: string | null;
  interfaceName: string | null;
  driverStatus: 'installed' | 'missing' | 'unknown' | 'not-required';
  officialDriverUrl: string | null;
  modeOptions: HardwareManagerModeOptionEntry[];
}

/**
 * Builds the presentation list of hardware items for the Hardware Manager Window.
 * Physically connected adapters are sorted first, followed by checklist items.
 */
export function buildHardwareManagerItems(
  inventory: SavedHardwareInventoryState,
  setupStatuses: Record<string, HardwareAutoSetupResult>,
  hostPlatform?: string | null
): HardwareManagerItemEntry[] {
  const allKnownItems: HardwareItemDefinition[] = [];
  const seenIds = new Set<string>();

  // 1. Gather all catalog items and custom items
  for (const cat of HARDWARE_INVENTORY_CATEGORIES) {
    const items = getAllItemsForCategory(cat.categoryId, inventory);
    for (const item of items) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        allKnownItems.push(item);
      }
    }
  }

  // 2. Include any items from setupStatuses not yet in inventory list (e.g., dynamically detected OS adapters)
  for (const [id, res] of Object.entries(setupStatuses)) {
    if (!seenIds.has(id)) {
      seenIds.add(id);
      allKnownItems.push({
        id: res.itemId,
        name: res.displayName,
        chipset: res.chipset,
        category: res.category,
        description: res.matchedDeviceLine || 'Detected host adapter',
        recommendedLabTab:
          res.category === 'wifi' ? 'radar' : res.category === 'ble' ? 'ble-audio' : 'drivers',
        recommendedLabLabel:
          res.category === 'wifi' ? 'Radar Skymap' : 'Audio & BLE Lab',
        isCustom: true,
      });
    }
  }

  // 3. Map into manager entries
  const entries: HardwareManagerItemEntry[] = allKnownItems.map((item) => {
    const profile = resolveSetupProfileForItem(item);
    const result = setupStatuses[item.id] ?? null;
    const isPhysicallyConnected = Boolean(result?.detected);
    const isInChecklist = Boolean(inventory.ownedItemIds[item.id]);
    const currentMode = result?.currentMode ?? null;
    const interfaceName = result?.interfaceName ?? null;
    const driverStatus = result?.driverStatus ?? 'unknown';

    // Official driver URL resolution: check result, profile driver, or catalog hints
    let officialDriverUrl: string | null = result?.officialDriverUrl ?? null;
    if (!officialDriverUrl && profile.driverId) {
      const driver = getDriverById(profile.driverId);
      if (driver) {
        officialDriverUrl =
          driver.osSpecs['windows']?.officialUrl ||
          driver.osSpecs['kali-debian']?.officialUrl ||
          null;
      }
    }

    const targetMode = result?.targetMode ?? profile.defaultMode;

    const modeOptions: HardwareManagerModeOptionEntry[] = profile.availableModes.map((opt) => {
      const status = isModeAvailableForProfile(profile, opt.id, hostPlatform);
      const isActive = currentMode
        ? currentMode.toLowerCase().includes(opt.id)
        : targetMode === opt.id;

      return {
        id: opt.id,
        label: opt.label,
        shortLabel: opt.shortLabel,
        description: opt.description,
        available: status.available,
        unavailableReason: status.reason,
        isActive,
        cliPreview: opt.cliPreview,
      };
    });

    return {
      item,
      profile,
      result,
      isPhysicallyConnected,
      isInChecklist,
      currentMode,
      interfaceName,
      driverStatus,
      officialDriverUrl,
      modeOptions,
    };
  });

  // 4. Sort: physically connected first, then in-checklist items, then alphabetically
  return entries.sort((a, b) => {
    if (a.isPhysicallyConnected && !b.isPhysicallyConnected) return -1;
    if (!a.isPhysicallyConnected && b.isPhysicallyConnected) return 1;
    if (a.isInChecklist && !b.isInChecklist) return -1;
    if (!a.isInChecklist && b.isInChecklist) return 1;
    return a.item.name.localeCompare(b.item.name);
  });
}
