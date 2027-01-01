/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { HardwareCategoryId, HardwareItemDefinition } from './hardwareInventoryEngine.ts';
import {
  buildDriverInstallScript,
  getDriverById,
  SAFE_MODULE_NAME_REGEX,
  SAFE_PKG_NAME_REGEX,
  type TargetOsId,
} from './driverManagerEngine.ts';

export type HardwareTaskModeId =
  | 'monitor'
  | 'managed'
  | 'promiscuous'
  | 'hci-up'
  | 'passive-ble'
  | 'iq-rx'
  | 'adsb-1090'
  | 'subghz-rx-audit'
  | 'ble-control-link'
  | 'serial-bridge'
  | 'gnss-nmea'
  | 'nfc-poll'
  | 'host-ready';

export type HardwareDetectionState =
  | 'idle'
  | 'scanning'
  | 'detected-ready'
  | 'needs-driver-confirm'
  | 'installing-driver'
  | 'not-detected'
  | 'needs-privilege'
  | 'error';

export interface HardwareModeOption {
  id: HardwareTaskModeId;
  label: string;
  shortLabel: string;
  description: string;
  cliPreview: string;
}

export interface HardwareAutoSetupProfile {
  itemId: string;
  driverId: string | null;
  category: HardwareCategoryId;
  displayName: string;
  chipset: string;
  usbIds: string[];
  pciMatchHints: string[];
  usbMatchHints: string[];
  kernelModules: string[];
  defaultMode: HardwareTaskModeId;
  availableModes: HardwareModeOption[];
  taskSummary: string;
}

export interface HardwareDriverInstallPlan {
  driverId: string;
  driverName: string;
  chipset: string;
  targetOs: TargetOsId;
  packages: string[];
  kernelModules: string[];
  missingModules: string[];
  missingPackages: string[];
  officialUrl: string;
  installCommandSummary: string;
  scriptFilename: string;
  scriptContent: string;
  notes: string;
}

export interface HardwareSetupStep {
  id: 'detect' | 'driver' | 'mode' | 'verify';
  label: string;
  status: 'ok' | 'warn' | 'pending' | 'error' | 'skipped';
  detail: string;
}

export interface HardwareAutoSetupResult {
  ok: boolean;
  itemId: string;
  displayName: string;
  chipset: string;
  category: HardwareCategoryId;
  state: HardwareDetectionState;
  detected: boolean;
  detectedVia: 'usb' | 'pci' | 'iw' | 'hci' | 'serial' | 'webusb' | 'none';
  matchedDeviceLine: string | null;
  interfaceName: string | null;
  currentMode: string | null;
  targetMode: HardwareTaskModeId;
  targetModeLabel: string;
  modeApplied: boolean;
  needsElevation: boolean;
  driverStatus: 'installed' | 'missing' | 'unknown' | 'not-required';
  needsDriverConfirmation: boolean;
  driverInstallPlan: HardwareDriverInstallPlan | null;
  hostPlatform: string;
  hostSupportsDirectUsb: boolean;
  isElevated: boolean;
  message: string;
  steps: HardwareSetupStep[];
  setupScriptFilename: string;
  setupScriptContent: string;
  modeCommandPreview: string;
  checkedAt: string;
  isUnlistedExternal?: boolean;
  officialDriverUrl?: string | null;
}

export const SAFE_IFACE_REGEX = /^[a-zA-Z0-9_-]{2,20}$/;
export const SAFE_HCI_REGEX = /^hci\d{1,2}$/;

export const PLATYPI_HARDWARE_SETUP_STORAGE_KEY = 'platypi_hardware_setup_status_v1';
export const PLATYPI_HARDWARE_SETUP_CHANGED_EVENT = 'platypi:hardware-setup-status-changed';

export interface HardwareAutoSetupResultExtendedFields {
  isUnlistedExternal?: boolean;
  officialDriverUrl?: string | null;
}

const WIFI_MODES: HardwareModeOption[] = [
  {
    id: 'monitor',
    label: 'Monitor Mode (802.11 Passive Capture)',
    shortLabel: 'Monitor',
    description: 'Places the adapter into unassociated raw RF capture mode for wardriving, handshake auditing, and deauth detection.',
    cliPreview: 'sudo ip link set <iface> down && sudo iw dev <iface> set type monitor && sudo ip link set <iface> up',
  },
  {
    id: 'managed',
    label: 'Regular Mode (Standard Managed Wi-Fi)',
    shortLabel: 'Regular',
    description: 'Returns the adapter to normal managed station mode for standard OS connectivity and authorized AP association.',
    cliPreview: 'sudo ip link set <iface> down && sudo iw dev <iface> set type managed && sudo ip link set <iface> promisc off && sudo ip link set <iface> up',
  },
  {
    id: 'promiscuous',
    label: 'Promiscuous Mode (Capture All BSS / NIC Frames)',
    shortLabel: 'Promiscuous',
    description: 'Keeps managed association while enabling IFF_PROMISC / Npcap promiscuous packet capture on the interface.',
    cliPreview: 'sudo ip link set <iface> down && sudo iw dev <iface> set type managed && sudo ip link set <iface> up && sudo ip link set <iface> promisc on',
  },
];

const BLE_MODES: HardwareModeOption[] = [
  {
    id: 'hci-up',
    label: 'Regular Mode (HCI Active / BlueZ Ready)',
    shortLabel: 'Regular',
    description: 'Unblocks rfkill and powers up the Bluetooth HCI interface for pairing, GATT audits, and beacon sweeps.',
    cliPreview: 'sudo rfkill unblock bluetooth && sudo hciconfig <hci> up',
  },
  {
    id: 'passive-ble',
    label: 'Monitor / Passive BLE Sniff Mode',
    shortLabel: 'Monitor',
    description: 'Prepares passive BLE advertisement capture across channels 37, 38, and 39 (btmon / sniffer).',
    cliPreview: 'ubertooth-btle -f || sudo btmon',
  },
  {
    id: 'promiscuous',
    label: 'Promiscuous Mode (BLE Connection Follow)',
    shortLabel: 'Promiscuous',
    description: 'Follows BLE advertising and data channels in promiscuous baseband mode (requires Ubertooth One or nRF52840 Sniffer firmware).',
    cliPreview: 'ubertooth-btle -p -A 37',
  },
];

const SDR_MODES: HardwareModeOption[] = [
  {
    id: 'iq-rx',
    label: 'Wideband IQ Receive (Spectrum / ISM)',
    shortLabel: 'Wideband IQ',
    description: 'Verifies USB SDR stream readiness for 433/915 MHz ISM decoding and waterfall analysis.',
    cliPreview: 'rtl_test -t || hackrf_info',
  },
  {
    id: 'adsb-1090',
    label: '1090 MHz ADS-B Airspace Rx',
    shortLabel: 'ADS-B 1090',
    description: 'Prepares SDR gain/tuning pipeline for live aircraft transponder telemetry in Radar Skymap.',
    cliPreview: 'dump1090 --interactive || rtl_433 -f 915M',
  },
];

const PANDWARF_MODES: HardwareModeOption[] = [
  {
    id: 'subghz-rx-audit',
    label: 'Passive Sub-1 GHz Inspection (315/433/868/915 MHz)',
    shortLabel: 'Sub-GHz Rx',
    description: 'Verifies USB udev access (1d50:60ff / 1d50:605b / 0451:4715) and PyUSB readiness for authorized ASK/OOK/FSK/MSK signal timing analysis.',
    cliPreview: 'lsusb | grep -iE "1d50:(60ff|605b|6048|6047)|0451:4715"',
  },
  {
    id: 'ble-control-link',
    label: 'BLE Host Control Link Check',
    shortLabel: 'BLE Link',
    description: 'Checks onboard Bluetooth host readiness when pairing PandwaRF wirelessly alongside USB transport.',
    cliPreview: 'bluetoothctl list && hciconfig -a',
  },
];

const SERIAL_MODES: HardwareModeOption[] = [
  {
    id: 'serial-bridge',
    label: 'Serial Bridge (115200 8N1 Ready)',
    shortLabel: 'Serial Bridge',
    description: 'Prepares USB-to-serial / LoRa / ESP32 UART device permissions for telemetry and flashing.',
    cliPreview: 'ls -l /dev/ttyUSB* /dev/ttyACM* && groups',
  },
];

const GPS_MODES: HardwareModeOption[] = [
  {
    id: 'gnss-nmea',
    label: 'GNSS NMEA Fix Stream (gpsd)',
    shortLabel: 'GNSS Stream',
    description: 'Prepares USB GNSS receiver serial access for wardriving geotags and Radar Skymap coordinates.',
    cliPreview: 'ls -l /dev/ttyACM* /dev/ttyUSB* && cgps -s',
  },
];

const NFC_MODES: HardwareModeOption[] = [
  {
    id: 'nfc-poll',
    label: 'NFC / RFID Poll Ready (13.56 MHz)',
    shortLabel: 'NFC Poll',
    description: 'Checks USB reader interface and libnfc / pcscd readiness for authorized tag audits.',
    cliPreview: 'nfc-list || pcsc_scan',
  },
];

const HOST_MODES: HardwareModeOption[] = [
  {
    id: 'host-ready',
    label: 'PlatyPi OS Host Telemetry Ready',
    shortLabel: 'Host Ready',
    description: 'Verifies single-board computer runtime readiness and SSH / USB storage interfaces.',
    cliPreview: 'uname -a && ip -br addr',
  },
];

export const HARDWARE_SETUP_PROFILES: Record<string, HardwareAutoSetupProfile> = {
  'wifi-rtl8812au': {
    itemId: 'wifi-rtl8812au',
    driverId: 'rtl8812au-8821au',
    category: 'wifi',
    displayName: 'Alfa AWUS036ACH / Realtek RTL8812AU (AC1200)',
    chipset: 'RTL8812AU',
    usbIds: ['0bda:8812', '0bda:881a', '0bda:0811', '2357:0101', '2357:010d'],
    pciMatchHints: [],
    usbMatchHints: ['8812', '8821au', 'awus036ach', 'rtl8812au', '0bda:8812', '0bda:881a'],
    kernelModules: ['88XXau', 'rtl8812au'],
    defaultMode: 'monitor',
    availableModes: WIFI_MODES,
    taskSummary: 'Dual-band 802.11ac passive capture, wardriving, and deauth defense',
  },
  'wifi-ar9271': {
    itemId: 'wifi-ar9271',
    driverId: 'ar9271-ath9k',
    category: 'wifi',
    displayName: 'Alfa AWUS036NHA (Atheros AR9271)',
    chipset: 'Atheros AR9271',
    usbIds: ['0cf3:9271', '0cf3:7015', '0cf3:b003'],
    pciMatchHints: [],
    usbMatchHints: ['ar9271', 'ath9k', '0cf3:9271', 'awus036nha', 'atheros'],
    kernelModules: ['ath9k_htc'],
    defaultMode: 'monitor',
    availableModes: WIFI_MODES,
    taskSummary: '2.4 GHz native kernel monitor mode and packet capture',
  },
  'wifi-mt7612u': {
    itemId: 'wifi-mt7612u',
    driverId: 'mt7612u',
    category: 'wifi',
    displayName: 'Alfa AWUS036ACM / Panda PAU0D (MediaTek MT7612U)',
    chipset: 'MT7612U',
    usbIds: ['0e8d:7612', '0e8d:7632', '0846:9053'],
    pciMatchHints: [],
    usbMatchHints: ['mt7612', '0e8d:7612', 'awus036acm', 'pau0d', 'mediatek'],
    kernelModules: ['mt76x2u'],
    defaultMode: 'monitor',
    availableModes: WIFI_MODES,
    taskSummary: 'Dual-band AC1200 in-kernel monitor mode and continuous Wi-Fi sweeps',
  },
  'wifi-mt7921au': {
    itemId: 'wifi-mt7921au',
    driverId: 'mt7921au',
    category: 'wifi',
    displayName: 'Panda PAU0F AXE3000 / Alfa AWUS036AXML (Wi-Fi 6E MT7921AU)',
    chipset: 'MT7921AU',
    usbIds: ['0e8d:7961', '0e8d:7922', '0e8d:0616', '0846:9060'],
    pciMatchHints: [],
    usbMatchHints: ['mt7921', 'mt7961', '7921', '7922', '7961', 'rz608', '0e8d:7961', '0e8d:7922', '0e8d:0616', '0846:9060', 'panda', 'pau0f', 'axe3000', 'axe-3000', 'awus036axml'],
    kernelModules: ['mt7921u'],
    defaultMode: 'monitor',
    availableModes: WIFI_MODES,
    taskSummary: 'Tri-band 2.4/5/6 GHz Wi-Fi 6E (AXE3000) wardriving and passive capture',
  },
  'wifi-mt7601u': {
    itemId: 'wifi-mt7601u',
    driverId: 'mt7612u',
    category: 'wifi',
    displayName: 'Ralink RT5370 / MediaTek MT7601U / Panda PAU05',
    chipset: 'RT5370 / MT7601U',
    usbIds: ['148f:5370', '148f:7601'],
    pciMatchHints: [],
    usbMatchHints: ['rt5370', 'mt7601', '148f:5370', '148f:7601', 'ralink'],
    kernelModules: ['rt2800usb', 'mt7601u'],
    defaultMode: 'monitor',
    availableModes: WIFI_MODES,
    taskSummary: 'Compact 2.4 GHz passive scan and deauth monitoring',
  },
  'wifi-rtl8821cu': {
    itemId: 'wifi-rtl8821cu',
    driverId: 'rtl8821cu',
    category: 'wifi',
    displayName: 'Realtek RTL8821CU / RTL8814AU (AC650 / AC1900)',
    chipset: 'RTL8821CU / RTL8814AU',
    usbIds: ['0bda:c811', '0bda:1a2b', '2357:0120', '0bda:8813', '2357:0106'],
    pciMatchHints: [],
    usbMatchHints: ['8821cu', '8814au', '0bda:c811', '0bda:8813'],
    kernelModules: ['8821cu', 'rtw88_8821cu', '8814au'],
    defaultMode: 'monitor',
    availableModes: WIFI_MODES,
    taskSummary: 'Multi-antenna USB Wi-Fi passive capture and driver check',
  },
  'wifi-ax210': {
    itemId: 'wifi-ax210',
    driverId: null,
    category: 'wifi',
    displayName: 'Intel Wi-Fi 6E AX210 / AX200 (M.2 / PCIe)',
    chipset: 'Intel AX210',
    usbIds: [],
    pciMatchHints: ['ax210', 'ax200', 'iwlwifi', '8086:2725', '8086:2723'],
    usbMatchHints: [],
    kernelModules: ['iwlwifi', 'iwlmvm'],
    defaultMode: 'monitor',
    availableModes: WIFI_MODES,
    taskSummary: 'Tri-band Wi-Fi 6E monitor mode via native iwlwifi kernel module',
  },
  'ble-heltec-t114': {
    itemId: 'ble-heltec-t114',
    driverId: 'heltec-t114-platypus-ble',
    category: 'ble',
    displayName: 'Heltec T114 (Platypus / Naughty Platypus BLE Dongle)',
    chipset: 'Nordic nRF52840 + SX1262',
    usbIds: ['239a:8029', '1915:521f', '2fe3:0100', '239a:0029', '303a:1001', '1366:1015'],
    pciMatchHints: [],
    usbMatchHints: ['heltec', 't114', 'platypus', 'naughty', 'nrf52840', 'nrf52', '239a:8029', 'cdc_acm'],
    kernelModules: ['cdc_acm'],
    defaultMode: 'passive-ble',
    availableModes: BLE_MODES,
    taskSummary: 'Nordic nRF52840 BLE sniffing, NUS telemetry, and 2.4 GHz packet inspection via Platypus / Naughty Platypus firmware',
  },
  'ble-nrf52840': {
    itemId: 'ble-nrf52840',
    driverId: 'heltec-t114-nrf52',
    category: 'ble',
    displayName: 'Nordic nRF52840 USB Dongle (PCA10059)',
    chipset: 'nRF52840',
    usbIds: ['1915:521f', '1915:c00a', '2fe3:0100'],
    pciMatchHints: [],
    usbMatchHints: ['nrf52840', 'pca10059', '1915:521f', 'nordic'],
    kernelModules: ['cdc_acm'],
    defaultMode: 'passive-ble',
    availableModes: BLE_MODES,
    taskSummary: 'BLE 5 / 802.15.4 Wireshark packet capture',
  },
  'ble-ubertooth': {
    itemId: 'ble-ubertooth',
    driverId: 'ubertooth-one',
    category: 'ble',
    displayName: 'Great Scott Gadgets Ubertooth One',
    chipset: 'CC2400',
    usbIds: ['1d50:6002', '1d50:6003', '1d50:6000', '1d50:6001', 'ffff:0004'],
    pciMatchHints: [],
    usbMatchHints: ['ubertooth', '1d50:6002', '1d50:6003'],
    kernelModules: ['usbcore'],
    defaultMode: 'passive-ble',
    availableModes: BLE_MODES,
    taskSummary: '2.4 GHz Bluetooth baseband and BLE channel 37/38/39 sniffing',
  },
  'ble-csr40': {
    itemId: 'ble-csr40',
    driverId: 'bt-rtl8761b-csr8510',
    category: 'ble',
    displayName: 'CSR 4.0 / 5.0 USB Bluetooth Dongle (CSR8510)',
    chipset: 'CSR8510',
    usbIds: ['0a12:0001'],
    pciMatchHints: [],
    usbMatchHints: ['csr8510', 'cambridge silicon', '0a12:0001'],
    kernelModules: ['btusb'],
    defaultMode: 'hci-up',
    availableModes: BLE_MODES,
    taskSummary: 'BlueZ HCI scanning, GATT inspection, and tracker checks',
  },
  'ble-sena-ud100': {
    itemId: 'ble-sena-ud100',
    driverId: 'bt-rtl8761b-csr8510',
    category: 'ble',
    displayName: 'Sena UD100-G03 Class 1 Long-Range Bluetooth USB',
    chipset: 'CSR8510 + PA',
    usbIds: ['0a12:0001'],
    pciMatchHints: [],
    usbMatchHints: ['sena', 'ud100', 'csr8510', '0a12:0001'],
    kernelModules: ['btusb'],
    defaultMode: 'hci-up',
    availableModes: BLE_MODES,
    taskSummary: 'Long-range Class 1 BlueZ scanning and beacon logging',
  },
  'ble-ub500': {
    itemId: 'ble-ub500',
    driverId: 'bt-rtl8761b-csr8510',
    category: 'ble',
    displayName: 'TP-Link UB500 / Realtek RTL8761B Bluetooth 5.0/5.3',
    chipset: 'RTL8761B',
    usbIds: ['0bda:8771', '0bda:a725', '2357:0604'],
    pciMatchHints: [],
    usbMatchHints: ['rtl8761', 'ub500', '2357:0604', '0bda:8771'],
    kernelModules: ['btusb', 'btrtl'],
    defaultMode: 'hci-up',
    availableModes: BLE_MODES,
    taskSummary: 'Continuous BLE 5.0+ advertisement sweeps via BlueZ',
  },
  'ble-bcm20702': {
    itemId: 'ble-bcm20702',
    driverId: 'bt-rtl8761b-csr8510',
    category: 'ble',
    displayName: 'Broadcom BCM20702 / Plugable USB-BT4LE',
    chipset: 'BCM20702',
    usbIds: ['0a5c:21e8', '0b05:190e'],
    pciMatchHints: [],
    usbMatchHints: ['bcm20702', 'broadcom bluetooth', '0a5c:21e8'],
    kernelModules: ['btusb', 'btbcm'],
    defaultMode: 'hci-up',
    availableModes: BLE_MODES,
    taskSummary: 'Broadcom HCI USB dongle for BlueZ audits',
  },
  'sdr-rtlsdr': {
    itemId: 'sdr-rtlsdr',
    driverId: 'rtlsdr-v3-v4',
    category: 'sdr',
    displayName: 'RTL-SDR Blog V3 / V4 (RTL2832U + R820T2)',
    chipset: 'RTL2832U',
    usbIds: ['0bda:2838', '0bda:2832'],
    pciMatchHints: [],
    usbMatchHints: ['rtl2838', 'rtl2832', 'rtl-sdr', '0bda:2838', '0bda:2832'],
    kernelModules: [],
    defaultMode: 'iq-rx',
    availableModes: SDR_MODES,
    taskSummary: '500 kHz–1.7 GHz ISM telemetry and ADS-B reception',
  },
  'sdr-heltect114': {
    itemId: 'sdr-heltect114',
    driverId: 'heltec-t114-nrf52',
    category: 'sdr',
    displayName: 'Meshtastic Heltec T114 / T-Echo (nRF52840 + SX1262)',
    chipset: 'SX1262 / nRF52840',
    usbIds: ['239a:8029', '1915:521f', '2fe3:0100', '239a:0029'],
    pciMatchHints: [],
    usbMatchHints: ['heltec', 't114', 'meshtastic', '239a:8029', 'nrf52'],
    kernelModules: ['cdc_acm'],
    defaultMode: 'serial-bridge',
    availableModes: SERIAL_MODES,
    taskSummary: 'LoRa mesh serial bridge and UF2 firmware flashing',
  },
  'sdr-flipper': {
    itemId: 'sdr-flipper',
    driverId: null,
    category: 'sdr',
    displayName: 'Flipper Zero (Sub-GHz, NFC, IR, BadUSB)',
    chipset: 'STM32WB55',
    usbIds: ['0483:5740'],
    pciMatchHints: [],
    usbMatchHints: ['flipper', '0483:5740'],
    kernelModules: ['cdc_acm'],
    defaultMode: 'serial-bridge',
    availableModes: SERIAL_MODES,
    taskSummary: 'Sub-GHz / NFC multi-tool USB CDC serial control',
  },
  'sdr-hackrf': {
    itemId: 'sdr-hackrf',
    driverId: 'hackrf-one',
    category: 'sdr',
    displayName: 'Great Scott Gadgets HackRF One / PortaPack',
    chipset: 'MAX2837 / RFFC5072',
    usbIds: ['1d50:6089', '1d50:cc15', '1d50:604b'],
    pciMatchHints: [],
    usbMatchHints: ['hackrf', 'portapack', '1d50:6089', '1d50:cc15'],
    kernelModules: ['usbcore'],
    defaultMode: 'iq-rx',
    availableModes: SDR_MODES,
    taskSummary: '1 MHz–6 GHz wideband SDR inspection',
  },
  'sdr-pandwarf': {
    itemId: 'sdr-pandwarf',
    driverId: 'pandwarf-cc1111',
    category: 'sdr',
    displayName: 'PandwaRF (Classic / Rogue / Marauder)',
    chipset: 'TI CC1111 + BLE',
    usbIds: ['1d50:60ff', '1d50:605b', '1d50:6048', '1d50:6047', '0451:4715'],
    pciMatchHints: [],
    usbMatchHints: ['pandwarf', 'gollumrf', 'cc1111', 'rfcat', '1d50:60ff', '1d50:605b', '0451:4715'],
    kernelModules: ['usbcore'],
    defaultMode: 'subghz-rx-audit',
    availableModes: PANDWARF_MODES,
    taskSummary: 'Authorized Sub-1 GHz (300–928 MHz) ASK/OOK/FSK/MSK signal inspection and BLE link setup',
  },
  'mcu-pi5': {
    itemId: 'mcu-pi5',
    driverId: null,
    category: 'mcu',
    displayName: 'Raspberry Pi 5 / Pi 4B (PlatyPi OS Host)',
    chipset: 'BCM2712 / BCM2711',
    usbIds: [],
    pciMatchHints: [],
    usbMatchHints: ['raspberry pi'],
    kernelModules: [],
    defaultMode: 'host-ready',
    availableModes: HOST_MODES,
    taskSummary: 'Host single-board field computer check',
  },
  'mcu-cp2102': {
    itemId: 'mcu-cp2102',
    driverId: 'cp210x-serial',
    category: 'mcu',
    displayName: 'Silicon Labs CP2102 / CH340 / FT232RL USB-UART Adapter',
    chipset: 'CP2102 / CH340',
    usbIds: ['10c4:ea60', '1a86:7523', '0403:6001'],
    pciMatchHints: [],
    usbMatchHints: ['cp210', 'ch340', 'ft232', '10c4:ea60', '1a86:7523', '0403:6001'],
    kernelModules: ['cp210x', 'ch341', 'ftdi_sio'],
    defaultMode: 'serial-bridge',
    availableModes: SERIAL_MODES,
    taskSummary: 'USB-UART serial console and flashing access',
  },
  'mcu-esp32': {
    itemId: 'mcu-esp32',
    driverId: 'biscuit-wardriver',
    category: 'mcu',
    displayName: 'ESP32 / ESP32-S3 DevKit (Biscuit / Marauder)',
    chipset: 'ESP32-S3 / WROOM',
    usbIds: ['303a:1001', '303a:0002', '303a:80c2', '10c4:ea60'],
    pciMatchHints: [],
    usbMatchHints: ['esp32', 'espressif', '303a:1001', '303a:0002', 'biscuit'],
    kernelModules: ['cdc_acm', 'cp210x'],
    defaultMode: 'serial-bridge',
    availableModes: SERIAL_MODES,
    taskSummary: 'ESP32 serial wardriving telemetry and firmware bridge',
  },
  'gps-neom': {
    itemId: 'gps-neom',
    driverId: 'usb-gps-ublox-pl2303',
    category: 'gps',
    displayName: 'u-blox NEO-6M / M8N / VK-162 USB GPS Receiver',
    chipset: 'u-blox NEO / G-Mouse',
    usbIds: ['1546:01a7', '1546:01a8', '1546:01a9', '067b:2303'],
    pciMatchHints: [],
    usbMatchHints: ['u-blox', 'ublox', '1546:', 'pl2303', '067b:2303', 'gnss', 'gps'],
    kernelModules: ['cdc_acm', 'pl2303'],
    defaultMode: 'gnss-nmea',
    availableModes: GPS_MODES,
    taskSummary: 'GNSS coordinate stream for Radar Skymap wardriving',
  },
  'gps-pn532': {
    itemId: 'gps-pn532',
    driverId: 'nfc-proxmark3-acr122u',
    category: 'gps',
    displayName: 'PN532 / Proxmark3 NFC & RFID Reader',
    chipset: 'PN532 / AT91SAM7S',
    usbIds: ['9ac4:4b8f', '2d2d:504d', '072f:2200'],
    pciMatchHints: [],
    usbMatchHints: ['proxmark', 'pn532', 'acr122', '9ac4:4b8f', '072f:2200'],
    kernelModules: ['cdc_acm'],
    defaultMode: 'nfc-poll',
    availableModes: NFC_MODES,
    taskSummary: 'Authorized 13.56 MHz / 125 kHz tag audit readiness',
  },
};

export function resolveSetupProfileForItem(
  itemOrId: string | Pick<HardwareItemDefinition, 'id' | 'name' | 'chipset' | 'category'>
): HardwareAutoSetupProfile {
  const id = typeof itemOrId === 'string' ? itemOrId : itemOrId.id;
  if (HARDWARE_SETUP_PROFILES[id]) {
    return HARDWARE_SETUP_PROFILES[id];
  }

  // Fallback for custom user-added hardware items
  const name = typeof itemOrId === 'string' ? id : itemOrId.name;
  const chipset = typeof itemOrId === 'string' ? 'Generic' : itemOrId.chipset;
  const category: HardwareCategoryId =
    typeof itemOrId === 'string' ? 'wifi' : itemOrId.category;
  const lower = `${name} ${chipset}`.toLowerCase();
  const availableModes =
    category === 'wifi'
      ? WIFI_MODES
      : category === 'ble'
      ? BLE_MODES
      : category === 'sdr'
      ? SDR_MODES
      : category === 'gps'
      ? lower.includes('nfc') || lower.includes('rfid') || lower.includes('pn532')
        ? NFC_MODES
        : GPS_MODES
      : SERIAL_MODES;

  const matchedDriverId = lower.includes('8812') || lower.includes('8821au')
    ? 'rtl8812au-8821au'
    : lower.includes('ar9271')
    ? 'ar9271-ath9k'
    : lower.includes('mt7612')
    ? 'mt7612u'
    : lower.includes('mt7921')
    ? 'mt7921au'
    : lower.includes('rtl8814')
    ? 'rtl8814au'
    : lower.includes('rtl8821cu')
    ? 'rtl8821cu'
    : lower.includes('ubertooth')
    ? 'ubertooth-one'
    : lower.includes('rtl-sdr') || lower.includes('2832')
    ? 'rtlsdr-v3-v4'
    : lower.includes('hackrf')
    ? 'hackrf-one'
    : lower.includes('pandwarf') || lower.includes('cc1111') || lower.includes('gollumrf')
    ? 'pandwarf-cc1111'
    : null;

  return {
    itemId: id,
    driverId: matchedDriverId,
    category,
    displayName: name,
    chipset,
    usbIds: [],
    pciMatchHints: [],
    usbMatchHints: [chipset.toLowerCase(), name.toLowerCase().split(/\s+/)[0] ?? ''].filter(
      (h) => h.length >= 3
    ),
    kernelModules: [],
    defaultMode: availableModes[0].id,
    availableModes,
    taskSummary: `${category.toUpperCase()} field task preparation`,
  };
}

export function getModeOption(
  profile: HardwareAutoSetupProfile,
  requestedMode?: string | null
): HardwareModeOption {
  if (requestedMode) {
    const found = profile.availableModes.find((m) => m.id === requestedMode);
    if (found) return found;
  }
  return profile.availableModes[0] ?? HOST_MODES[0];
}

export interface ModeAvailabilityStatus {
  available: boolean;
  reason?: string;
}

const BLE_PROMISCUOUS_CAPABLE_IDS = new Set([
  'ble-ubertooth',
  'ble-heltec-t114',
  'ble-nrf52840',
]);

/**
 * Determines whether a given operational mode (Monitor / Regular / Promiscuous) is genuinely
 * available for the hardware profile on the current host OS.
 */
export function isModeAvailableForProfile(
  profile: Pick<HardwareAutoSetupProfile, 'itemId' | 'category' | 'chipset'>,
  modeId: HardwareTaskModeId,
  hostPlatform?: string | null
): ModeAvailabilityStatus {
  const platform = (hostPlatform ?? '').toLowerCase();
  const isWindows = platform === 'win32' || platform === 'windows';
  const isMac = platform === 'darwin' || platform === 'macos';
  const isApkOffline = platform === 'android' || platform === 'browser' || platform === 'offline';

  if (profile.category === 'wifi') {
    if (modeId === 'monitor') {
      if (isMac) {
        return {
          available: false,
          reason: 'macOS restricts USB Wi-Fi monitor mode; pass adapter through to a Linux VM.',
        };
      }
      if (isWindows) {
        return {
          available: true,
          reason: 'Uses Npcap raw 802.11 (when NDIS driver supports it) or WSL2 usbipd-win.',
        };
      }
      if (isApkOffline) {
        return {
          available: true,
          reason: 'Requires root/Termux or Pi 5 bridge to execute iw monitor switch.',
        };
      }
      return { available: true };
    }
    if (modeId === 'managed' || modeId === 'promiscuous') {
      return { available: true };
    }
    return { available: false, reason: 'Not applicable for Wi-Fi adapters.' };
  }

  if (profile.category === 'ble') {
    if (modeId === 'promiscuous') {
      if (BLE_PROMISCUOUS_CAPABLE_IDS.has(profile.itemId)) {
        return { available: true };
      }
      const lowerChip = profile.chipset.toLowerCase();
      if (lowerChip.includes('ubertooth') || lowerChip.includes('nrf52') || lowerChip.includes('cc2400')) {
        return { available: true };
      }
      return {
        available: false,
        reason: 'Promiscuous BLE link-following requires Ubertooth One or nRF52840 sniffer firmware (standard HCI dongles only support passive advertising sweeps).',
      };
    }
    if (modeId === 'hci-up' || modeId === 'passive-ble') {
      return { available: true };
    }
    return { available: false, reason: 'Not applicable for BLE adapters.' };
  }

  return { available: true };
}

export interface ParsedWifiInterface {
  name: string;
  phy: string;
  type: string;
}

/**
 * Parses `iw dev` output into strictly validated wireless interface entries.
 */
export function parseIwDevOutput(output: string): ParsedWifiInterface[] {
  const results: ParsedWifiInterface[] = [];
  let currentPhy = 'phy0';
  let currentIface = '';
  let currentType = 'unknown';

  const flush = () => {
    if (currentIface && SAFE_IFACE_REGEX.test(currentIface)) {
      results.push({ name: currentIface, phy: currentPhy, type: currentType });
    }
    currentIface = '';
    currentType = 'unknown';
  };

  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim();
    const phyMatch = /^phy#(\d+)$/.exec(line);
    if (phyMatch) {
      flush();
      currentPhy = `phy${phyMatch[1]}`;
      continue;
    }
    const ifaceMatch = /^Interface\s+([a-zA-Z0-9_-]{2,20})$/.exec(line);
    if (ifaceMatch) {
      flush();
      currentIface = ifaceMatch[1];
      continue;
    }
    const typeMatch = /^type\s+([a-zA-Z0-9._-]+)$/.exec(line);
    if (typeMatch && currentIface) {
      currentType = typeMatch[1].toLowerCase();
    }
  }
  flush();
  return results;
}

export interface ParsedHciInterface {
  name: string;
  isUp: boolean;
}

/**
 * Parses `hciconfig` output into strictly validated Bluetooth HCI adapters.
 */
export function parseHciconfigOutput(output: string): ParsedHciInterface[] {
  const results: ParsedHciInterface[] = [];
  let currentName = '';
  let currentBlock = '';

  const flush = () => {
    if (currentName && SAFE_HCI_REGEX.test(currentName)) {
      const isUp = /\bUP\s+RUNNING\b|\bUP\b/.test(currentBlock);
      results.push({ name: currentName, isUp });
    }
    currentName = '';
    currentBlock = '';
  };

  for (const rawLine of output.split(/\r?\n/)) {
    const header = /^(hci\d{1,2}):/.exec(rawLine.trim());
    if (header) {
      flush();
      currentName = header[1];
      currentBlock = rawLine;
    } else if (currentName) {
      currentBlock += ' ' + rawLine;
    }
  }
  flush();
  return results;
}

/**
 * Matches a profile against detected `lsusb` and `lspci` lines.
 */
export function matchProfileInBusLines(
  profile: HardwareAutoSetupProfile,
  usbLines: string[],
  pciLines: string[]
): { detected: boolean; via: 'usb' | 'pci' | 'none'; matchedLine: string | null } {
  const lowerUsbIds = profile.usbIds.map((id) => id.toLowerCase());
  const lowerUsbHints = profile.usbMatchHints.map((h) => h.toLowerCase());
  const lowerPciHints = profile.pciMatchHints.map((h) => h.toLowerCase());

  for (const line of usbLines) {
    const lower = line.toLowerCase();
    if (lowerUsbIds.some((vidPid) => lower.includes(vidPid))) {
      return { detected: true, via: 'usb', matchedLine: line };
    }
    if (lowerUsbHints.some((hint) => hint.length >= 3 && lower.includes(hint))) {
      return { detected: true, via: 'usb', matchedLine: line };
    }
  }

  for (const line of pciLines) {
    const lower = line.toLowerCase();
    if (lowerPciHints.some((hint) => hint.length >= 3 && lower.includes(hint))) {
      return { detected: true, via: 'pci', matchedLine: line };
    }
  }

  return { detected: false, via: 'none', matchedLine: null };
}

/**
 * Builds a clean driver install plan with safe allowlisted packages and script content.
 */
export function buildDriverInstallPlanForProfile(
  profile: HardwareAutoSetupProfile,
  targetOs: TargetOsId,
  missingModules: string[],
  missingPackages: string[]
): HardwareDriverInstallPlan | null {
  if (!profile.driverId) return null;
  const driver = getDriverById(profile.driverId);
  if (!driver) return null;

  const spec = driver.osSpecs[targetOs];
  const script = buildDriverInstallScript(driver, targetOs);
  const safePackages = spec.packages.filter((p) => SAFE_PKG_NAME_REGEX.test(p));
  const safeModules = spec.kernelModules.filter((m) => SAFE_MODULE_NAME_REGEX.test(m));
  const installCommandSummary =
    (targetOs === 'kali-debian' || targetOs === 'pi-os') && safePackages.length > 0
      ? `sudo apt-get update && sudo apt-get install -y ${safePackages.join(' ')}`
      : spec.installCommands.join(' && ');

  return {
    driverId: driver.id,
    driverName: driver.name,
    chipset: driver.chipset,
    targetOs,
    packages: safePackages,
    kernelModules: safeModules,
    missingModules,
    missingPackages,
    officialUrl: spec.officialUrl,
    installCommandSummary,
    scriptFilename: script.filename,
    scriptContent: script.content,
    notes: spec.notes,
  };
}

/**
 * Generates a copy/downloadable bash script that detects the hardware, installs missing drivers
 * (when applicable), and places the device into the requested operational mode.
 */
export function buildHardwareModeSetupScript(params: {
  profile: HardwareAutoSetupProfile;
  mode: HardwareModeOption;
  interfaceName?: string | null;
  driverPlan?: HardwareDriverInstallPlan | null;
}): { filename: string; content: string; commandPreview: string } {
  const safeSlug = params.profile.itemId.replace(/[^a-z0-9_-]/gi, '-').toLowerCase();
  const iface =
    params.interfaceName &&
    (SAFE_IFACE_REGEX.test(params.interfaceName) || SAFE_HCI_REGEX.test(params.interfaceName))
      ? params.interfaceName
      : params.profile.category === 'ble'
      ? 'hci0'
      : 'wlan1';

  const commandPreview = params.mode.cliPreview
    .replaceAll('<iface>', iface)
    .replaceAll('<hci>', iface);

  const lines: string[] = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `# PlatyPiOS Auto-Setup Script — ${params.profile.displayName} (${params.profile.chipset})`,
    `# Target Mode: ${params.mode.label}`,
    '',
    `echo "[1/3] Checking connected hardware for ${params.profile.chipset}..."`,
  ];

  if (params.profile.usbIds.length > 0) {
    lines.push(`lsusb | grep -iE "${params.profile.usbIds.join('|')}" || echo "  (Not seen via lsusb — verify USB cable/hub)"`);
  } else {
    lines.push('lspci -nn | grep -iE "network|wireless" || true');
  }

  lines.push('');
  if (params.driverPlan) {
    lines.push(`echo "[2/3] Ensuring driver (${params.driverPlan.driverName}) is installed..."`);
    if (params.driverPlan.packages.length > 0 && params.driverPlan.targetOs === 'kali-debian') {
      lines.push(`if ! dpkg -s ${params.driverPlan.packages[0]} >/dev/null 2>&1; then`);
      lines.push(`  sudo apt-get update && sudo apt-get install -y ${params.driverPlan.packages.join(' ')}`);
      lines.push('fi');
    }
    for (const mod of params.profile.kernelModules.filter((m) => SAFE_MODULE_NAME_REGEX.test(m))) {
      lines.push(`sudo modprobe ${mod} || true`);
    }
  } else {
    lines.push('echo "[2/3] Loading native kernel modules..."');
    for (const mod of params.profile.kernelModules.filter((m) => SAFE_MODULE_NAME_REGEX.test(m))) {
      lines.push(`sudo modprobe ${mod} || true`);
    }
  }

  lines.push('');
  lines.push(`echo "[3/3] Switching device into ${params.mode.label}..."`);
  if (params.profile.category === 'wifi') {
    lines.push(`IFACE="${iface}"`);
    if (params.mode.id === 'promiscuous') {
      lines.push('sudo ip link set "$IFACE" down');
      lines.push('sudo iw dev "$IFACE" set type managed');
      lines.push('sudo ip link set "$IFACE" up');
      lines.push('sudo ip link set "$IFACE" promisc on');
      lines.push('ip link show "$IFACE" && iw dev "$IFACE" info');
    } else if (params.mode.id === 'managed') {
      lines.push('sudo ip link set "$IFACE" down');
      lines.push('sudo iw dev "$IFACE" set type managed');
      lines.push('sudo ip link set "$IFACE" promisc off || true');
      lines.push('sudo ip link set "$IFACE" up');
      lines.push('iw dev "$IFACE" info');
    } else {
      lines.push('sudo ip link set "$IFACE" down');
      lines.push('sudo iw dev "$IFACE" set type monitor');
      lines.push('sudo ip link set "$IFACE" promisc off || true');
      lines.push('sudo ip link set "$IFACE" up');
      lines.push('iw dev "$IFACE" info');
    }
  } else if (params.profile.category === 'ble') {
    lines.push('sudo rfkill unblock bluetooth || true');
    lines.push(`sudo hciconfig ${iface} up || true`);
    if (params.mode.id === 'promiscuous') {
      lines.push('ubertooth-btle -p -A 37 || echo "Connect Ubertooth One or nRF52840 sniffer for promiscuous BLE"');
    } else if (params.mode.id === 'passive-ble') {
      lines.push('ubertooth-btle -f || sudo btmon');
    } else {
      lines.push(`hciconfig -a ${iface}`);
    }
  } else if (params.profile.category === 'sdr') {
    if (params.mode.id === 'subghz-rx-audit') {
      lines.push('lsusb | grep -iE "1d50:(60ff|605b|6048|6047)|0451:4715" || echo "PandwaRF CC1111 not detected over USB"');
    } else if (params.mode.id === 'ble-control-link') {
      lines.push('sudo rfkill unblock bluetooth || true');
      lines.push('bluetoothctl list && hciconfig -a || true');
    } else {
      lines.push(params.mode.id === 'adsb-1090' ? 'dump1090 --interactive || rtl_433 -f 915M' : 'rtl_test -t || hackrf_info');
    }
  } else if (params.profile.category === 'gps') {
    lines.push('ls -l /dev/ttyACM* /dev/ttyUSB* 2>/dev/null || echo "No serial GNSS device found"');
    lines.push('echo "To verify live NMEA fix: cgps -s"');
  } else if (params.profile.category === 'mcu') {
    lines.push('ls -l /dev/ttyACM* /dev/ttyUSB* 2>/dev/null || echo "No USB serial device found"');
  } else {
    lines.push('uname -a && ip -br addr');
  }

  lines.push('');
  lines.push(`echo "Done: ${params.profile.displayName} prepared for ${params.mode.shortLabel}."`);

  return {
    filename: `platypi-setup-${safeSlug}-${params.mode.id}.sh`,
    content: lines.join('\n'),
    commandPreview,
  };
}

export interface WindowsNetAdapterCandidate {
  Name?: string;
  InterfaceDescription?: string;
  Status?: string;
  PromiscuousMode?: boolean;
  PnPDeviceID?: string;
}

/**
 * Matches a Windows `Get-NetAdapter` entry to a hardware profile using:
 *   1. Exact USB VID:PID inside `PnPDeviceID` (e.g. `USB\VID_0E8D&PID_7961\...`)
 *   2. Specific chipset/model hints in `Name` + `InterfaceDescription`
 *   3. Single wireless adapter fallback when the USB device is already confirmed on the bus
 */
export function matchWindowsNetAdapterForProfile<T extends WindowsNetAdapterCandidate>(
  adapters: T[],
  usbIds: string[],
  hints: string[],
  busAlreadyDetected: boolean
): T | null {
  if (!Array.isArray(adapters) || adapters.length === 0) return null;

  const normalizedUsbIds = new Set(usbIds.map((u) => u.trim().toLowerCase()).filter(Boolean));
  if (normalizedUsbIds.size > 0) {
    const byVidPid = adapters.find((a) => {
      const pnp = String(a.PnPDeviceID ?? '').toLowerCase();
      const m = /vid_([0-9a-f]{4})&pid_([0-9a-f]{4})/.exec(pnp);
      if (m && normalizedUsbIds.has(`${m[1]}:${m[2]}`)) return true;
      return Array.from(normalizedUsbIds).some((id) => pnp.includes(id));
    });
    if (byVidPid) return byVidPid;
  }

  const lowerHints = hints.map((h) => h.trim().toLowerCase()).filter((h) => h.length >= 3);
  if (lowerHints.length > 0) {
    const byHint = adapters.find((a) => {
      const desc = `${a.Name ?? ''} ${a.InterfaceDescription ?? ''}`.toLowerCase();
      return lowerHints.some((h) => desc.includes(h));
    });
    if (byHint) return byHint;
  }

  if (busAlreadyDetected) {
    const wifiOnly = adapters.filter((a) =>
      /(wi-?fi|wireless|802\.11|wlan|mediatek|realtek.*(?:88|81|76)|atheros|ralink|rz608)/i.test(
        `${a.Name ?? ''} ${a.InterfaceDescription ?? ''}`
      )
    );
    // Prefer USB-backed PnPDeviceID adapters when multiple Wi-Fi NICs exist
    const usbWifi = wifiOnly.filter((a) => /^usb\\/i.test(String(a.PnPDeviceID ?? '')));
    if (usbWifi.length === 1) return usbWifi[0];
    if (wifiOnly.length === 1) return wifiOnly[0];
    const secondary = wifiOnly.find((a) => /wi-?fi\s*[2-9]/i.test(String(a.Name ?? '')));
    if (secondary) return secondary;
  }

  return null;
}

/**
 * Strictly parses Npcap `wlanhelper.exe <adapter> mode` stdout so error/usage messages
 * that merely contain the word "monitor" are never misreported as monitor mode.
 */
export function parseWlanHelperModeOutput(stdout: string | null | undefined): 'monitor' | 'managed' | 'promiscuous' | null {
  const cleaned = String(stdout ?? '').trim().toLowerCase();
  if (!cleaned) return null;
  if (/\b(error|failed|fail|cannot|not supported|unsupported|denied|access|usage|invalid|unknown)\b/.test(cleaned)) {
    return null;
  }
  const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (line === 'monitor' || /^(?:current\s+)?mode\s*[:=]\s*monitor\b/.test(line)) {
      return 'monitor';
    }
    if (
      line === 'managed' ||
      line === 'master' ||
      line === 'extsta' ||
      line === 'station' ||
      /^(?:current\s+)?mode\s*[:=]\s*(?:managed|master|extsta|station)\b/.test(line)
    ) {
      return 'managed';
    }
    if (
      line === 'promiscuous' ||
      line === 'networkmonitor' ||
      /^(?:current\s+)?mode\s*[:=]\s*(?:promiscuous|networkmonitor)\b/.test(line)
    ) {
      return 'promiscuous';
    }
  }
  return null;
}

export const SAFE_WIN_IFACE_REGEX = /^[a-zA-Z0-9 _()-]{1,64}$/;
export const SAFE_WIN_BARE_GUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/**
 * Strips curly braces (`{...}` or accidental `{{...}}`) from a Windows interface GUID.
 * Npcap's WlanHelper.cpp wraps the CLI GUID argument in `{` + arg + `}` internally
 * before calling `myGUIDFromString`, so passing `{guid}` creates `{{guid}}` and fails
 * with `Error: SetWlanOperationMode::myGUIDFromString error Failure`.
 */
export function normalizeWlanHelperGuid(raw: string | null | undefined): string | null {
  const trimmed = String(raw ?? '').trim().replace(/^\{+|\}+$/g, '').trim();
  if (!SAFE_WIN_BARE_GUID_REGEX.test(trimmed)) return null;
  return trimmed.toLowerCase();
}

/**
 * Parses `netsh wlan show interfaces` stdout to extract adapter name, description,
 * and bare GUID (no braces) as a fallback when PowerShell `InterfaceGuid` is missing.
 */
export function parseNetshWlanInterfaces(
  stdout: string | null | undefined
): Array<{ name: string; guid: string; description: string }> {
  const text = String(stdout ?? '');
  if (!text.trim()) return [];
  const results: Array<{ name: string; guid: string; description: string }> = [];
  let currentName = '';
  let currentDesc = '';
  let currentGuid: string | null = null;

  const flush = () => {
    if (currentName && currentGuid) {
      results.push({ name: currentName, guid: currentGuid, description: currentDesc });
    }
    currentName = '';
    currentDesc = '';
    currentGuid = null;
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }
    const nameMatch = /^name\s*:\s*(.+)$/i.exec(line);
    if (nameMatch) {
      if (currentName && currentGuid) flush();
      currentName = nameMatch[1].trim();
      continue;
    }
    const descMatch = /^description\s*:\s*(.+)$/i.exec(line);
    if (descMatch) {
      currentDesc = descMatch[1].trim();
      continue;
    }
    const guidMatch = /^guid\s*:\s*(\{?[0-9a-fA-F-]{36}\}?)$/i.exec(line);
    if (guidMatch) {
      currentGuid = normalizeWlanHelperGuid(guidMatch[1]);
      continue;
    }
  }
  flush();
  return results;
}

/**
 * Builds ordered CLI targets for Npcap `wlanhelper.exe`. Always passes the bare
 * 36-char UUID (without `{}`) FIRST so `WlanHelper.cpp`'s internal `{...}` wrapping
 * succeeds and never triggers `myGUIDFromString` errors on custom names like "Marx".
 */
export function buildWlanHelperTargets(
  adapterName: string | null | undefined,
  adapterGuid: string | null | undefined
): string[] {
  const targets: string[] = [];
  const pushUnique = (val: string | null) => {
    if (val && !targets.includes(val)) targets.push(val);
  };

  pushUnique(normalizeWlanHelperGuid(adapterGuid));
  pushUnique(normalizeWlanHelperGuid(adapterName));

  const trimmedName = String(adapterName ?? '').trim();
  if (trimmedName && !normalizeWlanHelperGuid(trimmedName) && SAFE_WIN_IFACE_REGEX.test(trimmedName)) {
    pushUnique(trimmedName);
  }
  return targets;
}

/**
 * Detects `wlanhelper.exe` failure text even when the binary exits with code 0.
 */
export function isWlanHelperOutputFailure(
  stdout: string | null | undefined,
  stderr?: string | null
): boolean {
  const combined = `${stderr ?? ''} ${stdout ?? ''}`.trim().toLowerCase();
  if (!combined) return false;
  return (
    /myguidfromstring|error\s*:|error\s*code\s*=|not\s+supported|unsupported|access\s+is\s+denied|\bfailure\b|\bfailed\b|\bunknown\s+mode\b|\busage\s*:/i.test(
      combined
    )
  );
}

/**
 * Produces accurate, actionable diagnostics when Windows refuses monitor mode.
 */
export function formatWindowsMonitorFailureMessage(params: {
  interfaceName: string;
  afterMode: string;
  adapterGuid?: string | null;
  chipset?: string;
  detail: string;
  isElevated: boolean;
}): string {
  const cleanedDetail = String(params.detail ?? '').trim().slice(0, 180);
  const bareGuid = normalizeWlanHelperGuid(params.adapterGuid);
  const targetLabel = bareGuid ? `"${params.interfaceName}" (${bareGuid})` : `"${params.interfaceName}"`;
  const lower = cleanedDetail.toLowerCase();

  if (!params.isElevated || /error\s*code\s*=\s*5\b|access\s+is\s+denied|\bdenied\b|\badmin\b|\bpriv/.test(lower)) {
    return `Administrator rights required to switch ${targetLabel} into monitor mode (${cleanedDetail || 'relaunch RUN-PLATYPI-LIVE.bat and accept the UAC prompt'}).`;
  }

  if (/myguidfromstring/.test(lower)) {
    return `Npcap wlanhelper.exe could not resolve a valid WLAN GUID for ${targetLabel} (${cleanedDetail}). Check "netsh wlan show interfaces" to confirm the adapter is enabled in WLAN AutoConfig and retry.`;
  }

  if (/error\s*code\s*=\s*50\b|not\s+supported|not\s+accepted|unsupported/.test(lower)) {
    const isMt7921 = /mt7921|7961|pau0f|awus036axml/i.test(String(params.chipset ?? ''));
    const bypassNote = isMt7921
      ? ' Tools like wifit3 switch MT7921AU/PAU0F on Windows by bypassing Windows NDIS with WinUSB + userspace PyUSB — Npcap wlanhelper.exe cannot override the vendor NDIS driver. Use WinUSB/PyUSB, WSL2 usbipd-win, or boot PlatyPi Kali/Parrot/Pi 5 for native mt7921u monitor mode.'
      : ' Ensure Npcap was installed with raw 802.11 support, or use WinUSB/WSL2 usbipd-win/Linux for native monitor mode.';
    return `Windows NDIS driver for ${targetLabel} rejected monitor mode (${cleanedDetail || 'error code = 50: not supported'}).${bypassNote}`;
  }

  return `Windows driver for ${targetLabel} stayed in ${params.afterMode || 'unknown'} mode (${cleanedDetail || 'NDIS driver refused monitor mode — ensure Npcap raw 802.11 support is enabled or use WinUSB/WSL2 usbipd-win'}).`;
}

/**
 * Prevents stale background `/api/hardware/scan` responses from reverting a freshly applied
 * mode switch or resetting `targetMode` back to `monitor` when the scan did not switch modes.
 */
export function shouldAcceptHardwareSetupUpdate(
  existing: HardwareAutoSetupResult | undefined,
  incoming: HardwareAutoSetupResult
): boolean {
  if (!existing) return true;
  const existingTs = Date.parse(existing.checkedAt || '');
  const incomingTs = Date.parse(incoming.checkedAt || '');
  if (Number.isFinite(existingTs) && Number.isFinite(incomingTs) && incomingTs < existingTs) {
    return false;
  }
  return true;
}

export function loadHardwareSetupStatuses(): Record<string, HardwareAutoSetupResult> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PLATYPI_HARDWARE_SETUP_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveHardwareSetupStatus(result: HardwareAutoSetupResult): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadHardwareSetupStatuses();
    const prev = existing[result.itemId];
    if (!shouldAcceptHardwareSetupUpdate(prev, result)) {
      return;
    }
    const merged: HardwareAutoSetupResult =
      prev &&
      prev.modeApplied &&
      !result.modeApplied &&
      result.detected === prev.detected &&
      result.currentMode &&
      prev.currentMode &&
      result.currentMode.toLowerCase() === prev.currentMode.toLowerCase()
        ? {
            ...result,
            targetMode: prev.targetMode,
            targetModeLabel: prev.targetModeLabel,
            modeApplied: prev.modeApplied,
            message: prev.message,
          }
        : result;
    if (prev && JSON.stringify(prev) === JSON.stringify(merged)) {
      return;
    }
    const updated = { ...existing, [merged.itemId]: merged };
    window.localStorage.setItem(PLATYPI_HARDWARE_SETUP_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(
      new CustomEvent(PLATYPI_HARDWARE_SETUP_CHANGED_EVENT, { detail: updated })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function removeHardwareSetupStatus(itemId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadHardwareSetupStatuses();
    if (!(itemId in existing)) return;
    const updated = { ...existing };
    delete updated[itemId];
    window.localStorage.setItem(PLATYPI_HARDWARE_SETUP_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(
      new CustomEvent(PLATYPI_HARDWARE_SETUP_CHANGED_EVENT, { detail: updated })
    );
  } catch {
    // Ignore storage errors
  }
}
