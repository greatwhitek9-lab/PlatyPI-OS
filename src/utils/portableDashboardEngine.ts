import type {
  CaptureRecord,
  CompanionId,
  DefenseEvent,
  ProtocolCategory,
} from '../data/seedData';
import type { OperationTallyReceipt } from './fieldOperationsEngine';
import type { Pi5RuntimeTelemetrySnapshot } from './pi5StandaloneFramework';
import type { SkillRunRecord } from './tamagotchiEngine';
import type { NavTabId } from './workspaceNavigation';

export const CORE_PORTABLE_COMPANION_IDS = [
  'platygotchi',
  'koalagotchi',
  'gatorgotchi',
] as const;

export const ALL_ROSTER_COMPANION_IDS: readonly CompanionId[] = [
  'platygotchi',
  'koalagotchi',
  'gatorgotchi',
  'dingogotchi',
  'echidnagotchi',
  'wombatgotchi',
  'tassiegotchi',
  'cassogotchi',
];

export type CorePortableCompanionId = (typeof CORE_PORTABLE_COMPANION_IDS)[number];

export interface CompanionToolsetAction {
  id: string;
  title: string;
  categoryLabel: string;
  summary: string;
  tabId: NavTabId;
  actionLabel: string;
  cliCommand?: string;
}

export interface CompanionToolsetProfile {
  companionId: CompanionId;
  domainTitle: string;
  captureFocusLabel: string;
  supportedProtocols: ProtocolCategory[];
  tools: CompanionToolsetAction[];
}

export type StatusLogCategory = 'ops' | 'signals' | 'system';
export type StatusLogFilter = 'all' | StatusLogCategory;
export type StatusLogSeverity = 'nominal' | 'info' | 'advisory';

export interface CompanionStatusLogEntry {
  id: string;
  timestamp: string;
  category: StatusLogCategory;
  severity: StatusLogSeverity;
  source: string;
  message: string;
  detail?: string;
}

const TOOLSET_PROFILES: Partial<Record<CompanionId, CompanionToolsetProfile>> = {
  platygotchi: {
    companionId: 'platygotchi',
    domainTitle: 'RF, Packet & SDR Capture Lab',
    captureFocusLabel: '/captures Multi-Band Vault',
    supportedProtocols: ['Wi-Fi', 'BLE', 'Sub-GHz', 'SDR', 'NFC'],
    tools: [
      {
        id: 'platy-captures-vault',
        title: 'Captures & Pcaps Vault',
        categoryLabel: 'Packet Analysis',
        summary: 'Browse multi-band study frames and export Wireshark, JSON, CSV, or Hashcat bundles.',
        tabId: 'captures',
        actionLabel: 'Open Captures',
      },
      {
        id: 'platy-radar-skymap',
        title: 'Horizon Radar Skymap',
        categoryLabel: 'Live RF & ADS-B',
        summary: 'Real-time 3D spectrum visualizer, Wi-Fi sweeps, and 1090 MHz ADS-B telemetry.',
        tabId: 'radar',
        actionLabel: 'Open Radar',
      },
      {
        id: 'platy-wireshark-cli',
        title: 'TShark Display Dissector',
        categoryLabel: 'Kali CLI',
        summary: 'Run TLS 1.3 and beacon frame filters directly inside the host shell.',
        tabId: 'terminal',
        actionLabel: 'Run in CLI',
        cliCommand: 'tshark -D && tshark -Y "tls.handshake.type == 1 || wlan.fc.type_subtype == 0x08"',
      },
      {
        id: 'platy-sdr-arsenal',
        title: 'SDR & Wireless Tooling',
        categoryLabel: 'GitHub Tools',
        summary: 'Inspect RTL-SDR, HackRF, and aircrack-ng binary readiness for Pi 5 and desktop.',
        tabId: 'tools',
        actionLabel: 'Open Arsenal',
      },
    ],
  },
  koalagotchi: {
    companionId: 'koalagotchi',
    domainTitle: 'BLE GATT & Acoustic Calibration',
    captureFocusLabel: '/captures/ble GATT Stream',
    supportedProtocols: ['BLE'],
    tools: [
      {
        id: 'koala-ble-audio-lab',
        title: 'BLE GATT & Audio Lab',
        categoryLabel: 'Bluetooth LE',
        summary: 'Inspect Bluetooth SIG UUIDs, decode hex payloads, and run stereo tone calibration.',
        tabId: 'ble-audio',
        actionLabel: 'Open BLE Lab',
      },
      {
        id: 'koala-bluez-cli',
        title: 'BlueZ & Ubertooth Probe',
        categoryLabel: 'Kali CLI',
        summary: 'Inspect host Bluetooth controllers, HCI state, and BLE advertising channels.',
        tabId: 'terminal',
        actionLabel: 'Run in CLI',
        cliCommand: 'bluetoothctl --version && hciconfig -a',
      },
      {
        id: 'koala-t114-drivers',
        title: 'Heltec T114 UF2 & Drivers',
        categoryLabel: 'Hardware Bridge',
        summary: 'Flash T114 v2 boards and bind external BLE 5.0 adapters over USB serial.',
        tabId: 'drivers',
        actionLabel: 'Open Drivers',
      },
      {
        id: 'koala-ble-captures',
        title: 'Saved BLE Frame Vault',
        categoryLabel: 'Captures',
        summary: 'Filter advertising PDUs and exported GATT characteristic snapshots.',
        tabId: 'captures',
        actionLabel: 'Open Captures',
      },
    ],
  },
  gatorgotchi: {
    companionId: 'gatorgotchi',
    domainTitle: 'Defense, Privacy & Hardening',
    captureFocusLabel: '/captures/wifi Hygiene Audit',
    supportedProtocols: ['Wi-Fi', 'BLE'],
    tools: [
      {
        id: 'gator-defense-lab',
        title: 'Endpoint Defense Lab',
        categoryLabel: 'Hardening',
        summary: 'Audit workstation privacy checklists and triage live Wi-Fi, BLE, and USB advisories.',
        tabId: 'defense',
        actionLabel: 'Open Defense',
      },
      {
        id: 'gator-openwrt-guard',
        title: 'OpenWrt Rogue AP Guard',
        categoryLabel: 'Network Defense',
        summary: 'Inspect gateway firewall rules, VLAN segmentation, and rogue AP alerts.',
        tabId: 'openwrt',
        actionLabel: 'Open OpenWrt',
      },
      {
        id: 'gator-tor-proxy',
        title: 'Tor Circuit Isolation',
        categoryLabel: 'Privacy Routing',
        summary: 'Verify local onion proxy status and route recon traffic safely.',
        tabId: 'tor',
        actionLabel: 'Open Tor Lab',
      },
      {
        id: 'gator-script-studio',
        title: 'Defensive Script Studio',
        categoryLabel: 'Guardrails',
        summary: 'Generate read-only PowerShell and Bash firewall or port audit templates.',
        tabId: 'assistant',
        actionLabel: 'Open Scripts',
      },
    ],
  },
};

export function stepCoreCompanion(
  current: CompanionId,
  direction: 'prev' | 'next'
): CorePortableCompanionId {
  const idx = CORE_PORTABLE_COMPANION_IDS.indexOf(current as CorePortableCompanionId);
  if (idx === -1) {
    return direction === 'next' ? CORE_PORTABLE_COMPANION_IDS[0] : CORE_PORTABLE_COMPANION_IDS[CORE_PORTABLE_COMPANION_IDS.length - 1];
  }
  const delta = direction === 'next' ? 1 : -1;
  const nextIdx =
    (idx + delta + CORE_PORTABLE_COMPANION_IDS.length) % CORE_PORTABLE_COMPANION_IDS.length;
  return CORE_PORTABLE_COMPANION_IDS[nextIdx];
}

export function stepRosterCompanion(
  current: CompanionId,
  direction: 'prev' | 'next',
  rosterIds: readonly CompanionId[] = ALL_ROSTER_COMPANION_IDS
): CompanionId {
  if (rosterIds.length === 0) return current;
  const idx = rosterIds.indexOf(current);
  if (idx === -1) {
    return direction === 'next' ? rosterIds[0] : rosterIds[rosterIds.length - 1];
  }
  const delta = direction === 'next' ? 1 : -1;
  const nextIdx = (idx + delta + rosterIds.length) % rosterIds.length;
  return rosterIds[nextIdx];
}

export function getCompanionToolsetProfile(
  companionId: CompanionId,
  fallbackTab: NavTabId = 'captures'
): CompanionToolsetProfile {
  const explicit = TOOLSET_PROFILES[companionId];
  if (explicit) return explicit;

  const specializedByTab: Record<CompanionId, CompanionToolsetAction[]> = {
    platygotchi: TOOLSET_PROFILES.platygotchi!.tools,
    koalagotchi: TOOLSET_PROFILES.koalagotchi!.tools,
    gatorgotchi: TOOLSET_PROFILES.gatorgotchi!.tools,
    dingogotchi: [
      {
        id: 'dingo-akademia',
        title: 'OSINT & Threat Recon',
        categoryLabel: 'Recon',
        summary: 'Run passive DNS, DMARC, RDAP, and Certificate Transparency checks.',
        tabId: 'defense',
        actionLabel: 'Open Defense',
      },
      {
        id: 'dingo-cli',
        title: 'RDAP & DNS CLI',
        categoryLabel: 'Kali CLI',
        summary: 'Query public DNS records and ASN ownership from the terminal.',
        tabId: 'terminal',
        actionLabel: 'Run in CLI',
        cliCommand: 'dig +short TXT _dmarc.example.org',
      },
      {
        id: 'dingo-radar',
        title: 'Horizon Radar Skymap',
        categoryLabel: 'Signals',
        summary: 'Correlate local wireless sightings with live GPS and airspace feeds.',
        tabId: 'radar',
        actionLabel: 'Open Radar',
      },
      {
        id: 'dingo-tools',
        title: 'OSINT Tool Arsenal',
        categoryLabel: 'GitHub Tools',
        summary: 'Browse curated recon packages and host binary availability.',
        tabId: 'tools',
        actionLabel: 'Open Arsenal',
      },
    ],
    echidnagotchi: [
      {
        id: 'echidna-defense',
        title: 'Header & API Audit Lab',
        categoryLabel: 'AppSec',
        summary: 'Check OWASP HSTS, CSP, X-Frame-Options, and API hardening posture.',
        tabId: 'defense',
        actionLabel: 'Open Defense',
      },
      {
        id: 'echidna-bounty',
        title: 'Scope & CVSS Workspace',
        categoryLabel: 'Bug Bounty',
        summary: 'Validate authorized scope rules and compute FIRST CVSS v3.1 scores.',
        tabId: 'bounty',
        actionLabel: 'Open Bounty',
      },
      {
        id: 'echidna-cli',
        title: 'Security Header Curl Check',
        categoryLabel: 'Kali CLI',
        summary: 'Inspect live HTTP response headers on an authorized local target.',
        tabId: 'terminal',
        actionLabel: 'Run in CLI',
        cliCommand: 'curl -fsSI http://127.0.0.1:3000/api/health',
      },
      {
        id: 'echidna-scripts',
        title: 'Defensive Script Studio',
        categoryLabel: 'Scripts',
        summary: 'Review read-only auditing scripts with shell syntax conversion.',
        tabId: 'assistant',
        actionLabel: 'Open Scripts',
      },
    ],
    wombatgotchi: [
      {
        id: 'wombat-captures',
        title: 'DFIR & Binary Captures',
        categoryLabel: 'Forensics',
        summary: 'Examine embedded firmware headers, UART dumps, and capture timelines.',
        tabId: 'captures',
        actionLabel: 'Open Captures',
      },
      {
        id: 'wombat-hardware',
        title: 'Hardware Gear Inventory',
        categoryLabel: 'Hardware',
        summary: 'Probe USB serial COM ports, SDR dongles, and local board adapters.',
        tabId: 'hardware',
        actionLabel: 'Open Gear',
      },
      {
        id: 'wombat-drivers',
        title: 'Driver & UF2 Flasher',
        categoryLabel: 'Drivers',
        summary: 'Verify udev permissions and flash supported MCU companion boards.',
        tabId: 'drivers',
        actionLabel: 'Open Drivers',
      },
      {
        id: 'wombat-control',
        title: 'System Control Center',
        categoryLabel: 'Integrity',
        summary: 'Verify release manifests, installation health, and rollback state.',
        tabId: 'control-center',
        actionLabel: 'Open Control',
      },
    ],
    tassiegotchi: [
      {
        id: 'tassie-bounty',
        title: 'Bug Bounty Triage Desk',
        categoryLabel: 'Disclosure',
        summary: 'Score findings with CVSS v3.1 and validate scope boundaries.',
        tabId: 'bounty',
        actionLabel: 'Open Bounty',
      },
      {
        id: 'tassie-akademia',
        title: 'Akademia Training Hub',
        categoryLabel: 'Training',
        summary: 'Sharpen ethical disclosure workflows and CTF challenge tracks.',
        tabId: 'akademia',
        actionLabel: 'Open Akademia',
      },
      {
        id: 'tassie-arena',
        title: '6v6 & PvP Cyber Arena',
        categoryLabel: 'Warfare',
        summary: 'Practice Blue vs Red replay telemetry and defensive mitigations.',
        tabId: 'arena',
        actionLabel: 'Open Arena',
      },
      {
        id: 'tassie-tools',
        title: 'Recon Tool Arsenal',
        categoryLabel: 'GitHub Tools',
        summary: 'Launch curated recon packages with per-tool mastery tracking.',
        tabId: 'tools',
        actionLabel: 'Open Arsenal',
      },
    ],
    cassogotchi: [
      {
        id: 'casso-openwrt',
        title: 'OpenWrt Rogue AP Guard',
        categoryLabel: 'Network',
        summary: 'Inspect subnet segmentation, router ACLs, and rogue AP telemetry.',
        tabId: 'openwrt',
        actionLabel: 'Open OpenWrt',
      },
      {
        id: 'casso-defense',
        title: 'Infrastructure Defense Lab',
        categoryLabel: 'Hardening',
        summary: 'Review network alerts and workstation compliance checklists.',
        tabId: 'defense',
        actionLabel: 'Open Defense',
      },
      {
        id: 'casso-radar',
        title: 'Horizon Radar Skymap',
        categoryLabel: 'Wireless',
        summary: 'Monitor channel congestion and local Wi-Fi infrastructure beacons.',
        tabId: 'radar',
        actionLabel: 'Open Radar',
      },
      {
        id: 'casso-cli',
        title: 'Subnet & Interface CLI',
        categoryLabel: 'Kali CLI',
        summary: 'Check listening sockets and local route tables safely.',
        tabId: 'terminal',
        actionLabel: 'Run in CLI',
        cliCommand: 'ip addr && ss -tuln',
      },
    ],
    netgotchi: [
      {
        id: 'net-openwrt',
        title: 'OpenWrt Router Guard',
        categoryLabel: 'Network',
        summary: 'Lint router configurations and monitor rogue wireless beacons.',
        tabId: 'openwrt',
        actionLabel: 'Open OpenWrt',
      },
      {
        id: 'net-defense',
        title: 'Defense Lab',
        categoryLabel: 'Hardening',
        summary: 'Triage network alerts and endpoint hardening checks.',
        tabId: 'defense',
        actionLabel: 'Open Defense',
      },
      {
        id: 'net-radar',
        title: 'Radar Skymap',
        categoryLabel: 'Signals',
        summary: 'Monitor RF topology and signal telemetry.',
        tabId: 'radar',
        actionLabel: 'Open Radar',
      },
      {
        id: 'net-fallback',
        title: 'Specialty Workspace',
        categoryLabel: 'Workspace',
        summary: 'Jump straight to this companion’s primary specialty workspace.',
        tabId: fallbackTab,
        actionLabel: 'Open Lab',
      },
    ],
  };

  const domainMetaByCompanion: Record<
    CompanionId,
    { domainTitle: string; captureFocusLabel: string; supportedProtocols: ProtocolCategory[] }
  > = {
    platygotchi: {
      domainTitle: 'RF, Packet & SDR Capture Lab',
      captureFocusLabel: '/captures Multi-Band Vault',
      supportedProtocols: ['Wi-Fi', 'BLE', 'Sub-GHz', 'SDR', 'NFC'],
    },
    koalagotchi: {
      domainTitle: 'BLE GATT & Acoustic Calibration',
      captureFocusLabel: '/captures/ble GATT Stream',
      supportedProtocols: ['BLE'],
    },
    gatorgotchi: {
      domainTitle: 'Defense, Privacy & Hardening',
      captureFocusLabel: '/captures/wifi Hygiene Audit',
      supportedProtocols: ['Wi-Fi', 'BLE'],
    },
    dingogotchi: {
      domainTitle: 'OSINT, DNS & Threat Intel',
      captureFocusLabel: '/captures/osint Recon Feed',
      supportedProtocols: ['Wi-Fi'],
    },
    echidnagotchi: {
      domainTitle: 'AppSec, Headers & Script Audit',
      captureFocusLabel: '/captures/web AppSec Checks',
      supportedProtocols: ['Wi-Fi'],
    },
    wombatgotchi: {
      domainTitle: 'Hardware Bench, UF2 & SDR Rig',
      captureFocusLabel: '/captures/subghz Radio Lab',
      supportedProtocols: ['Sub-GHz', 'SDR', 'NFC'],
    },
    tassiegotchi: {
      domainTitle: 'Bug Bounty, CVSS & Triage',
      captureFocusLabel: '/captures/bounty Scope Vault',
      supportedProtocols: ['Wi-Fi', 'BLE'],
    },
    cassogotchi: {
      domainTitle: 'OpenWrt Guard, VLAN & BGP',
      captureFocusLabel: '/captures/wifi Gateway Guard',
      supportedProtocols: ['Wi-Fi'],
    },
    netgotchi: {
      domainTitle: 'Subnet, VLAN & BGP Routing',
      captureFocusLabel: '/captures/wifi Route Audit',
      supportedProtocols: ['Wi-Fi'],
    },
  };

  const meta = domainMetaByCompanion[companionId];

  return {
    companionId,
    domainTitle: meta.domainTitle,
    captureFocusLabel: meta.captureFocusLabel,
    supportedProtocols: meta.supportedProtocols,
    tools: specializedByTab[companionId] ?? TOOLSET_PROFILES.platygotchi!.tools,
  };
}

export interface BuildCompanionStatusLogsInput {
  companionId: CompanionId;
  companionName: string;
  recentLog: string;
  telemetry: Pi5RuntimeTelemetrySnapshot | null;
  skillRuns: SkillRunRecord[];
  operationReceipts: OperationTallyReceipt[];
  captures: CaptureRecord[];
  events: DefenseEvent[];
  filter?: StatusLogFilter;
  limit?: number;
}

export function buildCompanionStatusLogs(
  input: BuildCompanionStatusLogsInput
): CompanionStatusLogEntry[] {
  const {
    companionId,
    companionName,
    recentLog,
    telemetry,
    skillRuns,
    operationReceipts,
    captures,
    events,
    filter = 'all',
    limit = 10,
  } = input;

  const toolProfile = getCompanionToolsetProfile(companionId);
  const entries: CompanionStatusLogEntry[] = [];

  // 1. Live activity / reaction state for the portable runtime
  if (recentLog.trim()) {
    entries.push({
      id: `live-recent-${companionId}`,
      timestamp: 'LIVE',
      category: 'system',
      severity: 'nominal',
      source: companionName,
      message: recentLog.trim(),
    });
  }

  // 2. Portable executable host telemetry snapshot
  if (telemetry) {
    const tempNote =
      telemetry.cpuTempC !== null ? ` · ${telemetry.cpuTempC}°C` : '';
    entries.push({
      id: `host-telemetry-${telemetry.boardModel}`,
      timestamp: 'HOST',
      category: 'system',
      severity:
        telemetry.cpuTempC !== null && telemetry.cpuTempC >= 78 ? 'advisory' : 'nominal',
      source: telemetry.arch.toUpperCase(),
      message: `${telemetry.cpuLoadPercent}% CPU · ${telemetry.memoryUsedMb}/${telemetry.memoryTotalMb} MB RAM${tempNote}`,
      detail: telemetry.bindUrls[0] ?? 'http://127.0.0.1:3000',
    });
  }

  // 3. Companion field operation receipts (newest first)
  const matchingReceipts = operationReceipts
    .filter((r) => r.companionId === companionId)
    .slice(-4)
    .reverse();

  for (const receipt of matchingReceipts) {
    entries.push({
      id: `op-${receipt.id}`,
      timestamp: receipt.timestamp,
      category: 'ops',
      severity: receipt.grade === 'S' || receipt.grade === 'A' ? 'nominal' : 'info',
      source: `Grade ${receipt.grade}`,
      message: `${receipt.skillName} completed (+${receipt.totalXp} XP)`,
      detail: receipt.workspaceEffectApplied || receipt.endResultSummary,
    });
  }

  // 4. Companion skill runs (fallback / supplemental to receipts)
  const matchingRuns = skillRuns
    .filter((run) => run.companionId === companionId)
    .slice(-4)
    .reverse();

  for (const run of matchingRuns) {
    const alreadyCovered = entries.some(
      (e) => e.category === 'ops' && e.timestamp === run.timestamp && e.message.includes(run.skillName)
    );
    if (alreadyCovered) continue;
    entries.push({
      id: `run-${run.id}`,
      timestamp: run.timestamp,
      category: 'ops',
      severity: run.outcome === 'Partial' ? 'advisory' : 'nominal',
      source: run.outcome,
      message: `${run.skillName} (+${run.xpEarned} XP · ${run.accuracyPercent}% accuracy)`,
      detail: run.outputSummary,
    });
  }

  // 5. Protocol-relevant captures
  const relevantCaptures = captures
    .filter((cap) => toolProfile.supportedProtocols.includes(cap.protocol))
    .slice(0, 4);

  for (const cap of relevantCaptures) {
    entries.push({
      id: `cap-${cap.id}`,
      timestamp: cap.timestamp,
      category: 'signals',
      severity: 'info',
      source: `${cap.protocol} · ${cap.frequency}`,
      message: cap.filename,
      detail: cap.summary,
    });
  }

  // 6. Defense & hardware advisories (prioritized for Gatorgotchi or open alerts)
  const relevantEvents = events
    .filter((ev) => {
      if (companionId === 'koalagotchi') return ev.channel === 'BLE' || ev.channel === 'USB';
      if (companionId === 'platygotchi') return ev.channel === 'Wi-Fi' || ev.channel === 'Network';
      return true;
    })
    .slice(0, 4);

  for (const ev of relevantEvents) {
    entries.push({
      id: `ev-${ev.id}`,
      timestamp: ev.timestamp,
      category: 'signals',
      severity: ev.resolved
        ? 'nominal'
        : ev.severity === 'Alert' || ev.severity === 'Advisory'
          ? 'advisory'
          : 'info',
      source: `${ev.channel} · ${ev.resolved ? 'Resolved' : ev.severity}`,
      message: ev.title,
      detail: ev.recommendedAction,
    });
  }

  const filtered =
    filter === 'all' ? entries : entries.filter((entry) => entry.category === filter);
  return filtered.slice(0, Math.max(1, limit));
}
