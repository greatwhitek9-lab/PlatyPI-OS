import {
  COMPANION_PROFILES,
  DefenseChecklistItem,
  DefenseEvent,
  GATT_SERVICES,
  GattServiceItem,
  ProtocolCategory,
} from '../../data/seedData';
import {
  computeDefenseReadiness,
  decodeHexToUtf8AndDecimal,
  DecodedHexResult,
  DefenseReadiness,
  matchDefensiveTemplate,
  TemplateMatchResult,
} from '../../utils/workbenchLogic';
import { createSharedCaptureManager } from './sharedCaptureManager';
import { GotchiAgentModule } from './types';
import {
  calculateCvss31BaseScore,
  evaluateBountyScope,
  type BugBountyScopeEvaluation,
  type Cvss31Metrics,
  type Cvss31Result,
} from '../../utils/bugBountyEngine';
import { calculateCidrTopology } from '../../utils/gotchiLiveExecutor';

export interface GeneralSdrSpecialty {
  classifyBand: (frequencyLabel: string) => ProtocolCategory;
  recommendedDisplayFilters: Record<ProtocolCategory, string>;
}

export interface BleAudioSpecialty {
  listGattServices: () => GattServiceItem[];
  decodeCharacteristicHex: (hex: string) => DecodedHexResult;
  calibrationPresetsHz: number[];
}

export interface SecurityDefenseSpecialty {
  evaluateReadiness: (
    checklist: DefenseChecklistItem[],
    events: DefenseEvent[]
  ) => DefenseReadiness;
  resolveDefensiveScript: (prompt: string) => TemplateMatchResult;
}

export interface OsintReconSpecialty {
  classifyTargetType: (target: string) => 'domain' | 'ipv4' | 'mac-oui' | 'unknown';
  recommendedChecks: string[];
}

export interface AppSecPentestSpecialty {
  auditSecurityHeaders: (rawHeaders: string) => {
    present: string[];
    missing: string[];
    scorePercent: number;
  };
  coreOwaspHeaders: string[];
}

export interface HardwareDfirSpecialty {
  identifyMagicBytes: (hex: string) => {
    format: string;
    decoded: DecodedHexResult;
  };
}

export interface BugBountyHunterSpecialty {
  evaluateScope: (
    target: string,
    inScopeRules: string,
    outOfScopeRules: string
  ) => BugBountyScopeEvaluation;
  scoreCvss31: (metrics: Cvss31Metrics) => Cvss31Result;
}

export interface NetworkPentestSpecialty {
  auditSubnetTopology: (cidr: string) => { subnets: number; usableHosts: number };
  lintRouterConfig: (config: string) => { issues: string[]; secure: boolean };
}

const platyProfile = COMPANION_PROFILES.find((p) => p.id === 'platygotchi')!;
const koalaProfile = COMPANION_PROFILES.find((p) => p.id === 'koalagotchi')!;
const gatorProfile = COMPANION_PROFILES.find((p) => p.id === 'gatorgotchi')!;
const dingoProfile = COMPANION_PROFILES.find((p) => p.id === 'dingogotchi')!;
const echidnaProfile = COMPANION_PROFILES.find((p) => p.id === 'echidnagotchi')!;
const wombatProfile = COMPANION_PROFILES.find((p) => p.id === 'wombatgotchi')!;
const tassieProfile = COMPANION_PROFILES.find((p) => p.id === 'tassiegotchi')!;
const cassoProfile = COMPANION_PROFILES.find((p) => p.id === 'cassogotchi') || COMPANION_PROFILES.find((p) => p.id === 'netgotchi')!;
const netProfile = COMPANION_PROFILES.find((p) => p.id === 'netgotchi') || cassoProfile;

export const platygotchiModule: GotchiAgentModule<GeneralSdrSpecialty> = {
  id: 'platygotchi',
  profile: platyProfile,
  captures: createSharedCaptureManager('/captures', ['Wi-Fi', 'BLE', 'Sub-GHz', 'SDR', 'NFC']),
  specialtyMeta: {
    domainName: 'General & SDR Signal Analysis',
    primaryViewTab: 'captures',
    capabilities: [
      'Cross-band capture ingestion (/captures)',
      'Frequency band classification (MHz/GHz)',
      'Multi-format Wireshark, JSON, CSV & Markdown export',
    ],
  },
  specialty: {
    classifyBand(frequencyLabel: string): ProtocolCategory {
      const lower = frequencyLabel.toLowerCase();
      if (lower.includes('13.56')) return 'NFC';
      if (lower.includes('433') || lower.includes('915') || lower.includes('315')) return 'Sub-GHz';
      if (lower.includes('162') || lower.includes('1.090') || lower.includes('1090')) return 'SDR';
      if (lower.includes('ch 37') || lower.includes('ch 38') || lower.includes('ble')) return 'BLE';
      return 'Wi-Fi';
    },
    recommendedDisplayFilters: {
      'Wi-Fi': 'wlan.fc.type_subtype == 0x08 || tls.handshake.type == 1',
      BLE: 'btle.advertising_header.pdu_type == 0x00',
      'Sub-GHz': 'frame.len > 0 # rtl_433 bridge',
      SDR: 'udp.port == 7355 # SDR++ audio monitor',
      NFC: 'iso14443 || ndef',
    },
  },
};

export const koalagotchiModule: GotchiAgentModule<BleAudioSpecialty> = {
  id: 'koalagotchi',
  profile: koalaProfile,
  captures: createSharedCaptureManager('/captures/ble', ['BLE']),
  specialtyMeta: {
    domainName: 'BLE GATT & Local Audio Calibration',
    primaryViewTab: 'ble-audio',
    capabilities: [
      'Bluetooth SIG GATT service & UUID lookup',
      'Live characteristic hex-to-UTF-8 & decimal decoding',
      'Local Web Audio stereo balance & reference tone checks',
    ],
  },
  specialty: {
    listGattServices: () => GATT_SERVICES,
    decodeCharacteristicHex: (hex: string) => decodeHexToUtf8AndDecimal(hex),
    calibrationPresetsHz: [250, 440, 1000, 4000],
  },
};

export const gatorgotchiModule: GotchiAgentModule<SecurityDefenseSpecialty> = {
  id: 'gatorgotchi',
  profile: gatorProfile,
  captures: createSharedCaptureManager('/captures/wifi', ['Wi-Fi', 'BLE']),
  specialtyMeta: {
    domainName: 'Defensive Privacy & Workstation Hardening',
    primaryViewTab: 'defense',
    capabilities: [
      'Personal tracker safety & open-SSID advisories',
      'Workstation hardening checklist telemetry',
      'Safe read-only defensive script resolution & guardrails',
    ],
  },
  specialty: {
    evaluateReadiness: (checklist, events) => computeDefenseReadiness(checklist, events),
    resolveDefensiveScript: (prompt) => matchDefensiveTemplate(prompt),
  },
};

export const dingogotchiModule: GotchiAgentModule<OsintReconSpecialty> = {
  id: 'dingogotchi',
  profile: dingoProfile,
  captures: createSharedCaptureManager('/captures/wifi', ['Wi-Fi', 'SDR']),
  specialtyMeta: {
    domainName: 'OSINT, Recon & Threat Intelligence',
    primaryViewTab: 'defense',
    capabilities: [
      'Passive DNS, SPF/DMARC & MX posture reconnaissance',
      'Read-only RDAP, WHOIS & ASN ownership triage',
      'Certificate Transparency SAN & public footprint hygiene',
    ],
  },
  specialty: {
    classifyTargetType(target: string): 'domain' | 'ipv4' | 'mac-oui' | 'unknown' {
      const t = target.trim();
      if (/^(?:[0-9a-f]{2}[:-]){2,5}[0-9a-f]{2}$/i.test(t)) return 'mac-oui';
      if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(t)) return 'ipv4';
      if (/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]+)+$/i.test(t)) return 'domain';
      return 'unknown';
    },
    recommendedChecks: ['DNS A/MX/NS/DMARC', 'RDAP / ASN Ownership', 'TLS Certificate Transparency SANs'],
  },
};

const CORE_OWASP_HEADERS = [
  'strict-transport-security',
  'content-security-policy',
  'x-content-type-options',
  'x-frame-options',
  'referrer-policy',
];

export const echidnagotchiModule: GotchiAgentModule<AppSecPentestSpecialty> = {
  id: 'echidnagotchi',
  profile: echidnaProfile,
  captures: createSharedCaptureManager('/captures/wifi', ['Wi-Fi']),
  specialtyMeta: {
    domainName: 'Web AppSec, API & Authorized Pentesting',
    primaryViewTab: 'defense',
    capabilities: [
      'OWASP HTTP security header (CSP, HSTS, CORS) auditing',
      'API JWT / OAuth2 & cookie flag hardening reviews',
      'Authorized read-only Nmap XML & defensive script linting',
    ],
  },
  specialty: {
    coreOwaspHeaders: CORE_OWASP_HEADERS,
    auditSecurityHeaders(rawHeaders: string) {
      const lower = rawHeaders.toLowerCase();
      const present = CORE_OWASP_HEADERS.filter((h) => lower.includes(h));
      const missing = CORE_OWASP_HEADERS.filter((h) => !lower.includes(h));
      const scorePercent = Math.round((present.length / CORE_OWASP_HEADERS.length) * 100);
      return { present, missing, scorePercent };
    },
  },
};

export const wombatgotchiModule: GotchiAgentModule<HardwareDfirSpecialty> = {
  id: 'wombatgotchi',
  profile: wombatProfile,
  captures: createSharedCaptureManager('/captures', ['Wi-Fi', 'BLE', 'Sub-GHz', 'SDR', 'NFC']),
  specialtyMeta: {
    domainName: 'Hardware, Firmware & DFIR Forensics',
    primaryViewTab: 'captures',
    capabilities: [
      'IoT / UART firmware magic-byte & hex string triage',
      'DFIR capture & defense-event timeline correlation',
      'Host defensive binary & SBOM integrity verification',
    ],
  },
  specialty: {
    identifyMagicBytes(hex: string) {
      const decoded = decodeHexToUtf8AndDecimal(hex);
      const norm = hex.toUpperCase().replace(/[^0-9A-F]/g, '');
      let format = 'Generic Raw Binary / Telemetry';
      if (norm.startsWith('7F454C46')) format = 'ELF Executable / Linux Firmware Binary';
      else if (norm.startsWith('68737173') || norm.startsWith('73717368')) format = 'SquashFS Embedded Filesystem';
      else if (norm.startsWith('27051956')) format = 'U-Boot Legacy Firmware Image';
      else if (norm.startsWith('504B0304')) format = 'ZIP / JAR / APK Archive';
      else if (norm.startsWith('1F8B08')) format = 'GZIP Compressed Firmware Blob';
      return { format, decoded };
    },
  },
};

export const tassiegotchiModule: GotchiAgentModule<BugBountyHunterSpecialty> = {
  id: 'tassiegotchi',
  profile: tassieProfile,
  captures: createSharedCaptureManager('/captures/wifi', ['Wi-Fi']),
  specialtyMeta: {
    domainName: 'Bug Bounty Hunting, Triage & Disclosure Collection',
    primaryViewTab: 'bounty',
    capabilities: [
      'Prompt-driven automated scope triage & disclosure publishing',
      'Guided 6-phase hunt coaching & manual bounty ledger',
      'Wildcard scope boundary checking & exact FIRST CVSS v3.1 scoring',
    ],
  },
  specialty: {
    evaluateScope: (target, inScopeRules, outOfScopeRules) =>
      evaluateBountyScope(target, inScopeRules, outOfScopeRules),
    scoreCvss31: (metrics) => calculateCvss31BaseScore(metrics),
  },
};

export const cassogotchiModule: GotchiAgentModule<NetworkPentestSpecialty> = {
  id: 'cassogotchi',
  profile: cassoProfile,
  captures: createSharedCaptureManager('/captures/wifi', ['Wi-Fi', 'SDR']),
  specialtyMeta: {
    domainName: 'Network Engineering, Pentesting & Infrastructure Security',
    primaryViewTab: 'defense',
    capabilities: [
      'Subnet topology, VLAN segmentation & gateway ACL auditing',
      'BGP, ASN & public IP perimeter reconnaissance',
      'OpenWrt rogue AP & Pi 5 WiFi Pineapple audit linting',
    ],
  },
  specialty: {
    auditSubnetTopology(cidr: string) {
      const calc = calculateCidrTopology(cidr);
      return {
        subnets: calc.valid ? calc.recommendedSubnets : 0,
        usableHosts: calc.valid ? calc.usableHosts : 0,
      };
    },
    lintRouterConfig(config: string) {
      const issues: string[] = [];
      const lower = config.toLowerCase();
      if (lower.includes('telnet')) issues.push('Telnet enabled (plaintext risk)');
      if (lower.includes('default password') || lower.includes('admin/admin')) issues.push('Default credentials detected');
      return { issues, secure: issues.length === 0 };
    },
  },
};

export const netgotchiModule: GotchiAgentModule<NetworkPentestSpecialty> = {
  id: 'netgotchi',
  profile: netProfile,
  captures: createSharedCaptureManager('/captures/wifi', ['Wi-Fi', 'SDR']),
  specialtyMeta: {
    domainName: 'Network Engineering, Pentesting & Infrastructure Security',
    primaryViewTab: 'defense',
    capabilities: [
      'Subnet topology, VLAN segmentation & gateway ACL auditing',
      'BGP, ASN & public IP perimeter reconnaissance',
      'Router configuration & firewall rule hardening linting',
    ],
  },
  specialty: {
    auditSubnetTopology(cidr: string) {
      const calc = calculateCidrTopology(cidr);
      return {
        subnets: calc.valid ? calc.recommendedSubnets : 0,
        usableHosts: calc.valid ? calc.usableHosts : 0,
      };
    },
    lintRouterConfig(config: string) {
      const issues: string[] = [];
      const lower = config.toLowerCase();
      if (lower.includes('telnet')) issues.push('Telnet enabled (plaintext risk)');
      if (lower.includes('default password') || lower.includes('admin/admin')) issues.push('Default credentials detected');
      return { issues, secure: issues.length === 0 };
    },
  },
};

export const GOTCHI_REGISTRY = {
  platygotchi: platygotchiModule,
  koalagotchi: koalagotchiModule,
  gatorgotchi: gatorgotchiModule,
  dingogotchi: dingogotchiModule,
  echidnagotchi: echidnagotchiModule,
  wombatgotchi: wombatgotchiModule,
  tassiegotchi: tassiegotchiModule,
  cassogotchi: cassogotchiModule,
  netgotchi: netgotchiModule,
} as const;

export function getGotchiModule<K extends keyof typeof GOTCHI_REGISTRY>(
  id: K
): (typeof GOTCHI_REGISTRY)[K] {
  return GOTCHI_REGISTRY[id];
}
