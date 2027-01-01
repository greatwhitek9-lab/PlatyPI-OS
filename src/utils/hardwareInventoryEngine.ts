/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type HardwareCategoryId = 'wifi' | 'ble' | 'sdr' | 'mcu' | 'gps';

export interface HardwareItemDefinition {
  id: string;
  name: string;
  chipset: string;
  category: HardwareCategoryId;
  description: string;
  recommendedLabTab: string;
  recommendedLabLabel: string;
  isCustom?: boolean;
}

export interface HardwareCategoryGroup {
  categoryId: HardwareCategoryId;
  categoryLabel: string;
  iconName: string;
  description: string;
  items: HardwareItemDefinition[];
}

export const HARDWARE_INVENTORY_CATEGORIES: HardwareCategoryGroup[] = [
  {
    categoryId: 'wifi',
    categoryLabel: 'External Wi-Fi Adapters',
    iconName: 'Wifi',
    description: 'High-power or monitor-mode capable USB wireless adapters for packet capture, wardriving, and injection.',
    items: [
      {
        id: 'wifi-rtl8812au',
        name: 'Alfa AWUS036ACH / Realtek RTL8812AU (AC1200)',
        chipset: 'RTL8812AU',
        category: 'wifi',
        description: 'Dual-band 802.11ac high-power USB adapter supporting monitor mode and packet injection.',
        recommendedLabTab: 'drivers',
        recommendedLabLabel: 'Driver Manager & Passive Wardrive',
      },
      {
        id: 'wifi-ar9271',
        name: 'Alfa AWUS036NHA (Atheros AR9271)',
        chipset: 'Atheros AR9271',
        category: 'wifi',
        description: 'Gold standard 802.11bgn USB adapter with native Linux kernel support for monitor mode and injection.',
        recommendedLabTab: 'drivers',
        recommendedLabLabel: 'Driver Manager & Wi-Fi Deauth Detector',
      },
      {
        id: 'wifi-mt7612u',
        name: 'Alfa AWUS036ACM / Panda PAU0D (MediaTek MT7612U)',
        chipset: 'MT7612U',
        category: 'wifi',
        description: 'In-kernel Linux 802.11ac dual-band USB 3.0 adapter with rock-solid monitor mode and VIF support.',
        recommendedLabTab: 'radar',
        recommendedLabLabel: 'Radar Skymap & Continuous Wi-Fi',
      },
      {
        id: 'wifi-mt7921au',
        name: 'Panda PAU0F AXE3000 / Alfa AWUS036AXML (Wi-Fi 6E MT7921AU)',
        chipset: 'MT7921AU',
        category: 'wifi',
        description: 'Tri-band 2.4/5/6 GHz Wi-Fi 6E (AXE3000, dual 5 dBi antennas, WPA3) USB 3.0 adapter with native mt7921u Linux kernel drivers.',
        recommendedLabTab: 'radar',
        recommendedLabLabel: 'Radar Skymap & 6 GHz Wardrive',
      },
      {
        id: 'wifi-mt7601u',
        name: 'Ralink RT5370 / MediaTek MT7601U / Panda PAU05',
        chipset: 'RT5370 / MT7601U',
        category: 'wifi',
        description: 'Compact 802.11n USB adapter widely used for low-profile field operations and Pi 5 rigs.',
        recommendedLabTab: 'drivers',
        recommendedLabLabel: 'Driver Manager & Wi-Fi Deauth Detector',
      },
      {
        id: 'wifi-rtl8821cu',
        name: 'Realtek RTL8821CU / RTL8814AU (AC650 / AC1900)',
        chipset: 'RTL8821CU / RTL8814AU',
        category: 'wifi',
        description: 'Multi-antenna USB Wi-Fi adapter with DKMS driver support for modern Linux kernels.',
        recommendedLabTab: 'drivers',
        recommendedLabLabel: 'Driver Manager',
      },
      {
        id: 'wifi-ax210',
        name: 'Intel Wi-Fi 6E AX210 / AX200 (M.2 / PCIe)',
        chipset: 'Intel AX210',
        category: 'wifi',
        description: 'Tri-band Wi-Fi 6E internal/PCIe card with excellent Linux iwlwifi monitor mode support.',
        recommendedLabTab: 'drivers',
        recommendedLabLabel: 'Driver Manager & Continuous Wi-Fi',
      },
    ],
  },
  {
    categoryId: 'ble',
    categoryLabel: 'Bluetooth & BLE Adapters',
    iconName: 'Bluetooth',
    description: 'Bluetooth 4.0/5.0/5.3 HCI adapters and dedicated 2.4 GHz BLE sniffing dongles.',
    items: [
      {
        id: 'ble-heltec-t114',
        name: 'Heltec T114 (Platypus / Naughty Platypus BLE Dongle)',
        chipset: 'Nordic nRF52840 + SX1262',
        category: 'ble',
        description: 'Nordic nRF52840 USB-C BLE dongle flashed with Platypus or Naughty Platypus firmware for BLE sniffing, NUS telemetry, and 2.4 GHz packet inspection.',
        recommendedLabTab: 'ble-audio',
        recommendedLabLabel: 'BLE Audio Lab & T114 UF2 Flasher',
      },
      {
        id: 'ble-nrf52840',
        name: 'Nordic nRF52840 USB Dongle (PCA10059)',
        chipset: 'nRF52840',
        category: 'ble',
        description: 'Programmable BLE 5 / IEEE 802.15.4 USB dongle for Wireshark packet capture and custom firmware.',
        recommendedLabTab: 'ble-audio',
        recommendedLabLabel: 'BLE Audio Lab & Ubertooth CLI',
      },
      {
        id: 'ble-ubertooth',
        name: 'Great Scott Gadgets Ubertooth One',
        chipset: 'CC2400',
        category: 'ble',
        description: '2.4 GHz wireless development board designed for Bluetooth sniffing and baseband inspection.',
        recommendedLabTab: 'ble-audio',
        recommendedLabLabel: 'BLE Audio Lab & Ubertooth CLI',
      },
      {
        id: 'ble-csr40',
        name: 'CSR 4.0 / 5.0 USB Bluetooth Dongle (CSR8510)',
        chipset: 'CSR8510',
        category: 'ble',
        description: 'Standard USB HCI Bluetooth adapter for BlueZ pairing, beacon scanning, and audio routing.',
        recommendedLabTab: 'ble-audio',
        recommendedLabLabel: 'BLE Audio & Device Manager',
      },
      {
        id: 'ble-sena-ud100',
        name: 'Sena UD100-G03 Class 1 Long-Range Bluetooth USB',
        chipset: 'CSR8510 + PA',
        category: 'ble',
        description: 'Long-range Class 1 Bluetooth USB adapter with external RP-SMA antenna support (up to 300m).',
        recommendedLabTab: 'ble-audio',
        recommendedLabLabel: 'BLE Audio & Long-Range Scan',
      },
      {
        id: 'ble-ub500',
        name: 'TP-Link UB500 / Realtek RTL8761B Bluetooth 5.0/5.3',
        chipset: 'RTL8761B',
        category: 'ble',
        description: 'Compact BLE 5.0+ HCI dongle ideal for continuous Linux BlueZ GATT inspection and beacon logs.',
        recommendedLabTab: 'ble-audio',
        recommendedLabLabel: 'BLE Audio Lab',
      },
      {
        id: 'ble-bcm20702',
        name: 'Broadcom BCM20702 / Plugable USB-BT4LE',
        chipset: 'BCM20702',
        category: 'ble',
        description: 'Widely compatible HCI USB dongle for Linux and Windows security toolchains.',
        recommendedLabTab: 'ble-audio',
        recommendedLabLabel: 'BLE Audio Lab',
      },
    ],
  },
  {
    categoryId: 'sdr',
    categoryLabel: 'SDR, Sub-GHz & LoRa Transceivers',
    iconName: 'Radio',
    description: 'Software-defined radios, Flipper Multi-Tools, and LoRa / Meshtastic mesh hardware.',
    items: [
      {
        id: 'sdr-rtlsdr',
        name: 'RTL-SDR Blog V3 / V4 (RTL2832U + R820T2)',
        chipset: 'RTL2832U',
        category: 'sdr',
        description: 'Popular 500 kHz - 1.7 GHz software-defined radio for ADS-B aircraft tracking, pagers, and radio telemetry.',
        recommendedLabTab: 'radar',
        recommendedLabLabel: 'Radar Skymap & Spectrum Analyzer',
      },
      {
        id: 'sdr-heltect114',
        name: 'Meshtastic Heltec T114 / T-Echo (nRF52840 + SX1262)',
        chipset: 'SX1262 / nRF52840',
        category: 'sdr',
        description: 'Low-power 915/868 MHz LoRa mesh communicator and companion node with UF2 WebFlasher support.',
        recommendedLabTab: 'drivers',
        recommendedLabLabel: 'T114 Web Flasher & Meshtastic Mesh',
      },
      {
        id: 'sdr-flipper',
        name: 'Flipper Zero (Sub-GHz, NFC, IR, BadUSB)',
        chipset: 'STM32WB55',
        category: 'sdr',
        description: 'Multi-tool pentesting device with Sub-GHz transceiver, RFID, NFC, and GPIO pins.',
        recommendedLabTab: 'tools',
        recommendedLabLabel: 'Tools Arsenal & Script Assistant',
      },
      {
        id: 'sdr-hackrf',
        name: 'Great Scott Gadgets HackRF One / PortaPack',
        chipset: 'MAX2837 / RFFC5072',
        category: 'sdr',
        description: '1 MHz to 6 GHz Software Defined Radio peripheral capable of wide-band analysis and replay.',
        recommendedLabTab: 'radar',
        recommendedLabLabel: 'Radar Skymap & Spectrum Analyzer',
      },
      {
        id: 'sdr-pandwarf',
        name: 'PandwaRF (Classic / Rogue / Marauder)',
        chipset: 'TI CC1111 + BLE',
        category: 'sdr',
        description: 'Pocket Sub-1 GHz RF analysis transceiver (300–348, 391–464, 782–928 MHz) with USB + BLE control for authorized ASK/OOK/FSK/MSK signal inspection and posture auditing.',
        recommendedLabTab: 'drivers',
        recommendedLabLabel: 'Driver Manager & Sub-GHz Setup',
      },
    ],
  },
  {
    categoryId: 'mcu',
    categoryLabel: 'Microcontrollers & USB Debuggers',
    iconName: 'Cpu',
    description: 'Single-board field computers, USB-to-Serial bridges, ESP32 Marauder, and hardware debuggers.',
    items: [
      {
        id: 'mcu-pi5',
        name: 'Raspberry Pi 5 / Pi 4B (PlatyPi OS Host)',
        chipset: 'BCM2712 / BCM2711',
        category: 'mcu',
        description: 'Dedicated single-board computer running PlatyPi OS for field operations.',
        recommendedLabTab: 'flash-drive',
        recommendedLabLabel: 'Pi 5 OS Flasher & SSH Link',
      },
      {
        id: 'mcu-cp2102',
        name: 'Silicon Labs CP2102 / CH340 / FT232RL USB-UART Adapter',
        chipset: 'CP2102 / CH340',
        category: 'mcu',
        description: 'USB-to-serial TTL adapter for console debugging, router modding, and microcontroller flashing.',
        recommendedLabTab: 'drivers',
        recommendedLabLabel: 'Driver Manager & Kali CLI',
      },
      {
        id: 'mcu-esp32',
        name: 'ESP32 / ESP32-S3 DevKit (Biscuit / Marauder)',
        chipset: 'ESP32-S3 / WROOM',
        category: 'mcu',
        description: 'Wi-Fi / BLE microcontroller board for wireless auditing, wardriving, and packet monitoring.',
        recommendedLabTab: 'tools',
        recommendedLabLabel: 'Tools Arsenal & Wi-Fi Deauth Detector',
      },
    ],
  },
  {
    categoryId: 'gps',
    categoryLabel: 'GPS, NFC & Sensor Modules',
    iconName: 'Compass',
    description: 'GNSS positioning receivers, NFC/RFID readers, and environmental telemetry sensors.',
    items: [
      {
        id: 'gps-neom',
        name: 'u-blox NEO-6M / M8N / VK-162 USB GPS Receiver',
        chipset: 'u-blox NEO / G-Mouse',
        category: 'gps',
        description: 'High-sensitivity GPS receiver for wardriving location logging and coordinate mapping.',
        recommendedLabTab: 'radar',
        recommendedLabLabel: 'Radar Skymap & Wardrive Logs',
      },
      {
        id: 'gps-pn532',
        name: 'PN532 / Proxmark3 NFC & RFID Reader',
        chipset: 'PN532 / AT91SAM7S',
        category: 'gps',
        description: 'Near Field Communication transceiver for 13.56MHz / 125kHz tag analysis and audit.',
        recommendedLabTab: 'tools',
        recommendedLabLabel: 'Tools Arsenal',
      },
    ],
  },
];

export interface SavedHardwareInventoryState {
  enabledCategories: Record<string, boolean>; // e.g. { wifi: true, ble: false, ... }
  ownedItemIds: Record<string, boolean>; // e.g. { 'wifi-rtl8812au': true, 'ble-ubertooth': true }
  customItems?: HardwareItemDefinition[];
  notes: string;
  updatedAt: string;
}

export const PLATYPI_HARDWARE_INVENTORY_STORAGE_KEY = 'platypi_hardware_inventory_v2';
export const PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT = 'platypi:hardware-inventory-changed';

export function createEmptyHardwareInventory(): SavedHardwareInventoryState {
  return {
    enabledCategories: {},
    ownedItemIds: {},
    customItems: [],
    notes: '',
    updatedAt: new Date().toISOString(),
  };
}

export function loadHardwareInventory(): SavedHardwareInventoryState {
  if (typeof window === 'undefined') {
    return createEmptyHardwareInventory();
  }
  try {
    const raw = window.localStorage.getItem(PLATYPI_HARDWARE_INVENTORY_STORAGE_KEY);
    if (!raw) {
      return createEmptyHardwareInventory();
    }
    const parsed = JSON.parse(raw);
    const customItems: HardwareItemDefinition[] = Array.isArray(parsed.customItems)
      ? parsed.customItems
          .filter(
            (item: unknown): item is HardwareItemDefinition =>
              Boolean(item) &&
              typeof item === 'object' &&
              typeof (item as HardwareItemDefinition).id === 'string' &&
              typeof (item as HardwareItemDefinition).name === 'string' &&
              typeof (item as HardwareItemDefinition).category === 'string'
          )
          .slice(0, 40)
      : [];
    return {
      enabledCategories:
        parsed.enabledCategories && typeof parsed.enabledCategories === 'object'
          ? parsed.enabledCategories
          : {},
      ownedItemIds:
        parsed.ownedItemIds && typeof parsed.ownedItemIds === 'object' ? parsed.ownedItemIds : {},
      customItems,
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return createEmptyHardwareInventory();
  }
}

export function saveHardwareInventory(state: SavedHardwareInventoryState): void {
  if (typeof window === 'undefined') return;
  const payload: SavedHardwareInventoryState = {
    ...state,
    customItems: state.customItems ?? [],
    updatedAt: new Date().toISOString(),
  };
  try {
    const nextFingerprint = JSON.stringify({
      enabledCategories: payload.enabledCategories,
      ownedItemIds: payload.ownedItemIds,
      customItems: payload.customItems,
      notes: payload.notes ?? '',
    });
    const rawExisting = window.localStorage.getItem(PLATYPI_HARDWARE_INVENTORY_STORAGE_KEY);
    if (rawExisting) {
      const parsed = JSON.parse(rawExisting) as Partial<SavedHardwareInventoryState>;
      const existingFingerprint = JSON.stringify({
        enabledCategories: parsed.enabledCategories ?? {},
        ownedItemIds: parsed.ownedItemIds ?? {},
        customItems: parsed.customItems ?? [],
        notes: parsed.notes ?? '',
      });
      if (existingFingerprint === nextFingerprint) {
        return;
      }
    }
    window.localStorage.setItem(PLATYPI_HARDWARE_INVENTORY_STORAGE_KEY, JSON.stringify(payload));
    window.dispatchEvent(
      new CustomEvent(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, { detail: payload })
    );
  } catch {
    // Ignore storage errors
  }
}

export function getAllItemsForCategory(
  categoryId: HardwareCategoryId,
  state: SavedHardwareInventoryState
): HardwareItemDefinition[] {
  const baseGroup = HARDWARE_INVENTORY_CATEGORIES.find((c) => c.categoryId === categoryId);
  const baseItems = baseGroup ? baseGroup.items : [];
  const custom = (state.customItems ?? []).filter((item) => item.category === categoryId);
  return [...baseItems, ...custom];
}

export function getOwnedItemsList(state: SavedHardwareInventoryState): HardwareItemDefinition[] {
  const result: HardwareItemDefinition[] = [];
  for (const cat of HARDWARE_INVENTORY_CATEGORIES) {
    if (!state.enabledCategories?.[cat.categoryId]) continue;
    const allItems = getAllItemsForCategory(cat.categoryId, state);
    for (const item of allItems) {
      if (state.ownedItemIds?.[item.id]) {
        result.push(item);
      }
    }
  }
  return result;
}

export interface DerivedPhysicalAdapters {
  wifiAdapterBound: boolean;
  bleUbertoothConnected: boolean;
  bleAdapterConnected: boolean;
  sdrHackRfConnected: boolean;
  loraNodeConnected: boolean;
  pi5Connected: boolean;
  gpsConnected: boolean;
  activeAdapterNames: string[];
  activeCategories: HardwareCategoryId[];
}

/**
 * Derives live physical adapter availability strictly from the user's Hardware Inventory.
 * A category must be marked "Yes" (`enabledCategories[cat] === true`) AND have at least
 * one owned version checked (or category enabled for generic fallback detection).
 */
export function derivePhysicalAdaptersFromInventory(
  state: SavedHardwareInventoryState
): DerivedPhysicalAdapters {
  const enabled = state.enabledCategories || {};
  const owned = state.ownedItemIds || {};
  const ownedItems = getOwnedItemsList(state);

  const wifiItems = getAllItemsForCategory('wifi', state).filter((i) => owned[i.id]);
  const bleItems = getAllItemsForCategory('ble', state).filter((i) => owned[i.id]);
  const sdrItems = getAllItemsForCategory('sdr', state).filter((i) => owned[i.id]);
  const mcuItems = getAllItemsForCategory('mcu', state).filter((i) => owned[i.id]);
  const gpsItems = getAllItemsForCategory('gps', state).filter((i) => owned[i.id]);

  const wifiAdapterBound = Boolean(enabled.wifi) && wifiItems.length > 0;
  const bleAdapterConnected = Boolean(enabled.ble) && bleItems.length > 0;
  const bleUbertoothConnected =
    Boolean(enabled.ble) &&
    (Boolean(owned['ble-ubertooth']) ||
      Boolean(owned['ble-nrf52840']) ||
      Boolean(owned['ble-heltec-t114']) ||
      bleItems.length > 0);
  const sdrHackRfConnected =
    Boolean(enabled.sdr) &&
    (Boolean(owned['sdr-hackrf']) ||
      Boolean(owned['sdr-rtlsdr']) ||
      Boolean(owned['sdr-flipper']) ||
      Boolean(owned['sdr-pandwarf']));
  const loraNodeConnected =
    Boolean(enabled.sdr) && Boolean(owned['sdr-heltect114']);
  const pi5Connected = Boolean(enabled.mcu) && (Boolean(owned['mcu-pi5']) || mcuItems.length > 0);
  const gpsConnected = Boolean(enabled.gps) && (Boolean(owned['gps-neom']) || gpsItems.length > 0);

  const activeCategories = (Object.keys(enabled) as HardwareCategoryId[]).filter((k) =>
    Boolean(enabled[k])
  );

  return {
    wifiAdapterBound,
    bleUbertoothConnected,
    bleAdapterConnected,
    sdrHackRfConnected,
    loraNodeConnected,
    pi5Connected,
    gpsConnected,
    activeAdapterNames: ownedItems.map((i) => i.name),
    activeCategories,
  };
}

export interface SuggestedNextAction {
  id: string;
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'info';
  targetTab: string;
  targetLabel: string;
  triggeredByHardwareName: string;
  recommendedCliCommand?: string;
}

export function computeSuggestedActions(state: SavedHardwareInventoryState): SuggestedNextAction[] {
  const suggestions: SuggestedNextAction[] = [];
  const owned = state.ownedItemIds || {};
  const enabled = state.enabledCategories || {};

  // External Wi-Fi Adapters (only active when category is Yes)
  if (enabled['wifi']) {
    const hasMonitorWifi =
      owned['wifi-rtl8812au'] ||
      owned['wifi-ar9271'] ||
      owned['wifi-mt7612u'] ||
      owned['wifi-mt7921au'] ||
      owned['wifi-ax210'];

    if (hasMonitorWifi) {
      const adapterLabel = owned['wifi-ar9271']
        ? 'Alfa AWUS036NHA (AR9271)'
        : owned['wifi-rtl8812au']
        ? 'Alfa AWUS036ACH (RTL8812AU)'
        : owned['wifi-mt7612u']
        ? 'MediaTek MT7612U'
        : owned['wifi-mt7921au']
        ? 'Panda PAU0F AXE3000 / Alfa AWUS036AXML (Wi-Fi 6E)'
        : 'Intel AX210 Wi-Fi 6E';

      suggestions.push({
        id: 'sug-wifi-monitor',
        title: 'Enable Monitor Mode & Passive Packet Capture',
        description:
          'Your external Wi-Fi adapter supports monitor mode and injection. Launch passive wardriving sweeps, handshake captures, or deauth defense alerts.',
        priority: 'high',
        targetTab: 'radar',
        targetLabel: 'Radar Skymap & Wardrive',
        triggeredByHardwareName: adapterLabel,
        recommendedCliCommand: 'airmon-ng && iw dev',
      });

      suggestions.push({
        id: 'sug-wifi-github-arsenal',
        title: 'Explore GitHub Wi-Fi Audit Toolkits (hcxdumptool / wifite2)',
        description:
          'With an external monitor-capable adapter checked in, have your Gotchi agents search and implement modern GitHub wireless auditing repositories.',
        priority: 'medium',
        targetTab: 'tools',
        targetLabel: 'GitHub Tool Discovery',
        triggeredByHardwareName: adapterLabel,
      });
    } else if (
      getAllItemsForCategory('wifi', state).some((item) => Boolean(owned[item.id]))
    ) {
      suggestions.push({
        id: 'sug-wifi-monitor',
        title: 'Run Driver & Monitor-Mode Capability Audit',
        description:
          'External Wi-Fi hardware is registered. Verify kernel module bindings and passive scan support in the Driver Manager.',
        priority: 'high',
        targetTab: 'drivers',
        targetLabel: 'Driver Manager',
        triggeredByHardwareName: 'Registered USB Wi-Fi',
        recommendedCliCommand: 'lsusb && iw list',
      });
    } else {
      suggestions.push({
        id: 'sug-cat-wifi',
        title: 'Select Your External Wi-Fi Model or Verify Drivers',
        description:
          'External Wi-Fi category is marked Yes. Choose your adapter chipset from the dropdown to unlock chipset-specific monitor & GitHub tool recommendations.',
        priority: 'medium',
        targetTab: 'drivers',
        targetLabel: 'Driver Manager',
        triggeredByHardwareName: 'External Wi-Fi (Yes)',
      });
    }
  }

  // Bluetooth & BLE Adapters
  if (enabled['ble']) {
    if (owned['ble-ubertooth'] || owned['ble-nrf52840'] || owned['ble-heltec-t114']) {
      const bleDongleLabel = owned['ble-heltec-t114']
        ? 'Heltec T114 (Platypus / Naughty Platypus)'
        : owned['ble-ubertooth']
        ? 'Ubertooth One'
        : 'Nordic nRF52840 Dongle';

      suggestions.push({
        id: 'sug-ble-sniff',
        title: 'Initiate BLE Baseband & GATT Beacon Sniffing',
        description:
          'BLE sniffing gear selected in your checklist. Open the BLE Audio Lab to capture Ch 37/38/39 advertisements, inspect GATT services, and detect hidden trackers once physically connected.',
        priority: 'high',
        targetTab: 'ble-audio',
        targetLabel: 'Audio & BLE Lab',
        triggeredByHardwareName: bleDongleLabel,
        recommendedCliCommand: 'ubertooth-btle -f || bluetoothctl scan on',
      });
    } else if (
      getAllItemsForCategory('ble', state).some((item) => Boolean(owned[item.id]))
    ) {
      suggestions.push({
        id: 'sug-ble-hci',
        title: 'Audit Nearby BLE Devices via USB HCI Dongle',
        description:
          'Your USB Bluetooth adapter is ready for BlueZ hcitool/btmon beacon sweeps and rogue tracker fingerprinting.',
        priority: 'high',
        targetTab: 'ble-audio',
        targetLabel: 'Audio & BLE Lab',
        triggeredByHardwareName: owned['ble-sena-ud100']
          ? 'Sena UD100-G03'
          : owned['ble-ub500']
          ? 'TP-Link UB500'
          : 'USB BLE HCI Dongle',
        recommendedCliCommand: 'hciconfig -a && bluetoothctl devices',
      });
    } else {
      suggestions.push({
        id: 'sug-cat-ble',
        title: 'Choose Your BLE Adapter Model & Inspect HCI Stack',
        description:
          'Bluetooth & BLE Adapters marked Yes. Check off your exact dongle version above to tailor BLE sniffing and GitHub BlueZ toolkit suggestions.',
        priority: 'medium',
        targetTab: 'ble-audio',
        targetLabel: 'Audio & BLE Lab',
        triggeredByHardwareName: 'BLE Adapters (Yes)',
      });
    }
  }

  // SDR & LoRa / Sub-GHz
  if (enabled['sdr']) {
    if (owned['sdr-heltect114']) {
      suggestions.push({
        id: 'sug-meshtastic',
        title: 'Flash & Configure Meshtastic Heltec T114 Node',
        description:
          'Heltec T114 LoRa node registered. Connect via WebUSB to flash the latest UF2 firmware or bind it for off-grid encrypted mesh telemetry.',
        priority: 'high',
        targetTab: 'drivers',
        targetLabel: 'T114 Web Flasher',
        triggeredByHardwareName: 'Heltec T114',
      });
    }
    if (owned['sdr-rtlsdr'] || owned['sdr-hackrf'] || owned['sdr-flipper'] || owned['sdr-pandwarf']) {
      suggestions.push({
        id: 'sug-radar',
        title: 'Launch Radar Skymap & Sub-GHz Spectrum Sweep',
        description:
          owned['sdr-pandwarf'] && !owned['sdr-rtlsdr'] && !owned['sdr-hackrf']
            ? 'PandwaRF Sub-1 GHz hardware registered. Configure USB udev rules (1d50:60ff / 0451:4715) and BLE host link for authorized 315/433/868/915 MHz signal inspection and timing audits.'
            : 'SDR/RF hardware available. Scan local 433/915 MHz ISM telemetry, decode rtl_433 signals, or track live 1090 MHz ADS-B flights.',
        priority: 'high',
        targetTab: 'radar',
        targetLabel: 'Radar Skymap',
        triggeredByHardwareName: owned['sdr-hackrf']
          ? 'HackRF One'
          : owned['sdr-pandwarf']
          ? 'PandwaRF (CC1111)'
          : owned['sdr-rtlsdr']
          ? 'RTL-SDR V3/V4'
          : 'Flipper Zero',
        recommendedCliCommand: owned['sdr-pandwarf']
          ? 'lsusb | grep -iE "1d50:(60ff|605b|6048|6047)|0451:4715"'
          : 'rtl_433 -V || hackrf_info',
      });
    } else if (!owned['sdr-heltect114']) {
      suggestions.push({
        id: 'sug-cat-sdr',
        title: 'Select SDR or LoRa Model in Supported Dropdown',
        description:
          'SDR & Sub-GHz marked Yes. Pick your RTL-SDR, HackRF, PandwaRF, Flipper, or Heltec node to unlock targeted spectrum workflows.',
        priority: 'medium',
        targetTab: 'radar',
        targetLabel: 'Radar Skymap',
        triggeredByHardwareName: 'SDR / RF (Yes)',
      });
    }
  }

  // MCU & Host
  if (enabled['mcu']) {
    if (owned['mcu-pi5']) {
      suggestions.push({
        id: 'sug-pi5-ssh',
        title: 'Build Pi 5 OS Image or Link Over SSH',
        description:
          'Raspberry Pi 5 host registered. Prepare a hardened PlatyPi OS boot drive or establish an encrypted field SSH tunnel.',
        priority: 'medium',
        targetTab: 'flash-drive',
        targetLabel: 'Pi 5 OS & SSH',
        triggeredByHardwareName: 'Raspberry Pi 5',
      });
    }
    if (owned['mcu-esp32'] || owned['mcu-cp2102']) {
      suggestions.push({
        id: 'sug-mcu-serial',
        title: 'Run Serial UART & Microcontroller Field Drill',
        description:
          'ESP32 / USB-UART adapter available. Open the Akademia Field Exercises or Tools Arsenal to practice safe firmware inspection.',
        priority: 'medium',
        targetTab: 'akademia',
        targetLabel: 'Akademia Field Drills',
        triggeredByHardwareName: owned['mcu-esp32'] ? 'ESP32 DevKit' : 'USB-UART Bridge',
      });
    }
  }

  // GPS & NFC
  if (enabled['gps'] && (owned['gps-neom'] || owned['gps-pn532'])) {
    suggestions.push({
      id: 'sug-gps-nfc',
      title: owned['gps-neom']
        ? 'Enable GPS-Tagged Wardriving Coordinate Logs'
        : 'Practice NFC / RFID Tag Auditing Scenarios',
      description: owned['gps-neom']
        ? 'u-blox GPS receiver checked in. Fuse GNSS coordinates with Wi-Fi detections inside Radar Skymap.'
        : 'PN532 / Proxmark3 checked in. Run authorized access-control exercises and review defensive NFC best practices.',
      priority: 'medium',
      targetTab: owned['gps-neom'] ? 'radar' : 'akademia',
      targetLabel: owned['gps-neom'] ? 'Radar Skymap' : 'Akademia',
      triggeredByHardwareName: owned['gps-neom'] ? 'u-blox GPS' : 'PN532 / Proxmark3',
    });
  }

  // Fallback default if nothing checked yet
  if (suggestions.length === 0) {
    suggestions.push({
      id: 'sug-default',
      title: 'Check Off Your Hardware Gear Above',
      description:
        'Toggle Yes on External Wi-Fi, BLE Adapters, SDR, or Microcontrollers above and check off the supported models in your possession to unlock live next-step workflows.',
      priority: 'info',
      targetTab: 'akademia',
      targetLabel: 'Visit Akademia',
      triggeredByHardwareName: 'Awaiting Hardware Selection',
    });
    suggestions.push({
      id: 'sug-default-akademia',
      title: 'Train Software & OSINT Skills in Akademia',
      description:
        'No physical adapters required to sharpen OSINT, CTF decoding, 2-Player drills, or 6v6 Blue vs Red Cyber Warfare inside the Akademia tab.',
      priority: 'info',
      targetTab: 'akademia',
      targetLabel: 'Open Akademia',
      triggeredByHardwareName: 'Software & Lab Ready',
    });
  }

  return suggestions;
}
