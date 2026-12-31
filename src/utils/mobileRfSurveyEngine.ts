/**
 * Pure TypeScript engine for Mobile RF Site Survey, Geospatial Wireless Telemetry,
 * Spectrum Mapping, Passive Beacon / 802.11 Management Frame Logging,
 * BLE Advertisement Discovery, Multi-Node Hardware Fleet Management, and
 * WiGLE v1.4 / Wardrift / GeoJSON exports.
 *
 * Strictly receive-only and zero-emulation (safe for browser and Node.js tests).
 */

import type { WardriveEntry } from './spectrumWardriveLogic.ts';
import { escapeSafeCsvField, haversineDistanceKm } from './spectrumWardriveLogic.ts';

export type RfBandBucket = '2.4ghz' | '5ghz' | '6ghz' | 'ble';
export type SurveyLayerId = 'all' | 'wifi' | 'ble' | 'nodes' | 'path' | 'heat';
export type SurveySignalTier = 'strong' | 'fair' | 'weak';

export type MgmtFrameSubtype =
  | 'BEACON'
  | 'PROBE_REQ'
  | 'PROBE_RESP'
  | 'ASSOC_REQ'
  | 'ASSOC_RESP'
  | 'AUTH'
  | 'REASSOC'
  | 'ACTION'
  | 'DEAUTH_OBS';

export type NodeTransportId = 'web-serial' | 'web-ble-nus' | 'host-api' | 'sd-import';

export interface SurveyNodeCatalogSpec {
  id: string;
  name: string;
  shortName: string;
  vendor: string;
  chipset: string;
  firmwareOptions: string[];
  bands: string[];
  capabilities: string[];
  transports: NodeTransportId[];
  hasIntegratedGps: boolean;
  hasWifi: boolean;
  hasBle: boolean;
  hasLora: boolean;
  serialBaud?: number;
  usbHint?: string;
  defaultRole: string;
  notes: string;
  featured?: boolean;
}

export interface ActiveSurveyNode {
  instanceId: string;
  specId: string;
  label: string;
  firmware: string;
  transport: NodeTransportId;
  active: boolean;
  connected: boolean;
  lastSeenIso: string | null;
  framesLogged: number;
  portOrHint: string;
  role: string;
  hasGps: boolean;
  lat: number | null;
  lon: number | null;
}

export interface SurveyWaypoint {
  id: string;
  label: string;
  lat: number;
  lon: number;
  altitudeM: number | null;
  accuracyM: number | null;
  speedKmh: number;
  headingDeg: number | null;
  peakRssiDbm: number | null;
  apCount: number;
  bleCount: number;
  capturedAtIso: string;
  note?: string;
}

export interface MgmtFrameLogEntry {
  id: string;
  timestampIso: string;
  subtype: MgmtFrameSubtype;
  bssid: string;
  sourceMac: string;
  ssid: string;
  channel: number;
  band: '2.4ghz' | '5ghz' | '6ghz';
  rssiDbm: number;
  authSummary: string;
  beaconIntervalMs?: number;
  nodeLabel: string;
  lat: number | null;
  lon: number | null;
  rawSummary: string;
}

export interface BleAdRecord {
  id: string;
  timestampIso: string;
  mac: string;
  name: string;
  channel: 37 | 38 | 39;
  phy: '1M' | '2M' | 'Coded-LR';
  rssiDbm: number;
  companyIdHex: string;
  vendor: string;
  serviceUuids: string[];
  classification: string;
  rawHex: string;
  nodeLabel: string;
  lat: number | null;
  lon: number | null;
  sightings: number;
}

export interface ChannelOccupancyBucket {
  key: string;
  channel: number;
  label: string;
  freqMhz: number;
  band: RfBandBucket;
  count: number;
  peakRssiDbm: number | null;
  avgRssiDbm: number | null;
  openCount: number;
}

export interface CoverageAuditSummary {
  totalAps: number;
  totalBle: number;
  strongCount: number;
  fairCount: number;
  weakCount: number;
  openNetworkCount: number;
  wepLegacyCount: number;
  wpa3Count: number;
  hiddenSsidCount: number;
  band24Count: number;
  band5Count: number;
  band6Count: number;
  deadZoneWaypoints: number;
  avgRssiDbm: number | null;
  peakRssiDbm: number | null;
}

export interface GeoBounds {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
  centerLat: number;
  centerLon: number;
  spanDegLat: number;
  spanDegLon: number;
}

/**
 * Researched catalog of real-world mobile RF site survey, passive Wi-Fi/BLE wardriving,
 * and geospatial telemetry nodes (including Naughty Platypus / Heltec T114 v2).
 */
export const RF_SURVEY_NODE_CATALOG: SurveyNodeCatalogSpec[] = [
  {
    id: 'heltec-t114-naughty-platypus',
    name: 'Heltec T114 v2 — Naughty Platypus FW',
    shortName: 'Naughty Platypus',
    vendor: 'Heltec Automation / PlatyPi',
    chipset: 'Nordic nRF52840 + SX1262 LoRa',
    firmwareOptions: ['Naughty Platypus 2.4 (Dual-Link BLE + NUS)', 'Naughty Platypus Bridge'],
    bands: ['BLE 5.0 (2.4 GHz)', 'LoRa Sub-GHz (915/868 MHz)'],
    capabilities: ['BLE Adv 37/38/39', 'Coded-LR PHY', 'Read-Only GATT', 'L76K GNSS', 'NUS Relay'],
    transports: ['web-serial', 'web-ble-nus', 'sd-import'],
    hasIntegratedGps: true,
    hasWifi: false,
    hasBle: true,
    hasLora: true,
    serialBaud: 115200,
    usbHint: '/dev/platypi-t114 · USB-C CDC',
    defaultRole: 'Primary BLE + GNSS Companion Node',
    notes:
      'Dual-link passive BLE 5.0 & LoRa mesh node (nRF52840 has no native Wi-Fi; pair with a Wi-Fi node or host radio for 802.11 coverage).',
    featured: true,
  },
  {
    id: 'heltec-t114-platypus-ble',
    name: 'Heltec T114 v2 — Platypus BLE Adapter FW',
    shortName: 'Platypus T114',
    vendor: 'Heltec Automation / PlatyPi',
    chipset: 'Nordic nRF52840 + SX1262 LoRa',
    firmwareOptions: ['Platypus BLE Adapter 2.4'],
    bands: ['BLE 5.0 (2.4 GHz)', 'LoRa Sub-GHz'],
    capabilities: ['BLE Adv 37/38/39', 'BlueZ hci1 Bridge', 'L76K GNSS', '1M/2M/LR PHY'],
    transports: ['web-serial', 'host-api', 'sd-import'],
    hasIntegratedGps: true,
    hasWifi: false,
    hasBle: true,
    hasLora: true,
    serialBaud: 115200,
    usbHint: 'BlueZ hci1 · /dev/platypi-t114',
    defaultRole: 'Dedicated External BLE Adapter',
    notes:
      'Keeps host internal Bluetooth free for audio/HID while feeding passive BLE advertisements and L76K GPS into PlatyPi.',
    featured: true,
  },
  {
    id: 'biscuit-pro-ultra',
    name: 'Biscuit Pro / Ultra (Dual-MCU Wardriver)',
    shortName: 'Biscuit Pro',
    vendor: 'Biscuit Shop',
    chipset: 'ESP32-C5 (Wi-Fi 6 + BLE) + ESP32-WROOM',
    firmwareOptions: ['Biscuit Manager FW', 'WiGLE / WDG Sync'],
    bands: ['Wi-Fi 2.4 GHz', 'Wi-Fi 5 GHz', 'BLE 5.x'],
    capabilities: ['Dual-Band Beacons', '802.11 Mgmt Frames', 'BLE Tracker Tagging', 'SD PCAP'],
    transports: ['web-serial', 'web-ble-nus', 'host-api', 'sd-import'],
    hasIntegratedGps: true,
    hasWifi: true,
    hasBle: true,
    hasLora: false,
    serialBaud: 115200,
    usbHint: 'USB-C CDC · Dual RP-SMA (Ultra)',
    defaultRole: 'Dual-Band Mobile Wardriver',
    notes:
      'Dual-MCU architecture dedicates ESP32-C5 to fast 2.4/5 GHz scanning & BLE while the companion MCU handles telemetry.',
    featured: true,
  },
  {
    id: 'awok-dual-c5',
    name: 'AWOK Dual C5 Touch / C5 Mini',
    shortName: 'AWOK Dual C5',
    vendor: 'AWOK Dynamics',
    chipset: 'Dual Espressif ESP32-C5',
    firmwareOptions: ['ESP32 Marauder C5', 'GhostESP C5'],
    bands: ['Wi-Fi 2.4 GHz', 'Wi-Fi 5 GHz (Wi-Fi 6)', 'BLE 5.x'],
    capabilities: ['Split-Channel Sweep', 'L1/L5 GNSS', 'WiGLE CSV', 'Dual-Radio Sync'],
    transports: ['web-serial', 'sd-import'],
    hasIntegratedGps: true,
    hasWifi: true,
    hasBle: true,
    hasLora: false,
    serialBaud: 115200,
    usbHint: 'USB-C Serial · Active L1/L5 GPS',
    defaultRole: 'Split-Channel Wi-Fi 6 Survey Node',
    notes:
      'Simultaneous dual ESP32-C5 radios reduce channel-hopping loss across 2.4 GHz and 5 GHz bands during highway-speed drives.',
    featured: true,
  },
  {
    id: 'midwest-piglet-c5',
    name: 'The Piglet (Seeed XIAO ESP32-C5/S3)',
    shortName: 'The Piglet',
    vendor: 'Midwest Gadgets / Hamspiced',
    chipset: 'Seeed XIAO ESP32-C5 / S3 + ATGM336H GPS',
    firmwareOptions: ['Piglet WiGLE Logger', 'ESP32 Marauder'],
    bands: ['Wi-Fi 2.4 GHz', 'Wi-Fi 5 GHz (C5)', 'BLE'],
    capabilities: ['Auto WiGLE CSV', 'MicroSD Logging', 'OLED Telemetry', 'ATGM336H GPS'],
    transports: ['web-serial', 'sd-import'],
    hasIntegratedGps: true,
    hasWifi: true,
    hasBle: true,
    hasLora: false,
    serialBaud: 115200,
    usbHint: 'USB-C · MicroSD WiGLE v1.4',
    defaultRole: 'Pocket Dash Wardriver',
    notes:
      'Ultra-compact turnkey PCB that logs WiGLE-compatible CSV straight to MicroSD with external GPS antenna support.',
  },
  {
    id: 'lilygo-t-deck-plus',
    name: 'LILYGO T-Deck Plus (Cyberdeck)',
    shortName: 'T-Deck Plus',
    vendor: 'LILYGO',
    chipset: 'ESP32-S3 + SX1262 LoRa + GPS',
    firmwareOptions: ['GhostESP: Revival', 'ESP32 Marauder', 'Bruce FW', 'Meshtastic'],
    bands: ['Wi-Fi 2.4 GHz', 'BLE 5.0', 'LoRa Sub-GHz'],
    capabilities: ['2.8" IPS UI', 'QWERTY Control', 'GPS Logging', 'Wireshark USB Stream'],
    transports: ['web-serial', 'sd-import'],
    hasIntegratedGps: true,
    hasWifi: true,
    hasBle: true,
    hasLora: true,
    serialBaud: 115200,
    usbHint: 'USB-C · 2000mAh Integrated',
    defaultRole: 'Handheld Survey Console',
    notes:
      'Standalone touchscreen & keyboard node popular for running GhostESP, Marauder, or Bruce alongside onboard GPS.',
  },
  {
    id: 'lilygo-t-beam-supreme',
    name: 'LILYGO T-Beam / T-Beam Supreme',
    shortName: 'T-Beam',
    vendor: 'LILYGO',
    chipset: 'ESP32 / ESP32-S3 + SX1262 LoRa + GNSS',
    firmwareOptions: ['Meshtastic Telemetry', 'ESP32 Marauder', 'Custom Serial Logger'],
    bands: ['Wi-Fi 2.4 GHz', 'BLE', 'LoRa Sub-GHz'],
    capabilities: ['18650 Battery Bay', 'Roof Relay Mode', 'GNSS Position', 'Beacon Telemetry'],
    transports: ['web-serial', 'sd-import'],
    hasIntegratedGps: true,
    hasWifi: true,
    hasBle: true,
    hasLora: true,
    serialBaud: 115200,
    usbHint: 'USB-C / CP210x Serial',
    defaultRole: 'Vehicle Roof Relay Node',
    notes:
      'Long-endurance 18650-powered LoRa + GNSS platform suited for remote telemetry relay or auxiliary 2.4 GHz sweeps.',
  },
  {
    id: 'm5stack-cardputer-adv',
    name: 'M5Stack Cardputer / Cardputer ADV',
    shortName: 'Cardputer ADV',
    vendor: 'M5Stack',
    chipset: 'ESP32-S3 StampS3',
    firmwareOptions: ['GhostESP', 'Bruce FW', 'ESP32 Marauder'],
    bands: ['Wi-Fi 2.4 GHz', 'BLE 5.0'],
    capabilities: ['MicroSD Capture', 'Compact Keyboard', 'Serial Stream', 'Tracker Alerts'],
    transports: ['web-serial', 'sd-import'],
    hasIntegratedGps: false,
    hasWifi: true,
    hasBle: true,
    hasLora: false,
    serialBaud: 115200,
    usbHint: 'USB-C · Pair with Phone GPS',
    defaultRole: 'Ultra-Compact Field Logger',
    notes:
      'Pocket ESP32-S3 form factor widely used with GhostESP or Bruce firmware; pairs seamlessly with phone or host GPS here.',
  },
  {
    id: 'flipper-zero-wifi-dev',
    name: 'Flipper Zero + ESP32 Wi-Fi Dev Board',
    shortName: 'Flipper + Wi-Fi',
    vendor: 'Flipper Devices',
    chipset: 'STM32WB55 + ESP32-S2/S3/C5 Board',
    firmwareOptions: ['Marauder Bridge', 'GhostESP Poltergeist', 'Momentum/Xtreme App'],
    bands: ['Wi-Fi 2.4/5 GHz (board)', 'BLE', 'Sub-GHz CC1101'],
    capabilities: ['Passive Beacon Log', 'Sub-GHz Survey', 'BLE Scan', 'SD PCAP Export'],
    transports: ['web-serial', 'sd-import'],
    hasIntegratedGps: false,
    hasWifi: true,
    hasBle: true,
    hasLora: false,
    serialBaud: 115200,
    usbHint: 'USB-C Serial / GPIO UART',
    defaultRole: 'Modular Multi-Band Companion',
    notes:
      'Versatile pocket RF multitool; best paired with a dual-band ESP32-C5 dev board and host GPS for faster Wi-Fi sweeps.',
  },
  {
    id: 'hak5-wifi-coconut',
    name: 'Hak5 WiFi Coconut (14-Radio Array)',
    shortName: 'WiFi Coconut',
    vendor: 'Hak5',
    chipset: '14× MediaTek MT7601U Simultaneous Radios',
    firmwareOptions: ['Kismet Capture Source', 'libusb Native'],
    bands: ['Wi-Fi 2.4 GHz (Ch 1–14 Simultaneous)'],
    capabilities: ['Zero Hop Loss', 'Full Mgmt Frame Log', 'Kismet PCAP-NG', 'High-Speed Drive'],
    transports: ['host-api', 'sd-import'],
    hasIntegratedGps: false,
    hasWifi: true,
    hasBle: false,
    hasLora: false,
    usbHint: 'USB Hub · 14 Simultaneous Radios',
    defaultRole: 'High-Density 2.4 GHz Array',
    notes:
      'Monitors every 2.4 GHz Wi-Fi channel at the same time via Kismet with zero channel-hopping blind spots.',
  },
  {
    id: 'pi5-kismet-panda-pau0f',
    name: 'Pi 5 + Kismet + Panda PAU0F AXE3000',
    shortName: 'Pi 5 + PAU0F',
    vendor: 'Raspberry Pi / Panda Wireless',
    chipset: 'MediaTek MT7921AU (Tri-Band Wi-Fi 6E)',
    firmwareOptions: ['Kismet + gpsd', 'PlatyPi OS Host Sweep'],
    bands: ['Wi-Fi 2.4 GHz', 'Wi-Fi 5 GHz', 'Wi-Fi 6 GHz (PSC)'],
    capabilities: ['Tri-Band 6E Monitor', 'Full 802.11 Mgmt', 'WiGLE CSV Auto-Log', 'USB GNSS'],
    transports: ['host-api', 'sd-import'],
    hasIntegratedGps: false,
    hasWifi: true,
    hasBle: false,
    hasLora: false,
    usbHint: 'USB 3.0 · mt7921u driver',
    defaultRole: 'Tri-Band 6E Site Survey Host',
    notes:
      'Full Linux monitor-mode site survey engine covering 2.4/5/6 GHz Wi-Fi 6E channels with high-throughput PCAP logging.',
  },
  {
    id: 'ubertooth-one-ble',
    name: 'Great Scott Gadgets Ubertooth One',
    shortName: 'Ubertooth One',
    vendor: 'Great Scott Gadgets',
    chipset: 'LPC1756 + CC2400 (2.4 GHz Baseband)',
    firmwareOptions: ['ubertooth-btle', 'Kismet BTLE'],
    bands: ['BLE 2.4 GHz', 'Bluetooth Classic'],
    capabilities: ['Raw Adv 37/38/39', 'Baseband Sniffing', 'PCAP Export', 'Spectrum Sweep'],
    transports: ['host-api', 'sd-import'],
    hasIntegratedGps: false,
    hasWifi: false,
    hasBle: true,
    hasLora: false,
    usbHint: 'USB 1D50:6002 · Host API',
    defaultRole: 'Deep BLE Baseband Auditor',
    notes:
      'Dedicated receive-only Bluetooth/BLE baseband analyzer for auditing advertising packets and 2.4 GHz noise.',
  },
];

export const BLE_COMPANY_ID_MAP: Record<string, string> = {
  '004C': 'Apple (iBeacon / AirTag)',
  '0059': 'Nordic Semiconductor',
  '0006': 'Microsoft',
  '0075': 'Samsung Electronics',
  '00E0': 'Google (Fast Pair)',
  '012D': 'Sony Corp',
  '009E': 'Bose Corp',
  '02E5': 'Espressif Systems',
  '0D00': 'Heltec / Mesh Companion',
  '038F': 'Xiaomi',
  '0157': 'Huami / Zepp',
  '0211': 'Tile Inc.',
  '0087': 'Garmin',
};

export function classifyBeaconSecurity(rawAuth: string): {
  label: string;
  tier: 'open' | 'legacy' | 'wpa2' | 'wpa3' | 'enterprise';
} {
  const upper = (rawAuth || '').toUpperCase();
  if (/WPA3|SAE/.test(upper)) return { label: 'WPA3-SAE', tier: 'wpa3' };
  if (/OWE/.test(upper)) return { label: 'OWE (Enhanced Open)', tier: 'wpa3' };
  if (/EAP|ENT|802\.1X/.test(upper)) return { label: 'WPA2/3-ENT', tier: 'enterprise' };
  if (/WEP/.test(upper)) return { label: 'WEP (Legacy)', tier: 'legacy' };
  if (/WPA2|RSN|CCMP/.test(upper)) return { label: 'WPA2-PSK', tier: 'wpa2' };
  if (/WPA\b|TKIP/.test(upper)) return { label: 'WPA (Legacy)', tier: 'legacy' };
  if (/OPEN|ESS\b/.test(upper) || upper === '') return { label: 'OPEN', tier: 'open' };
  return { label: rawAuth.slice(0, 24), tier: 'wpa2' };
}

export function channelToFreqMhz(channel: number, band?: '2.4ghz' | '5ghz' | '6ghz'): number {
  const ch = Math.round(channel);
  if (band === '6ghz') {
    return 5950 + ch * 5;
  }
  if (ch >= 1 && ch <= 13) return 2407 + ch * 5;
  if (ch === 14) return 2484;
  if (ch === 37) return 2402;
  if (ch === 38) return 2426;
  if (ch === 39) return 2480;
  if (ch >= 32 && ch <= 177) return 5000 + ch * 5;
  return 2412;
}

export function inferBandFromChannel(channel: number, authOrType = ''): '2.4ghz' | '5ghz' | '6ghz' {
  if (/6\s*ghz|6e|psc/i.test(authOrType)) return '6ghz';
  if (channel > 14 && channel <= 177) return '5ghz';
  if (channel > 177) return '6ghz';
  return '2.4ghz';
}

export function classifySignalTier(rssiDbm: number): SurveySignalTier {
  if (rssiDbm >= -60) return 'strong';
  if (rssiDbm >= -78) return 'fair';
  return 'weak';
}

export function classifyBleVendorAndRole(
  companyIdHex: string,
  name: string,
  serviceUuids: string[],
  rawHex = ''
): { vendor: string; classification: string } {
  const normId = companyIdHex.replace(/^0x/i, '').toUpperCase().padStart(4, '0');
  const vendor = BLE_COMPANY_ID_MAP[normId] ?? 'Unknown Manufacturer';
  const hay = `${name} ${serviceUuids.join(' ')} ${rawHex}`.toLowerCase();

  if (hay.includes('6e400001') || hay.includes('platypus') || hay.includes('naughty')) {
    return { vendor: 'Heltec / PlatyPi', classification: 'Survey Companion (NUS)' };
  }
  if (hay.includes('airtag') || hay.includes('4c001219') || hay.includes('fd6f')) {
    return { vendor: 'Apple', classification: 'Item Tracker / Beacon' };
  }
  if (hay.includes('feed') || hay.includes('tile')) {
    return { vendor: 'Tile Inc.', classification: 'Item Tracker' };
  }
  if (hay.includes('fe2c') || hay.includes('fast pair')) {
    return { vendor: 'Google', classification: 'Fast Pair Accessory' };
  }
  if (hay.includes('fff6') || hay.includes('fffa') || hay.includes('remoteid') || hay.includes('rid')) {
    return { vendor, classification: 'Drone Remote ID' };
  }
  if (hay.includes('flock') || hay.includes('alpr') || hay.includes('axon') || hay.includes('penguin')) {
    return { vendor, classification: 'Field Camera / ALPR' };
  }
  if (hay.includes('180d')) return { vendor, classification: 'Wearable / HR Sensor' };
  if (hay.includes('180a') || hay.includes('180f')) return { vendor, classification: 'BLE Peripheral' };
  return { vendor, classification: name ? 'Named BLE Advertiser' : 'Anonymous BLE Beacon' };
}

/**
 * Parses a passive BLE advertisement line from Heltec T114 v2 (Platypus / Naughty Platypus)
 * or generic BLE scanner streams.
 *
 * Supported formats:
 * - PLATYPUS|BLE|<MAC>|<RSSI>|<CH>|<PHY>|<NAME>|<UUID>|<HEX>
 * - NPC_BLE|<MAC>|<RSSI>|<CH>|<PHY>|<NAME>|<UUID>|<HEX>
 */
export function parseBleAdvertisementLine(
  line: string,
  nodeLabel: string,
  geo: { lat: number | null; lon: number | null }
): BleAdRecord | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const pipeParts = trimmed.split('|').map((p) => p.trim());
  const isPlatypus = pipeParts[0] === 'PLATYPUS' && pipeParts[1] === 'BLE' && pipeParts.length >= 6;
  const isNpc = pipeParts[0] === 'NPC_BLE' && pipeParts.length >= 5;
  if (!isPlatypus && !isNpc) return null;

  const offset = isPlatypus ? 2 : 1;
  const mac = (pipeParts[offset] || '').toUpperCase();
  if (!/^[0-9A-F]{2}(?::[0-9A-F]{2}){5}$/.test(mac)) return null;

  const rssiDbm = Math.max(-120, Math.min(-10, Number(pipeParts[offset + 1]) || -80));
  const rawCh = Number(pipeParts[offset + 2]);
  const channel: 37 | 38 | 39 = rawCh === 38 ? 38 : rawCh === 39 ? 39 : 37;
  const rawPhy = (pipeParts[offset + 3] || '1M').toUpperCase();
  const phy: '1M' | '2M' | 'Coded-LR' =
    rawPhy.includes('CODED') || rawPhy.includes('LR')
      ? 'Coded-LR'
      : rawPhy.includes('2M')
        ? '2M'
        : '1M';
  const name = pipeParts[offset + 4] || '';
  const uuidRaw = pipeParts[offset + 5] || '';
  const rawHex = (pipeParts[offset + 6] || '').replace(/\s+/g, '').toUpperCase();
  const serviceUuids = uuidRaw
    .split(/[;,\s]+/)
    .map((u) => u.trim())
    .filter(Boolean);
  const companyIdHex =
    rawHex.length >= 4 ? `${rawHex.slice(2, 4)}${rawHex.slice(0, 2)}` : '';
  const { vendor, classification } = classifyBleVendorAndRole(
    companyIdHex,
    name,
    serviceUuids,
    rawHex
  );

  return {
    id: `ble-${mac}-${channel}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestampIso: new Date().toISOString(),
    mac,
    name: name || 'Unnamed BLE Device',
    channel,
    phy,
    rssiDbm,
    companyIdHex,
    vendor,
    serviceUuids,
    classification,
    rawHex: rawHex.slice(0, 64),
    nodeLabel,
    lat: geo.lat,
    lon: geo.lon,
    sightings: 1,
  };
}

/**
 * Parses a passive 802.11 management frame text line from tshark/tcpdump/Marauder/GhostESP.
 * Strictly passive logging — never generates TX frames.
 */
export function parseMgmtFrameLine(
  line: string,
  nodeLabel: string,
  geo: { lat: number | null; lon: number | null }
): MgmtFrameLogEntry | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;

  const macs = trimmed.match(/\b[0-9a-fA-F]{2}(?::[0-9a-fA-F]{2}){5}\b/g);
  if (!macs || macs.length === 0) return null;

  const upper = trimmed.toUpperCase();
  let subtype: MgmtFrameSubtype | null = null;
  if (/\bBEACON\b/.test(upper)) subtype = 'BEACON';
  else if (/\bPROBE[_\s-]?REQ/.test(upper)) subtype = 'PROBE_REQ';
  else if (/\bPROBE[_\s-]?RESP/.test(upper)) subtype = 'PROBE_RESP';
  else if (/\bREASSOC/.test(upper)) subtype = 'REASSOC';
  else if (/\bASSOC[_\s-]?RESP/.test(upper)) subtype = 'ASSOC_RESP';
  else if (/\bASSOC[_\s-]?REQ/.test(upper)) subtype = 'ASSOC_REQ';
  else if (/\bAUTH(?:ENTICATION)?\b/.test(upper)) subtype = 'AUTH';
  else if (/\bACTION\b/.test(upper)) subtype = 'ACTION';
  else if (/\bDEAUTH|\bDISASSOC/.test(upper)) subtype = 'DEAUTH_OBS';
  if (!subtype) return null;

  const rssiMatch = trimmed.match(/(-\d{2,3})\s*d?bm\b/i) ?? trimmed.match(/\b(-\d{2,3})\b/);
  const rssiDbm = rssiMatch ? Math.max(-115, Math.min(-15, Number(rssiMatch[1]))) : -75;

  const chMatch = trimmed.match(/\b(?:ch(?:annel)?[:\s=]+)(\d{1,3})\b/i);
  const channel = chMatch ? Number(chMatch[1]) : 6;
  const band = inferBandFromChannel(channel, trimmed);

  const ssidMatch =
    trimmed.match(/SSID[:=\s]+["']([^"']*)["']/i) ??
    trimmed.match(/SSID[:=\s]+([^\s,|]+)/i);
  const ssid = ssidMatch?.[1] ?? (subtype === 'PROBE_REQ' ? '<Broadcast Probe>' : '<Hidden>');

  const sec = classifyBeaconSecurity(trimmed);
  const intervalMatch = trimmed.match(/\bbi[:=\s]+(\d{2,4})/i);

  return {
    id: `mgmt-${subtype}-${macs[0]}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestampIso: new Date().toISOString(),
    subtype,
    bssid: macs[0].toUpperCase(),
    sourceMac: (macs[1] ?? macs[0]).toUpperCase(),
    ssid,
    channel,
    band,
    rssiDbm,
    authSummary: sec.label,
    beaconIntervalMs: intervalMatch ? Number(intervalMatch[1]) : undefined,
    nodeLabel,
    lat: geo.lat,
    lon: geo.lon,
    rawSummary: trimmed.slice(0, 180),
  };
}

/**
 * Splits a CSV row safely respecting quoted fields with embedded commas.
 */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/**
 * Parses mixed imported survey logs: WiGLE v1.4 CSV, PLATYPUS|BLE, NPC_BLE,
 * and passive 802.11 management frame lines.
 */
export function importSurveyLogText(
  rawText: string,
  nodeLabel: string,
  fallbackGeo: { lat: number | null; lon: number | null }
): {
  entries: WardriveEntry[];
  mgmtFrames: MgmtFrameLogEntry[];
  bleAds: BleAdRecord[];
} {
  const entries: WardriveEntry[] = [];
  const mgmtFrames: MgmtFrameLogEntry[] = [];
  const bleAds: BleAdRecord[] = [];
  const lines = (rawText || '').split(/\r?\n/);

  let wigleCols: string[] | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('WigleWifi-1.4')) {
      continue;
    }
    if (line.startsWith('MAC,SSID,AuthMode')) {
      wigleCols = splitCsvLine(line);
      continue;
    }

    const ble = parseBleAdvertisementLine(line, nodeLabel, fallbackGeo);
    if (ble) {
      bleAds.push(ble);
      if (ble.lat !== null && ble.lon !== null) {
        entries.push({
          id: `imp-ble-${ble.mac}-${ble.channel}`,
          mac: ble.mac,
          ssid: ble.name,
          authMode: `[BLE][${ble.classification}]`,
          firstSeenIso: ble.timestampIso,
          channel: `ADV ${ble.channel}`,
          rssiDbm: ble.rssiDbm,
          lat: ble.lat,
          lon: ble.lon,
          altitudeM: 0,
          accuracyM: 8,
          type: 'BLE',
          vendor: ble.vendor,
          sightings: 1,
        });
      }
      continue;
    }

    const mgmt = parseMgmtFrameLine(line, nodeLabel, fallbackGeo);
    if (mgmt) {
      mgmtFrames.push(mgmt);
      continue;
    }

    // Parse WiGLE CSV row (with or without explicit header)
    const cols = splitCsvLine(line);
    if (cols.length >= 11 && /^[0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2}){5}$/.test(cols[0])) {
      const mac = cols[0].toUpperCase();
      const ssid = cols[1] || '<Hidden>';
      const authMode = cols[2] || '[OPEN]';
      const firstSeenRaw = cols[3];
      const channel = cols[4] || '0';
      const rssiDbm = Math.max(-120, Math.min(-10, Number(cols[5]) || -80));
      const lat = Number(cols[6]);
      const lon = Number(cols[7]);
      const altitudeM = Number(cols[8]) || 0;
      const accuracyM = Number(cols[9]) || 8;
      const rawType = (cols[10] || 'WIFI').toUpperCase();
      const type: 'WIFI' | 'BLE' = rawType.includes('BLE') || rawType.includes('BT') ? 'BLE' : 'WIFI';
      if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
        entries.push({
          id: `wigle-${type}-${mac}`,
          mac,
          ssid,
          authMode,
          firstSeenIso: firstSeenRaw
            ? firstSeenRaw.replace(' ', 'T') + (firstSeenRaw.endsWith('Z') ? '' : 'Z')
            : new Date().toISOString(),
          channel: type === 'BLE' ? `ADV ${channel || 37}` : `CH ${channel}`,
          rssiDbm,
          lat,
          lon,
          altitudeM,
          accuracyM,
          type,
          vendor: wigleCols ? nodeLabel : 'Imported Log',
          sightings: 1,
        });
      }
    }
  }

  return { entries, mgmtFrames, bleAds };
}

export function computeSurveyBounds(
  points: Array<{ lat: number; lon: number }>,
  origin: { lat: number | null; lon: number | null },
  zoom = 1
): GeoBounds {
  const valid = points.filter(
    (p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && (p.lat !== 0 || p.lon !== 0)
  );
  if (valid.length === 0) {
    const centerLat = origin.lat !== null && Number.isFinite(origin.lat) ? origin.lat : 0;
    const centerLon = origin.lon !== null && Number.isFinite(origin.lon) ? origin.lon : 0;
    const baseSpan = 0.012 / Math.max(0.25, zoom);
    return {
      minLat: centerLat - baseSpan / 2,
      maxLat: centerLat + baseSpan / 2,
      minLon: centerLon - baseSpan / 2,
      maxLon: centerLon + baseSpan / 2,
      centerLat,
      centerLon,
      spanDegLat: baseSpan,
      spanDegLon: baseSpan,
    };
  }

  let minLat = valid[0].lat;
  let maxLat = valid[0].lat;
  let minLon = valid[0].lon;
  let maxLon = valid[0].lon;
  for (const p of valid) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
  }

  const centerLat = (minLat + maxLat) / 2;
  const centerLon = (minLon + maxLon) / 2;
  const rawLatSpan = Math.max(0.004, (maxLat - minLat) * 1.28);
  const rawLonSpan = Math.max(0.004, (maxLon - minLon) * 1.28);
  const span = Math.max(rawLatSpan, rawLonSpan) / Math.max(0.25, zoom);

  return {
    minLat: centerLat - span / 2,
    maxLat: centerLat + span / 2,
    minLon: centerLon - span / 2,
    maxLon: centerLon + span / 2,
    centerLat,
    centerLon,
    spanDegLat: span,
    spanDegLon: span,
  };
}

export function projectGeoPoint(
  lat: number,
  lon: number,
  bounds: GeoBounds,
  width: number,
  height: number,
  pad = 32
): { x: number; y: number } {
  const innerW = Math.max(10, width - pad * 2);
  const innerH = Math.max(10, height - pad * 2);
  const normX = (lon - bounds.minLon) / Math.max(1e-7, bounds.spanDegLon);
  const normY = (bounds.maxLat - lat) / Math.max(1e-7, bounds.spanDegLat);
  return {
    x: pad + normX * innerW,
    y: pad + normY * innerH,
  };
}

export function buildChannelOccupancyBuckets(
  entries: WardriveEntry[],
  bleAds: BleAdRecord[],
  band: RfBandBucket
): ChannelOccupancyBucket[] {
  let channels: number[];
  if (band === '2.4ghz') channels = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  else if (band === 'ble') channels = [37, 38, 39];
  else if (band === '5ghz') channels = [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 132, 136, 140, 149, 153, 157, 161, 165];
  else channels = [1, 5, 21, 37, 53, 69, 85, 101, 117, 133, 149, 165, 181, 197, 213];

  const buckets = new Map<number, { rssis: number[]; openCount: number }>();
  for (const ch of channels) buckets.set(ch, { rssis: [], openCount: 0 });

  if (band === 'ble') {
    for (const ad of bleAds) {
      const slot = buckets.get(ad.channel);
      if (slot) slot.rssis.push(ad.rssiDbm);
    }
    for (const entry of entries) {
      if (entry.type !== 'BLE') continue;
      const ch = Number(entry.channel.match(/\d+/)?.[0] ?? 37);
      const slot = buckets.get(ch === 38 ? 38 : ch === 39 ? 39 : 37);
      if (slot) slot.rssis.push(entry.rssiDbm);
    }
  } else {
    for (const entry of entries) {
      if (entry.type !== 'WIFI') continue;
      const chNum = Number(entry.channel.match(/\d+/)?.[0] ?? 0);
      const inferred = inferBandFromChannel(chNum, entry.channel + ' ' + entry.authMode);
      if (inferred !== band) continue;
      const slot = buckets.get(chNum);
      if (slot) {
        slot.rssis.push(entry.rssiDbm);
        if (classifyBeaconSecurity(entry.authMode).tier === 'open') {
          slot.openCount += 1;
        }
      }
    }
  }

  return channels.map((ch) => {
    const data = buckets.get(ch)!;
    const count = data.rssis.length;
    const peakRssiDbm = count > 0 ? Math.max(...data.rssis) : null;
    const avgRssiDbm =
      count > 0 ? Math.round((data.rssis.reduce((s, v) => s + v, 0) / count) * 10) / 10 : null;
    return {
      key: `${band}-${ch}`,
      channel: ch,
      label: band === 'ble' ? `ADV ${ch}` : `CH ${ch}`,
      freqMhz: channelToFreqMhz(ch, band === 'ble' ? undefined : band),
      band,
      count,
      peakRssiDbm,
      avgRssiDbm,
      openCount: data.openCount,
    };
  });
}

export function computeCoverageStats(
  entries: WardriveEntry[],
  bleAds: BleAdRecord[],
  waypoints: SurveyWaypoint[]
): CoverageAuditSummary {
  const wifiEntries = entries.filter((e) => e.type === 'WIFI');
  const bleEntries = entries.filter((e) => e.type === 'BLE');
  const allRssis = [...entries.map((e) => e.rssiDbm)];

  let strongCount = 0;
  let fairCount = 0;
  let weakCount = 0;
  let openNetworkCount = 0;
  let wepLegacyCount = 0;
  let wpa3Count = 0;
  let hiddenSsidCount = 0;
  let band24Count = 0;
  let band5Count = 0;
  let band6Count = 0;

  for (const e of entries) {
    const tier = classifySignalTier(e.rssiDbm);
    if (tier === 'strong') strongCount += 1;
    else if (tier === 'fair') fairCount += 1;
    else weakCount += 1;
  }

  for (const w of wifiEntries) {
    const sec = classifyBeaconSecurity(w.authMode);
    if (sec.tier === 'open') openNetworkCount += 1;
    if (sec.tier === 'legacy') wepLegacyCount += 1;
    if (sec.tier === 'wpa3') wpa3Count += 1;
    if (!w.ssid || /<hidden>|^\s*$/i.test(w.ssid)) hiddenSsidCount += 1;
    const chNum = Number(w.channel.match(/\d+/)?.[0] ?? 0);
    const band = inferBandFromChannel(chNum, `${w.channel} ${w.authMode}`);
    if (band === '2.4ghz') band24Count += 1;
    else if (band === '5ghz') band5Count += 1;
    else band6Count += 1;
  }

  const deadZoneWaypoints = waypoints.filter(
    (wp) => wp.peakRssiDbm === null || wp.peakRssiDbm <= -82
  ).length;

  return {
    totalAps: wifiEntries.length,
    totalBle: Math.max(bleEntries.length, bleAds.length),
    strongCount,
    fairCount,
    weakCount,
    openNetworkCount,
    wepLegacyCount,
    wpa3Count,
    hiddenSsidCount,
    band24Count,
    band5Count,
    band6Count,
    deadZoneWaypoints,
    avgRssiDbm:
      allRssis.length > 0
        ? Math.round((allRssis.reduce((s, v) => s + v, 0) / allRssis.length) * 10) / 10
        : null,
    peakRssiDbm: allRssis.length > 0 ? Math.max(...allRssis) : null,
  };
}

export function buildSurveyGeoJson(params: {
  entries: WardriveEntry[];
  waypoints: SurveyWaypoint[];
  nodes: ActiveSurveyNode[];
}): string {
  const features: Array<Record<string, unknown>> = [];

  if (params.waypoints.length >= 2) {
    features.push({
      type: 'Feature',
      properties: { kind: 'drive-path', count: params.waypoints.length },
      geometry: {
        type: 'LineString',
        coordinates: params.waypoints.map((wp) => [wp.lon, wp.lat]),
      },
    });
  }

  for (const wp of params.waypoints) {
    features.push({
      type: 'Feature',
      properties: {
        kind: 'waypoint',
        label: wp.label,
        speedKmh: wp.speedKmh,
        peakRssiDbm: wp.peakRssiDbm,
        apCount: wp.apCount,
        bleCount: wp.bleCount,
        capturedAtIso: wp.capturedAtIso,
      },
      geometry: { type: 'Point', coordinates: [wp.lon, wp.lat] },
    });
  }

  for (const e of params.entries) {
    features.push({
      type: 'Feature',
      properties: {
        kind: e.type === 'WIFI' ? 'wifi-ap' : 'ble-adv',
        mac: e.mac,
        ssid: e.ssid,
        authMode: e.authMode,
        channel: e.channel,
        rssiDbm: e.rssiDbm,
        vendor: e.vendor,
        sightings: e.sightings,
        signalTier: classifySignalTier(e.rssiDbm),
      },
      geometry: { type: 'Point', coordinates: [e.lon, e.lat] },
    });
  }

  for (const n of params.nodes) {
    if (n.lat === null || n.lon === null) continue;
    features.push({
      type: 'Feature',
      properties: {
        kind: 'survey-node',
        label: n.label,
        firmware: n.firmware,
        active: n.active,
        connected: n.connected,
        framesLogged: n.framesLogged,
      },
      geometry: { type: 'Point', coordinates: [n.lon, n.lat] },
    });
  }

  return JSON.stringify(
    {
      type: 'FeatureCollection',
      metadata: {
        generator: 'PlatyPi Mobile RF Site Survey',
        policy: 'receive-only-passive',
        exportedAt: new Date().toISOString(),
      },
      features,
    },
    null,
    2
  );
}

export function buildBssidInventoryCsv(entries: WardriveEntry[]): string {
  const header = 'Type,MAC,SSID,Band,Channel,Security,RSSI_dBm,Sightings,Lat,Lon,Vendor,FirstSeen';
  const rows = entries.map((e) => {
    const chNum = Number(e.channel.match(/\d+/)?.[0] ?? 0);
    const band = e.type === 'BLE' ? 'BLE 2.4G' : inferBandFromChannel(chNum, e.channel + ' ' + e.authMode);
    const sec = e.type === 'BLE' ? 'BLE Adv' : classifyBeaconSecurity(e.authMode).label;
    return [
      e.type,
      escapeSafeCsvField(e.mac),
      escapeSafeCsvField(e.ssid),
      escapeSafeCsvField(band),
      escapeSafeCsvField(e.channel),
      escapeSafeCsvField(sec),
      String(Math.round(e.rssiDbm)),
      String(e.sightings),
      e.lat.toFixed(6),
      e.lon.toFixed(6),
      escapeSafeCsvField(e.vendor),
      escapeSafeCsvField(e.firstSeenIso),
    ].join(',');
  });
  return [header, ...rows].join('\n');
}

export function computeRouteDistanceKm(waypoints: SurveyWaypoint[]): number {
  let total = 0;
  for (let i = 1; i < waypoints.length; i += 1) {
    total += haversineDistanceKm(
      waypoints[i - 1].lat,
      waypoints[i - 1].lon,
      waypoints[i].lat,
      waypoints[i].lon
    );
  }
  return Math.round(total * 100) / 100;
}

export function createDefaultSurveyNodes(): ActiveSurveyNode[] {
  const npSpec = RF_SURVEY_NODE_CATALOG[0];
  const piSpec = RF_SURVEY_NODE_CATALOG.find((s) => s.id === 'pi5-kismet-panda-pau0f')!;
  return [
    {
      instanceId: 'node-t114-np-primary',
      specId: npSpec.id,
      label: 'Naughty Platypus #1 (T114 v2)',
      firmware: npSpec.firmwareOptions[0],
      transport: 'web-serial',
      active: true,
      connected: false,
      lastSeenIso: null,
      framesLogged: 0,
      portOrHint: npSpec.usbHint || 'USB-C Serial / BLE NUS',
      role: npSpec.defaultRole,
      hasGps: true,
      lat: null,
      lon: null,
    },
    {
      instanceId: 'node-host-triband',
      specId: piSpec.id,
      label: 'Host Radio / PAU0F Tri-Band',
      firmware: piSpec.firmwareOptions[1],
      transport: 'host-api',
      active: true,
      connected: false,
      lastSeenIso: null,
      framesLogged: 0,
      portOrHint: '/api/live/wifi-scan',
      role: 'Primary Host 802.11 Scanner',
      hasGps: false,
      lat: null,
      lon: null,
    },
  ];
}
