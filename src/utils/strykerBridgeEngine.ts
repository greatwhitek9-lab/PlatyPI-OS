/**
 * PlatyPi OS — StrykerOSS Bridge & External Hardware Adapter Preflight Engine
 *
 * Pure TypeScript helpers for:
 *  - Parsing real `adb devices -l` and `pm list packages` / `dumpsys package` output
 *  - Detecting whether ANY PlatyPiOS / StrykerOSS / Kali / Parrot / Android tool
 *    requires an external USB hardware adapter (Wi-Fi monitor, BLE sniffer, SDR, USB OTG HID)
 *  - Evaluating live adapter readiness against real detected OS adapters (zero fake devices)
 *  - Building the live 18-tool StrykerOSS connection integrity matrix
 */

import type { DetectedOsAdapter } from './sensorFusionEngine.ts';
import type { PlatyPiToolSpec } from './platypiToolsAndA11y.ts';

export type AdapterRequirementKind =
  | 'none'
  | 'wifi-monitor-usb'
  | 'ble-external-usb'
  | 'sdr-usb'
  | 'usb-otg-hid'
  | 'root-or-bridge';

export interface ToolAdapterRequirement {
  required: boolean;
  level: 'none' | 'recommended' | 'required';
  kind: AdapterRequirementKind;
  title: string;
  matchingAdapterKinds: DetectedOsAdapter['kind'][];
  recommendedHardware: string[];
  rootOrBridgeNeeded: boolean;
  plainEnglishReason: string;
}

export interface ToolAdapterReadiness {
  ready: boolean;
  severity: 'ok' | 'warning' | 'blocked';
  requirement: ToolAdapterRequirement;
  matchedAdapters: DetectedOsAdapter[];
  alertTitle: string;
  alertMessage: string;
  recommendedAction: string;
}

export interface AdbDeviceRecord {
  serial: string;
  state: 'device' | 'unauthorized' | 'offline' | 'recovery' | 'other';
  model: string | null;
  product: string | null;
  transportId: string | null;
}

export interface StrykerPackageInfo {
  installed: boolean;
  packageName: string | null;
  versionName: string | null;
}

export interface StrykerBridgeStatus {
  checkedAtIso: string;
  platform: string;
  adbAvailable: boolean;
  adbDevices: AdbDeviceRecord[];
  authorizedAndroidSerial: string | null;
  strykerPackage: StrykerPackageInfo;
  bridgeConnected: boolean;
  adapters: DetectedOsAdapter[];
  externalAdapterCount: number;
  hostBinaries: Record<string, boolean>;
  note: string;
}

export interface StrykerToolLinkItem {
  toolId: string;
  name: string;
  status: 'linked' | 'adapter-needed' | 'rootless-ready' | 'bridge-offline';
  connectionPath: string;
  launchCommand: string;
  adapterReadiness: ToolAdapterReadiness;
}

export const STRYKER_PACKAGE_CANDIDATES = [
  'com.zalexdev.stryker',
  'com.stryker.app',
  'com.zalexdev.strykerapp',
] as const;

export const RECOMMENDED_WIFI_ADAPTERS = [
  'Panda PAU0F AXE3000 (MediaTek MT7921AU · 2.4/5/6 GHz Wi-Fi 6E)',
  'Alfa AWUS036ACH (Realtek RTL8812AU · 2.4/5 GHz monitor)',
  'Alfa AWUS036AXM / AXML (MediaTek MT7921AU · 2.4/5/6 GHz Wi-Fi 6E)',
  'Panda PAU09 (Ralink RT5572 · 2.4/5 GHz dual-band)',
  'TP-Link TL-WN722N v1 (Atheros AR9271 · classic monitor)',
];

export const RECOMMENDED_BLE_ADAPTERS = [
  'Ubertooth One (1d50:6002 · passive BLE + BR/EDR + specan)',
  'Nordic nRF52840 Dongle (1915:521f · BLE 5.x nRF Sniffer)',
  'Heltec T114 v2 (Platypus / BLE serial companion)',
  'Sena UD100 / CSR 4.0 Class 1 USB BLE Adapter',
];

export const RECOMMENDED_SDR_ADAPTERS = [
  'HackRF One (1d50:6089 · 1 MHz–6 GHz wideband)',
  'RTL-SDR Blog V3 / V4 (0bda:2838 · RX-only)',
  'PandwaRF / Rogue / Marauder (1d50:60ff · Sub-GHz + BLE)',
  'Yard Stick One (1d50:605b · Sub-GHz ISM)',
];

export const RECOMMENDED_OTG_HARDWARE = [
  'USB-C OTG Data Cable (powered hub recommended for Android)',
  'Linux/Android USB Gadget kernel (configfs HID)',
  'Optional Raspberry Pi 5 SSH Bridge for rootless phones',
];

/**
 * Parses `adb devices -l` stdout honestly into structured Android device entries.
 */
export function parseAdbDevicesOutput(raw: string): AdbDeviceRecord[] {
  const devices: AdbDeviceRecord[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('List of devices') || trimmed.startsWith('*')) continue;
    const match = /^(\S+)\s+(device|unauthorized|offline|recovery|sideload)\b(.*)$/.exec(trimmed);
    if (!match) continue;
    const serial = match[1];
    const stateToken = match[2];
    const rest = match[3] || '';
    const state: AdbDeviceRecord['state'] =
      stateToken === 'device' ||
      stateToken === 'unauthorized' ||
      stateToken === 'offline' ||
      stateToken === 'recovery'
        ? stateToken
        : 'other';
    const modelMatch = /model:(\S+)/.exec(rest);
    const productMatch = /product:(\S+)/.exec(rest);
    const transportMatch = /transport_id:(\S+)/.exec(rest);
    devices.push({
      serial,
      state,
      model: modelMatch ? modelMatch[1].replace(/_/g, ' ') : null,
      product: productMatch ? productMatch[1] : null,
      transportId: transportMatch ? transportMatch[1] : null,
    });
  }
  return devices;
}

/**
 * Parses `adb shell pm list packages` + optional `dumpsys package` versionName output.
 */
export function parseStrykerPackageInfo(pmListRaw: string, dumpsysRaw = ''): StrykerPackageInfo {
  const lines = pmListRaw
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^package:/i, ''))
    .filter(Boolean);

  let foundPkg: string | null = null;
  for (const candidate of STRYKER_PACKAGE_CANDIDATES) {
    if (lines.includes(candidate)) {
      foundPkg = candidate;
      break;
    }
  }
  if (!foundPkg) {
    foundPkg = lines.find((pkg) => /stryker/i.test(pkg)) ?? null;
  }

  if (!foundPkg) {
    return { installed: false, packageName: null, versionName: null };
  }

  const versionMatch = /versionName=([^\s]+)/i.exec(dumpsysRaw);
  return {
    installed: true,
    packageName: foundPkg,
    versionName: versionMatch ? versionMatch[1] : null,
  };
}

/**
 * Determines whether a tool needs an external USB hardware adapter or root/bridge access.
 */
export function resolveToolAdapterRequirement(tool: PlatyPiToolSpec): ToolAdapterRequirement {
  const id = tool.id.toLowerCase();
  const text = `${tool.id} ${tool.name} ${tool.kaliEquivalent ?? ''} ${tool.keywords.join(' ')}`.toLowerCase();

  // Stryker explicit mappings
  if (
    id === 'stryker-handshake-mgr' ||
    id === 'stryker-wps-auditor' ||
    id === 'stryker-monitorer'
  ) {
    return {
      required: true,
      level: 'required',
      kind: 'wifi-monitor-usb',
      title: 'External Monitor-Mode USB Wi-Fi Adapter Required',
      matchingAdapterKinds: ['wifi-usb'],
      recommendedHardware: RECOMMENDED_WIFI_ADAPTERS,
      rootOrBridgeNeeded: true,
      plainEnglishReason: `${tool.name} needs a monitor-mode capable external USB Wi-Fi adapter (internal phone/laptop radios generally cannot enter raw monitor/injection mode).`,
    };
  }

  if (id === 'stryker-wifi-scanner') {
    return {
      required: false,
      level: 'recommended',
      kind: 'wifi-monitor-usb',
      title: 'USB Wi-Fi Adapter Recommended (2.4/5/6 GHz)',
      matchingAdapterKinds: ['wifi-usb', 'wifi-internal'],
      recommendedHardware: RECOMMENDED_WIFI_ADAPTERS,
      rootOrBridgeNeeded: false,
      plainEnglishReason: `${tool.name} works rootless for basic SSID scans, and unlocks full monitor-mode 5/6 GHz channel sweeps with an external USB Wi-Fi adapter.`,
    };
  }

  if (id === 'stryker-usb-hid-arsenal' || id === 'stryker-simpleusb' || id === 'android-termux-usb' || id === 'android-usb-serial-otg') {
    return {
      required: id === 'stryker-usb-hid-arsenal',
      level: id === 'stryker-usb-hid-arsenal' ? 'required' : 'recommended',
      kind: 'usb-otg-hid',
      title: id === 'stryker-usb-hid-arsenal' ? 'USB OTG / Gadget Interface Required' : 'USB OTG Adapter Recommended',
      matchingAdapterKinds: ['wifi-usb', 'ble-usb', 'ubertooth-one', 'biscuit-wardriver', 'heltec-t114', 'gps'],
      recommendedHardware: RECOMMENDED_OTG_HARDWARE,
      rootOrBridgeNeeded: id === 'stryker-usb-hid-arsenal',
      plainEnglishReason: `${tool.name} communicates directly with external USB OTG devices or gadget descriptors attached to your phone or host.`,
    };
  }

  if (id === 'stryker-ble-scanner' || id === 'stryker-whisperpair-audit' || id === 'android-nrf-connect') {
    return {
      required: false,
      level: 'recommended',
      kind: 'ble-external-usb',
      title: 'External BLE Sniffer Recommended for Deep Frames',
      matchingAdapterKinds: ['ubertooth-one', 'ble-usb', 'heltec-t114', 'ble-internal'],
      recommendedHardware: RECOMMENDED_BLE_ADAPTERS,
      rootOrBridgeNeeded: false,
      plainEnglishReason: `${tool.name} can use built-in Android/host Bluetooth for basic scans, or Ubertooth One / nRF52840 / Heltec T114 for raw link-layer packet capture.`,
    };
  }

  if (id === 'stryker-geomac-changer' || id === 'stryker-msf-console' || id === 'stryker-core-engine') {
    return {
      required: false,
      level: 'recommended',
      kind: 'root-or-bridge',
      title: 'Rooted Stryker Debian or Pi 5 SSH Bridge',
      matchingAdapterKinds: ['wifi-usb', 'wifi-internal', 'ble-internal', 'ble-usb'],
      recommendedHardware: ['StrykerOSS Debian/Docker Runtime', 'Linked Raspberry Pi 5 SSH Bridge'],
      rootOrBridgeNeeded: id === 'stryker-geomac-changer',
      plainEnglishReason:
        id === 'stryker-geomac-changer'
          ? `${tool.name} needs root privileges or a linked Linux interface to update MAC addresses safely.`
          : `${tool.name} connects through StrykerOSS on Android or a linked Pi 5 / WSL2 host bridge.`,
    };
  }

  // Cross-repo SDR tools
  if (/\b(hackrf|rtl_433|rtl-sdr|gqrx|gnuradio|pandwarf|yard stick|ice9|sdr)\b/.test(text) && tool.category === 'RF & Wireless') {
    return {
      required: true,
      level: 'required',
      kind: 'sdr-usb',
      title: 'External USB SDR / Sub-GHz Hardware Required',
      matchingAdapterKinds: ['ubertooth-one', 'biscuit-wardriver', 'heltec-t114'],
      recommendedHardware: RECOMMENDED_SDR_ADAPTERS,
      rootOrBridgeNeeded: false,
      plainEnglishReason: `${tool.name} requires an external USB RF transceiver or SDR dongle attached to this host or via USB OTG.`,
    };
  }

  // Cross-repo Ubertooth / raw BLE sniffer tools
  if (/\b(ubertooth|btlejack|sniffle|whsniff)\b/.test(text)) {
    return {
      required: true,
      level: 'required',
      kind: 'ble-external-usb',
      title: 'External BLE Sniffer Hardware Required',
      matchingAdapterKinds: ['ubertooth-one', 'ble-usb', 'heltec-t114'],
      recommendedHardware: RECOMMENDED_BLE_ADAPTERS,
      rootOrBridgeNeeded: false,
      plainEnglishReason: `${tool.name} requires a dedicated external BLE sniffer such as Ubertooth One (1d50:6002), nRF52840 Dongle, or compatible board.`,
    };
  }

  // Cross-repo monitor-mode Wi-Fi tools (Kali / Parrot)
  if (
    tool.osRepo !== 'stryker-oss' &&
    /\b(aircrack|airodump|wifite|airgeddon|hcxdumptool|reaver|bully|kismet|fern-wifi|bettercap)\b/.test(text) &&
    tool.category === 'RF & Wireless'
  ) {
    return {
      required: true,
      level: 'required',
      kind: 'wifi-monitor-usb',
      title: 'External Monitor-Mode USB Wi-Fi Adapter Required',
      matchingAdapterKinds: ['wifi-usb'],
      recommendedHardware: RECOMMENDED_WIFI_ADAPTERS,
      rootOrBridgeNeeded: true,
      plainEnglishReason: `${tool.name} requires a monitor-mode capable USB Wi-Fi adapter (external Realtek, MediaTek, or Atheros chipset).`,
    };
  }

  return {
    required: false,
    level: 'none',
    kind: 'none',
    title: 'No External Adapter Required',
    matchingAdapterKinds: [],
    recommendedHardware: [],
    rootOrBridgeNeeded: false,
    plainEnglishReason: `${tool.name} runs using standard software / network connectivity with no external USB RF adapter required.`,
  };
}

/**
 * Evaluates live adapter readiness for a tool run against REAL detected OS adapters.
 */
export function evaluateToolAdapterReadiness(
  tool: PlatyPiToolSpec,
  adapters: DetectedOsAdapter[],
  options?: { bridgeConnected?: boolean }
): ToolAdapterReadiness {
  const requirement = resolveToolAdapterRequirement(tool);
  if (requirement.level === 'none') {
    return {
      ready: true,
      severity: 'ok',
      requirement,
      matchedAdapters: [],
      alertTitle: 'Software-ready',
      alertMessage: requirement.plainEnglishReason,
      recommendedAction: 'Ready to launch immediately.',
    };
  }

  const matchedAdapters = adapters.filter((a) =>
    requirement.matchingAdapterKinds.includes(a.kind)
  );

  // For wifi-monitor-usb, only treat external wifi-usb as fully satisfying a 'required' monitor tool
  const strictlyExternalMatch =
    requirement.kind === 'wifi-monitor-usb'
      ? adapters.filter((a) => a.kind === 'wifi-usb')
      : matchedAdapters;

  if (strictlyExternalMatch.length > 0 && requirement.level === 'required') {
    return {
      ready: true,
      severity: 'ok',
      requirement,
      matchedAdapters: strictlyExternalMatch,
      alertTitle: 'External Adapter Detected',
      alertMessage: `Matched ${strictlyExternalMatch.map((a) => a.name).join(', ')} for ${tool.name}.`,
      recommendedAction: 'Hardware verified — ready to run.',
    };
  }

  if (matchedAdapters.length > 0 && requirement.level === 'recommended') {
    return {
      ready: true,
      severity: 'ok',
      requirement,
      matchedAdapters,
      alertTitle: 'Compatible Radio Detected',
      alertMessage: `Ready via ${matchedAdapters.map((a) => a.name).join(', ')}.`,
      recommendedAction: 'Optional external sniffer upgrades deep packet capture.',
    };
  }

  if (requirement.kind === 'root-or-bridge' && options?.bridgeConnected) {
    return {
      ready: true,
      severity: 'ok',
      requirement,
      matchedAdapters,
      alertTitle: 'Stryker Bridge Connected',
      alertMessage: `Live Android StrykerOSS bridge is ready for ${tool.name}.`,
      recommendedAction: 'Ready to run over active bridge.',
    };
  }

  if (requirement.level === 'required') {
    return {
      ready: false,
      severity: 'blocked',
      requirement,
      matchedAdapters: [],
      alertTitle: requirement.title,
      alertMessage: `${requirement.plainEnglishReason} Zero matching external adapter was detected on this host.`,
      recommendedAction:
        'Plug in a compatible USB adapter (via USB or Android OTG hub), click Re-Scan Adapters, or open Drivers & USB Setup.',
    };
  }

  return {
    ready: true,
    severity: 'warning',
    requirement,
    matchedAdapters: [],
    alertTitle: requirement.title,
    alertMessage: `${requirement.plainEnglishReason} No external adapter is currently detected; running in software / built-in fallback mode.`,
    recommendedAction: 'Connect a compatible external adapter for full hardware capture capability.',
  };
}

export function buildStrykerQuickLaunchCommand(
  tool: PlatyPiToolSpec,
  packageName = 'com.zalexdev.stryker'
): string {
  if (tool.id === 'stryker-core-engine') {
    return `adb shell monkey -p ${packageName} -c android.intent.category.LAUNCHER 1`;
  }
  return tool.cliStarterCommand ?? `adb shell monkey -p ${packageName} -c android.intent.category.LAUNCHER 1`;
}

/**
 * Builds the live integrity matrix across all StrykerOSS tools.
 */
export function buildStrykerToolLinkMatrix(
  tools: PlatyPiToolSpec[],
  status: StrykerBridgeStatus | null
): StrykerToolLinkItem[] {
  const strykerTools = tools.filter((t) => t.osRepo === 'stryker-oss');
  const adapters = status?.adapters ?? [];
  const bridgeConnected = Boolean(status?.bridgeConnected);
  const pkgName = status?.strykerPackage?.packageName ?? 'com.zalexdev.stryker';

  return strykerTools.map((tool) => {
    const adapterReadiness = evaluateToolAdapterReadiness(tool, adapters, { bridgeConnected });
    const req = adapterReadiness.requirement;

    let linkStatus: StrykerToolLinkItem['status'] = 'rootless-ready';
    let connectionPath = 'Rootless / Host CLI Fallback';

    if (!adapterReadiness.ready && req.level === 'required') {
      linkStatus = 'adapter-needed';
      connectionPath = 'Awaiting External USB Adapter';
    } else if (bridgeConnected) {
      linkStatus = 'linked';
      connectionPath = `ADB Bridge (${pkgName})`;
    } else if (req.rootOrBridgeNeeded) {
      linkStatus = 'bridge-offline';
      connectionPath = 'Needs Rooted Stryker / Pi 5 Bridge';
    }

    return {
      toolId: tool.id,
      name: tool.name,
      status: linkStatus,
      connectionPath,
      launchCommand: buildStrykerQuickLaunchCommand(tool, pkgName),
      adapterReadiness,
    };
  });
}

export function isExternalUsbAdapter(adapter: DetectedOsAdapter): boolean {
  return (
    adapter.kind === 'wifi-usb' ||
    adapter.kind === 'ble-usb' ||
    adapter.kind === 'ubertooth-one' ||
    adapter.kind === 'biscuit-wardriver' ||
    adapter.kind === 'heltec-t114' ||
    adapter.kind === 'gps'
  );
}
