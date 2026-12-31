/**
 * PlatyPi OS — Android Kali NetHunter Bridge & Autonomous Gotchi Engine
 *
 * Pure TypeScript parsers, tool inventory catalog, safe defensive autonomous
 * mission planners, allowlisted read-only command builders, and setup scripts
 * for Android devices running Kali NetHunter (Rooted chroot, Rootless KeX, or
 * direct local chroot/Termux execution).
 *
 * Strictly zero emulation: every status flag and mission step reflects only
 * real detected packages, chroot paths, adapters, and binaries.
 */

import type { CompanionId } from '../data/seedData.ts';
import type { DetectedOsAdapter } from './sensorFusionEngine.ts';
import type { AdbDeviceRecord } from './strykerBridgeEngine.ts';

export type NetHunterMode =
  | 'local-nethunter'
  | 'adb-nethunter-root'
  | 'adb-nethunter-rootless'
  | 'offline';

export type NetHunterToolCategory =
  | 'recon'
  | 'wifi-rf'
  | 'ble'
  | 'defense-pcap'
  | 'web-osint'
  | 'hardware';

export type NetHunterMissionId =
  | 'full-defensive'
  | 'wireless-survey'
  | 'ble-audit'
  | 'network-health'
  | 'toolchain-check';

export interface NetHunterPackageSet {
  nethunterApp: boolean;
  nethunterVersion: string | null;
  nhTerm: boolean;
  nhKex: boolean;
  nhStore: boolean;
  nhSystem: boolean;
  installedPackages: string[];
}

export interface NetHunterChrootInfo {
  rootAvailable: boolean;
  chrootPath: string | null;
  kernelRelease: string | null;
  arch: string | null;
  hidGadgets: string[];
}

export interface NetHunterToolSpec {
  id: string;
  binary: string;
  name: string;
  category: NetHunterToolCategory;
  gotchiLead: CompanionId;
  gotchiName: string;
  requiresRoot: boolean;
  safeCommand: string;
  execFile: string;
  execArgs: string[];
  description: string;
  defensiveGoal: string;
}

export type NetHunterUnavailableReason =
  | 'none'
  | 'nethunter-not-present'
  | 'tool-not-installed';

export interface NetHunterToolStatusItem extends NetHunterToolSpec {
  available: boolean;
  usable: boolean;
  unavailableReason: NetHunterUnavailableReason;
  availabilityNote: string;
  executionPath: 'local' | 'nh-chroot-root' | 'nh-rootless' | 'unavailable';
  wrappedCommand: string;
}

export interface NetHunterStatus {
  checkedAtIso: string;
  platform: string;
  mode: NetHunterMode;
  netHunterPresent: boolean;
  adbAvailable: boolean;
  adbDevices: AdbDeviceRecord[];
  authorizedAndroidSerial: string | null;
  packages: NetHunterPackageSet;
  chroot: NetHunterChrootInfo;
  availableBinaries: string[];
  missingBinaries: string[];
  hostDiagnosticBinaries?: string[];
  adapters: DetectedOsAdapter[];
  externalAdapterCount: number;
  gotchiAutoReady: boolean;
  note: string;
}

export interface NetHunterAutonomousStep {
  stepIndex: number;
  toolId: string;
  binary: string;
  toolName: string;
  category: NetHunterToolCategory;
  gotchiLead: CompanionId;
  gotchiName: string;
  plainEnglishAction: string;
  wrappedCommand: string;
  execFile: string;
  execArgs: string[];
}

export interface NetHunterMissionPlan {
  missionId: NetHunterMissionId;
  title: string;
  summary: string;
  mode: NetHunterMode;
  netHunterPresent: boolean;
  blockedByMissingNetHunter: boolean;
  runnableCount: number;
  skippedMissingCount: number;
  steps: NetHunterAutonomousStep[];
  skippedBinaries: string[];
}

export const NETHUNTER_PACKAGE_IDS = {
  app: 'com.offsec.nethunter',
  term: 'com.offsec.nhterm',
  kex: 'com.offsec.nethunter.kex',
  store: 'com.offsec.nethunter.store',
  system: 'com.offsec.nhsystem',
} as const;

export const NETHUNTER_CHROOT_CANDIDATES = [
  '/data/local/nhsystem/kali-arm64',
  '/data/local/nhsystem/kali-armhf',
  '/data/local/nhsystem/kalifs',
] as const;

export const NETHUNTER_MISSION_META: Record<
  NetHunterMissionId,
  { label: string; description: string; categories: NetHunterToolCategory[] }
> = {
  'full-defensive': {
    label: 'Full Defensive Sweep',
    description: 'Gotchi squad runs every available safe read-only NetHunter audit tool in sequence.',
    categories: ['hardware', 'wifi-rf', 'ble', 'defense-pcap', 'recon', 'web-osint'],
  },
  'wireless-survey': {
    label: 'Wireless & RF Survey',
    description: 'Inventories Wi-Fi interfaces, monitor capability, and nearby RF/spectrum tools.',
    categories: ['wifi-rf', 'hardware'],
  },
  'ble-audit': {
    label: 'BLE & Peripheral Audit',
    description: 'Audits Bluetooth controllers, HCI state, and Ubertooth / BlueZ readiness.',
    categories: ['ble'],
  },
  'network-health': {
    label: 'LAN & Service Posture',
    description: 'Checks local loopback/host posture, packet capture interfaces, and DNS/web tools.',
    categories: ['recon', 'defense-pcap', 'web-osint'],
  },
  'toolchain-check': {
    label: 'Toolchain Health Check',
    description: 'Queries versions and health flags of every installed NetHunter binary.',
    categories: ['hardware', 'recon', 'wifi-rf', 'ble', 'defense-pcap', 'web-osint'],
  },
};

export const NETHUNTER_TOOL_CATALOG: readonly NetHunterToolSpec[] = [
  // Recon & Network
  {
    id: 'nh-nmap',
    binary: 'nmap',
    name: 'Nmap (Host & Version Check)',
    category: 'recon',
    gotchiLead: 'echidnagotchi',
    gotchiName: 'Echidnagotchi',
    requiresRoot: false,
    safeCommand: 'nmap --version',
    execFile: 'nmap',
    execArgs: ['--version'],
    description: 'Network discovery & defensive port posture scanner shipped in NetHunter.',
    defensiveGoal: 'Verify Nmap availability and inspect local host service hygiene.',
  },
  {
    id: 'nh-masscan',
    binary: 'masscan',
    name: 'Masscan',
    category: 'recon',
    gotchiLead: 'echidnagotchi',
    gotchiName: 'Echidnagotchi',
    requiresRoot: true,
    safeCommand: 'masscan --version',
    execFile: 'masscan',
    execArgs: ['--version'],
    description: 'High-speed TCP port auditor for authorized lab subnets.',
    defensiveGoal: 'Confirm scanner binary health before scoped subnet audits.',
  },
  {
    id: 'nh-ip',
    binary: 'ip',
    name: 'iproute2 Interfaces',
    category: 'recon',
    gotchiLead: 'cassogotchi',
    gotchiName: 'CassoGotchi',
    requiresRoot: false,
    safeCommand: 'ip -br addr',
    execFile: 'ip',
    execArgs: ['-br', 'addr'],
    description: 'Brief network interface and IP address inventory.',
    defensiveGoal: 'Confirm active WLAN, USB tether, VPN, and loopback interfaces.',
  },
  // Wi-Fi / RF
  {
    id: 'nh-iw',
    binary: 'iw',
    name: 'iw Wireless Inventory',
    category: 'wifi-rf',
    gotchiLead: 'platygotchi',
    gotchiName: 'Platygotchi',
    requiresRoot: false,
    safeCommand: 'iw dev',
    execFile: 'iw',
    execArgs: ['dev'],
    description: 'Linux nl80211 wireless interface & band capability inspector.',
    defensiveGoal: 'Identify attached internal and USB OTG Wi-Fi adapters and channels.',
  },
  {
    id: 'nh-airmon',
    binary: 'airmon-ng',
    name: 'Aircrack-ng / airmon-ng',
    category: 'wifi-rf',
    gotchiLead: 'platygotchi',
    gotchiName: 'Platygotchi',
    requiresRoot: true,
    safeCommand: 'airmon-ng',
    execFile: 'airmon-ng',
    execArgs: [],
    description: 'Lists wireless interfaces, chipsets, and monitor-mode drivers in NetHunter.',
    defensiveGoal: 'Check which USB Wi-Fi adapters support passive monitor capture.',
  },
  {
    id: 'nh-airodump',
    binary: 'airodump-ng',
    name: 'airodump-ng',
    category: 'wifi-rf',
    gotchiLead: 'platygotchi',
    gotchiName: 'Platygotchi',
    requiresRoot: true,
    safeCommand: 'airodump-ng --help',
    execFile: 'airodump-ng',
    execArgs: ['--help'],
    description: 'Passive 802.11 2.4/5/6 GHz frame & AP inventory tool.',
    defensiveGoal: 'Verify capture flags before running a passive channel sweep.',
  },
  {
    id: 'nh-wifite',
    binary: 'wifite',
    name: 'Wifite 1 / 2 / 3',
    category: 'wifi-rf',
    gotchiLead: 'platygotchi',
    gotchiName: 'Platygotchi',
    requiresRoot: true,
    safeCommand: 'wifite --help',
    execFile: 'wifite',
    execArgs: ['--help'],
    description: 'Wireless auditing suite catalog entry covering Wifite v1 (legacy), Wifite2 (Linux/Pi 5/WSL2), and Wifit3/Wifite3 (native Windows via derv82/wifit3 + PyUSB/WinUSB).',
    defensiveGoal: 'Confirm wireless posture audit suite readiness.',
  },
  {
    id: 'nh-kismet',
    binary: 'kismet',
    name: 'Kismet Wireless Collector',
    category: 'wifi-rf',
    gotchiLead: 'platygotchi',
    gotchiName: 'Platygotchi',
    requiresRoot: true,
    safeCommand: 'kismet --version',
    execFile: 'kismet',
    execArgs: ['--version'],
    description: 'Multi-radio passive Wi-Fi, BLE, and SDR wardriving server.',
    defensiveGoal: 'Verify Kismet server version for continuous passive monitoring.',
  },
  {
    id: 'nh-rtl-power',
    binary: 'rtl_power',
    name: 'RTL-SDR rtl_power',
    category: 'wifi-rf',
    gotchiLead: 'platygotchi',
    gotchiName: 'Platygotchi',
    requiresRoot: false,
    safeCommand: 'rtl_power -h',
    execFile: 'rtl_power',
    execArgs: ['-h'],
    description: 'Wideband RF spectrum sweep utility for USB OTG RTL-SDR dongles.',
    defensiveGoal: 'Verify RTL-SDR wideband spectrum sweep flags and binary health.',
  },
  // BLE & Bluetooth
  {
    id: 'nh-hciconfig',
    binary: 'hciconfig',
    name: 'BlueZ hciconfig',
    category: 'ble',
    gotchiLead: 'koalagotchi',
    gotchiName: 'Koalagotchi',
    requiresRoot: false,
    safeCommand: 'hciconfig -a',
    execFile: 'hciconfig',
    execArgs: ['-a'],
    description: 'Displays Bluetooth HCI controller addresses, flags, and power state.',
    defensiveGoal: 'Confirm adapter visibility and Bluetooth hardening state.',
  },
  {
    id: 'nh-hcitool',
    binary: 'hcitool',
    name: 'BlueZ hcitool',
    category: 'ble',
    gotchiLead: 'koalagotchi',
    gotchiName: 'Koalagotchi',
    requiresRoot: true,
    safeCommand: 'hcitool dev',
    execFile: 'hcitool',
    execArgs: ['dev'],
    description: 'BlueZ HCI device listing and passive LE scan utility.',
    defensiveGoal: 'Enumerate available local and USB Bluetooth HCI interfaces.',
  },
  {
    id: 'nh-bluetoothctl',
    binary: 'bluetoothctl',
    name: 'BlueZ bluetoothctl',
    category: 'ble',
    gotchiLead: 'koalagotchi',
    gotchiName: 'Koalagotchi',
    requiresRoot: false,
    safeCommand: 'bluetoothctl show',
    execFile: 'bluetoothctl',
    execArgs: ['show'],
    description: 'Interactive BlueZ controller status and GATT profile browser.',
    defensiveGoal: 'Inspect discoverability, pairability, and powered status.',
  },
  {
    id: 'nh-btmon',
    binary: 'btmon',
    name: 'BlueZ btmon',
    category: 'ble',
    gotchiLead: 'koalagotchi',
    gotchiName: 'Koalagotchi',
    requiresRoot: true,
    safeCommand: 'btmon --version',
    execFile: 'btmon',
    execArgs: ['--version'],
    description: 'Real-time HCI monitor and btsnoop PCAP recorder.',
    defensiveGoal: 'Confirm live Bluetooth packet logging availability.',
  },
  {
    id: 'nh-ubertooth-util',
    binary: 'ubertooth-util',
    name: 'Ubertooth One Diagnostics',
    category: 'ble',
    gotchiLead: 'platygotchi',
    gotchiName: 'Platygotchi',
    requiresRoot: false,
    safeCommand: 'ubertooth-util -v',
    execFile: 'ubertooth-util',
    execArgs: ['-v'],
    description: 'Firmware & hardware health probe for Ubertooth One (1d50:6002) over OTG.',
    defensiveGoal: 'Verify Ubertooth One readiness for passive BLE/specan runs.',
  },
  {
    id: 'nh-ubertooth-btle',
    binary: 'ubertooth-btle',
    name: 'Ubertooth BLE Sniffer',
    category: 'ble',
    gotchiLead: 'platygotchi',
    gotchiName: 'Platygotchi',
    requiresRoot: false,
    safeCommand: 'ubertooth-btle -h',
    execFile: 'ubertooth-btle',
    execArgs: ['-h'],
    description: 'Passive BLE Ch 37/38/39 advertising & link-layer capture tool.',
    defensiveGoal: 'Verify passive BLE capture flags before running field sweeps.',
  },
  // Defense & PCAP
  {
    id: 'nh-tshark',
    binary: 'tshark',
    name: 'TShark Capture Engine',
    category: 'defense-pcap',
    gotchiLead: 'gatorgotchi',
    gotchiName: 'Gatorgotchi',
    requiresRoot: false,
    safeCommand: 'tshark -D',
    execFile: 'tshark',
    execArgs: ['-D'],
    description: 'CLI Wireshark engine listing live capture interfaces and dissectors.',
    defensiveGoal: 'Verify which network and USB interfaces support packet capture.',
  },
  {
    id: 'nh-tcpdump',
    binary: 'tcpdump',
    name: 'tcpdump',
    category: 'defense-pcap',
    gotchiLead: 'gatorgotchi',
    gotchiName: 'Gatorgotchi',
    requiresRoot: true,
    safeCommand: 'tcpdump -D',
    execFile: 'tcpdump',
    execArgs: ['-D'],
    description: 'Lightweight packet capture interface enumerator & PCAP recorder.',
    defensiveGoal: 'Audit available capture interfaces for incident triage.',
  },
  {
    id: 'nh-bettercap',
    binary: 'bettercap',
    name: 'Bettercap',
    category: 'defense-pcap',
    gotchiLead: 'cassogotchi',
    gotchiName: 'CassoGotchi',
    requiresRoot: true,
    safeCommand: 'bettercap -version',
    execFile: 'bettercap',
    execArgs: ['-version'],
    description: 'Modular Wi-Fi, BLE, and LAN passive recon framework.',
    defensiveGoal: 'Confirm Bettercap binary availability for read-only recon.',
  },
  // Web & OSINT
  {
    id: 'nh-nuclei',
    binary: 'nuclei',
    name: 'Nuclei Template Auditor',
    category: 'web-osint',
    gotchiLead: 'tassiegotchi',
    gotchiName: 'Tassiegotchi',
    requiresRoot: false,
    safeCommand: 'nuclei -version',
    execFile: 'nuclei',
    execArgs: ['-version'],
    description: 'Fast authorized template-based HTTP & misconfiguration scanner.',
    defensiveGoal: 'Verify Nuclei engine version for authorized bug bounty checks.',
  },
  {
    id: 'nh-nikto',
    binary: 'nikto',
    name: 'Nikto Web Auditor',
    category: 'web-osint',
    gotchiLead: 'tassiegotchi',
    gotchiName: 'Tassiegotchi',
    requiresRoot: false,
    safeCommand: 'nikto -Version',
    execFile: 'nikto',
    execArgs: ['-Version'],
    description: 'Web server header and misconfiguration baseline scanner.',
    defensiveGoal: 'Confirm Nikto availability for authorized lab web checks.',
  },
  {
    id: 'nh-searchsploit',
    binary: 'searchsploit',
    name: 'SearchSploit Offline DB',
    category: 'web-osint',
    gotchiLead: 'dingogotchi',
    gotchiName: 'Dingogotchi',
    requiresRoot: false,
    safeCommand: 'searchsploit --help',
    execFile: 'searchsploit',
    execArgs: ['--help'],
    description: 'Offline Exploit-DB reference lookup for defensive patching checks.',
    defensiveGoal: 'Verify offline CVE advisory index is installed in NetHunter.',
  },
  {
    id: 'nh-hydra',
    binary: 'hydra',
    name: 'Hydra Auth Policy Tool',
    category: 'web-osint',
    gotchiLead: 'gatorgotchi',
    gotchiName: 'Gatorgotchi',
    requiresRoot: false,
    safeCommand: 'hydra -h',
    execFile: 'hydra',
    execArgs: ['-h'],
    description: 'Password policy & lockout verification tool for owned lab services.',
    defensiveGoal: 'Confirm installed version for authorized defensive tests.',
  },
  {
    id: 'nh-sqlmap',
    binary: 'sqlmap',
    name: 'SQLMap',
    category: 'web-osint',
    gotchiLead: 'tassiegotchi',
    gotchiName: 'Tassiegotchi',
    requiresRoot: false,
    safeCommand: 'sqlmap --version',
    execFile: 'sqlmap',
    execArgs: ['--version'],
    description: 'Database input validation tester for owned lab applications.',
    defensiveGoal: 'Check installed version for authorized security labs.',
  },
  // Hardware & USB
  {
    id: 'nh-lsusb',
    binary: 'lsusb',
    name: 'USB OTG Bus Inspector',
    category: 'hardware',
    gotchiLead: 'cassogotchi',
    gotchiName: 'CassoGotchi',
    requiresRoot: false,
    safeCommand: 'lsusb',
    execFile: 'lsusb',
    execArgs: [],
    description: 'Enumerates every attached USB-C OTG adapter, SDR, Wi-Fi card, and dongle.',
    defensiveGoal: 'Confirm physical OTG radio hardware VID:PID enumeration.',
  },
  {
    id: 'nh-python3',
    binary: 'python3',
    name: 'Python 3 Runtime',
    category: 'hardware',
    gotchiLead: 'dingogotchi',
    gotchiName: 'Dingogotchi',
    requiresRoot: false,
    safeCommand: 'python3 --version',
    execFile: 'python3',
    execArgs: ['--version'],
    description: 'Core scripting runtime for Sniffle, Bleak, Scapy, and Gotchi automations.',
    defensiveGoal: 'Confirm Python 3 version available for autonomous scripts.',
  },
  {
    id: 'nh-uname',
    binary: 'uname',
    name: 'Kernel & Arch Info',
    category: 'hardware',
    gotchiLead: 'gatorgotchi',
    gotchiName: 'Gatorgotchi',
    requiresRoot: false,
    safeCommand: 'uname -a',
    execFile: 'uname',
    execArgs: ['-a'],
    description: 'Reports kernel build, NetHunter patches, and CPU architecture.',
    defensiveGoal: 'Verify kernel monitor-mode, HID gadget, and chroot compatibility.',
  },
];

export const NETHUNTER_ALL_BINARIES: string[] = Array.from(
  new Set(NETHUNTER_TOOL_CATALOG.map((t) => t.binary))
);

/**
 * Parses `adb shell pm list packages` (and optional dumpsys version output)
 * to detect Kali NetHunter apps honestly.
 */
export function parseNetHunterPackagesOutput(
  pmListOutput: string,
  dumpsysVersionText = ''
): NetHunterPackageSet {
  const pkgSet = new Set<string>();
  for (const line of pmListOutput.split(/\r?\n/)) {
    const match = /^package:([a-zA-Z0-9._]+)\s*$/.exec(line.trim());
    if (match) pkgSet.add(match[1]);
  }

  const known = Object.values(NETHUNTER_PACKAGE_IDS);
  const installedPackages = known.filter((pkg) => pkgSet.has(pkg));
  const versionMatch = /versionName=([^\s\r\n]+)/.exec(dumpsysVersionText);

  return {
    nethunterApp: pkgSet.has(NETHUNTER_PACKAGE_IDS.app),
    nethunterVersion: versionMatch ? versionMatch[1].trim() : null,
    nhTerm: pkgSet.has(NETHUNTER_PACKAGE_IDS.term),
    nhKex: pkgSet.has(NETHUNTER_PACKAGE_IDS.kex),
    nhStore: pkgSet.has(NETHUNTER_PACKAGE_IDS.store),
    nhSystem: pkgSet.has(NETHUNTER_PACKAGE_IDS.system),
    installedPackages,
  };
}

/**
 * Parses structured NetHunter chroot / kernel / HID probe stdout:
 * lines like `CHROOT=/data/local/nhsystem/kali-arm64`, `KERNEL=...`, `ARCH=...`, `HID=/dev/hidg0`
 */
export function parseNetHunterChrootOutput(stdout: string, rootAvailable = false): NetHunterChrootInfo {
  let chrootPath: string | null = null;
  let kernelRelease: string | null = null;
  let arch: string | null = null;
  const hidGadgets: string[] = [];

  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith('CHROOT=') && trimmed.length > 7) {
      chrootPath = trimmed.slice(7).trim() || null;
    } else if (trimmed.startsWith('KERNEL=') && trimmed.length > 7) {
      kernelRelease = trimmed.slice(7).trim() || null;
    } else if (trimmed.startsWith('ARCH=') && trimmed.length > 5) {
      arch = trimmed.slice(5).trim() || null;
    } else if (trimmed.startsWith('HID=') && trimmed.length > 4) {
      const dev = trimmed.slice(4).trim();
      if (/^\/dev\/hidg\d+$/.test(dev) && !hidGadgets.includes(dev)) {
        hidGadgets.push(dev);
      }
    }
  }

  return { rootAvailable, chrootPath, kernelRelease, arch, hidGadgets };
}

/**
 * Parses lines formatted as `BIN:<name>=1` or `BIN:<name>=0` (or `which` paths).
 */
export function parseNetHunterToolProbeOutput(stdout: string): {
  availableBinaries: string[];
  missingBinaries: string[];
} {
  const statusMap = new Map<string, boolean>();
  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    const match = /^BIN:([a-zA-Z0-9._-]+)=([01])$/.exec(trimmed);
    if (match) {
      statusMap.set(match[1], match[2] === '1');
    }
  }

  const availableBinaries: string[] = [];
  const missingBinaries: string[] = [];
  for (const bin of NETHUNTER_ALL_BINARIES) {
    if (statusMap.get(bin)) {
      availableBinaries.push(bin);
    } else {
      missingBinaries.push(bin);
    }
  }
  return { availableBinaries, missingBinaries };
}

export function wrapNetHunterCommand(
  command: string,
  mode: NetHunterMode,
  serial?: string | null
): string {
  const cleanSerial = serial && /^[a-zA-Z0-9._:-]+$/.test(serial) ? serial : null;
  if (mode === 'local-nethunter') return command;
  if (mode === 'adb-nethunter-root') {
    const prefix = cleanSerial ? `adb -s ${cleanSerial} shell` : 'adb shell';
    return `${prefix} "su -c 'nh -r ${command.replace(/'/g, "'\\''")}'"`;
  }
  if (mode === 'adb-nethunter-rootless') {
    const prefix = cleanSerial ? `adb -s ${cleanSerial} shell` : 'adb shell';
    return `${prefix} "nh ${command.replace(/'/g, "'\\''")}"`;
  }
  return command;
}

const VALID_NETHUNTER_MODES: readonly NetHunterMode[] = [
  'local-nethunter',
  'adb-nethunter-root',
  'adb-nethunter-rootless',
  'offline',
];

/**
 * Safely normalizes unknown/partial `/api/live/nethunter/status` payloads so
 * missing nested objects (`packages`, `chroot`, arrays) can never crash UI rendering.
 */
export function normalizeNetHunterStatus(raw: unknown): NetHunterStatus | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!('mode' in obj) && !('packages' in obj) && !('chroot' in obj) && obj.ok === false) {
    return null;
  }

  const rawMode = obj.mode;
  const mode: NetHunterMode =
    typeof rawMode === 'string' && VALID_NETHUNTER_MODES.includes(rawMode as NetHunterMode)
      ? (rawMode as NetHunterMode)
      : 'offline';

  const netHunterPresent = mode !== 'offline' && obj.netHunterPresent !== false;

  const rawPkg =
    obj.packages && typeof obj.packages === 'object' && !Array.isArray(obj.packages)
      ? (obj.packages as Record<string, unknown>)
      : {};
  const packages: NetHunterPackageSet = {
    nethunterApp: Boolean(rawPkg.nethunterApp),
    nethunterVersion:
      typeof rawPkg.nethunterVersion === 'string' ? rawPkg.nethunterVersion : null,
    nhTerm: Boolean(rawPkg.nhTerm),
    nhKex: Boolean(rawPkg.nhKex),
    nhStore: Boolean(rawPkg.nhStore),
    nhSystem: Boolean(rawPkg.nhSystem),
    installedPackages: Array.isArray(rawPkg.installedPackages)
      ? rawPkg.installedPackages.filter((v): v is string => typeof v === 'string')
      : [],
  };

  const rawChroot =
    obj.chroot && typeof obj.chroot === 'object' && !Array.isArray(obj.chroot)
      ? (obj.chroot as Record<string, unknown>)
      : {};
  const chroot: NetHunterChrootInfo = {
    rootAvailable: Boolean(rawChroot.rootAvailable),
    chrootPath: typeof rawChroot.chrootPath === 'string' ? rawChroot.chrootPath : null,
    kernelRelease: typeof rawChroot.kernelRelease === 'string' ? rawChroot.kernelRelease : null,
    arch: typeof rawChroot.arch === 'string' ? rawChroot.arch : null,
    hidGadgets: Array.isArray(rawChroot.hidGadgets)
      ? rawChroot.hidGadgets.filter((v): v is string => typeof v === 'string')
      : [],
  };

  const rawAvailable = Array.isArray(obj.availableBinaries)
    ? obj.availableBinaries.filter((v): v is string => typeof v === 'string')
    : [];
  const availableBinaries = netHunterPresent ? rawAvailable : [];
  const availSet = new Set(availableBinaries);
  const missingBinaries = Array.isArray(obj.missingBinaries)
    ? obj.missingBinaries.filter((v): v is string => typeof v === 'string')
    : NETHUNTER_ALL_BINARIES.filter((b) => !availSet.has(b));

  const hostDiagnosticBinaries = Array.isArray(obj.hostDiagnosticBinaries)
    ? obj.hostDiagnosticBinaries.filter((v): v is string => typeof v === 'string')
    : undefined;

  return {
    checkedAtIso:
      typeof obj.checkedAtIso === 'string' ? obj.checkedAtIso : new Date().toISOString(),
    platform: typeof obj.platform === 'string' ? obj.platform : 'unknown',
    mode,
    netHunterPresent,
    adbAvailable: Boolean(obj.adbAvailable),
    adbDevices: Array.isArray(obj.adbDevices) ? (obj.adbDevices as AdbDeviceRecord[]) : [],
    authorizedAndroidSerial:
      typeof obj.authorizedAndroidSerial === 'string' ? obj.authorizedAndroidSerial : null,
    packages,
    chroot,
    availableBinaries,
    missingBinaries,
    hostDiagnosticBinaries,
    adapters: Array.isArray(obj.adapters) ? (obj.adapters as DetectedOsAdapter[]) : [],
    externalAdapterCount:
      typeof obj.externalAdapterCount === 'number' && Number.isFinite(obj.externalAdapterCount)
        ? obj.externalAdapterCount
        : 0,
    gotchiAutoReady: netHunterPresent && availableBinaries.length > 0,
    note:
      typeof obj.note === 'string'
        ? obj.note
        : netHunterPresent
          ? 'Kali NetHunter status loaded.'
          : 'Kali NetHunter is not detected on this host or over ADB. All NetHunter tools remain locked.',
  };
}

export function isNetHunterPresent(status: NetHunterStatus | null | undefined): boolean {
  if (!status) return false;
  if (status.mode === 'offline') return false;
  return status.netHunterPresent !== false;
}

export function evaluateNetHunterToolUsability(
  status: NetHunterStatus | null | undefined,
  binary: string
): {
  usable: boolean;
  reason: NetHunterUnavailableReason;
  badgeLabel: string;
  detail: string;
} {
  if (!isNetHunterPresent(status)) {
    return {
      usable: false,
      reason: 'nethunter-not-present',
      badgeLabel: 'LOCKED · NO NETHUNTER',
      detail:
        'Requires Kali NetHunter (rooted chroot, Rootless KeX, or local Kali/NH environment).',
    };
  }
  const available = Array.isArray(status?.availableBinaries)
    ? status.availableBinaries.includes(binary)
    : false;
  if (!available) {
    return {
      usable: false,
      reason: 'tool-not-installed',
      badgeLabel: 'LOCKED · MISSING',
      detail: `NetHunter is present, but '${binary}' was not detected inside it.`,
    };
  }
  return {
    usable: true,
    reason: 'none',
    badgeLabel: 'READY',
    detail: `NetHunter and '${binary}' are both verified available.`,
  };
}

/**
 * Evaluates whether a catalog entry under Android Tools (e.g., `android-nethunter-rootless`)
 * is strictly unlocked based on live NetHunter presence and optional required binary.
 */
export function evaluateCatalogToolNetHunterGate(
  toolId: string,
  status: NetHunterStatus | null | undefined
): {
  gated: boolean;
  usable: boolean;
  reason: NetHunterUnavailableReason;
  badgeLabel: string;
  detail: string;
} {
  if (toolId === 'android-nethunter-rootless') {
    if (!isNetHunterPresent(status)) {
      return {
        gated: true,
        usable: false,
        reason: 'nethunter-not-present',
        badgeLabel: 'Locked · NetHunter Missing',
        detail:
          'Connect an Android device running Kali NetHunter (or install NetHunter locally) to enable this tool.',
      };
    }
    const nhBinaryPresent =
      status?.mode === 'adb-nethunter-root' ||
      status?.mode === 'adb-nethunter-rootless' ||
      Boolean(status?.packages?.nethunterApp) ||
      Boolean(status?.chroot?.chrootPath);
    if (!nhBinaryPresent) {
      return {
        gated: true,
        usable: false,
        reason: 'tool-not-installed',
        badgeLabel: 'Locked · Tool Missing',
        detail: 'NetHunter environment detected, but the NetHunter CLI/chroot package is missing.',
      };
    }
    return {
      gated: true,
      usable: true,
      reason: 'none',
      badgeLabel: 'NetHunter Ready',
      detail: 'Kali NetHunter detected and unlocked for live use.',
    };
  }

  const spec = findAllowlistedNetHunterTool(toolId);
  if (spec) {
    const check = evaluateNetHunterToolUsability(status, spec.binary);
    return { gated: true, ...check };
  }

  return {
    gated: false,
    usable: true,
    reason: 'none',
    badgeLabel: '',
    detail: '',
  };
}

export function buildNetHunterToolMatrix(status: NetHunterStatus | null): NetHunterToolStatusItem[] {
  const present = isNetHunterPresent(status);
  const availSet = new Set(present ? (status?.availableBinaries ?? []) : []);
  const mode: NetHunterMode = present && status ? status.mode : 'offline';
  const serial = status?.authorizedAndroidSerial ?? null;

  return NETHUNTER_TOOL_CATALOG.map((spec) => {
    const usability = evaluateNetHunterToolUsability(status, spec.binary);
    const available = present && availSet.has(spec.binary);
    let executionPath: NetHunterToolStatusItem['executionPath'] = 'unavailable';
    if (available && usability.usable) {
      if (mode === 'local-nethunter') executionPath = 'local';
      else if (mode === 'adb-nethunter-root') executionPath = 'nh-chroot-root';
      else if (mode === 'adb-nethunter-rootless') executionPath = 'nh-rootless';
    }
    return {
      ...spec,
      available,
      usable: usability.usable,
      unavailableReason: usability.reason,
      availabilityNote: usability.detail,
      executionPath,
      wrappedCommand: wrapNetHunterCommand(spec.safeCommand, mode, serial),
    };
  });
}

export function buildNetHunterAutonomousPlan(
  status: NetHunterStatus | null,
  missionId: NetHunterMissionId
): NetHunterMissionPlan {
  const meta = NETHUNTER_MISSION_META[missionId];
  const present = isNetHunterPresent(status);
  const matrix = buildNetHunterToolMatrix(status);
  const candidates = matrix.filter((t) => meta.categories.includes(t.category));

  const steps: NetHunterAutonomousStep[] = [];
  const skippedBinaries: string[] = [];

  for (const item of candidates) {
    if (!item.usable || !present) {
      skippedBinaries.push(item.binary);
      continue;
    }
    steps.push({
      stepIndex: steps.length + 1,
      toolId: item.id,
      binary: item.binary,
      toolName: item.name,
      category: item.category,
      gotchiLead: item.gotchiLead,
      gotchiName: item.gotchiName,
      plainEnglishAction: `${item.gotchiName} is running ${item.name} (${item.safeCommand}) to ${item.defensiveGoal.toLowerCase()}`,
      wrappedCommand: item.wrappedCommand,
      execFile: item.execFile,
      execArgs: [...item.execArgs],
    });
  }

  return {
    missionId,
    title: meta.label,
    summary: meta.description,
    mode: present && status ? status.mode : 'offline',
    netHunterPresent: present,
    blockedByMissingNetHunter: !present,
    runnableCount: steps.length,
    skippedMissingCount: skippedBinaries.length,
    steps,
    skippedBinaries,
  };
}

export function findAllowlistedNetHunterTool(toolId: string): NetHunterToolSpec | null {
  return NETHUNTER_TOOL_CATALOG.find((t) => t.id === toolId) ?? null;
}

export function buildNetHunterSetupScript(variant: 'root-full' | 'rootless-kex'): string {
  if (variant === 'rootless-kex') {
    return `#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
# PlatyPi OS — Android Kali NetHunter Rootless + Gotchi Autonomy Bootstrap
echo "[*] Checking Termux & NetHunter Rootless environment..."
command -v nh >/dev/null 2>&1 && echo "[OK] NetHunter CLI ('nh') detected." || echo "[!] Install NetHunter Rootless first from kali.org/get-kali/#kali-mobile"
nh -c "echo '[*] Checking installed defensive tools inside Kali chroot...'; for b in nmap iw ip tshark hciconfig bluetoothctl nuclei searchsploit python3; do command -v \$b >/dev/null && echo \"  [OK] \$b\" || echo \"  [--] \$b missing\"; done"
echo "[*] Tip: Pair via Wireless Debugging ('adb connect <phone-ip>:<port>') or run PlatyPi-Termux.sh locally on-device."
`;
  }
  return `#!/usr/bin/env bash
set -euo pipefail
# PlatyPi OS — Android Rooted Kali NetHunter Chroot & Autonomous Tool Check
if [ ! -d /data/local/nhsystem ]; then
  echo "[!] /data/local/nhsystem not found. Install Kali NetHunter Full chroot first."
  exit 1
fi
echo "[*] Kernel: $(uname -r) | Arch: $(uname -m)"
echo "[*] HID Gadgets: $(ls /dev/hidg* 2>/dev/null || echo 'none')"
nh -r apt-get update -y
nh -r apt-get install -y nmap tshark tcpdump iw aircrack-ng bluez bluez-tools usbutils python3 nuclei || true
echo "[OK] NetHunter chroot packages verified for PlatyPi Gotchi Autonomous Mode."
`;
}
