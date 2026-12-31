/**
 * PlatyPiOS — Gotchi Tool Proficiency Rating & 3-Mode Deployment Engine
 *
 * Pure TypeScript module that computes:
 *  - Per-Gotchi (all 6 companions) proficiency ratings (0..100), tier labels, and roles
 *    for every single tool in PLATYPI_TOOL_CATALOG (factoring live evolution stage & XP)
 *  - Whether each tool runs best Solo or with a Multi-Gotchi Squad (plus synergy bonus & reason)
 *  - Deployment plans & receipts for all 3 modes:
 *      1. 'manual'      — Operator launches & drives tool manually
 *      2. 'assisted'    — Operator chooses 1..6 Gotchis for live co-pilot support
 *      3. 'full-gotchi' — Optimal Gotchi lead or multi-Gotchi squad deploys autonomously
 */

import { COMPANION_PROFILES, type CompanionId } from '../data/seedData.ts';
import {
  PLATYPI_TOOL_CATALOG,
  type PlatyPiToolCategory,
  type PlatyPiToolSpec,
} from './platypiToolsAndA11y.ts';

export type ToolProficiencyTier =
  | 'Apex Master'
  | 'Specialist'
  | 'Proficient'
  | 'Support'
  | 'Basic';

export type ToolDeploymentMode = 'manual' | 'assisted' | 'full-gotchi';

export interface GotchiToolRating {
  companionId: CompanionId;
  companionName: string;
  companionRole: string;
  accentColor: string;
  baseScore: number;
  stageBonus: number;
  score: number; // 0..100
  tier: ToolProficiencyTier;
  toolRole: string;
  isRecommendedLead: boolean;
  isInOptimalSquad: boolean;
}

export interface ToolGotchiProfile {
  toolId: string;
  ratings: GotchiToolRating[]; // Sorted highest score first
  ratingsById: Record<CompanionId, GotchiToolRating>;
  leadGotchi: GotchiToolRating;
  bestWithMultiGotchi: boolean;
  recommendedSquadIds: CompanionId[];
  recommendedSquadSize: number;
  synergyBonusPercent: number;
  synergyHeadline: string;
  synergyReason: string;
  deploymentPhases: Array<{
    step: number;
    companionId: CompanionId;
    companionName: string;
    phaseTitle: string;
    detail: string;
  }>;
}

export interface GotchiAgentAssistBrief {
  toolId: string;
  toolName: string;
  assistingGotchis: Array<{
    companionId: CompanionId;
    companionName: string;
    score: number;
    tier: ToolProficiencyTier;
    toolRole: string;
    guidance: string;
  }>;
  combinedProficiency: number;
  synergyBonusPercent: number;
  recommendedCommand: string;
  preflightChecklist: string[];
  agentCoachNote: string;
}

export interface ToolDeploymentReceipt {
  id: string;
  timestamp: string;
  toolId: string;
  toolName: string;
  kaliEquivalent?: string;
  parrotEquivalent?: string;
  mode: ToolDeploymentMode;
  deployedGotchis: CompanionId[];
  combinedProficiency: number;
  synergyBonusPercent: number;
  cliCommandExecuted?: string;
  cliOutputPreview?: string;
  xpAwardedPerGotchi: number;
  bondDelta: number;
  summary: string;
}

export const PLATYPI_TOOL_DEPLOYMENTS_STORAGE_KEY = 'platypi_tool_deployment_history_v1';

const ALL_GOTCHI_IDS: CompanionId[] = [
  'platygotchi',
  'koalagotchi',
  'gatorgotchi',
  'dingogotchi',
  'echidnagotchi',
  'wombatgotchi',
  'tassiegotchi',
  'cassogotchi',
];

const CATEGORY_BASE_SCORES: Record<PlatyPiToolCategory, Record<CompanionId, number>> = {
  'RF & Wireless': {
    platygotchi: 91,
    koalagotchi: 82,
    gatorgotchi: 60,
    dingogotchi: 80,
    echidnagotchi: 58,
    wombatgotchi: 74,
    tassiegotchi: 62,
    cassogotchi: 78,
    netgotchi: 72,
  },
  'Packet & Crypto': {
    platygotchi: 90,
    koalagotchi: 70,
    gatorgotchi: 74,
    dingogotchi: 82,
    echidnagotchi: 72,
    wombatgotchi: 76,
    tassiegotchi: 78,
    cassogotchi: 85,
    netgotchi: 80,
  },
  'Web & Recon': {
    platygotchi: 70,
    koalagotchi: 56,
    gatorgotchi: 64,
    dingogotchi: 86,
    echidnagotchi: 91,
    wombatgotchi: 62,
    tassiegotchi: 95,
    cassogotchi: 86,
    netgotchi: 84,
  },
  'Forensics & Reverse': {
    platygotchi: 68,
    koalagotchi: 64,
    gatorgotchi: 72,
    dingogotchi: 70,
    echidnagotchi: 66,
    wombatgotchi: 93,
    tassiegotchi: 76,
    cassogotchi: 78,
    netgotchi: 76,
  },
  'Defense & Privacy': {
    platygotchi: 72,
    koalagotchi: 70,
    gatorgotchi: 93,
    dingogotchi: 68,
    echidnagotchi: 74,
    wombatgotchi: 70,
    tassiegotchi: 84,
    cassogotchi: 88,
    netgotchi: 86,
  },
  'CLI & Automation': {
    platygotchi: 86,
    koalagotchi: 66,
    gatorgotchi: 72,
    dingogotchi: 82,
    echidnagotchi: 85,
    wombatgotchi: 78,
    tassiegotchi: 84,
    cassogotchi: 88,
    netgotchi: 85,
  },
  'Pi 5 OS & Hardware': {
    platygotchi: 78,
    koalagotchi: 74,
    gatorgotchi: 68,
    dingogotchi: 64,
    echidnagotchi: 58,
    wombatgotchi: 93,
    tassiegotchi: 66,
    cassogotchi: 82,
    netgotchi: 74,
  },
  'AI & Companion': {
    platygotchi: 88,
    koalagotchi: 80,
    gatorgotchi: 82,
    dingogotchi: 80,
    echidnagotchi: 80,
    wombatgotchi: 80,
    tassiegotchi: 88,
    cassogotchi: 86,
    netgotchi: 85,
  },
};

interface ToolOverrideRule {
  scores?: Partial<Record<CompanionId, number>>;
  multiGotchi?: boolean;
  squad?: CompanionId[];
  synergyReason?: string;
  roles?: Partial<Record<CompanionId, string>>;
}

/**
 * Curated per-tool overrides for specialized Kali Linux & PlatyPiOS tools so every tool's
 * Gotchi proficiency, lead specialist, and Multi-Gotchi squad advice feels tailored and accurate.
 */
const TOOL_OVERRIDE_RULES: Record<string, ToolOverrideRule> = {
  'gotchi-cockpit': {
    multiGotchi: true,
    squad: ['platygotchi', 'gatorgotchi', 'wombatgotchi'],
    synergyReason:
      'Full cockpit runs best with Platygotchi coordinating telemetry, Gatorgotchi monitoring defense posture, and Wombatgotchi tuning Pi 5 thermal pacing.',
  },
  'rf-radar-skymap': {
    scores: { platygotchi: 95, dingogotchi: 89, koalagotchi: 84, wombatgotchi: 78 },
    multiGotchi: true,
    squad: ['platygotchi', 'dingogotchi', 'koalagotchi'],
    synergyReason:
      'Multi-band RF mapping shines when Platygotchi fuses SDR/Wi-Fi sweeps, Dingogotchi triangulates GPS/wardrive bearings, and Koalagotchi decodes BLE beacons.',
  },
  'ble-audio-monitor': {
    scores: { koalagotchi: 96, platygotchi: 80, wombatgotchi: 74 },
    multiGotchi: false,
    squad: ['koalagotchi'],
    synergyReason:
      'Koalagotchi is a dedicated BLE GATT and audio specialist capable of running this lab at peak precision solo.',
  },
  'ubertooth-one-ble-lab': {
    scores: { koalagotchi: 97, platygotchi: 90, wombatgotchi: 84, cassogotchi: 80 },
    multiGotchi: true,
    squad: ['koalagotchi', 'platygotchi'],
    synergyReason:
      'Koalagotchi dissects raw BLE Link-Layer PDUs and AD structures while Platygotchi fuses 2.4 GHz CC2400 spectrum sweeps and DLT 256 PCAP captures.',
    roles: {
      koalagotchi: 'BLE Link-Layer & LAP/UAP Analyst',
      platygotchi: '2.4 GHz CC2400 SpecAn & Fusion Lead',
    },
  },
  'biscuit-wardriver-suite': {
    scores: { platygotchi: 96, dingogotchi: 91, wombatgotchi: 85, cassogotchi: 84 },
    multiGotchi: true,
    squad: ['platygotchi', 'dingogotchi'],
    synergyReason:
      'Platygotchi ingests live Biscuit / Biscuit Pro serial telemetry into Radar & Captures while Dingogotchi triangulates NMEA GNSS coordinates for WiGLE logs.',
    roles: {
      platygotchi: 'Biscuit Telemetry & WiGLE Export Lead',
      dingogotchi: 'GNSS Fix & Wardrive Correlation Lead',
    },
  },
  'discoveries-sniffer-vault': {
    scores: { platygotchi: 95, wombatgotchi: 84, gatorgotchi: 76 },
    multiGotchi: true,
    squad: ['platygotchi', 'wombatgotchi'],
    synergyReason:
      'Platygotchi indexes live handshakes and packet captures while Wombatgotchi verifies artifact integrity and export schemas.',
  },
  'wireshark-tshark-bridge': {
    scores: { platygotchi: 96, dingogotchi: 84, gatorgotchi: 80 },
    multiGotchi: true,
    squad: ['platygotchi', 'gatorgotchi'],
    synergyReason:
      'Platygotchi dissects raw 802.11 and TCP/UDP packet streams while Gatorgotchi flags anomalous beacons and covert exfiltration.',
  },
  'hashcat-john-exporter': {
    scores: { dingogotchi: 93, wombatgotchi: 88, platygotchi: 80 },
    multiGotchi: true,
    squad: ['dingogotchi', 'wombatgotchi'],
    synergyReason:
      'Dingogotchi crafts targeted rulebooks and masks while Wombatgotchi optimizes Pi 5 CPU/GPU hash throughput and thermals.',
  },
  'defense-osint-suite': {
    scores: { gatorgotchi: 96, echidnagotchi: 84, dingogotchi: 82 },
    multiGotchi: true,
    squad: ['gatorgotchi', 'echidnagotchi'],
    synergyReason:
      'Purple-team hardening works best with Gatorgotchi locking defensive baselines while Echidnagotchi validates attack-surface gaps.',
  },
  'pvp-cyber-arena': {
    scores: { echidnagotchi: 91, gatorgotchi: 91, platygotchi: 85, dingogotchi: 84 },
    multiGotchi: true,
    squad: ['echidnagotchi', 'gatorgotchi', 'platygotchi'],
    synergyReason:
      'Live Red-vs-Blue arena drills demand multi-Gotchi coordination across offense (Echidnagotchi), defense (Gatorgotchi), and packet telemetry (Platygotchi).',
  },
  'kali-cli-terminal': {
    scores: { platygotchi: 92, echidnagotchi: 88, wombatgotchi: 84, dingogotchi: 82 },
    multiGotchi: true,
    squad: ['platygotchi', 'echidnagotchi'],
    synergyReason:
      'Platygotchi orchestrates shell pipelines and sandbox scripts while Echidnagotchi pairs rapid pentest checks.',
  },
  'tor-privacy-router': {
    scores: { gatorgotchi: 96, koalagotchi: 82, dingogotchi: 76 },
    multiGotchi: false,
    squad: ['gatorgotchi'],
    synergyReason:
      'Gatorgotchi natively manages Tor onion routing, circuit isolation, and leak prevention cleanly on its own.',
  },
  'pi5-os-flasher-studio': {
    scores: { wombatgotchi: 97, platygotchi: 82, gatorgotchi: 74 },
    multiGotchi: false,
    squad: ['wombatgotchi'],
    synergyReason:
      'Wombatgotchi handles Pi 5 firmware, MBR/FAT32 disk imaging, NVMe PCIe Gen 3 tuning, and USB-C gadget configuration solo.',
  },
  'pi5-standalone-executable-kit': {
    scores: { wombatgotchi: 95, platygotchi: 84, gatorgotchi: 76 },
    multiGotchi: false,
    squad: ['wombatgotchi'],
    synergyReason:
      'Wombatgotchi compiles and verifies the standalone ARM64 Pi 5 executable and systemd daemon solo.',
  },
  'hardware-driver-manager': {
    scores: { wombatgotchi: 95, platygotchi: 84, koalagotchi: 78 },
    multiGotchi: true,
    squad: ['wombatgotchi', 'platygotchi'],
    synergyReason:
      'Wombatgotchi patches kernel modules and udev rules while Platygotchi verifies monitor-mode injection and SDR stream locks.',
  },
  'network-scanner-audit': {
    scores: { platygotchi: 93, dingogotchi: 92, echidnagotchi: 84 },
    multiGotchi: true,
    squad: ['platygotchi', 'dingogotchi'],
    synergyReason:
      'Platygotchi parses raw SYN/service banners while Dingogotchi correlates open ports into host recon dossiers.',
  },
  'subghz-sdr-inspector': {
    scores: { platygotchi: 94, wombatgotchi: 88, koalagotchi: 80 },
    multiGotchi: true,
    squad: ['platygotchi', 'wombatgotchi'],
    synergyReason:
      'Platygotchi demodulates Sub-GHz waterfalls while Wombatgotchi tunes SDR gain, antennas, and IQ sample integrity.',
  },
  'kali-osint-scent-trail': {
    scores: { dingogotchi: 97, echidnagotchi: 82, gatorgotchi: 72 },
    multiGotchi: false,
    squad: ['dingogotchi'],
    synergyReason:
      'Dingogotchi specializes in passive OSINT pivoting, subdomain graphs, and threat-intel correlation solo.',
  },
  'kali-arp-billabong-sweep': {
    scores: { dingogotchi: 91, platygotchi: 89, koalagotchi: 72 },
    multiGotchi: true,
    squad: ['dingogotchi', 'platygotchi'],
    synergyReason:
      'Dingogotchi maps Layer-2 host footprints while Platygotchi cross-checks MAC OUIs against live packet captures.',
  },
  'kali-vuln-echidna-quill': {
    scores: { echidnagotchi: 95, dingogotchi: 86, gatorgotchi: 78 },
    multiGotchi: true,
    squad: ['echidnagotchi', 'dingogotchi'],
    synergyReason:
      'Echidnagotchi drives CVE template audits while Dingogotchi feeds freshly discovered targets and filters false positives.',
  },
  'kali-vuln-outback-auditor': {
    scores: { gatorgotchi: 94, wombatgotchi: 85, echidnagotchi: 80 },
    multiGotchi: true,
    squad: ['gatorgotchi', 'wombatgotchi'],
    synergyReason:
      'Gatorgotchi scores CIS/hardening compliance while Wombatgotchi inspects kernel, filesystem, and bootloader security.',
  },
  'kali-web-gator-proxy': {
    scores: { echidnagotchi: 97, platygotchi: 78, gatorgotchi: 74 },
    multiGotchi: false,
    squad: ['echidnagotchi'],
    synergyReason:
      'Echidnagotchi is purpose-built for HTTP/TLS intercept proxying, auth-flow auditing, and OWASP verification solo.',
  },
  'kali-web-burrow-fuzzer': {
    scores: { echidnagotchi: 93, dingogotchi: 87, platygotchi: 74 },
    multiGotchi: true,
    squad: ['echidnagotchi', 'dingogotchi'],
    synergyReason:
      'Echidnagotchi tunes HTTP fuzzing filters while Dingogotchi tailors target-specific wordlists for higher hit rates.',
  },
  'kali-web-query-probe': {
    scores: { echidnagotchi: 95, dingogotchi: 84, gatorgotchi: 78 },
    multiGotchi: true,
    squad: ['echidnagotchi', 'dingogotchi'],
    synergyReason:
      'Echidnagotchi verifies SQLi/WAF parameters while Dingogotchi fingerprints target tech stacks and backend headers.',
  },
  'kali-pass-dingo-lockbreaker': {
    scores: { echidnagotchi: 90, dingogotchi: 88, gatorgotchi: 74 },
    multiGotchi: true,
    squad: ['echidnagotchi', 'dingogotchi'],
    synergyReason:
      'Echidnagotchi manages protocol-safe auth rate limits while Dingogotchi curates credential-hygiene test lists.',
  },
  'kali-pass-lexicon-forge': {
    scores: { dingogotchi: 94, echidnagotchi: 82 },
    multiGotchi: false,
    squad: ['dingogotchi'],
    synergyReason:
      'Dingogotchi builds custom site-crawled lexicons and Crunch/SecLists dictionaries solo.',
  },
  'kali-exploit-venom-console': {
    scores: { echidnagotchi: 95, platygotchi: 86, gatorgotchi: 82, dingogotchi: 84 },
    multiGotchi: true,
    squad: ['echidnagotchi', 'platygotchi', 'gatorgotchi'],
    synergyReason:
      'Full exploit verification runs best as a 3-Gotchi strike team: Echidnagotchi selects authorized modules, Platygotchi captures wire telemetry, and Gatorgotchi writes instant Blue Team detections.',
  },
  'kali-ad-wombat-mapper': {
    scores: { dingogotchi: 92, echidnagotchi: 91, gatorgotchi: 84 },
    multiGotchi: true,
    squad: ['dingogotchi', 'echidnagotchi', 'gatorgotchi'],
    synergyReason:
      'Active Directory graph auditing benefits enormously from Dingogotchi mapping trust paths, Echidnagotchi checking Kerberos/SMB exposures, and Gatorgotchi drafting remediation tiers.',
  },
  'kali-pivot-tunnel-burrow': {
    scores: { platygotchi: 92, echidnagotchi: 86, gatorgotchi: 82 },
    multiGotchi: true,
    squad: ['platygotchi', 'echidnagotchi'],
    synergyReason:
      'Platygotchi maintains clean SOCKS/TCP tunnel routing while Echidnagotchi runs segmented internal lab checks through the relay.',
  },
  'kali-wifi-air-prowler': {
    scores: { platygotchi: 96, dingogotchi: 86, koalagotchi: 82 },
    multiGotchi: true,
    squad: ['platygotchi', 'dingogotchi'],
    synergyReason:
      'Platygotchi captures 802.11 monitor-mode PMKID/EAPOL frames while Dingogotchi maps AP footprints and client associations.',
  },
  'kali-sniff-koala-stealth': {
    scores: { koalagotchi: 91, platygotchi: 90, gatorgotchi: 82 },
    multiGotchi: true,
    squad: ['koalagotchi', 'platygotchi', 'gatorgotchi'],
    synergyReason:
      'Multi-protocol BLE/Wi-Fi/ARP lab inspection excels when Koalagotchi monitors BLE & MAC stealth, Platygotchi inspects Ethernet/Wi-Fi frames, and Gatorgotchi validates spoofing defenses.',
  },
  'kali-rev-wombat-decompiler': {
    scores: { wombatgotchi: 97, echidnagotchi: 80, platygotchi: 74 },
    multiGotchi: false,
    squad: ['wombatgotchi'],
    synergyReason:
      'Wombatgotchi is an ARM64/x86 binary decompiler and GDB reverse-engineering specialist.',
  },
  'kali-rev-wombat-firmware': {
    scores: { wombatgotchi: 96, platygotchi: 80, koalagotchi: 76 },
    multiGotchi: false,
    squad: ['wombatgotchi'],
    synergyReason:
      'Wombatgotchi unpacks SquashFS/U-Boot firmware images and inspects ELF disassembly solo.',
  },
  'kali-rev-apk-dissector': {
    scores: { wombatgotchi: 92, koalagotchi: 88, echidnagotchi: 84 },
    multiGotchi: true,
    squad: ['wombatgotchi', 'koalagotchi'],
    synergyReason:
      'Wombatgotchi decompiles DEX/Smali bytecode while Koalagotchi audits Android BLE, audio, and companion permissions.',
  },
  'kali-hw-silicon-probe': {
    scores: { wombatgotchi: 97, platygotchi: 82 },
    multiGotchi: false,
    squad: ['wombatgotchi'],
    synergyReason:
      'Wombatgotchi owns UART/SPI/JTAG/SWD silicon probing and Heltec T114 / Pi 5 GPIO debugging solo.',
  },
  'kali-forensics-dingo-relic': {
    scores: { wombatgotchi: 96, gatorgotchi: 88, dingogotchi: 80 },
    multiGotchi: true,
    squad: ['wombatgotchi', 'gatorgotchi'],
    synergyReason:
      'DFIR memory and disk triage peaks when Wombatgotchi extracts raw RAM/inode artifacts and Gatorgotchi reconstructs incident timelines.',
  },
  'kali-forensics-echidna-sifter': {
    scores: { wombatgotchi: 92, dingogotchi: 86, platygotchi: 76 },
    multiGotchi: true,
    squad: ['wombatgotchi', 'dingogotchi'],
    synergyReason:
      'Wombatgotchi carves deleted file headers while Dingogotchi extracts EXIF/GPS intelligence from recovered media.',
  },
  'kali-defense-sentinel-ids': {
    scores: { gatorgotchi: 96, platygotchi: 88, wombatgotchi: 78 },
    multiGotchi: true,
    squad: ['gatorgotchi', 'platygotchi'],
    synergyReason:
      'Gatorgotchi authors Suricata/YARA signatures while Platygotchi replays live PCAP streams to verify zero missed alerts.',
  },
  'kali-report-field-dossier': {
    scores: { gatorgotchi: 90, dingogotchi: 87, echidnagotchi: 84 },
    multiGotchi: true,
    squad: ['gatorgotchi', 'dingogotchi'],
    synergyReason:
      'Gatorgotchi structures executive risk remediation while Dingogotchi correlates recon evidence into the final dossier.',
  },
  'parrot-sandbox-koala-vault': {
    scores: { koalagotchi: 94, gatorgotchi: 90, wombatgotchi: 82 },
    multiGotchi: true,
    squad: ['koalagotchi', 'gatorgotchi'],
    synergyReason:
      'Koalagotchi isolates desktop & browser apps inside Parrot Firejail sandboxes while Gatorgotchi enforces AppArmor & UFW policies.',
    roles: {
      koalagotchi: 'Firejail App Sandbox Lead',
      gatorgotchi: 'AppArmor & GUFW Policy Guard',
    },
  },
  'parrot-anon-drop-vault': {
    scores: { gatorgotchi: 95, wombatgotchi: 84, koalagotchi: 78 },
    multiGotchi: true,
    squad: ['gatorgotchi', 'wombatgotchi'],
    synergyReason:
      'Gatorgotchi routes anonymous OnionShare drops over Tor while Wombatgotchi strips hidden EXIF/PDF metadata via MAT2.',
    roles: {
      gatorgotchi: 'OnionShare Tor Relay Lead',
      wombatgotchi: 'MAT2 Metadata Sanitizer',
    },
  },
  'parrot-airgeddon-prowler': {
    scores: { dingogotchi: 93, platygotchi: 92, koalagotchi: 80 },
    multiGotchi: true,
    squad: ['dingogotchi', 'platygotchi'],
    synergyReason:
      'Dingogotchi orchestrates Airgeddon & Wifite2 lab target selection while Platygotchi captures clean monitor-mode frames.',
    roles: {
      dingogotchi: 'Airgeddon / Wifite2 Orchestrator',
      platygotchi: '802.11 Monitor Capture Lead',
    },
  },
  'wifit3-native-windows': {
    scores: { dingogotchi: 95, platygotchi: 94, wombatgotchi: 84 },
    multiGotchi: true,
    squad: ['dingogotchi', 'platygotchi'],
    synergyReason:
      'Dingogotchi manages Wifit3 (derv82/wifit3) native Windows/PyUSB launches while Platygotchi validates WinUSB/Zadig USB Wi-Fi adapter readiness.',
    roles: {
      dingogotchi: 'Wifit3 Native CLI Lead',
      platygotchi: 'WinUSB / Adapter Readiness Lead',
    },
  },
  // --- StrykerOSS (Android) Specialist Overrides ---
  'stryker-core-engine': {
    scores: { wombatgotchi: 95, cassogotchi: 92, platygotchi: 88, gatorgotchi: 82 },
    multiGotchi: true,
    squad: ['wombatgotchi', 'cassogotchi'],
    synergyReason:
      'Wombatgotchi manages Debian chroot / QEMU / UML engine health while CassoGotchi maintains SSH bridging and Android OTG stability.',
    roles: {
      wombatgotchi: 'Chroot / QEMU Kernel Lead',
      cassogotchi: 'Android SSH & Engine Bridge',
    },
  },
  'stryker-nmap-scanner': {
    scores: { dingogotchi: 95, tassiegotchi: 90, echidnagotchi: 88, netgotchi: 92 },
    multiGotchi: true,
    squad: ['dingogotchi', 'echidnagotchi'],
    synergyReason:
      'Dingogotchi executes fast subnet discovery while Echidnagotchi maps open ports and service banners cleanly.',
    roles: {
      dingogotchi: 'Subnet Discovery Scout',
      echidnagotchi: 'Port & Service Mapper',
    },
  },
  'stryker-wifi-scanner': {
    scores: { platygotchi: 96, dingogotchi: 90, cassogotchi: 84 },
    multiGotchi: true,
    squad: ['platygotchi', 'dingogotchi'],
    synergyReason:
      'Platygotchi sweeps 2.4/5/6 GHz channels continuously while Dingogotchi logs SSID encryption posture and bearings.',
  },
  'stryker-handshake-mgr': {
    scores: { platygotchi: 95, wombatgotchi: 86, gatorgotchi: 82 },
    multiGotchi: false,
    squad: ['platygotchi'],
    synergyReason:
      'Platygotchi manages authorized WPA/PMKID capture metadata and PCAP integrity checks efficiently solo.',
  },
  'stryker-wps-auditor': {
    scores: { gatorgotchi: 94, platygotchi: 90, dingogotchi: 84 },
    multiGotchi: true,
    squad: ['gatorgotchi', 'platygotchi'],
    synergyReason:
      'Platygotchi detects WPS flags passively while Gatorgotchi verifies router hardening and locks down exposed PIN services.',
  },
  'stryker-nuclei-web': {
    scores: { tassiegotchi: 96, echidnagotchi: 93, dingogotchi: 86 },
    multiGotchi: true,
    squad: ['tassiegotchi', 'echidnagotchi'],
    synergyReason:
      'Tassiegotchi scopes authorized targets and headers while Echidnagotchi executes fast Nuclei template checks.',
  },
  'stryker-hydra-audit': {
    scores: { echidnagotchi: 92, gatorgotchi: 89, tassiegotchi: 84 },
    multiGotchi: true,
    squad: ['echidnagotchi', 'gatorgotchi'],
    synergyReason:
      'Echidnagotchi tests authorized default-credential exposure while Gatorgotchi enforces rate limits and hardening recommendations.',
  },
  'stryker-msf-console': {
    scores: { tassiegotchi: 94, echidnagotchi: 92, wombatgotchi: 86, platygotchi: 82 },
    multiGotchi: true,
    squad: ['tassiegotchi', 'echidnagotchi', 'wombatgotchi'],
    synergyReason:
      'Tassiegotchi leads validation scope, Echidnagotchi matches modules to CVEs, and Wombatgotchi tracks lab evidence cleanly.',
  },
  'stryker-searchsploit': {
    scores: { wombatgotchi: 92, echidnagotchi: 90, tassiegotchi: 88 },
    multiGotchi: false,
    squad: ['wombatgotchi'],
    synergyReason:
      'Wombatgotchi indexes offline Exploit-DB advisories rapidly with zero network dependency.',
  },
  'stryker-ble-scanner': {
    scores: { koalagotchi: 97, platygotchi: 89, cassogotchi: 80 },
    multiGotchi: true,
    squad: ['koalagotchi', 'platygotchi'],
    synergyReason:
      'Koalagotchi decodes BLE advertisements and GATT profiles while Platygotchi fuses hits onto the Radar Skymap.',
  },
  'stryker-whisperpair-audit': {
    scores: { koalagotchi: 98, gatorgotchi: 90, platygotchi: 86 },
    multiGotchi: true,
    squad: ['koalagotchi', 'gatorgotchi'],
    synergyReason:
      'Koalagotchi inspects Fast Pair BLE advertisements (CVE-2025-36911) while Gatorgotchi maps defensive firmware remediation steps.',
  },
  'stryker-geomac-changer': {
    scores: { gatorgotchi: 95, koalagotchi: 86, cassogotchi: 80 },
    multiGotchi: false,
    squad: ['gatorgotchi'],
    synergyReason:
      'Gatorgotchi specializes in interface privacy hardening and MAC randomization checks solo.',
  },
  'stryker-usb-hid-arsenal': {
    scores: { wombatgotchi: 94, cassogotchi: 90, gatorgotchi: 84 },
    multiGotchi: true,
    squad: ['wombatgotchi', 'cassogotchi'],
    synergyReason:
      'Wombatgotchi audits USB gadget descriptors while CassoGotchi validates safe endpoint-defense test cases.',
  },
  'stryker-vnc-terminal': {
    scores: { cassogotchi: 93, wombatgotchi: 88, platygotchi: 84 },
    multiGotchi: false,
    squad: ['cassogotchi'],
    synergyReason:
      'CassoGotchi keeps the Android NeoTerm shell and VNC desktop bridge responsive solo.',
  },
  'stryker-wordlists-mgr': {
    scores: { echidnagotchi: 91, wombatgotchi: 88, cassogotchi: 84 },
    multiGotchi: false,
    squad: ['echidnagotchi'],
    synergyReason:
      'Echidnagotchi curates, deduplicates, and formats custom dictionaries quickly solo.',
  },
  'stryker-monitorer': {
    scores: { wombatgotchi: 95, platygotchi: 93, cassogotchi: 88 },
    multiGotchi: true,
    squad: ['wombatgotchi', 'platygotchi'],
    synergyReason:
      'Wombatgotchi checks .ko kernel modules and chipsets while Platygotchi validates clean monitor-mode capture.',
  },
  'stryker-simpleusb': {
    scores: { wombatgotchi: 94, cassogotchi: 87, koalagotchi: 82 },
    multiGotchi: false,
    squad: ['wombatgotchi'],
    synergyReason:
      'Wombatgotchi identifies USB OTG VID:PID descriptors and kernel drivers solo.',
  },
  'stryker-megacut': {
    scores: { gatorgotchi: 94, dingogotchi: 89, netgotchi: 92 },
    multiGotchi: true,
    squad: ['gatorgotchi', 'dingogotchi'],
    synergyReason:
      'Dingogotchi inventories LAN neighbor states while Gatorgotchi audits segmentation and rogue-device posture.',
  },
};

const TOOL_ROLE_BY_GOTCHI: Record<CompanionId, Record<PlatyPiToolCategory, string>> = {
  platygotchi: {
    'RF & Wireless': 'Multi-Band RF Lead',
    'Packet & Crypto': 'Packet Capture & Triage Lead',
    'Web & Recon': 'Wire Telemetry Observer',
    'Forensics & Reverse': 'PCAP & Stream Correlator',
    'Defense & Privacy': 'Network Flow Sensor',
    'CLI & Automation': 'Pipeline & Shell Orchestrator',
    'Pi 5 OS & Hardware': 'Runtime & Radio Tester',
    'AI & Companion': 'Squad Coordinator',
  },
  koalagotchi: {
    'RF & Wireless': 'BLE GATT & Audio Analyst',
    'Packet & Crypto': 'Proximity Frame Listener',
    'Web & Recon': 'Client-Side Signal Scout',
    'Forensics & Reverse': 'Mobile & Audio Artifact Analyst',
    'Defense & Privacy': 'Stealth & Interface Masker',
    'CLI & Automation': 'Peripheral Script Helper',
    'Pi 5 OS & Hardware': 'Bluetooth & Audio Stack Tester',
    'AI & Companion': 'Companion Morale & Comms',
  },
  gatorgotchi: {
    'RF & Wireless': 'Deauth & Rogue-AP Sentinel',
    'Packet & Crypto': 'IDS Signature & Integrity Guard',
    'Web & Recon': 'Blue-Team Detection Mapper',
    'Forensics & Reverse': 'Incident Timeline & Compliance',
    'Defense & Privacy': 'Defensive Hardening Lead',
    'CLI & Automation': 'Safe-Policy & Guardrail Auditor',
    'Pi 5 OS & Hardware': 'Firewall & Service Hardener',
    'AI & Companion': 'Defensive Policy Mentor',
  },
  dingogotchi: {
    'RF & Wireless': 'Wardrive & GPS Triangulator',
    'Packet & Crypto': 'Wordlist & Hash Strategy Lead',
    'Web & Recon': 'OSINT & Target Discovery Lead',
    'Forensics & Reverse': 'Metadata & Threat-Intel Pivot',
    'Defense & Privacy': 'Exposure & Leak Hunter',
    'CLI & Automation': 'Recon Automation Runner',
    'Pi 5 OS & Hardware': 'Field Node Inventory Tracker',
    'AI & Companion': 'Threat-Intel Researcher',
  },
  echidnagotchi: {
    'RF & Wireless': 'Wireless Auth Stress Auditor',
    'Packet & Crypto': 'Protocol Exploit Verifier',
    'Web & Recon': 'Web AppSec & Audit Lead',
    'Forensics & Reverse': 'Payload Behavior Verifier',
    'Defense & Privacy': 'Adversary Validation Partner',
    'CLI & Automation': 'Audit Script & Module Driver',
    'Pi 5 OS & Hardware': 'Attack-Surface Reviewer',
    'AI & Companion': 'Red-Team Drill Coach',
  },
  wombatgotchi: {
    'RF & Wireless': 'SDR & Antenna Hardware Tuner',
    'Packet & Crypto': 'Compute & Hash Accelerator',
    'Web & Recon': 'Backend Stack Inspector',
    'Forensics & Reverse': 'DFIR & Binary Reverse Lead',
    'Defense & Privacy': 'Kernel & Disk Integrity Guard',
    'CLI & Automation': 'Low-Level System Engineer',
    'Pi 5 OS & Hardware': 'Pi 5 Silicon & Image Lead',
    'AI & Companion': 'Hardware Diagnostics Advisor',
  },
  tassiegotchi: {
    'RF & Wireless': 'Wireless Scope Verifier',
    'Packet & Crypto': 'TLS & Token Bounty Reviewer',
    'Web & Recon': 'Bug Bounty & Disclosure Lead',
    'Forensics & Reverse': 'Leak & Evidence Collector',
    'Defense & Privacy': 'Safe Harbor & CVD Lead',
    'CLI & Automation': 'Automated Triage Pipeline Lead',
    'Pi 5 OS & Hardware': 'Local Study Range Coordinator',
    'AI & Companion': 'Bug Bounty Hunter & Mentor',
  },
  cassogotchi: {
    'RF & Wireless': 'Subnet, Rogue AP & Gateway Tracer',
    'Packet & Crypto': 'BGP & ASN Path Analyst',
    'Web & Recon': 'Network Topology & CIDR Mapper',
    'Forensics & Reverse': 'OpenWrt, ACL & Router Configuration Auditor',
    'Defense & Privacy': 'Firewall & Segmentation Enforcer',
    'CLI & Automation': 'Infrastructure & Rogue AP Script Linter',
    'Pi 5 OS & Hardware': 'OpenWrt / Pi 5 Router & Switch Bench Tester',
    'AI & Companion': 'Network Pentest Squad Lead',
  },
  netgotchi: {
    'RF & Wireless': 'Subnet & Gateway Tracer',
    'Packet & Crypto': 'BGP & ASN Path Analyst',
    'Web & Recon': 'Network Topology Mapper',
    'Forensics & Reverse': 'ACL & Router Configuration Auditor',
    'Defense & Privacy': 'Firewall & Segmentation Enforcer',
    'CLI & Automation': 'Infrastructure Script Linter',
    'Pi 5 OS & Hardware': 'Router & Switch Bench Tester',
    'AI & Companion': 'Network Pentest Squad Lead',
  },
};

export function classifyProficiencyTier(score: number): ToolProficiencyTier {
  if (score >= 90) return 'Apex Master';
  if (score >= 78) return 'Specialist';
  if (score >= 62) return 'Proficient';
  if (score >= 45) return 'Support';
  return 'Basic';
}

function clampScore(value: number): number {
  return Math.max(25, Math.min(100, Math.round(value)));
}

/**
 * Computes full Gotchi proficiency ratings (for all 6 Gotchis), optimal solo vs multi-Gotchi
 * recommendation, and phase assignments for a specific PlatyPiOS tool.
 */
export function evaluateToolGotchiProfile(
  tool: PlatyPiToolSpec,
  options?: {
    unlockedStages?: Partial<Record<CompanionId, number>>;
    companionXp?: Partial<Record<CompanionId, number>>;
  }
): ToolGotchiProfile {
  const override = TOOL_OVERRIDE_RULES[tool.id];
  const categoryDefaults = CATEGORY_BASE_SCORES[tool.category];
  const profileMap = new Map(COMPANION_PROFILES.map((p) => [p.id, p]));

  const rawRatings: GotchiToolRating[] = ALL_GOTCHI_IDS.map((cid) => {
    const profile = profileMap.get(cid);
    const baseScore = override?.scores?.[cid] ?? categoryDefaults[cid] ?? 65;
    const stage = Math.max(1, Math.min(6, options?.unlockedStages?.[cid] ?? 1));
    const xp = Math.max(0, options?.companionXp?.[cid] ?? 0);
    // Stage 1 gives +0; up to +5 from evolution stages + up to +2 from XP milestones
    const stageBonus = Math.min(7, (stage - 1) + (xp >= 400 ? 2 : xp >= 120 ? 1 : 0));
    const score = clampScore(baseScore + stageBonus);
    const toolRole =
      override?.roles?.[cid] ?? TOOL_ROLE_BY_GOTCHI[cid]?.[tool.category] ?? 'Field Support';

    return {
      companionId: cid,
      companionName: profile?.name ?? cid,
      companionRole: profile?.role ?? 'Specialist',
      accentColor: profile?.accentColor ?? '#14B8A6',
      baseScore,
      stageBonus,
      score,
      tier: classifyProficiencyTier(score),
      toolRole,
      isRecommendedLead: false,
      isInOptimalSquad: false,
    };
  });

  const sorted = [...rawRatings].sort((a, b) => b.score - a.score);
  const lead = sorted[0];

  // Determine whether this tool runs best with multiple Gotchis or solo
  let bestWithMultiGotchi: boolean;
  let recommendedSquadIds: CompanionId[];
  if (override?.squad && override.squad.length > 0) {
    recommendedSquadIds = override.squad;
    bestWithMultiGotchi =
      typeof override.multiGotchi === 'boolean'
        ? override.multiGotchi
        : override.squad.length >= 2;
  } else {
    // Fallback heuristic: if 2nd-highest Gotchi is within 10 pts of lead and >= 78, multi-Gotchi boosts output
    const runnerUp = sorted[1];
    bestWithMultiGotchi = Boolean(runnerUp && runnerUp.score >= 78 && lead.score - runnerUp.score <= 10);
    recommendedSquadIds = bestWithMultiGotchi ? [lead.companionId, runnerUp.companionId] : [lead.companionId];
  }

  // Mark lead & optimal squad membership
  const optimalSet = new Set(recommendedSquadIds);
  const leadId = recommendedSquadIds[0] ?? lead.companionId;
  for (const r of sorted) {
    r.isRecommendedLead = r.companionId === leadId;
    r.isInOptimalSquad = optimalSet.has(r.companionId);
  }

  const ratingsById = sorted.reduce(
    (acc, r) => {
      acc[r.companionId] = r;
      return acc;
    },
    {} as Record<CompanionId, GotchiToolRating>
  );

  const recommendedLead = ratingsById[leadId] ?? lead;
  const synergyBonusPercent = bestWithMultiGotchi
    ? recommendedSquadIds.length >= 3
      ? 22
      : 14
    : 0;

  const squadNames = recommendedSquadIds
    .map((id) => ratingsById[id]?.companionName ?? id)
    .join(' + ');

  const synergyHeadline = bestWithMultiGotchi
    ? `Best with ${recommendedSquadIds.length} Gotchis (${squadNames}) · +${synergyBonusPercent}% Synergy`
    : `Best Solo Specialist: ${recommendedLead.companionName} (${recommendedLead.score}% · ${recommendedLead.tier})`;

  const synergyReason =
    override?.synergyReason ??
    (bestWithMultiGotchi
      ? `${squadNames} combine complementary ${tool.category.toLowerCase()} capabilities for higher accuracy and parallel verification.`
      : `${recommendedLead.companionName} covers ${tool.name} end-to-end with top-tier ${tool.category.toLowerCase()} proficiency.`);

  const deploymentPhases = recommendedSquadIds.map((cid, idx) => {
    const r = ratingsById[cid];
    const phaseTitle =
      idx === 0
        ? `Lead Execution · ${r.toolRole}`
        : idx === 1
          ? `Parallel Verification · ${r.toolRole}`
          : `Defensive Telemetry · ${r.toolRole}`;
    const detail =
      idx === 0
        ? `${r.companionName} (${r.score}% ${r.tier}) initializes ${tool.name}${tool.cliStarterCommand ? ` via \`${tool.cliStarterCommand}\`` : ''} and drives primary workflow.`
        : idx === 1
          ? `${r.companionName} (${r.score}% ${r.tier}) cross-checks results and enriches findings in real time.`
          : `${r.companionName} (${r.score}% ${r.tier}) validates guardrails, logs evidence, and drafts defensive takeaways.`;
    return {
      step: idx + 1,
      companionId: cid,
      companionName: r.companionName,
      phaseTitle,
      detail,
    };
  });

  return {
    toolId: tool.id,
    ratings: sorted,
    ratingsById,
    leadGotchi: recommendedLead,
    bestWithMultiGotchi,
    recommendedSquadIds,
    recommendedSquadSize: recommendedSquadIds.length,
    synergyBonusPercent,
    synergyHeadline,
    synergyReason,
    deploymentPhases,
  };
}

/**
 * Evaluates a user's selected Gotchi support roster against a tool's profile to compute
 * combined proficiency, live synergy bonus, and XP/bond rewards.
 */
export function evaluateChosenDeployment(
  profile: ToolGotchiProfile,
  mode: ToolDeploymentMode,
  chosenGotchiIds: CompanionId[]
): {
  deployedGotchis: CompanionId[];
  combinedProficiency: number;
  synergyBonusPercent: number;
  meetsOptimalSquad: boolean;
  xpAwardedPerGotchi: number;
  bondDelta: number;
} {
  if (mode === 'manual') {
    return {
      deployedGotchis: [],
      combinedProficiency: 0,
      synergyBonusPercent: 0,
      meetsOptimalSquad: false,
      xpAwardedPerGotchi: 0,
      bondDelta: 0,
    };
  }

  const deployedGotchis: CompanionId[] =
    mode === 'full-gotchi'
      ? [...profile.recommendedSquadIds]
      : chosenGotchiIds.length > 0
        ? Array.from(new Set(chosenGotchiIds))
        : [profile.leadGotchi.companionId];

  const scores = deployedGotchis.map((id) => profile.ratingsById[id]?.score ?? 65);
  const topScore = Math.max(...scores);
  const avgScore = scores.reduce((sum, s) => sum + s, 0) / scores.length;

  const optimalHits = profile.recommendedSquadIds.filter((id) =>
    deployedGotchis.includes(id)
  ).length;
  const meetsOptimalSquad =
    optimalHits === profile.recommendedSquadIds.length &&
    deployedGotchis.length >= profile.recommendedSquadIds.length;

  let synergyBonusPercent = 0;
  if (deployedGotchis.length >= 2) {
    if (meetsOptimalSquad && profile.bestWithMultiGotchi) {
      synergyBonusPercent = profile.synergyBonusPercent;
    } else if (optimalHits >= 2) {
      synergyBonusPercent = 12;
    } else {
      synergyBonusPercent = 6;
    }
  }

  const combinedProficiency = clampScore(
    topScore * 0.65 + avgScore * 0.35 + Math.round(synergyBonusPercent * 0.35)
  );

  const xpAwardedPerGotchi =
    mode === 'full-gotchi'
      ? 14 + (meetsOptimalSquad && profile.bestWithMultiGotchi ? 6 : 0)
      : 10 + (meetsOptimalSquad && profile.bestWithMultiGotchi ? 4 : 0);

  const bondDelta = mode === 'full-gotchi' ? 3 : 2;

  return {
    deployedGotchis,
    combinedProficiency,
    synergyBonusPercent,
    meetsOptimalSquad,
    xpAwardedPerGotchi,
    bondDelta,
  };
}

/**
 * Evaluates all tools in PLATYPI_TOOL_CATALOG cleanly in one pass.
 */
export function buildAllToolGotchiProfiles(options?: {
  unlockedStages?: Partial<Record<CompanionId, number>>;
  companionXp?: Partial<Record<CompanionId, number>>;
}): Record<string, ToolGotchiProfile> {
  const map: Record<string, ToolGotchiProfile> = {};
  for (const tool of PLATYPI_TOOL_CATALOG) {
    map[tool.id] = evaluateToolGotchiProfile(tool, options);
  }
  return map;
}

export function buildGotchiAgentAssistBrief(
  tool: PlatyPiToolSpec,
  profile: ToolGotchiProfile,
  chosenGotchiIds: CompanionId[]
): GotchiAgentAssistBrief {
  const evalResult = evaluateChosenDeployment(profile, 'assisted', chosenGotchiIds);
  const assistingGotchis = evalResult.deployedGotchis.map((cid, index) => {
    const rating = profile.ratingsById[cid];
    const score = rating?.score ?? 70;
    const tier = rating?.tier ?? 'Proficient';
    const role = rating?.toolRole ?? 'Field Support';
    const name = rating?.companionName ?? cid;
    const guidance =
      index === 0
        ? `${name} (${score}% ${tier}) guides your primary ${role.toLowerCase()} workflow and validates target scope before execution.`
        : `${name} (${score}% ${tier}) watches parallel ${role.toLowerCase()} telemetry and flags anomalies as you operate manually.`;
    return {
      companionId: cid,
      companionName: name,
      score,
      tier,
      toolRole: role,
      guidance,
    };
  });

  const aptHint =
    tool.parrotAptPackages && tool.parrotAptPackages.length > 0
      ? `sudo platypi-ctl install-tool ${tool.parrotAptPackages[0]}`
      : tool.pi5AptPackages.length > 0
        ? `sudo platypi-ctl install-tool ${tool.pi5AptPackages[0]}`
        : undefined;

  const recommendedCommand =
    tool.cliStarterCommand ?? aptHint ?? `platypi-ctl status`;

  const preflightChecklist: string[] = [
    `Confirm authorized scope before running ${tool.name}${tool.kaliEquivalent || tool.parrotEquivalent ? ` (${[tool.kaliEquivalent, tool.parrotEquivalent].filter(Boolean).join(' / ')})` : ''}.`,
    tool.probeBinaries.length > 0
      ? `Verify Pi 5 binary readiness (${tool.probeBinaries.slice(0, 3).join(', ')})${aptHint ? ` or install via \`${aptHint}\`` : ''}.`
      : `Launch the built-in PlatyPiOS workspace directly in your browser or kiosk.`,
    evalResult.meetsOptimalSquad && profile.bestWithMultiGotchi
      ? `Optimal ${evalResult.deployedGotchis.length}-Gotchi co-pilot squad linked (+${evalResult.synergyBonusPercent}% synergy).`
      : profile.bestWithMultiGotchi
        ? `Tip: pairing ${profile.recommendedSquadIds.map((id) => profile.ratingsById[id]?.companionName ?? id).join(' + ')} boosts assist coverage.`
        : `${assistingGotchis[0]?.companionName ?? 'Lead Gotchi'} covers this suite at peak solo proficiency.`,
  ];

  const lead = assistingGotchis[0];
  const agentCoachNote = lead
    ? `${lead.companionName} (${lead.tier} · ${lead.score}%) is standing by on co-pilot watch: launch manually and follow the preflight check or run \`${recommendedCommand}\`.`
    : `Select at least one Gotchi agent for co-pilot assistance.`;

  return {
    toolId: tool.id,
    toolName: tool.name,
    assistingGotchis,
    combinedProficiency: evalResult.combinedProficiency,
    synergyBonusPercent: evalResult.synergyBonusPercent,
    recommendedCommand,
    preflightChecklist,
    agentCoachNote,
  };
}

export function createToolDeploymentReceipt(input: {
  tool: PlatyPiToolSpec;
  profile: ToolGotchiProfile;
  mode: ToolDeploymentMode;
  chosenGotchiIds: CompanionId[];
  cliCommandExecuted?: string;
  cliOutputPreview?: string;
}): ToolDeploymentReceipt {
  const evalResult = evaluateChosenDeployment(input.profile, input.mode, input.chosenGotchiIds);
  const gotchiNames = evalResult.deployedGotchis
    .map((id) => input.profile.ratingsById[id]?.companionName ?? id)
    .join(' + ');

  const summary =
    input.mode === 'manual'
      ? `Manual operator deployment launched for ${input.tool.name}.`
      : input.mode === 'assisted'
        ? `Manual run with Gotchi Agent Assistance launched for ${input.tool.name} (${gotchiNames} · ${evalResult.combinedProficiency}% combined proficiency${evalResult.synergyBonusPercent > 0 ? `, +${evalResult.synergyBonusPercent}% synergy` : ''}).`
        : `Full Gotchi autonomous deployment completed for ${input.tool.name} by ${gotchiNames} (${evalResult.combinedProficiency}% combined proficiency${evalResult.synergyBonusPercent > 0 ? `, +${evalResult.synergyBonusPercent}% synergy` : ''}).`;

  return {
    id: `dep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    toolId: input.tool.id,
    toolName: input.tool.name,
    kaliEquivalent: input.tool.kaliEquivalent,
    parrotEquivalent: input.tool.parrotEquivalent,
    mode: input.mode,
    deployedGotchis: evalResult.deployedGotchis,
    combinedProficiency: evalResult.combinedProficiency,
    synergyBonusPercent: evalResult.synergyBonusPercent,
    cliCommandExecuted: input.cliCommandExecuted,
    cliOutputPreview: input.cliOutputPreview,
    xpAwardedPerGotchi: evalResult.xpAwardedPerGotchi,
    bondDelta: evalResult.bondDelta,
    summary,
  };
}
