/**
 * PlatyPi OS — Flagship Raspberry Pi 5 (BCM2712 arm64) OS Image, Storage & Browser Access Logic
 *
 * Pure, browser-safe and Node-safe module powering:
 *  - Pi 5 storage targets (microSD, USB 3 SSD, PCIe NVMe HAT) and RAM tiers (4 / 8 / 16 GB)
 *  - Built-in Wi-Fi Hotspot (10.42.0.1) & USB-C Ethernet Gadget Mode (10.55.0.1 + mDNS)
 *  - Real Raspberry Pi 5 config.txt, NetworkManager AP + dnsmasq usb0 setup, and first-boot scripts
 *  - Input validation, storage/RAM fit verification, and reusable custom build profiles
 */

export type Pi5BootMedia = 'microsd' | 'usb-ssd' | 'nvme';
export type Pi5RamTierGb = 4 | 8 | 16;
export type Pi5StorageGb = 16 | 32 | 64 | 128 | 256;
export type Pi5DisplayMode =
  | 'touch2-auto'
  | 'touch2-5'
  | 'touch2-7'
  | 'hdmi-desktop'
  | 'headless';
export type Pi5AiPackId = 'none' | 'edge-3b' | 'edge-4b' | 'edge-4b-coder-7b';
export type Pi5PresetId = 'pi5-field' | 'pi5-nvme-pro' | 'pi5-compact';
export type Pi5HotspotBand = '5ghz' | '2.4ghz';

export interface Pi5OsBuildConfig {
  presetId: Pi5PresetId;
  ramTierGb: Pi5RamTierGb;
  bootMedia: Pi5BootMedia;
  storageGb: Pi5StorageGb;
  enablePcieGen3: boolean;
  displayMode: Pi5DisplayMode;
  hostname: string;
  enableHotspot: boolean;
  hotspotSsid: string;
  hotspotPassword: string;
  hotspotBand: Pi5HotspotBand;
  hotspotIp: string;
  enableUsbGadget: boolean;
  usbGadgetIp: string;
  aiPackId: Pi5AiPackId;
  includeT114Meshtastic: boolean;
  includeSdrSpectrum: boolean;
  includeWifiMonitorTools: boolean;
  includeGpsGnss: boolean;
  includeAndroidCompanionApk: boolean;
  includeWorkspaceSnapshot: boolean;
  includeCapturesFolder: boolean;
  includeKaliRepo?: boolean;
  includeParrotRepo?: boolean;
}

export interface Pi5PresetSpec {
  id: Pi5PresetId;
  name: string;
  tagline: string;
  summary: string;
  recommendedFor: string;
  defaultConfig: Pi5OsBuildConfig;
}

export interface Pi5AiPackSpec {
  id: Pi5AiPackId;
  label: string;
  models: string[];
  sizeGb: number;
  minRamGb: Pi5RamTierGb;
  summary: string;
}

export interface Pi5BootMediaSpec {
  id: Pi5BootMedia;
  label: string;
  shortLabel: string;
  throughputNote: string;
  flashingToolNote: string;
  bootOrderHint: string;
}

export interface Pi5ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  sanitizedHostname: string;
  sanitizedSsid: string;
}

export interface Pi5StoragePlan {
  osBaseGb: number;
  hardwareStackGb: number;
  aiModelsGb: number;
  snapshotAndCapturesGb: number;
  atomicHeadroomGb: number;
  totalRequiredGb: number;
  usableStorageGb: number;
  freeAfterInstallGb: number;
  usagePercent: number;
  fitsStorage: boolean;
  lowHeadroomWarning: boolean;
  ramFitWarning: string | null;
  storageWarning: string | null;
  groups: Array<{
    id: string;
    label: string;
    sizeGb: number;
    detail: string;
  }>;
}

export interface CustomPi5Profile {
  id: string;
  name: string;
  savedAt: string;
  config: Pi5OsBuildConfig;
}

export const PI5_DEFAULT_HOTSPOT_IP = '10.42.0.1';
export const PI5_DEFAULT_USB_GADGET_IP = '10.55.0.1';
export const PI5_APP_PORT = 3000;

export const PI5_BOOT_MEDIA_SPECS: Record<Pi5BootMedia, Pi5BootMediaSpec> = {
  microsd: {
    id: 'microsd',
    label: 'microSD Card (A2 / U3)',
    shortLabel: 'microSD',
    throughputNote: 'Up to 90 MB/s · Easiest drop-in field card',
    flashingToolNote: 'Flash with Raspberry Pi Imager onto any A2/U3 microSD card.',
    bootOrderHint: 'Default Pi 5 boot order tries microSD first (no EEPROM change needed).',
  },
  'usb-ssd': {
    id: 'usb-ssd',
    label: 'USB 3.0 SSD / Flash Drive',
    shortLabel: 'USB 3 SSD',
    throughputNote: 'Up to 420 MB/s · High endurance for captures & AI weights',
    flashingToolNote: 'Flash directly in Raspberry Pi Imager and plug into either blue USB 3.0 port.',
    bootOrderHint: 'Supported out of the box when no microSD card is inserted (BOOT_ORDER=0xf416).',
  },
  nvme: {
    id: 'nvme',
    label: 'PCIe NVMe SSD (M.2 HAT+)',
    shortLabel: 'PCIe NVMe',
    throughputNote: 'Up to 850 MB/s (Gen 3) · Fastest AI load & PCAP writes',
    flashingToolNote: 'Flash via USB-NVMe enclosure or clone from microSD; enables dtparam=pciex1.',
    bootOrderHint: 'Set raspi-config → Advanced → Boot Order → NVMe/USB (BOOT_ORDER=0xf416).',
  },
};

export const PI5_AI_PACK_SPECS: Record<Pi5AiPackId, Pi5AiPackSpec> = {
  none: {
    id: 'none',
    label: 'No Local AI Weights (Core OS Only)',
    models: [],
    sizeGb: 0,
    minRamGb: 4,
    summary: 'Zero GGUF weight downloads. Instant boot with full RF, Radar, Mesh, and browser access.',
  },
  'edge-3b': {
    id: 'edge-3b',
    label: 'Llama 3.2 3B + Whisper STT (~2.2 GB)',
    models: ['Llama-3.2-3B-Instruct-Q4_K_M.gguf', 'ggml-base.en.bin'],
    sizeGb: 2.17,
    minRamGb: 4,
    summary: 'Tuned for 4 GB & 8 GB Raspberry Pi 5 boards with crisp voice-to-text and rapid triage.',
  },
  'edge-4b': {
    id: 'edge-4b',
    label: 'Gemma 4 E4B + Whisper STT (~3.0 GB)',
    models: ['gemma-4-E4B-it-Q4_K_M.gguf', 'ggml-base.en.bin'],
    sizeGb: 3.0,
    minRamGb: 8,
    summary: 'Flagship Pi 5 8 GB offline companion brain with ARM64 NEON/FP16 llama.cpp flags.',
  },
  'edge-4b-coder-7b': {
    id: 'edge-4b-coder-7b',
    label: 'Gemma 4 E4B + Qwen 2.5 Coder 7B + Whisper (~7.7 GB)',
    models: [
      'gemma-4-E4B-it-Q4_K_M.gguf',
      'qwen2.5-coder-7b-instruct-q4_k_m.gguf',
      'ggml-base.en.bin',
    ],
    sizeGb: 7.68,
    minRamGb: 16,
    summary: 'Dual-model Pi 5 16 GB NVMe powerhouse for offline forensics, script authoring & triage.',
  },
};

export const PI5_PRESETS: Record<Pi5PresetId, Pi5PresetSpec> = {
  'pi5-field': {
    id: 'pi5-field',
    name: 'Pi 5 Field Appliance',
    tagline: 'Recommended · 32 GB microSD or USB 3 SSD · 8 GB RAM',
    summary:
      'Balanced everyday Pi 5 build with Gemma 4 E4B, 5"/7" Touch Display 2 auto-detect, built-in Wi-Fi Hotspot, USB-C Ethernet Gadget, and full radio udev stack.',
    recommendedFor: 'Raspberry Pi 5 (8 GB) on microSD or USB 3 SSD',
    defaultConfig: {
      presetId: 'pi5-field',
      ramTierGb: 8,
      bootMedia: 'microsd',
      storageGb: 32,
      enablePcieGen3: false,
      displayMode: 'touch2-auto',
      hostname: 'platypi',
      enableHotspot: true,
      hotspotSsid: 'PlatyPi-5G',
      hotspotPassword: 'platypi-field-5',
      hotspotBand: '5ghz',
      hotspotIp: PI5_DEFAULT_HOTSPOT_IP,
      enableUsbGadget: true,
      usbGadgetIp: PI5_DEFAULT_USB_GADGET_IP,
      aiPackId: 'edge-4b',
      includeT114Meshtastic: true,
      includeSdrSpectrum: true,
      includeWifiMonitorTools: true,
      includeGpsGnss: true,
      includeAndroidCompanionApk: true,
      includeWorkspaceSnapshot: true,
      includeCapturesFolder: true,
    },
  },
  'pi5-nvme-pro': {
    id: 'pi5-nvme-pro',
    name: 'Pi 5 NVMe Pro',
    tagline: '64–256 GB PCIe NVMe HAT+ · 16 GB RAM · Gen 3 Speed',
    summary:
      'Maximum throughput Pi 5 workstation with PCIe Gen 3 NVMe boot, Gemma 4 E4B + Qwen Coder 7B, full SDR/Meshtastic/GNSS drivers, and dual Hotspot + USB-C browser access.',
    recommendedFor: 'Raspberry Pi 5 (8 GB / 16 GB) with M.2 NVMe HAT+',
    defaultConfig: {
      presetId: 'pi5-nvme-pro',
      ramTierGb: 16,
      bootMedia: 'nvme',
      storageGb: 128,
      enablePcieGen3: true,
      displayMode: 'touch2-auto',
      hostname: 'platypi',
      enableHotspot: true,
      hotspotSsid: 'PlatyPi-5G',
      hotspotPassword: 'platypi-field-5',
      hotspotBand: '5ghz',
      hotspotIp: PI5_DEFAULT_HOTSPOT_IP,
      enableUsbGadget: true,
      usbGadgetIp: PI5_DEFAULT_USB_GADGET_IP,
      aiPackId: 'edge-4b-coder-7b',
      includeT114Meshtastic: true,
      includeSdrSpectrum: true,
      includeWifiMonitorTools: true,
      includeGpsGnss: true,
      includeAndroidCompanionApk: true,
      includeWorkspaceSnapshot: true,
      includeCapturesFolder: true,
    },
  },
  'pi5-compact': {
    id: 'pi5-compact',
    name: 'Pi 5 Compact Headless',
    tagline: '16 GB microSD · 4 GB / 8 GB RAM · Zero Heavy AI Weights',
    summary:
      'Lean headless Pi 5 sensor node controlled exclusively from any phone or laptop browser over Wi-Fi Hotspot or a single USB-C cable.',
    recommendedFor: 'Pocket Pi 5 (4 GB / 8 GB) without a screen',
    defaultConfig: {
      presetId: 'pi5-compact',
      ramTierGb: 4,
      bootMedia: 'microsd',
      storageGb: 16,
      enablePcieGen3: false,
      displayMode: 'headless',
      hostname: 'platypi',
      enableHotspot: true,
      hotspotSsid: 'PlatyPi-5G',
      hotspotPassword: 'platypi-field-5',
      hotspotBand: '2.4ghz',
      hotspotIp: PI5_DEFAULT_HOTSPOT_IP,
      enableUsbGadget: true,
      usbGadgetIp: PI5_DEFAULT_USB_GADGET_IP,
      aiPackId: 'none',
      includeT114Meshtastic: true,
      includeSdrSpectrum: true,
      includeWifiMonitorTools: true,
      includeGpsGnss: true,
      includeAndroidCompanionApk: true,
      includeWorkspaceSnapshot: true,
      includeCapturesFolder: true,
    },
  },
};

export const PI5_PRESET_ORDER: Pi5PresetId[] = ['pi5-field', 'pi5-nvme-pro', 'pi5-compact'];

export function getPi5PresetSpec(presetId: Pi5PresetId): Pi5PresetSpec {
  return PI5_PRESETS[presetId] ?? PI5_PRESETS['pi5-field'];
}

export function sanitizePi5Hostname(raw: string): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  return cleaned || 'platypi';
}

export function sanitizePi5Ssid(raw: string): string {
  return String(raw || '')
    .replace(/[\r\n\t"'`$\\]/g, '')
    .trim()
    .slice(0, 32);
}

export function validatePi5AccessConfig(config: Pi5OsBuildConfig): Pi5ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const trimmedHost = String(config.hostname || '').trim();
  const sanitizedHostname = sanitizePi5Hostname(trimmedHost);
  if (!trimmedHost || !/^[a-z0-9]([a-z0-9-]{0,30}[a-z0-9])?$/i.test(trimmedHost)) {
    errors.push('Hostname must be 1–32 letters, numbers, or hyphens (e.g. platypi or recon-pi5).');
  }

  const sanitizedSsid = sanitizePi5Ssid(config.hotspotSsid);
  if (config.enableHotspot) {
    if (sanitizedSsid.length < 1 || sanitizedSsid.length > 32) {
      errors.push('Wi-Fi Hotspot SSID must be between 1 and 32 characters.');
    }
    const pw = String(config.hotspotPassword || '');
    if (pw.length < 8 || pw.length > 63) {
      errors.push('Wi-Fi Hotspot WPA2 passphrase must be 8–63 characters.');
    }
    if (/[\r\n"'`$\\]/.test(pw)) {
      errors.push('Wi-Fi Hotspot passphrase cannot contain quotes, backslashes, or shell metacharacters.');
    }
  }

  if (!config.enableHotspot && !config.enableUsbGadget && config.displayMode === 'headless') {
    warnings.push(
      'Headless mode is active with both Wi-Fi Hotspot and USB-C Ethernet Gadget disabled. Enable at least one browser access channel or use Ethernet.'
    );
  }

  if (config.enablePcieGen3 && config.bootMedia !== 'nvme') {
    warnings.push(
      'PCIe Gen 3 is enabled while boot media is not NVMe. That is fine if you still attach an M.2 NVMe data drive.'
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    sanitizedHostname,
    sanitizedSsid: sanitizedSsid || 'PlatyPi-5G',
  };
}

export function computePi5StoragePlan(
  config: Pi5OsBuildConfig,
  capturesCount: number
): Pi5StoragePlan {
  const osBaseGb = config.displayMode === 'headless' ? 2.4 : 3.6;
  const hardwareStackGb = Number(
    (
      0.35 +
      (config.includeT114Meshtastic ? 0.12 : 0) +
      (config.includeSdrSpectrum ? 0.28 : 0) +
      (config.includeWifiMonitorTools ? 0.34 : 0) +
      (config.includeGpsGnss ? 0.08 : 0) +
      (config.includeAndroidCompanionApk ? 0.04 : 0)
    ).toFixed(2)
  );
  const aiSpec = PI5_AI_PACK_SPECS[config.aiPackId] ?? PI5_AI_PACK_SPECS.none;
  const aiModelsGb = aiSpec.sizeGb;
  const snapshotAndCapturesGb = Number(
    (
      (config.includeWorkspaceSnapshot ? 0.05 : 0) +
      (config.includeCapturesFolder ? Math.max(0.05, capturesCount * 0.008) : 0)
    ).toFixed(2)
  );
  const atomicHeadroomGb = 3.0;

  // Real formatted usable space on 16/32/64/128/256 GB storage (~92% after ext4 + FAT32 bootfs overhead)
  const usableStorageGb = Number((config.storageGb * 0.92).toFixed(1));
  const totalRequiredGb = Number(
    (osBaseGb + hardwareStackGb + aiModelsGb + snapshotAndCapturesGb + atomicHeadroomGb).toFixed(2)
  );
  const freeAfterInstallGb = Number((usableStorageGb - totalRequiredGb).toFixed(2));
  const usagePercent = Math.min(100, Math.max(2, Math.round((totalRequiredGb / usableStorageGb) * 100)));
  const fitsStorage = freeAfterInstallGb >= 0;
  const lowHeadroomWarning = fitsStorage && freeAfterInstallGb < 3.0;

  let ramFitWarning: string | null = null;
  if (aiSpec.minRamGb > config.ramTierGb) {
    ramFitWarning = `${aiSpec.label} recommends at least ${aiSpec.minRamGb} GB Pi 5 RAM (selected ${config.ramTierGb} GB). Pick Llama 3.2 3B or upgrade RAM tier.`;
  }

  let storageWarning: string | null = null;
  if (!fitsStorage) {
    storageWarning = `Selected build needs ${totalRequiredGb.toFixed(1)} GB but ${config.storageGb} GB media has ~${usableStorageGb.toFixed(1)} GB usable. Choose larger storage or a lighter AI tier.`;
  } else if (lowHeadroomWarning) {
    storageWarning = `Only ${freeAfterInstallGb.toFixed(1)} GB left for PCAP/SDR recordings and atomic updates. Consider stepping up to the next storage size.`;
  }

  const groups = [
    {
      id: 'os-base',
      label:
        config.displayMode === 'headless'
          ? 'PlatyPi OS ARM64 Core (Headless)'
          : 'PlatyPi OS ARM64 + Wayland Kiosk',
      sizeGb: osBaseGb,
      detail: 'Raspberry Pi 5 Bookworm 64-bit kernel, Node 22 runtime, Hotspot & USB-C Gadget services',
    },
    {
      id: 'hw-stack',
      label: 'Pi 5 Radio, SDR & Sensor Drivers',
      sizeGb: hardwareStackGb,
      detail: [
        config.includeT114Meshtastic ? 'Heltec T114 udev' : null,
        config.includeSdrSpectrum ? 'RTL-SDR/HackRF' : null,
        config.includeWifiMonitorTools ? 'Wi-Fi/tshark' : null,
        config.includeGpsGnss ? 'gpsd/GNSS' : null,
        config.includeAndroidCompanionApk ? 'Android PlatyPi.apk' : null,
      ]
        .filter(Boolean)
        .join(' · ') || 'Base udev & Bluetooth stack',
    },
    ...(aiModelsGb > 0
      ? [
          {
            id: 'ai-weights',
            label: aiSpec.label,
            sizeGb: aiModelsGb,
            detail: aiSpec.models.join(' + '),
          },
        ]
      : []),
    ...(snapshotAndCapturesGb > 0
      ? [
          {
            id: 'workspace',
            label: 'Workspace Snapshot & Captures',
            sizeGb: snapshotAndCapturesGb,
            detail: `${config.includeWorkspaceSnapshot ? 'Live state JSON' : 'No snapshot'} · ${
              config.includeCapturesFolder ? `${capturesCount} capture record(s)` : 'Empty captures/'
            }`,
          },
        ]
      : []),
    {
      id: 'headroom',
      label: 'Atomic Update & Log Headroom',
      sizeGb: atomicHeadroomGb,
      detail: 'Reserved for A/B update staging, PCAP ring buffers, and systemd journals',
    },
  ];

  return {
    osBaseGb,
    hardwareStackGb,
    aiModelsGb,
    snapshotAndCapturesGb,
    atomicHeadroomGb,
    totalRequiredGb,
    usableStorageGb,
    freeAfterInstallGb,
    usagePercent,
    fitsStorage,
    lowHeadroomWarning,
    ramFitWarning,
    storageWarning,
    groups,
  };
}

export function countPi5CustomDifferences(
  current: Pi5OsBuildConfig,
  baseline: Pi5OsBuildConfig
): number {
  const keys: Array<keyof Pi5OsBuildConfig> = [
    'ramTierGb',
    'bootMedia',
    'storageGb',
    'enablePcieGen3',
    'displayMode',
    'hostname',
    'enableHotspot',
    'hotspotSsid',
    'hotspotPassword',
    'hotspotBand',
    'enableUsbGadget',
    'aiPackId',
    'includeT114Meshtastic',
    'includeSdrSpectrum',
    'includeWifiMonitorTools',
    'includeGpsGnss',
    'includeAndroidCompanionApk',
    'includeWorkspaceSnapshot',
    'includeCapturesFolder',
  ];
  let diffs = 0;
  for (const key of keys) {
    if (current[key] !== baseline[key]) diffs += 1;
  }
  return diffs;
}

export function formatPi5KitFilename(config: Pi5OsBuildConfig): string {
  const host = sanitizePi5Hostname(config.hostname).toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const mediaTag =
    config.bootMedia === 'nvme' ? 'NVME' : config.bootMedia === 'usb-ssd' ? 'USBSSD' : 'SD';
  return `PlatyPi-OS-Pi5-${host || 'PLATYPI'}-${mediaTag}.zip`;
}

export function formatPi5DirectImageFilename(config: Pi5OsBuildConfig): string {
  const host = sanitizePi5Hostname(config.hostname).toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const mediaTag =
    config.bootMedia === 'nvme' ? 'NVME' : config.bootMedia === 'usb-ssd' ? 'USBSSD' : 'SD';
  return `PlatyPi-OS-Pi5-${host || 'PLATYPI'}-${mediaTag}.img.gz`;
}

export function getPi5BrowserAccessUrls(config: Pi5OsBuildConfig): {
  mdnsUrl: string;
  hotspotUrl: string;
  usbGadgetUrl: string;
} {
  const host = sanitizePi5Hostname(config.hostname);
  return {
    mdnsUrl: `http://${host}.local:${PI5_APP_PORT}`,
    hotspotUrl: `http://${config.hotspotIp || PI5_DEFAULT_HOTSPOT_IP}:${PI5_APP_PORT}`,
    usbGadgetUrl: `http://${config.usbGadgetIp || PI5_DEFAULT_USB_GADGET_IP}:${PI5_APP_PORT}`,
  };
}

/**
 * Generates the Raspberry Pi 5 /boot/firmware/config.txt snippet tailored to the user's build.
 */
export function generatePi5ConfigTxtSnippet(config: Pi5OsBuildConfig): string {
  const lines = [
    '# === PlatyPi OS Flagship — Raspberry Pi 5 Hardware Profile ===',
    '[pi5]',
    '# Full 1.6A USB peripheral power budget for SDR, Wi-Fi adapters & Heltec T114',
    'usb_max_current_enable=1',
  ];

  if (config.bootMedia === 'nvme' || config.enablePcieGen3) {
    lines.push('# Enable M.2 PCIe NVMe HAT+ interface');
    lines.push('dtparam=pciex1');
    if (config.enablePcieGen3) {
      lines.push('# Unlock PCIe Gen 3 speed (~850 MB/s) for NVMe SSDs');
      lines.push('dtparam=pciex1_gen=3');
    }
  }

  if (config.enableUsbGadget) {
    lines.push('# USB-C Ethernet Gadget mode (connect any laptop/phone over one USB-C cable)');
    lines.push('dtoverlay=dwc2,dr_mode=peripheral');
  }

  if (
    config.displayMode === 'touch2-auto' ||
    config.displayMode === 'touch2-5' ||
    config.displayMode === 'touch2-7'
  ) {
    lines.push('# Auto-detect Raspberry Pi Touch Display 2 (5" & 7" DSI)');
    lines.push('display_auto_detect=1');
  }

  lines.push('[all]');
  return `${lines.join('\n')}\n`;
}

/**
 * Generates the systemd-managed Pi 5 networking script bringing up:
 *  1) Built-in Wi-Fi Hotspot (NetworkManager AP on wlan0 -> 10.42.0.1/24)
 *  2) USB-C Ethernet Gadget (g_ether / usb0 -> 10.55.0.1/24 + dnsmasq DHCP)
 *  3) Avahi mDNS responder (<hostname>.local)
 */
export function generatePi5NetworkSetupSh(config: Pi5OsBuildConfig): string {
  const host = sanitizePi5Hostname(config.hostname);
  const ssid = sanitizePi5Ssid(config.hotspotSsid) || 'PlatyPi-5G';
  const pw = String(config.hotspotPassword || 'platypi-field-5').replace(/[\r\n"'`$\\]/g, '');
  const apBand = config.hotspotBand === '5ghz' ? 'a' : 'bg';
  const apChannel = config.hotspotBand === '5ghz' ? '36' : '6';
  const apIp = config.hotspotIp || PI5_DEFAULT_HOTSPOT_IP;
  const usbIp = config.usbGadgetIp || PI5_DEFAULT_USB_GADGET_IP;

  return `#!/usr/bin/env bash
set -euo pipefail

# PlatyPi OS (Raspberry Pi 5) — Built-in Browser Access Network Controller
# Configures mDNS (${host}.local), Wi-Fi Hotspot (${apIp}), and USB-C Ethernet Gadget (${usbIp})

HOST_NAME="${host}"
AP_ENABLED="${config.enableHotspot ? '1' : '0'}"
AP_SSID="${ssid}"
AP_PASS="${pw}"
AP_BAND="${apBand}"
AP_CHANNEL="${apChannel}"
AP_IP="${apIp}"
USB_GADGET_ENABLED="${config.enableUsbGadget ? '1' : '0'}"
USB_IP="${usbIp}"

# 1. Hostname + Avahi mDNS (${host}.local)
hostnamectl set-hostname "$HOST_NAME" 2>/dev/null || true
systemctl enable --now avahi-daemon 2>/dev/null || true

# 2. Built-in Wi-Fi Hotspot (wlan0 -> http://${apIp}:${PI5_APP_PORT} or http://${host}.local:${PI5_APP_PORT})
if [ "$AP_ENABLED" = "1" ] && command -v nmcli >/dev/null 2>&1; then
  nmcli radio wifi on || true
  if ! nmcli -t -f NAME connection show | grep -qx "platypi-hotspot"; then
    nmcli connection add type wifi ifname wlan0 con-name platypi-hotspot autoconnect yes ssid "$AP_SSID" \\
      802-11-wireless.mode ap \\
      802-11-wireless.band "$AP_BAND" \\
      802-11-wireless.channel "$AP_CHANNEL" \\
      ipv4.method shared \\
      ipv4.addresses "$AP_IP/24" \\
      wifi-sec.key-mgmt wpa-psk \\
      wifi-sec.psk "$AP_PASS" || true
  else
    nmcli connection modify platypi-hotspot \\
      ssid "$AP_SSID" \\
      802-11-wireless.band "$AP_BAND" \\
      802-11-wireless.channel "$AP_CHANNEL" \\
      ipv4.addresses "$AP_IP/24" \\
      wifi-sec.psk "$AP_PASS" || true
  fi
  nmcli connection up platypi-hotspot || true
  echo "[PlatyPi Pi5 Net] Wi-Fi Hotspot active: SSID=$AP_SSID -> http://$AP_IP:${PI5_APP_PORT}"
fi

# 3. USB-C Ethernet Gadget (usb0 -> http://${usbIp}:${PI5_APP_PORT} or http://${host}.local:${PI5_APP_PORT})
if [ "$USB_GADGET_ENABLED" = "1" ]; then
  modprobe dwc2 2>/dev/null || true
  modprobe g_ether 2>/dev/null || true
  if ip link show usb0 >/dev/null 2>&1; then
    ip addr replace "$USB_IP/24" dev usb0 || true
    ip link set usb0 up || true
    mkdir -p /etc/dnsmasq.d
    cat > /etc/dnsmasq.d/platypi-usb-gadget.conf <<EOF
interface=usb0
bind-interfaces
dhcp-range=${usbIp.replace(/\.\d+$/, '.10')},${usbIp.replace(/\.\d+$/, '.50')},255.255.255.0,12h
address=/${host}.local/${usbIp}
EOF
    systemctl enable --now dnsmasq 2>/dev/null || systemctl restart dnsmasq 2>/dev/null || true
    echo "[PlatyPi Pi5 Net] USB-C Ethernet Gadget active on usb0 -> http://$USB_IP:${PI5_APP_PORT}"
  else
    echo "[PlatyPi Pi5 Net] usb0 not yet enumerated (connect Pi 5 USB-C data port to a laptop/phone)."
  fi
fi
`;
}

export function generatePi5NetworkServiceUnit(): string {
  return `[Unit]
Description=PlatyPi OS Pi 5 Browser Access Network (Wi-Fi Hotspot & USB-C Ethernet Gadget)
After=network-pre.target NetworkManager.service
Wants=NetworkManager.service avahi-daemon.service

[Service]
Type=oneshot
ExecStart=/usr/local/bin/platypi-pi5-network.sh
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
`;
}

/**
 * Generates the unified Raspberry Pi 5 first-boot provisioning script.
 * Works identically after:
 *   1) Zero-Pi-OS bare-metal image flashing (Debian 12 ARM64 + linux-image-rpi-2712), OR
 *   2) A standard Raspberry Pi Imager flash + PlatyPiOS overlay injection onto bootfs.
 * Turns the Pi 5 autonomously into a free-standing, fully functioning PlatyPiOS appliance.
 */
export function generatePi5FirstBootSh(
  config: Pi5OsBuildConfig,
  sshOverrides?: {
    sshUser?: string;
    sshPort?: number;
    enableFirewall?: boolean;
    enablePort80Redirect?: boolean;
  }
): string {
  const host = sanitizePi5Hostname(config.hostname);
  const sshUserRaw = String(sshOverrides?.sshUser || 'platypi')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 24);
  const sshUser = sshUserRaw || 'platypi';
  const sshPort =
    typeof sshOverrides?.sshPort === 'number' &&
    Number.isFinite(sshOverrides.sshPort) &&
    sshOverrides.sshPort >= 1 &&
    sshOverrides.sshPort <= 65535
      ? Math.round(sshOverrides.sshPort)
      : 22;

  const aptPkgs = [
    'nodejs',
    'npm',
    'openssh-server',
    'ufw',
    'iptables',
    'bluez',
    'usbutils',
    'network-manager',
    'avahi-daemon',
    'avahi-utils',
    'dnsmasq',
    'parted',
    'e2fsprogs',
    'python3',
  ];
  if (config.displayMode !== 'headless') {
    aptPkgs.push('wlr-randr', 'squeekboard', 'plymouth');
  }
  if (config.includeWifiMonitorTools) {
    aptPkgs.push('wireless-tools', 'iw', 'tshark', 'nmap', 'aircrack-ng');
  }
  if (config.includeSdrSpectrum) {
    aptPkgs.push('rtl-sdr', 'hackrf');
  }
  if (config.includeGpsGnss) {
    aptPkgs.push('gpsd', 'gpsd-clients');
  }
  const enableKali = config.includeKaliRepo !== false;
  const enableParrot = config.includeParrotRepo !== false;
  if (enableKali || enableParrot) {
    aptPkgs.push('curl', 'gpg');
  }

  return `#!/usr/bin/env bash
set -euo pipefail

SENTINEL="/var/lib/platypi-os-provisioned"
if [ -f "$SENTINEL" ]; then
  echo "[PlatyPi OS Pi 5] Already provisioned ($SENTINEL present)."
  exit 0
fi

LOG="/var/log/platypi-pi5-firstrun.log"
mkdir -p /var/log /var/lib
if [ -d /dev/fd ]; then
  exec > >(tee -a "$LOG") 2>&1
else
  exec >>"$LOG" 2>&1
fi

echo "[PlatyPi OS Pi 5] Converting flashed Pi 5 drive into free-standing PlatyPiOS (${host}.local)..."

BOOT_DIR="/boot/firmware"
[ -d "$BOOT_DIR/platypi_system" ] || [ -d "$BOOT_DIR/platypi_os" ] || BOOT_DIR="/boot"

# 1. Hostname & Avahi mDNS hosts resolution
echo "${host}" > /etc/hostname || true
hostnamectl set-hostname "${host}" 2>/dev/null || true
if ! grep -q "${host}.local" /etc/hosts 2>/dev/null; then
  printf '127.0.1.1\\t%s %s.local\\n' "${host}" "${host}" >> /etc/hosts || true
fi

# 2. Ensure dedicated operator user exists with hardware/RF permissions
if ! id "${sshUser}" >/dev/null 2>&1; then
  useradd -m -s /bin/bash -G sudo,dialout,bluetooth,plugdev,netdev,video,input "${sshUser}" || true
else
  for grp in sudo dialout bluetooth plugdev netdev video input wireshark; do
    getent group "$grp" >/dev/null 2>&1 && usermod -aG "$grp" "${sshUser}" || true
  done
fi
echo "${sshUser} ALL=(ALL) NOPASSWD: /usr/local/bin/platypi-ctl, /usr/local/bin/platypi-pi5-network.sh, /bin/systemctl restart platypi.service" > /etc/sudoers.d/010-platypi-os
chmod 0440 /etc/sudoers.d/010-platypi-os || true

# 3. Install full PlatyPiOS runtime + optional snapshot & captures into /opt/platypi
if [ -d "$BOOT_DIR/platypi_system" ]; then
  mkdir -p /opt/platypi /opt/platypi/captures
  cp -Rf "$BOOT_DIR/platypi_system/." /opt/platypi/
  [ -f "$BOOT_DIR/platypi_usb_snapshot.json" ] && cp -f "$BOOT_DIR/platypi_usb_snapshot.json" /opt/platypi/
  [ -d "$BOOT_DIR/captures" ] && cp -Rf "$BOOT_DIR/captures/." /opt/platypi/captures/
  chmod -R a+rX /opt/platypi
fi

# 4. Apply Raspberry Pi 5 config.txt hardware profile (PCIe NVMe, USB-C dwc2 gadget, Touch 2, USB 1.6A)
if [ -f "$BOOT_DIR/config.txt" ] && [ -f "$BOOT_DIR/platypi_os/config.pi5.snippet.txt" ]; then
  if ! grep -q "PlatyPi OS Flagship — Raspberry Pi 5 Hardware Profile" "$BOOT_DIR/config.txt"; then
    printf '\\n' >> "$BOOT_DIR/config.txt"
    cat "$BOOT_DIR/platypi_os/config.pi5.snippet.txt" >> "$BOOT_DIR/config.txt"
  fi
fi

# 5. Enable modules-load=dwc2,g_ether in cmdline.txt when USB-C Ethernet Gadget is enabled
if [ "${config.enableUsbGadget ? '1' : '0'}" = "1" ] && [ -f "$BOOT_DIR/cmdline.txt" ]; then
  if ! grep -q "modules-load=dwc2,g_ether" "$BOOT_DIR/cmdline.txt"; then
    sed -i 's/rootwait/rootwait modules-load=dwc2,g_ether/' "$BOOT_DIR/cmdline.txt" || true
  fi
fi

# 6. Install udev rules, hardware drivers/blacklists, hardened OpenSSH (:${sshPort}), Avahi mDNS, firewall, AI/kiosk units & CLI
mkdir -p /etc/ssh/sshd_config.d /etc/avahi/services /etc/profile.d /etc/xdg/autostart /etc/modprobe.d /etc/modules-load.d /etc/systemd/system/getty@tty1.service.d /usr/local/bin /etc/systemd/system
[ -f "$BOOT_DIR/platypi_os/99-platypi-t114.rules" ] && cp -f "$BOOT_DIR/platypi_os/99-platypi-t114.rules" /etc/udev/rules.d/
[ -f "$BOOT_DIR/platypi_os/99-platypi-hardware.rules" ] && cp -f "$BOOT_DIR/platypi_os/99-platypi-hardware.rules" /etc/udev/rules.d/
[ -f "$BOOT_DIR/platypi_os/platypi-hardware-blacklist.conf" ] && cp -f "$BOOT_DIR/platypi_os/platypi-hardware-blacklist.conf" /etc/modprobe.d/
[ -f "$BOOT_DIR/platypi_os/platypi-hardware.conf" ] && cp -f "$BOOT_DIR/platypi_os/platypi-hardware.conf" /etc/modules-load.d/
[ -f "$BOOT_DIR/platypi_os/platypi.service" ] && cp -f "$BOOT_DIR/platypi_os/platypi.service" /etc/systemd/system/
[ -f "$BOOT_DIR/platypi_os/platypi-kiosk.service" ] && cp -f "$BOOT_DIR/platypi_os/platypi-kiosk.service" /etc/systemd/system/
[ -f "$BOOT_DIR/platypi_os/platypi-ai-router.service" ] && cp -f "$BOOT_DIR/platypi_os/platypi-ai-router.service" /etc/systemd/system/
[ -f "$BOOT_DIR/platypi_os/platypi-pi5-network.service" ] && cp -f "$BOOT_DIR/platypi_os/platypi-pi5-network.service" /etc/systemd/system/
[ -f "$BOOT_DIR/platypi_os/platypi-resize-rootfs.service" ] && cp -f "$BOOT_DIR/platypi_os/platypi-resize-rootfs.service" /etc/systemd/system/
[ -f "$BOOT_DIR/platypi_os/platypi-t114-ble.service" ] && cp -f "$BOOT_DIR/platypi_os/platypi-t114-ble.service" /etc/systemd/system/
[ -f "$BOOT_DIR/platypi_os/tty1-autologin.conf" ] && cp -f "$BOOT_DIR/platypi_os/tty1-autologin.conf" /etc/systemd/system/getty@tty1.service.d/autologin.conf
[ -f "$BOOT_DIR/platypi_os/50-platypi-os.conf" ] && cp -f "$BOOT_DIR/platypi_os/50-platypi-os.conf" /etc/ssh/sshd_config.d/
[ -f "$BOOT_DIR/platypi_os/avahi-platypi-ssh.service" ] && cp -f "$BOOT_DIR/platypi_os/avahi-platypi-ssh.service" /etc/avahi/services/platypi-ssh.service
[ -f "$BOOT_DIR/platypi_os/avahi-platypi-web.service" ] && cp -f "$BOOT_DIR/platypi_os/avahi-platypi-web.service" /etc/avahi/services/platypi-web.service
[ -f "$BOOT_DIR/platypi_os/99-platypi-motd.sh" ] && cp -f "$BOOT_DIR/platypi_os/99-platypi-motd.sh" /etc/profile.d/
[ -f "$BOOT_DIR/platypi_os/platypi-kiosk.desktop" ] && cp -f "$BOOT_DIR/platypi_os/platypi-kiosk.desktop" /etc/xdg/autostart/
[ -f "$BOOT_DIR/platypi_os/standalone-os-manifest.json" ] && cp -f "$BOOT_DIR/platypi_os/standalone-os-manifest.json" /opt/platypi/
[ -f "$BOOT_DIR/platypi_os/tools-manifest.json" ] && cp -f "$BOOT_DIR/platypi_os/tools-manifest.json" /opt/platypi/
for bin_name in platypi-pi5-network.sh platypi-launch.sh platypi-resize-rootfs.sh platypi-firewall-port80.sh platypi-ctl platypi-t114-flash platypi-touch2-setup.sh platypi-kiosk.sh platypi-boot-setup.sh platypi-install-all-tools.sh platypi-install-drivers.sh platypi-install-ai-agents.sh platypi-install-models.sh platypi-os-verify.sh install_wireshark_pi5.sh; do
  if [ -f "$BOOT_DIR/platypi_os/$bin_name" ]; then
    cp -f "$BOOT_DIR/platypi_os/$bin_name" "/usr/local/bin/$bin_name"
    chmod +x "/usr/local/bin/$bin_name"
  fi
done
[ -f "$BOOT_DIR/platypi_os/touch2.conf" ] && cp -f "$BOOT_DIR/platypi_os/touch2.conf" /opt/platypi/touch2.conf

if [ -f "$BOOT_DIR/platypi_os/authorized_keys" ]; then
  TARGET_HOME="$(getent passwd "${sshUser}" | cut -d: -f6 || echo "/home/${sshUser}")"
  mkdir -p "$TARGET_HOME/.ssh"
  cat "$BOOT_DIR/platypi_os/authorized_keys" >> "$TARGET_HOME/.ssh/authorized_keys"
  chmod 700 "$TARGET_HOME/.ssh"
  chmod 600 "$TARGET_HOME/.ssh/authorized_keys"
  chown -R "${sshUser}:${sshUser}" "$TARGET_HOME/.ssh" 2>/dev/null || true
fi

udevadm control --reload-rules || true
udevadm trigger || true

# 7. Configure safely pinned Kali Linux (kali-rolling) & Parrot OS (lory) ARM64 repos + ALL tools, drivers & AI agents
mkdir -p /etc/apt/keyrings /etc/apt/sources.list.d /etc/apt/preferences.d /etc/platypi
cat > /etc/platypi/repos.env <<REPO_ENV_EOF
ENABLE_KALI_REPO=${enableKali ? '1' : '0'}
ENABLE_PARROT_REPO=${enableParrot ? '1' : '0'}
TOOL_PROFILE=full-standalone-pi5
REPO_ENV_EOF

cat > /etc/apt/preferences.d/99-platypi-sec-repos <<'PIN_EOF'
Explanation: Pin Kali & Parrot tool repositories at Priority 100 so Raspberry Pi OS core stays intact
Package: *
Pin: release o=Kali
Pin-Priority: 100

Package: *
Pin: release o=Parrot
Pin-Priority: 100
PIN_EOF

if [ "${enableKali ? '1' : '0'}" = "1" ] && command -v curl >/dev/null 2>&1; then
  if curl -fsSL https://archive.kali.org/archive-keyring.gpg -o /etc/apt/keyrings/kali-archive-keyring.gpg.tmp 2>/dev/null && [ -s /etc/apt/keyrings/kali-archive-keyring.gpg.tmp ]; then
    mv -f /etc/apt/keyrings/kali-archive-keyring.gpg.tmp /etc/apt/keyrings/kali-archive-keyring.gpg
    chmod 0644 /etc/apt/keyrings/kali-archive-keyring.gpg
    cat > /etc/apt/sources.list.d/platypi-kali.list <<'KALI_EOF'
deb [signed-by=/etc/apt/keyrings/kali-archive-keyring.gpg] https://http.kali.org/kali kali-rolling main contrib non-free non-free-firmware
KALI_EOF
  else
    rm -f /etc/apt/keyrings/kali-archive-keyring.gpg.tmp /etc/apt/sources.list.d/platypi-kali.list
  fi
fi

if [ "${enableParrot ? '1' : '0'}" = "1" ] && command -v curl >/dev/null 2>&1; then
  PARROT_KEY_OK="0"
  for PKEY_URL in https://deb.parrot.sh/parrot/misc/parrotsec.gpg https://archive.parrotsec.org/parrot/misc/parrotsec.gpg; do
    if curl -fsSL "$PKEY_URL" -o /etc/apt/keyrings/parrot-archive-keyring.gpg.tmp 2>/dev/null && [ -s /etc/apt/keyrings/parrot-archive-keyring.gpg.tmp ]; then
      if head -n1 /etc/apt/keyrings/parrot-archive-keyring.gpg.tmp | grep -q "BEGIN PGP" && command -v gpg >/dev/null 2>&1; then
        gpg --dearmor -o /etc/apt/keyrings/parrot-archive-keyring.gpg < /etc/apt/keyrings/parrot-archive-keyring.gpg.tmp 2>/dev/null && PARROT_KEY_OK="1"
        rm -f /etc/apt/keyrings/parrot-archive-keyring.gpg.tmp
      else
        mv -f /etc/apt/keyrings/parrot-archive-keyring.gpg.tmp /etc/apt/keyrings/parrot-archive-keyring.gpg
        PARROT_KEY_OK="1"
      fi
      [ "$PARROT_KEY_OK" = "1" ] && break
    fi
  done
  if [ "$PARROT_KEY_OK" = "1" ]; then
    chmod 0644 /etc/apt/keyrings/parrot-archive-keyring.gpg
    cat > /etc/apt/sources.list.d/platypi-parrot.list <<'PARROT_EOF'
deb [signed-by=/etc/apt/keyrings/parrot-archive-keyring.gpg] https://deb.parrot.sh/parrot lory main contrib non-free non-free-firmware
PARROT_EOF
  else
    rm -f /etc/apt/keyrings/parrot-archive-keyring.gpg.tmp /etc/apt/sources.list.d/platypi-parrot.list
  fi
fi

if command -v apt-get >/dev/null 2>&1; then
  apt-get update -qq || true
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ${aptPkgs.join(' ')} || true
fi
[ -x /usr/local/bin/platypi-install-all-tools.sh ] && PLATYPI_USER="${sshUser}" /usr/local/bin/platypi-install-all-tools.sh || true
[ -x /usr/local/bin/platypi-install-drivers.sh ] && /usr/local/bin/platypi-install-drivers.sh || true
[ -x /usr/local/bin/platypi-install-ai-agents.sh ] && /usr/local/bin/platypi-install-ai-agents.sh || true
command -v ssh-keygen >/dev/null 2>&1 && ssh-keygen -A 2>/dev/null || true

# 8. Enable & start two-stage boot splash, full-screen Wayland kiosk, AI router, SSH, Firewall & PlatyPiOS
[ -x /usr/local/bin/platypi-boot-setup.sh ] && /usr/local/bin/platypi-boot-setup.sh || true
[ -x /usr/local/bin/platypi-firewall-port80.sh ] && /usr/local/bin/platypi-firewall-port80.sh || true
if command -v systemctl >/dev/null 2>&1; then
  systemctl daemon-reload || true
  systemctl enable ssh.service bluetooth.service avahi-daemon.service seatd.service platypi-resize-rootfs.service platypi.service platypi-pi5-network.service platypi-ai-router.service || true
  ${config.displayMode === 'headless' ? '# Headless display mode selected' : 'systemctl enable platypi-kiosk.service || true\n  systemctl set-default graphical.target || true'}
  [ -f /etc/systemd/system/platypi-t114-ble.service ] && systemctl enable platypi-t114-ble.service || true
  systemctl restart ssh.service avahi-daemon.service platypi-pi5-network.service platypi.service || true
fi

# 9. Clean one-shot firstboot hook from cmdline.txt and mark provisioned
if [ -f "$BOOT_DIR/cmdline.txt" ]; then
  sed -i -E 's/\\s*systemd\\.run=[^ ]+//g; s/\\s*systemd\\.run_success_action=[^ ]+//g; s/\\s*systemd\\.unit=kernel-command-line\\.target//g' "$BOOT_DIR/cmdline.txt" || true
fi
date -u +"%Y-%m-%dT%H:%M:%SZ" > "$SENTINEL"

echo "[PlatyPi OS Pi 5] Standalone PlatyPiOS ready! Launching full-screen Wayland OS + http://${host}.local (or :${PI5_APP_PORT}), http://${config.hotspotIp}, http://${config.usbGadgetIp}"
`;
}

export function sanitizePi5ProfileName(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9 _().-]/g, '')
    .trim()
    .slice(0, 40);
}

export function upsertCustomPi5Profile(
  existing: CustomPi5Profile[],
  draft: { name: string; config: Pi5OsBuildConfig }
): CustomPi5Profile[] {
  const cleanName = sanitizePi5ProfileName(draft.name);
  if (!cleanName) return existing;
  const now = new Date().toISOString();
  const idx = existing.findIndex((p) => p.name.toLowerCase() === cleanName.toLowerCase());
  const entry: CustomPi5Profile = {
    id: idx >= 0 ? existing[idx].id : `pi5-prof-${Date.now()}`,
    name: cleanName,
    savedAt: now,
    config: { ...draft.config },
  };
  if (idx >= 0) {
    const next = [...existing];
    next[idx] = entry;
    return next;
  }
  return [entry, ...existing].slice(0, 12);
}

export function deleteCustomPi5Profile(
  existing: CustomPi5Profile[],
  profileId: string
): CustomPi5Profile[] {
  return existing.filter((p) => p.id !== profileId);
}
