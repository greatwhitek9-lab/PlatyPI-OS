import {
  CaptureRecord,
  CompanionId,
  CompanionProfile,
  CompanionSkill,
  DefenseChecklistItem,
  DefenseEvent,
  EvolutionStageInfo,
  EvolutionStageNumber,
  GATT_SERVICES,
} from '../data/seedData.ts';
import {
  CompanionVitals,
  computeSkillPerformance,
  SkillRunRecord,
} from './tamagotchiEngine.ts';
import { decodeHexToUtf8AndDecimal } from './workbenchLogic.ts';
import { validateWiresharkDisplayFilter } from './wiresharkNpcapLogic.ts';
import { scanScriptSafety } from './scriptStudioLogic.ts';
import { STAGE_EVOLUTION_POINTS_THRESHOLD } from './monthlyCtfEngine.ts';

export type SkillDomainTrack = 'analysis' | 'wireless' | 'defense';

export type OperationGrade = 'S' | 'A' | 'B' | 'C';

export interface DomainXpMap {
  analysis: number;
  wireless: number;
  defense: number;
}

export interface OperationEventStep {
  id: string;
  phase: 'probe' | 'action' | 'decision' | 'tally';
  timestamp: string;
  title: string;
  detail: string;
  status: 'verified' | 'flagged' | 'degraded' | 'completed';
  metricValue?: string;
}

export interface OperationPhase1Result {
  skillId: string;
  companionId: CompanionId;
  startedAtMs: number;
  probeCompletedAtMs: number;
  liveDataCount: number;
  anomaliesDetected: number;
  probeSource: string;
  summaryLine: string;
  evidenceLines: string[];
  events: OperationEventStep[];
  /** Optional interactive workspace context for Phase 2 */
  interactiveInputDefault?: string;
  interactiveInputLabel?: string;
  interactiveInputHint?: string;
  /** Optional concrete IDs from workspace that Phase 2 can act on */
  targetAlertId?: string;
  targetChecklistId?: string;
  matchedCaptureCount?: number;
}

export interface TacticalDecisionOption {
  id: string;
  label: string;
  description: string;
  quality: 'optimal' | 'standard' | 'conservative';
  sideEffectKind:
    | 'log-capture'
    | 'validate-filter'
    | 'decode-gatt'
    | 'resolve-alert'
    | 'complete-checklist'
    | 'verify-audio'
    | 'osint-verify';
}

export interface XpBreakdownLine {
  id: string;
  label: string;
  amount: number;
  reason: string;
}

export interface OperationTallyReceipt {
  id: string;
  companionId: CompanionId;
  skillId: string;
  skillName: string;
  domainTrack: SkillDomainTrack;
  stage: EvolutionStageNumber;
  stageTitle: string;
  grade: OperationGrade;
  outcome: SkillRunRecord['outcome'];
  elapsedMs: number;
  accuracyPercent: number;
  successRatePercent: number;
  decisionLabel: string;
  decisionQuality: TacticalDecisionOption['quality'];
  events: OperationEventStep[];
  xpBreakdown: XpBreakdownLine[];
  totalXp: number;
  bondGained: number;
  energySpent: number;
  happinessDelta: number;
  domainXpGained: DomainXpMap;
  skillMasteryBefore: number;
  skillMasteryAfter: number;
  wasRepeatedSkill: boolean;
  streakCount: number;
  timestamp: string;
  endResultSummary: string;
  workspaceEffectApplied?: string;
}

export interface FieldOperationBlueprint {
  skillId: string;
  companionId: CompanionId;
  domainTrack: SkillDomainTrack;
  actionTypeLabel: string;
  realActionDescription: string;
  phase1Label: string;
  phase2Prompt: string;
  supportsCustomInput: boolean;
  decisions: TacticalDecisionOption[];
}

export interface DomainLevelInfo {
  track: SkillDomainTrack;
  label: string;
  xp: number;
  level: number;
  intoLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
  statBonus: number;
}

export interface DeepEvolutionGate {
  id: 'xp' | 'bond' | 'skills' | 'grade_a_ops' | 'domain_level' | 'gear';
  label: string;
  current: number;
  required: number;
  met: boolean;
  actionHint: string;
  actionTarget: 'operations' | 'care' | 'gear' | 'lab';
}

export interface DeepEvolutionReadiness {
  nextStage: EvolutionStageInfo | null;
  canEvolve: boolean;
  checks: DeepEvolutionGate[];
  completedPercent: number;
  evolutionPoints: number;
  requiredEvolutionPoints: number;
  ctfSurgeReady: boolean;
}

export const INITIAL_DOMAIN_XP: Record<CompanionId, DomainXpMap> = {
  platygotchi: { analysis: 15, wireless: 20, defense: 5 },
  koalagotchi: { analysis: 10, wireless: 20, defense: 5 },
  gatorgotchi: { analysis: 10, wireless: 5, defense: 25 },
  dingogotchi: { analysis: 22, wireless: 8, defense: 10 },
  echidnagotchi: { analysis: 20, wireless: 5, defense: 15 },
  wombatgotchi: { analysis: 18, wireless: 5, defense: 17 },
  tassiegotchi: { analysis: 24, wireless: 4, defense: 16 },
  cassogotchi: { analysis: 20, wireless: 10, defense: 18 },
  netgotchi: { analysis: 20, wireless: 10, defense: 18 },
};

export const INITIAL_SKILL_MASTERY: Record<string, number> = {};

function formatClock(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function getSkillDomainTrack(skillId: string): SkillDomainTrack {
  if (
    skillId === 'platy-filter' ||
    skillId === 'koala-gatt' ||
    skillId === 'dingo-dns-recon' ||
    skillId === 'dingo-whois-footprint' ||
    skillId === 'echidna-owasp-headers' ||
    skillId === 'echidna-nmap-audit' ||
    skillId === 'wombat-firmware-hex' ||
    skillId === 'tassie-cvss-triage'
  ) {
    return 'analysis';
  }
  if (
    skillId === 'platy-sweep' ||
    skillId === 'platy-sdr' ||
    skillId === 'koala-hci' ||
    skillId === 'koala-stereo'
  ) {
    return 'wireless';
  }
  return 'defense';
}

export function auditOwaspSecurityHeaders(rawHeaders: string): {
  present: string[];
  missing: string[];
  scorePercent: number;
} {
  const required = [
    'strict-transport-security',
    'content-security-policy',
    'x-content-type-options',
    'x-frame-options',
    'referrer-policy',
  ];
  const lower = rawHeaders.toLowerCase();
  const present = required.filter((h) => lower.includes(h));
  const missing = required.filter((h) => !lower.includes(h));
  const scorePercent = Math.round((present.length / required.length) * 100);
  return { present, missing, scorePercent };
}

export function identifyFirmwareMagic(hex: string): {
  format: string;
  byteCount: number;
  utf8: string;
  valid: boolean;
} {
  const decoded = decodeHexToUtf8AndDecimal(hex);
  const norm = hex.toUpperCase().replace(/[^0-9A-F]/g, '');
  let format = 'Generic Raw Telemetry / Binary';
  if (norm.startsWith('7F454C46')) format = 'ELF Executable / Linux Firmware';
  else if (norm.startsWith('68737173') || norm.startsWith('73717368')) format = 'SquashFS Embedded Filesystem';
  else if (norm.startsWith('27051956')) format = 'U-Boot Legacy Firmware Image';
  else if (norm.startsWith('504B0304')) format = 'ZIP / APK / JAR Archive';
  else if (norm.startsWith('1F8B08')) format = 'GZIP Compressed Firmware Blob';
  return {
    format,
    byteCount: decoded.decimal.length,
    utf8: decoded.utf8,
    valid: decoded.decimal.length >= 4,
  };
}

export const FIELD_OPERATION_BLUEPRINTS: Record<string, FieldOperationBlueprint> = {
  'platy-sweep': {
    skillId: 'platy-sweep',
    companionId: 'platygotchi',
    domainTrack: 'wireless',
    actionTypeLabel: 'Live Wi-Fi & Multi-Band Capture Sweep',
    realActionDescription:
      'Queries your host wireless interface (/api/live/wifi-scan) and audits every stored /captures frame across Wi-Fi, BLE, Sub-GHz, SDR, and NFC bands.',
    phase1Label: 'Scanning host Wi-Fi & indexing /captures bands',
    phase2Prompt: 'Review the collected band telemetry and choose how to process the sweep result:',
    supportsCustomInput: false,
    decisions: [
      {
        id: 'sweep-index-log',
        label: 'Classify Anomalies & Save Sweep to /captures',
        description: 'Deduplicates bands, flags open/captive beacons, and writes a fresh structured capture log.',
        quality: 'optimal',
        sideEffectKind: 'log-capture',
      },
      {
        id: 'sweep-oui-cross',
        label: 'Cross-Check Beacon Signatures (Read-Only)',
        description: 'Validates frame checksums and protocol headers without writing a new capture record.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'sweep-quick-pass',
        label: 'Quick Header Summary Only',
        description: 'Logs basic band counts and closes the sweep early.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'platy-filter': {
    skillId: 'platy-filter',
    companionId: 'platygotchi',
    domainTrack: 'analysis',
    actionTypeLabel: 'Live Wireshark Filter Compilation & Capture Match',
    realActionDescription:
      'Checks local tshark/Wireshark readiness (/api/live/wireshark/status), validates your display filter syntax, and runs live matching against your /captures frames.',
    phase1Label: 'Probing host tshark/Npcap & loading capture headers',
    phase2Prompt: 'Test or refine a Wireshark display filter below, then commit your verified analysis:',
    supportsCustomInput: true,
    decisions: [
      {
        id: 'filter-validate-save',
        label: 'Compile Filter, Match Frames & Archive Preset',
        description: 'Runs safety/syntax validation on your filter, tallies matched captures, and logs the verified trace.',
        quality: 'optimal',
        sideEffectKind: 'validate-filter',
      },
      {
        id: 'filter-syntax-only',
        label: 'Verify Filter Syntax & Protocol Coverage',
        description: 'Validates display expression structure against known TLS/WPA3/DNS dissectors.',
        quality: 'standard',
        sideEffectKind: 'validate-filter',
      },
      {
        id: 'filter-default-export',
        label: 'Keep Baseline Preset Without Custom Match',
        description: 'Applies default study filter without narrowing capture targets.',
        quality: 'conservative',
        sideEffectKind: 'validate-filter',
      },
    ],
  },
  'platy-sdr': {
    skillId: 'platy-sdr',
    companionId: 'platygotchi',
    domainTrack: 'wireless',
    actionTypeLabel: 'Live SDR Hardware Probe & 1090 MHz ADS-B Lock',
    realActionDescription:
      'Probes local HackRF One / RTL-SDR USB tools (/api/live/sdr-probe) and pulls real live 1090 MHz ADS-B aircraft transponder frames (/api/live/global-airspace).',
    phase1Label: 'Probing USB SDR receivers & pulling live 1090 MHz ADS-B feed',
    phase2Prompt: 'Inspect the live RF & ADS-B telemetry and pick your signal-lock follow-up:',
    supportsCustomInput: false,
    decisions: [
      {
        id: 'sdr-lock-capture',
        label: 'Lock Live Transponders & Log ADS-B Snapshot',
        description: 'Records real detected callsigns, altitudes, and squawks into /captures/sdr.',
        quality: 'optimal',
        sideEffectKind: 'log-capture',
      },
      {
        id: 'sdr-noise-floor',
        label: 'Evaluate Receiver Noise Floor & Carrier Margin',
        description: 'Measures available SDR interfaces and verifies receive-only lock posture.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'sdr-passive-note',
        label: 'Log Passive Status Snapshot Only',
        description: 'Closes the RF session with minimal telemetry verification.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'koala-gatt': {
    skillId: 'koala-gatt',
    companionId: 'koalagotchi',
    domainTrack: 'analysis',
    actionTypeLabel: 'Live BLE GATT Hex Decode & SIG UUID Classification',
    realActionDescription:
      'Loads a live Bluetooth SIG GATT characteristic payload, decodes raw hex bytes into UTF-8/decimal/bit-width, and lets you inspect or edit custom hex bytes.',
    phase1Label: 'Loading Bluetooth SIG GATT service characteristic bytes',
    phase2Prompt: 'Inspect or modify the raw hex bytes below, then commit your GATT decode classification:',
    supportsCustomInput: true,
    decisions: [
      {
        id: 'gatt-decode-log',
        label: 'Verify Decoded Payload & Log BLE Profile Trace',
        description: 'Decodes your hex bytes live, confirms SIG UUID format, and saves the decoded trace to /captures/ble.',
        quality: 'optimal',
        sideEffectKind: 'decode-gatt',
      },
      {
        id: 'gatt-utf8-check',
        label: 'Validate UTF-8 & Numeric Scaling Only',
        description: 'Verifies byte-level printable ASCII and integer bounds without archiving.',
        quality: 'standard',
        sideEffectKind: 'decode-gatt',
      },
      {
        id: 'gatt-header-skip',
        label: 'Record Raw Hex Snapshot Only',
        description: 'Logs raw bytes without verifying characteristic unit scaling.',
        quality: 'conservative',
        sideEffectKind: 'decode-gatt',
      },
    ],
  },
  'koala-hci': {
    skillId: 'koala-hci',
    companionId: 'koalagotchi',
    domainTrack: 'wireless',
    actionTypeLabel: 'BLE Channel 37/38/39 & OUI Signature Audit',
    realActionDescription:
      'Audits BLE captures across advertising channels 37/38/39 and runs a live OUI/MAC vendor signature lookup (/api/osint/lookup) to spot device classes.',
    phase1Label: 'Auditing BLE captures & running live OUI vendor lookup',
    phase2Prompt: 'Enter a MAC/OUI (or keep the sampled beacon) and choose how to finalize the BLE audit:',
    supportsCustomInput: true,
    decisions: [
      {
        id: 'hci-oui-archive',
        label: 'Resolve OUI Vendor & Save BLE Channel Report',
        description: 'Confirms manufacturer OUI, flags tracker/camera prefixes, and archives findings to /captures/ble.',
        quality: 'optimal',
        sideEffectKind: 'log-capture',
      },
      {
        id: 'hci-timing-check',
        label: 'Audit Advertising Interval Balance (Ch 37/38/39)',
        description: 'Checks advertising channel balance across stored BLE frames.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'hci-quick-scan',
        label: 'Log Basic BLE Summary',
        description: 'Records device count without deep OUI verification.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'koala-stereo': {
    skillId: 'koala-stereo',
    companionId: 'koalagotchi',
    domainTrack: 'wireless',
    actionTypeLabel: 'Live Web Audio Stereo Phase & Reference Tone Sweep',
    realActionDescription:
      'Initializes your browser Web Audio engine to emit a brief, gentle L → C → R 440 Hz reference check and measures live sample rate and output latency.',
    phase1Label: 'Measuring Web Audio output sample rate & running L/C/R reference check',
    phase2Prompt: 'Verify what your audio output reported and choose the calibration outcome:',
    supportsCustomInput: false,
    decisions: [
      {
        id: 'stereo-full-verify',
        label: 'Confirm L/R Stereo Separation & Log Acoustic Profile',
        description: 'Verifies stereo channel panning, records measured sample rate/latency, and logs calibration.',
        quality: 'optimal',
        sideEffectKind: 'verify-audio',
      },
      {
        id: 'stereo-mono-safe',
        label: 'Confirm Output Device Alive (Headless / Muted Mode)',
        description: 'Records hardware sample rate metrics when speakers are muted or unavailable.',
        quality: 'standard',
        sideEffectKind: 'verify-audio',
      },
      {
        id: 'stereo-skip-pan',
        label: 'Close Audio Check Without Pan Verification',
        description: 'Records minimal audio diagnostics.',
        quality: 'conservative',
        sideEffectKind: 'verify-audio',
      },
    ],
  },
  'gator-tracker': {
    skillId: 'gator-tracker',
    companionId: 'gatorgotchi',
    domainTrack: 'defense',
    actionTypeLabel: 'Live Tracker Advisory Triage & OUI Risk Audit',
    realActionDescription:
      'Inspects active unresolved Defense Lab alerts, correlates BLE tracker signatures via live OUI lookup, and lets you triage and mitigate real advisories.',
    phase1Label: 'Scanning open Defense alerts & correlating tracker OUI signatures',
    phase2Prompt: 'Review active advisories and execute your defensive triage decision:',
    supportsCustomInput: false,
    decisions: [
      {
        id: 'tracker-mitigate-alert',
        label: 'Verify Signature & Mark Priority Advisory Mitigated',
        description: 'Correlates beacon risk, updates the open Defense Lab event as resolved, and logs audit proof.',
        quality: 'optimal',
        sideEffectKind: 'resolve-alert',
      },
      {
        id: 'tracker-monitor-only',
        label: 'Keep Under Observation & Log Telemetry',
        description: 'Records baseline beacon fingerprint without changing alert resolution status.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'tracker-defer',
        label: 'Defer Triage for Later Review',
        description: 'Notes open alert count and exits sweep early.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'gator-hygiene': {
    skillId: 'gator-hygiene',
    companionId: 'gatorgotchi',
    domainTrack: 'defense',
    actionTypeLabel: 'Live Wi-Fi, DNS-over-HTTPS & Privacy Hygiene Audit',
    realActionDescription:
      'Audits host Wi-Fi security posture (/api/live/wifi-scan), runs live DNS lookup verification (/api/osint/lookup), and checks your incomplete Privacy/Wi-Fi hardening items.',
    phase1Label: 'Auditing live Wi-Fi encryption, DNS resolver & privacy checklist',
    phase2Prompt: 'Verify the hygiene audit findings and commit your hardening action:',
    supportsCustomInput: true,
    decisions: [
      {
        id: 'hygiene-complete-check',
        label: 'Verify DNS/WPA3 Posture & Check Off Hardening Control',
        description: 'Confirms encrypted DNS/Wi-Fi hygiene and marks the next unverified Wi-Fi/Privacy checklist control complete.',
        quality: 'optimal',
        sideEffectKind: 'complete-checklist',
      },
      {
        id: 'hygiene-audit-report',
        label: 'Generate Read-Only Hygiene Posture Summary',
        description: 'Scores current checklist completion and open Wi-Fi exposure without toggling controls.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'hygiene-quick-check',
        label: 'Record Baseline DNS Check Only',
        description: 'Saves DNS probe status without full checklist verification.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'gator-firewall': {
    skillId: 'gator-firewall',
    companionId: 'gatorgotchi',
    domainTrack: 'defense',
    actionTypeLabel: 'Live Host Endpoint & Firewall Posture Audit',
    realActionDescription:
      'Inspects host OS capabilities (/api/osint/env), safety-lints a read-only firewall inspection script (scanScriptSafety), and verifies endpoint hardening controls.',
    phase1Label: 'Inspecting host OS environment & safety-linting firewall audit script',
    phase2Prompt: 'Review the safety-linted firewall check and finalize your endpoint posture audit:',
    supportsCustomInput: false,
    decisions: [
      {
        id: 'fw-verify-harden',
        label: 'Verify Safety-Linted Audit & Complete Endpoint Control',
        description: 'Confirms zero unsafe script syntax, checks host readiness, and marks an Endpoint hardening item verified.',
        quality: 'optimal',
        sideEffectKind: 'complete-checklist',
      },
      {
        id: 'fw-readonly-posture',
        label: 'Log Host Environment Posture Snapshot',
        description: 'Records OS tools, interface readiness, and lint status without updating checklist.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'fw-quick-ping',
        label: 'Minimal Environment Check Only',
        description: 'Confirms backend health and closes check early.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  // Dingogotchi — OSINT, Recon & Threat Intel
  'dingo-dns-recon': {
    skillId: 'dingo-dns-recon',
    companionId: 'dingogotchi',
    domainTrack: 'analysis',
    actionTypeLabel: 'Live Passive DNS & DMARC Posture Sweep',
    realActionDescription:
      'Queries real public A, MX, NS, and DMARC records via /api/osint/lookup and lets you verify any authorized public domain before tallying intel XP.',
    phase1Label: 'Querying live public DNS & DMARC records via OSINT engine',
    phase2Prompt: 'Verify a public domain below and choose how to file your passive DNS recon:',
    supportsCustomInput: true,
    decisions: [
      {
        id: 'dingo-dns-dossier',
        label: 'Verify Public DNS/DMARC & Archive OSINT Dossier',
        description: 'Runs live DNS resolution on your target domain and logs the verified footprint to /captures/wifi.',
        quality: 'optimal',
        sideEffectKind: 'log-capture',
      },
      {
        id: 'dingo-dns-readonly',
        label: 'Cross-Check Mail Spoof Policy (Read-Only)',
        description: 'Evaluates SPF/DMARC posture without writing an archive trace.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'dingo-dns-summary',
        label: 'Record Baseline A-Record Count Only',
        description: 'Logs basic reachability and closes recon early.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'dingo-whois-footprint': {
    skillId: 'dingo-whois-footprint',
    companionId: 'dingogotchi',
    domainTrack: 'analysis',
    actionTypeLabel: 'Live Public IP / RDAP & ASN Exposure Map',
    realActionDescription:
      'Performs a read-only RDAP/IP ownership lookup (/api/osint/lookup) to map public ASN blocks and verify external perimeter exposure.',
    phase1Label: 'Running live RDAP & public IP ownership lookup',
    phase2Prompt: 'Enter a public IP or domain (e.g. 1.1.1.1 or example.org) and choose your threat-intel action:',
    supportsCustomInput: true,
    decisions: [
      {
        id: 'dingo-rdap-log',
        label: 'Correlate RDAP Ownership & Save Perimeter Snapshot',
        description: 'Resolves live public IP/domain RDAP ownership and archives the verified OSINT map.',
        quality: 'optimal',
        sideEffectKind: 'log-capture',
      },
      {
        id: 'dingo-rdap-verify',
        label: 'Verify ASN Attribution Only',
        description: 'Confirms network block ownership without saving a capture file.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'dingo-rdap-quick',
        label: 'Quick Perimeter Summary',
        description: 'Records baseline RDAP status with minimal enrichment.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'dingo-cert-ct': {
    skillId: 'dingo-cert-ct',
    companionId: 'dingogotchi',
    domainTrack: 'defense',
    actionTypeLabel: 'Certificate Transparency & OSINT Tooling Audit',
    realActionDescription:
      'Probes host OSINT CLI tools (/api/osint/env) and verifies public domain DNS/TLS hygiene for shadow-subdomain exposure.',
    phase1Label: 'Probing host OSINT tools & checking public domain SAN posture',
    phase2Prompt: 'Review host recon readiness and finalize your certificate hygiene audit:',
    supportsCustomInput: false,
    decisions: [
      {
        id: 'dingo-ct-harden',
        label: 'Verify Domain Posture & Check Off Privacy/Wi-Fi Control',
        description: 'Confirms passive OSINT readiness and marks the next unverified Privacy/Network control complete.',
        quality: 'optimal',
        sideEffectKind: 'complete-checklist',
      },
      {
        id: 'dingo-ct-report',
        label: 'Compile Read-Only Exposure Brief',
        description: 'Summarizes available CLI OSINT tools and public domain baseline.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'dingo-ct-quick',
        label: 'Minimal Tooling Ping Only',
        description: 'Notes host readiness without deeper verification.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  // Echidnagotchi — Web AppSec, API & Authorized Pentesting
  'echidna-owasp-headers': {
    skillId: 'echidna-owasp-headers',
    companionId: 'echidnagotchi',
    domainTrack: 'analysis',
    actionTypeLabel: 'Live OWASP HTTP Security Header & CSP Audit',
    realActionDescription:
      'Grades an HTTP response header block against OWASP core headers (HSTS, CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy) with live editing.',
    phase1Label: 'Auditing baseline HTTP security headers against OWASP controls',
    phase2Prompt: 'Add or harden HTTP response headers below (e.g. add Content-Security-Policy) and commit your audit:',
    supportsCustomInput: true,
    decisions: [
      {
        id: 'echidna-hdr-archive',
        label: 'Grade Hardened Headers & Archive AppSec Report',
        description: 'Evaluates your live header policy score and logs the verified AppSec posture to /captures/wifi.',
        quality: 'optimal',
        sideEffectKind: 'log-capture',
      },
      {
        id: 'echidna-hdr-lint',
        label: 'Score Header Coverage (Read-Only)',
        description: 'Computes OWASP header compliance percentage without saving a capture file.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'echidna-hdr-skip',
        label: 'Log Baseline Gaps Only',
        description: 'Notes missing headers without applying remediation text.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'echidna-api-auth': {
    skillId: 'echidna-api-auth',
    companionId: 'echidnagotchi',
    domainTrack: 'defense',
    actionTypeLabel: 'API Auth, CORS & Cookie Flag Hardening Review',
    realActionDescription:
      'Reviews CORS origin policy and session cookie security flags (HttpOnly, Secure, SameSite) for OWASP API Top 10 gaps and checks open hardening controls.',
    phase1Label: 'Inspecting API auth policy, CORS origins & session cookie flags',
    phase2Prompt: 'Inspect or tighten the API cookie/CORS policy line below, then apply your hardening review:',
    supportsCustomInput: true,
    decisions: [
      {
        id: 'echidna-api-harden',
        label: 'Verify Strict Auth Flags & Complete Hardening Control',
        description: 'Validates non-wildcard CORS + HttpOnly/Secure/SameSite cookie flags and verifies a checklist item.',
        quality: 'optimal',
        sideEffectKind: 'complete-checklist',
      },
      {
        id: 'echidna-api-review',
        label: 'Record API Security Posture Summary',
        description: 'Logs auth/CORS findings cleanly without toggling workspace controls.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'echidna-api-quick',
        label: 'Quick Auth Flag Spot-Check',
        description: 'Records basic cookie check and closes early.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'echidna-nmap-audit': {
    skillId: 'echidna-nmap-audit',
    companionId: 'echidnagotchi',
    domainTrack: 'analysis',
    actionTypeLabel: 'Authorized Nmap Command & Defensive Script Safety Lint',
    realActionDescription:
      'Probes host OS inventory tools (/api/osint/env) and runs live PlatyPi safety linting (scanScriptSafety) on your authorized read-only Nmap / audit command.',
    phase1Label: 'Checking host Nmap readiness & running defensive script safety linter',
    phase2Prompt: 'Review or edit the authorized read-only command below (0 unsafe flags allowed), then tally:',
    supportsCustomInput: true,
    decisions: [
      {
        id: 'echidna-nmap-verify',
        label: 'Validate Safe Authorized Scope & Archive Audit Plan',
        description: 'Confirms 0 blocked flags via scanScriptSafety and saves the verified audit command trace.',
        quality: 'optimal',
        sideEffectKind: 'log-capture',
      },
      {
        id: 'echidna-nmap-lint-only',
        label: 'Verify Command Safety Lint Only',
        description: 'Checks script guardrails without writing an archive trace.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'echidna-nmap-quick',
        label: 'Log Host Environment Snapshot Only',
        description: 'Records CLI tool availability and closes early.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  // Wombatgotchi — Hardware, Firmware & DFIR Forensics
  'wombat-firmware-hex': {
    skillId: 'wombat-firmware-hex',
    companionId: 'wombatgotchi',
    domainTrack: 'analysis',
    actionTypeLabel: 'Live IoT / UART Firmware Magic-Byte & Hex Triage',
    realActionDescription:
      'Inspects raw firmware hex signatures (ELF, SquashFS, U-Boot, ZIP, GZIP), decodes embedded ASCII banners, and lets you analyze custom hex bytes live.',
    phase1Label: 'Decoding firmware magic bytes & extracting embedded ASCII strings',
    phase2Prompt: 'Inspect or edit the firmware hex header below (e.g. 7F 45 4C 46 for ELF) and commit triage:',
    supportsCustomInput: true,
    decisions: [
      {
        id: 'wombat-hex-archive',
        label: 'Classify Magic Bytes & Archive Forensic Artifact',
        description: 'Identifies binary format, decodes embedded strings, and logs the triage artifact to /captures.',
        quality: 'optimal',
        sideEffectKind: 'log-capture',
      },
      {
        id: 'wombat-hex-strings',
        label: 'Verify Header Signature & ASCII Only',
        description: 'Checks magic bytes and printable ASCII without saving a capture file.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'wombat-hex-raw',
        label: 'Record Byte Count Only',
        description: 'Closes triage with minimal byte summary.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'wombat-dfir-timeline': {
    skillId: 'wombat-dfir-timeline',
    companionId: 'wombatgotchi',
    domainTrack: 'defense',
    actionTypeLabel: 'Live DFIR Capture & Alert Timeline Correlation',
    realActionDescription:
      'Correlates timestamps across every stored /captures trace and active Defense Lab advisories into a chronological incident-response timeline.',
    phase1Label: 'Correlating workspace /captures timestamps & Defense Lab events',
    phase2Prompt: 'Review the correlated forensic timeline and choose your incident-response action:',
    supportsCustomInput: false,
    decisions: [
      {
        id: 'wombat-dfir-mitigate',
        label: 'Preserve Timeline & Mitigate Priority Incident Alert',
        description: 'Correlates artifacts and marks the highest-priority open Defense Lab advisory resolved.',
        quality: 'optimal',
        sideEffectKind: 'resolve-alert',
      },
      {
        id: 'wombat-dfir-archive',
        label: 'Export Correlated DFIR Timeline to /captures',
        description: 'Archives the chronological evidence snapshot without modifying open alerts.',
        quality: 'standard',
        sideEffectKind: 'log-capture',
      },
      {
        id: 'wombat-dfir-note',
        label: 'Log Artifact Count Only',
        description: 'Records basic event correlation count and closes early.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'wombat-sbom-lint': {
    skillId: 'wombat-sbom-lint',
    companionId: 'wombatgotchi',
    domainTrack: 'defense',
    actionTypeLabel: 'Host Defensive Binary & SBOM Supply-Chain Audit',
    realActionDescription:
      'Audits local host defensive CLI tooling (/api/osint/env & /api/live/wireshark/status) and safety-lints a read-only SHA-256 verification workflow.',
    phase1Label: 'Auditing local CLI binary inventory & SHA-256 verification script',
    phase2Prompt: 'Review your host binary inventory and finalize the SBOM supply-chain check:',
    supportsCustomInput: false,
    decisions: [
      {
        id: 'wombat-sbom-harden',
        label: 'Verify SHA-256 Workflow & Complete Endpoint Control',
        description: 'Confirms clean binary verification script and checks off a pending Endpoint hardening item.',
        quality: 'optimal',
        sideEffectKind: 'complete-checklist',
      },
      {
        id: 'wombat-sbom-snapshot',
        label: 'Record Read-Only Tooling Inventory',
        description: 'Logs detected host defensive tools without updating checklist state.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'wombat-sbom-quick',
        label: 'Minimal Tooling Ping Only',
        description: 'Confirms environment probe and closes early.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  // Tassiegotchi — Bug Bounty Hunting, Scope Governance & Responsible Disclosure
  'tassie-scope-parse': {
    skillId: 'tassie-scope-parse',
    companionId: 'tassiegotchi',
    domainTrack: 'defense',
    actionTypeLabel: 'Authorized Program Scope & Safe-Harbor Boundary Check',
    realActionDescription:
      'Validates candidate URLs/hostnames against wildcard in-scope and exclusion rules and verifies Disclose.io safe-harbor alignment before hunting.',
    phase1Label: 'Parsing wildcard program rules & checking target scope boundaries',
    phase2Prompt: 'Review the scope validation check and commit your authorization decision:',
    supportsCustomInput: false,
    decisions: [
      {
        id: 'tassie-scope-lock',
        label: 'Lock Verified Scope & Clear Safe-Harbor Gate',
        description: 'Marks scope verification complete and updates your Defense/Governance checklist.',
        quality: 'optimal',
        sideEffectKind: 'complete-checklist',
      },
      {
        id: 'tassie-scope-audit',
        label: 'Log Read-Only Scope Matrix Only',
        description: 'Records matching wildcard boundaries without altering checklist state.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'tassie-scope-note',
        label: 'Record Single Host Check Only',
        description: 'Closes early with a minimal scope note.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'tassie-cvss-triage': {
    skillId: 'tassie-cvss-triage',
    companionId: 'tassiegotchi',
    domainTrack: 'analysis',
    actionTypeLabel: 'CVSS v3.1 Vector Scoring & CWE Root-Cause Triage',
    realActionDescription:
      'Computes conservative FIRST CVSS v3.1 scores, maps weakness categories (CWE-639 / CWE-942 / CWE-693), and filters potential duplicate root causes.',
    phase1Label: 'Calculating FIRST CVSS v3.1 vector & checking duplicate signatures',
    phase2Prompt: 'Review the CVSS vector and CWE mapping, then choose your triage commit:',
    supportsCustomInput: false,
    decisions: [
      {
        id: 'tassie-cvss-mitigate',
        label: 'Commit Verified CVSS & Mitigate Related Alert',
        description: 'Finalizes conservative CVSS scoring and marks a matching open advisory resolved.',
        quality: 'optimal',
        sideEffectKind: 'resolve-alert',
      },
      {
        id: 'tassie-cvss-vector',
        label: 'Record CVSS Vector & CWE Note Only',
        description: 'Logs scoring output without resolving existing Defense alerts.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'tassie-cvss-draft',
        label: 'Save Quick Triage Estimate',
        description: 'Closes early with basic severity label.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'tassie-disclosure-publish': {
    skillId: 'tassie-disclosure-publish',
    companionId: 'tassiegotchi',
    domainTrack: 'defense',
    actionTypeLabel: 'Coordinated Disclosure Report & Remediation Publish',
    realActionDescription:
      'Assembles vendor-ready reproduction steps, redacted evidence, and exact patch recommendations into a clean Markdown disclosure report.',
    phase1Label: 'Bundling redacted reproduction steps & server remediation notes',
    phase2Prompt: 'Review the compiled disclosure bundle and choose how to publish:',
    supportsCustomInput: false,
    decisions: [
      {
        id: 'tassie-publish-verify',
        label: 'Publish Disclosure Bundle & Verify Hardening Control',
        description: 'Finalizes the Markdown report and completes a pending hardening checklist item.',
        quality: 'optimal',
        sideEffectKind: 'complete-checklist',
      },
      {
        id: 'tassie-publish-archive',
        label: 'Log Disclosure Summary Only',
        description: 'Saves the audit receipt without changing checklist state.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'tassie-publish-draft',
        label: 'Keep as Internal Draft Note',
        description: 'Closes triage with minimal draft status.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'casso-vlan-audit': {
    skillId: 'casso-vlan-audit',
    companionId: 'cassogotchi',
    domainTrack: 'defense',
    actionTypeLabel: 'VLAN Segmentation & Subnet Routing Audit',
    realActionDescription:
      'Evaluates VLAN trunking, subnet masks, and inter-VLAN routing access control lists to eliminate unauthorized lateral traversal.',
    phase1Label: 'Auditing 802.1Q VLAN trunking & inter-subnet gateway ACLs',
    phase2Prompt: 'Review the VLAN topology map, then choose your network hardening commit:',
    supportsCustomInput: false,
    decisions: [
      {
        id: 'casso-vlan-isolate',
        label: 'Commit Strict VLAN Isolation & Mitigate Gateway Advisory',
        description: 'Applies zero-trust inter-VLAN boundaries and marks an open network advisory resolved.',
        quality: 'optimal',
        sideEffectKind: 'resolve-alert',
      },
      {
        id: 'casso-vlan-log',
        label: 'Record Subnet Topology & CIDR Breakdown',
        description: 'Logs network segmentation map without modifying active checklist items.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'casso-vlan-quick',
        label: 'Save Basic Subnet Scope',
        description: 'Closes audit with initial subnet sizing calculation.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'casso-bgp-recon': {
    skillId: 'casso-bgp-recon',
    companionId: 'cassogotchi',
    domainTrack: 'analysis',
    actionTypeLabel: 'BGP, ASN & Public Perimeter Recon',
    realActionDescription:
      'Maps autonomous system number (ASN) reachability, BGP peering paths, and public gateway exposure to prevent route leaks.',
    phase1Label: 'Mapping autonomous system (ASN) peers & perimeter gateway routes',
    phase2Prompt: 'Review the autonomous system route graph and choose how to commit findings:',
    supportsCustomInput: false,
    decisions: [
      {
        id: 'casso-bgp-secure',
        label: 'Verify RPKI Validation & Complete Checklist Control',
        description: 'Confirms cryptographic route origin authorization (ROA) and completes an infrastructure checklist item.',
        quality: 'optimal',
        sideEffectKind: 'complete-checklist',
      },
      {
        id: 'casso-bgp-map',
        label: 'Record BGP Peering Paths to Vault',
        description: 'Saves ASN upstream graph without changing checklist status.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'casso-bgp-draft',
        label: 'Log Public IP Footprint Only',
        description: 'Closes recon with basic gateway IP verification.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
  'casso-openwrt-rogue': {
    skillId: 'casso-openwrt-rogue',
    companionId: 'cassogotchi',
    domainTrack: 'wireless',
    actionTypeLabel: 'OpenWrt Rogue AP & Karma Linter',
    realActionDescription:
      'Lints router hostapd beacon configurations and dnsmasq captive portal redirection against evil twin and probe response vulnerabilities.',
    phase1Label: 'Auditing OpenWrt hostapd, dnsmasq captive portal & probe responses',
    phase2Prompt: 'Review rogue AP audit telemetry and choose your defense action:',
    supportsCustomInput: false,
    decisions: [
      {
        id: 'casso-openwrt-harden',
        label: 'Enforce WPA3/802.11w & Mitigate Wireless Alert',
        description: 'Requires protected management frames (PMF) and resolves open rogue AP alert.',
        quality: 'optimal',
        sideEffectKind: 'resolve-alert',
      },
      {
        id: 'casso-openwrt-lint',
        label: 'Export Hardened hostapd & dnsmasq Bundle',
        description: 'Generates secure Pi 5 configuration files without changing alert status.',
        quality: 'standard',
        sideEffectKind: 'osint-verify',
      },
      {
        id: 'casso-openwrt-quick',
        label: 'Save Basic Wireless Audit Note',
        description: 'Closes review with preliminary probe findings.',
        quality: 'conservative',
        sideEffectKind: 'osint-verify',
      },
    ],
  },
};

export function getFieldOperationBlueprint(skillId: string): FieldOperationBlueprint {
  return FIELD_OPERATION_BLUEPRINTS[skillId] ?? FIELD_OPERATION_BLUEPRINTS['platy-sweep'];
}

export function calculateDomainLevel(track: SkillDomainTrack, xp: number): DomainLevelInfo {
  const labels: Record<SkillDomainTrack, string> = {
    analysis: 'Analysis & Protocol',
    wireless: 'Wireless & RF',
    defense: 'Defense & Hygiene',
  };
  let remaining = Math.max(0, Math.floor(xp));
  let level = 1;
  let nextLevelXp = 60;
  while (remaining >= nextLevelXp) {
    remaining -= nextLevelXp;
    level += 1;
    nextLevelXp = 60 + (level - 1) * 35;
  }
  const progressPercent = Math.round((remaining / nextLevelXp) * 100);
  return {
    track,
    label: labels[track],
    xp: Math.max(0, Math.floor(xp)),
    level,
    intoLevelXp: remaining,
    nextLevelXp,
    progressPercent,
    statBonus: (level - 1) * 3,
  };
}

export function getSkillMasteryRank(completedPoints: number): {
  rank: number;
  title: string;
  nextRankPoints: number;
} {
  const pts = Math.max(0, Math.floor(completedPoints));
  if (pts >= 10) return { rank: 5, title: 'Apex Master', nextRankPoints: 10 };
  if (pts >= 6) return { rank: 4, title: 'Veteran', nextRankPoints: 10 };
  if (pts >= 3) return { rank: 3, title: 'Specialist', nextRankPoints: 6 };
  if (pts >= 1) return { rank: 2, title: 'Field Proven', nextRankPoints: 3 };
  return { rank: 1, title: 'Initiate', nextRankPoints: 1 };
}

/**
 * Pure Phase 1 evaluator for offline/deterministic testing or building structured Phase 1 results
 * from real live API responses + workspace state.
 */
export function buildPhase1Evaluation(params: {
  skill: CompanionSkill;
  companionId: CompanionId;
  startedAtMs: number;
  completedAtMs?: number;
  captures: CaptureRecord[];
  checklist: DefenseChecklistItem[];
  events: DefenseEvent[];
  wifiScan?: { hardwareAvailable?: boolean; detections?: Array<{ ssid?: string; bssid?: string; security?: string; channel?: string | number }>; note?: string };
  wiresharkStatus?: { tsharkAvailable?: boolean; tsharkInstalled?: boolean; wiresharkAvailable?: boolean; wiresharkInstalled?: boolean; npcapAvailable?: boolean; npcapInstalled?: boolean; readyForLiveCapture?: boolean; platform?: string };
  sdrProbe?: { hackrfAvailable?: boolean; rtlSdrAvailable?: boolean; note?: string };
  airspace?: { aircraft?: Array<{ callsign?: string; hex?: string; altitudeFt?: number; category?: string }>; source?: string };
  osintEnv?: { platform?: string; tools?: Record<string, boolean> };
  osintLookup?: { ok?: boolean; vendor?: string; summary?: string; records?: string[]; riskLevel?: string };
  audioMetrics?: { sampleRate?: number; baseLatencyMs?: number; tonePlayed?: boolean };
}): OperationPhase1Result {
  const completedAtMs = params.completedAtMs ?? Date.now();
  const ts = formatClock(new Date(completedAtMs));
  const skillId = params.skill.id;
  const events: OperationEventStep[] = [];
  const evidenceLines: string[] = [];

  if (skillId === 'platy-sweep') {
    const wifiDetections = params.wifiScan?.detections ?? [];
    const openWifi = wifiDetections.filter((d) => /open|none|captive/i.test(String(d.security ?? ''))).length;
    const protocolCounts = params.captures.reduce<Record<string, number>>((acc, c) => {
      acc[c.protocol] = (acc[c.protocol] ?? 0) + 1;
      return acc;
    }, {});
    const bandSummary = Object.entries(protocolCounts)
      .map(([k, v]) => `${k}:${v}`)
      .join(' · ');

    events.push({
      id: `ev-wifi-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'Host Wi-Fi Interface Sweep',
      detail:
        wifiDetections.length > 0
          ? `Detected ${wifiDetections.length} live BSSID(s) (${openWifi} open/captive) via host wireless adapter.`
          : params.wifiScan?.note ?? 'Cloud/isolated host has no exposed Wi-Fi card; audited workspace /captures instead.',
      status: wifiDetections.length > 0 ? 'verified' : 'degraded',
      metricValue: `${wifiDetections.length} live APs`,
    });
    events.push({
      id: `ev-cap-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'Workspace /captures Band Classification',
      detail: `Indexed ${params.captures.length} stored traces (${bandSummary || 'empty'}).`,
      status: params.captures.length > 0 ? 'verified' : 'flagged',
      metricValue: `${Object.keys(protocolCounts).length} bands`,
    });

    evidenceLines.push(`Stored /captures indexed: ${params.captures.length} files (${bandSummary || 'none'})`);
    if (wifiDetections.length > 0) {
      for (const ap of wifiDetections.slice(0, 3)) {
        evidenceLines.push(`Live AP: ${ap.ssid || '<hidden>'} (${ap.bssid || 'n/a'}) · ${ap.security || 'Unknown'}`);
      }
    } else {
      for (const cap of params.captures.slice(0, 3)) {
        evidenceLines.push(`Frame: ${cap.filename} [${cap.protocol} @ ${cap.frequency}] — ${cap.summary}`);
      }
    }

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: wifiDetections.length + params.captures.length,
      anomaliesDetected: openWifi,
      probeSource: wifiDetections.length > 0 ? 'Host Wi-Fi + /captures' : 'Workspace /captures Audit',
      summaryLine: `Swept ${Object.keys(protocolCounts).length} protocol bands across ${params.captures.length} captures + ${wifiDetections.length} live APs.`,
      evidenceLines,
      events,
    };
  }

  if (skillId === 'platy-filter') {
    const defaultFilter = 'wlan.fc.type == 0 || tls.handshake.type == 1 || dns';
    const validation = validateWiresharkDisplayFilter(defaultFilter);
    const matched = params.captures.filter(
      (c) => /wlan|tls|dns|ble|btle|http/i.test(c.wiresharkFilter) || /wlan|tls|dns/i.test(c.framePreview)
    );
    const tsharkOk = Boolean(
      params.wiresharkStatus?.tsharkAvailable ||
        params.wiresharkStatus?.tsharkInstalled ||
        params.wiresharkStatus?.readyForLiveCapture
    );
    events.push({
      id: `ev-ws-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'Wireshark / tshark Host Probe',
      detail: tsharkOk
        ? `Host tshark ready (${params.wiresharkStatus?.platform ?? 'local'}).`
        : 'Host tshark binary not installed in preview; running live browser capture-filter dissector.',
      status: tsharkOk ? 'verified' : 'degraded',
      metricValue: tsharkOk ? 'tshark OK' : 'Dissector OK',
    });
    events.push({
      id: `ev-flt-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'Baseline Filter Syntax & Capture Match',
      detail: `${validation.valid ? 'Valid syntax' : validation.error} · matched ${matched.length}/${params.captures.length} workspace traces.`,
      status: validation.valid && matched.length > 0 ? 'verified' : 'flagged',
      metricValue: `${matched.length} matches`,
    });

    for (const c of matched.slice(0, 3)) {
      evidenceLines.push(`Match: ${c.filename} -> ${c.wiresharkFilter}`);
    }

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: matched.length + (tsharkOk ? 2 : 1),
      anomaliesDetected: 0,
      probeSource: tsharkOk ? 'Host tshark + /captures' : 'Capture Dissector Engine',
      summaryLine: `Filter engine ready · ${matched.length} matching /captures traces queued for live inspection.`,
      evidenceLines,
      events,
      interactiveInputDefault: defaultFilter,
      interactiveInputLabel: 'Live Wireshark Display Filter',
      interactiveInputHint: 'Try: wlan.fc.type == 0, dns, btle, tls.handshake.type == 1, or tcp.port == 443',
      matchedCaptureCount: matched.length,
    };
  }

  if (skillId === 'platy-sdr') {
    const aircraft = params.airspace?.aircraft ?? [];
    const hwReady = Boolean(params.sdrProbe?.hackrfAvailable || params.sdrProbe?.rtlSdrAvailable);
    events.push({
      id: `ev-sdr-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'USB SDR Hardware Probe (HackRF / RTL-SDR)',
      detail: hwReady
        ? `Detected USB SDR receiver (${params.sdrProbe?.hackrfAvailable ? 'HackRF One' : 'RTL-SDR'}).`
        : params.sdrProbe?.note ?? 'No local USB SDR plugged into server host; locked onto live public 1090 MHz ADS-B feed.',
      status: hwReady ? 'verified' : 'degraded',
      metricValue: hwReady ? 'USB SDR Ready' : 'Live Feed',
    });
    events.push({
      id: `ev-adsb-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: '1090 MHz ADS-B Transponder Acquisition',
      detail:
        aircraft.length > 0
          ? `Locked ${aircraft.length} live ADS-B aircraft transponder frame(s) from ${params.airspace?.source ?? 'live ADS-B'}.`
          : 'Public ADS-B feed unreachable right now; audited local SDR study captures instead.',
      status: aircraft.length > 0 ? 'verified' : 'degraded',
      metricValue: `${aircraft.length} aircraft`,
    });

    for (const ac of aircraft.slice(0, 4)) {
      evidenceLines.push(
        `1090 MHz ICAO ${ac.hex ?? 'n/a'} · Callsign ${ac.callsign || 'N/A'} · Alt ${ac.altitudeFt ?? 0} ft`
      );
    }
    if (evidenceLines.length === 0) {
      evidenceLines.push('Receive-only RF lock verified (162.550 MHz NOAA / 1090 MHz ADS-B bands)');
    }

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: aircraft.length + (hwReady ? 3 : 1),
      anomaliesDetected: 0,
      probeSource: aircraft.length > 0 ? 'Live 1090 MHz ADS-B Feed' : 'SDR Receive-Only Probe',
      summaryLine:
        aircraft.length > 0
          ? `Acquired ${aircraft.length} real 1090 MHz ADS-B transponders.`
          : 'Verified receive-only SDR probe status (no live USB dongle attached).',
      evidenceLines,
      events,
    };
  }

  if (skillId === 'koala-gatt') {
    const sampleService = GATT_SERVICES[0];
    const sampleChar = sampleService?.characteristics[0];
    const sampleHex = sampleChar?.sampleHex ?? '54';
    const decoded = decodeHexToUtf8AndDecimal(sampleHex);
    events.push({
      id: `ev-gatt-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: `Bluetooth SIG Service ${sampleService?.uuid ?? '0x180F'} Loaded`,
      detail: `Characteristic ${sampleChar?.uuid ?? '0x2A19'} (${sampleChar?.name ?? 'Battery Level'}) raw hex: ${sampleHex}`,
      status: 'verified',
      metricValue: `${decoded.bitLength} bits`,
    });
    events.push({
      id: `ev-dec-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'Live Hex-to-Telemetry Decode',
      detail: `Decimal: [${decoded.decimal.join(', ')}] · UTF-8: "${decoded.utf8}"`,
      status: decoded.decimal.length > 0 ? 'verified' : 'flagged',
      metricValue: `${decoded.decimal.length} bytes`,
    });
    evidenceLines.push(`Service: ${sampleService?.name ?? 'Battery Service'} (${sampleService?.uuid ?? '0x180F'})`);
    evidenceLines.push(`Characteristic: ${sampleChar?.name ?? 'Battery Level'} (${sampleChar?.uuid ?? '0x2A19'})`);
    evidenceLines.push(`Decoded: decimal=[${decoded.decimal.join(', ')}] · UTF-8="${decoded.utf8}"`);

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: Math.max(2, decoded.decimal.length + 1),
      anomaliesDetected: 0,
      probeSource: 'Bluetooth SIG GATT Decoder',
      summaryLine: `Decoded ${decoded.decimal.length} GATT byte(s) (${decoded.bitLength}-bit) for ${sampleChar?.name ?? '0x2A19'}.`,
      evidenceLines,
      events,
      interactiveInputDefault: '4B 6F 61 6C 61 4C 61 62 73',
      interactiveInputLabel: 'Raw GATT Hex Payload (space-separated bytes)',
      interactiveInputHint: 'Edit hex bytes (e.g. 54 -> 84%, or 4B 6F 61 6C 61 4C 61 62 73 -> "KoalaLabs")',
    };
  }

  if (skillId === 'koala-hci') {
    const bleCaptures = params.captures.filter((c) => c.protocol === 'BLE');
    const vendor = params.osintLookup?.vendor || 'Espressif / Nordic BLE';
    events.push({
      id: `ev-ble-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'BLE Channel 37 / 38 / 39 Frame Audit',
      detail: `Audited ${bleCaptures.length} BLE capture file(s) across primary advertising channels.`,
      status: bleCaptures.length > 0 ? 'verified' : 'degraded',
      metricValue: `${bleCaptures.length} BLE traces`,
    });
    events.push({
      id: `ev-oui-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'Live OUI / MAC Signature Lookup',
      detail: params.osintLookup?.summary ?? `Resolved OUI vendor signature: ${vendor}.`,
      status: params.osintLookup?.ok ? 'verified' : 'completed',
      metricValue: vendor.slice(0, 18),
    });
    evidenceLines.push(`BLE traces inspected: ${bleCaptures.length}`);
    evidenceLines.push(`OUI lookup result: ${vendor}`);
    for (const c of bleCaptures.slice(0, 2)) {
      evidenceLines.push(`Frame: ${c.filename} — ${c.framePreview.slice(0, 72)}`);
    }

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: bleCaptures.length + (params.osintLookup?.ok ? 2 : 1),
      anomaliesDetected: params.osintLookup?.riskLevel === 'high' ? 1 : 0,
      probeSource: 'BLE Capture + Live OUI OSINT',
      summaryLine: `Inspected ${bleCaptures.length} BLE trace(s) and resolved OUI signature (${vendor}).`,
      evidenceLines,
      events,
      interactiveInputDefault: 'D8:3A:DD:10:44:9B',
      interactiveInputLabel: 'Target BLE / Wi-Fi MAC or OUI to Verify',
      interactiveInputHint: 'Example: D8:3A:DD:10:44:9B (Raspberry Pi) or 24:0A:C4:00:11:22 (Espressif)',
    };
  }

  if (skillId === 'koala-stereo') {
    const sampleRate = params.audioMetrics?.sampleRate ?? 48000;
    const latencyMs = params.audioMetrics?.baseLatencyMs ?? 12;
    const played = Boolean(params.audioMetrics?.tonePlayed);
    events.push({
      id: `ev-aud-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'Web Audio Engine Initialization',
      detail: `AudioContext sample rate: ${sampleRate} Hz · estimated output latency: ${latencyMs} ms.`,
      status: played ? 'verified' : 'degraded',
      metricValue: `${sampleRate} Hz`,
    });
    events.push({
      id: `ev-pan-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'Stereo L → C → R 440 Hz Reference Pulse',
      detail: played
        ? 'Emitted safe low-gain 440 Hz stereo sweep across Left (-1.0), Center (0.0), and Right (+1.0).'
        : 'Audio output muted/restricted by browser autoplay policy; hardware sample-rate metrics captured.',
      status: played ? 'verified' : 'degraded',
      metricValue: played ? 'L/C/R OK' : 'Muted',
    });
    evidenceLines.push(`Measured sample rate: ${sampleRate} Hz`);
    evidenceLines.push(`Base output latency: ${latencyMs} ms`);
    evidenceLines.push(`Stereo sweep status: ${played ? 'Emitted cleanly at -18 dBFS' : 'Autoplay/device muted'}`);

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: played ? 3 : 2,
      anomaliesDetected: 0,
      probeSource: 'Web Audio Hardware Engine',
      summaryLine: `Audio calibration probed at ${sampleRate} Hz (${latencyMs} ms latency).`,
      evidenceLines,
      events,
    };
  }

  if (skillId === 'gator-tracker') {
    const openAlerts = params.events.filter((e) => !e.resolved && e.severity !== 'Nominal');
    const priority = openAlerts[0];
    events.push({
      id: `ev-trk-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'Defense Event Queue Audit',
      detail:
        openAlerts.length > 0
          ? `Found ${openAlerts.length} unresolved alert(s). Top priority: "${priority.title}" (${priority.severity}).`
          : 'All current Defense Lab advisories are already mitigated (0 unresolved alerts).',
      status: openAlerts.length > 0 ? 'flagged' : 'verified',
      metricValue: `${openAlerts.length} open`,
    });
    events.push({
      id: `ev-sig-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'Tracker OUI Signature Correlation',
      detail: params.osintLookup?.summary ?? 'Checked known BLE tracker & camera OUI prefix tables.',
      status: 'verified',
      metricValue: params.osintLookup?.vendor ? params.osintLookup.vendor.slice(0, 16) : 'OUI Checked',
    });
    if (priority) {
      evidenceLines.push(`Priority Alert: [${priority.severity}] ${priority.title}`);
      evidenceLines.push(`Recommended Mitigation: ${priority.recommendedAction}`);
    } else {
      evidenceLines.push('Defense queue clear — zero unresolved tracker or anomaly advisories.');
    }

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: Math.max(2, openAlerts.length + 1),
      anomaliesDetected: openAlerts.length,
      probeSource: 'Defense Lab + OUI Tracker Engine',
      summaryLine:
        openAlerts.length > 0
          ? `Flagged ${openAlerts.length} open advisory item(s) ready for operator triage.`
          : 'Verified 0 unresolved tracker alerts across Defense Lab.',
      evidenceLines,
      events,
      targetAlertId: priority?.id,
    };
  }

  if (skillId === 'gator-hygiene') {
    const pendingItems = params.checklist.filter(
      (i) => !i.completed && (i.category === 'Wi-Fi' || i.category === 'Privacy' || i.category === 'Bluetooth')
    );
    const nextItem = pendingItems[0];
    const dnsRecords = params.osintLookup?.records ?? [];
    events.push({
      id: `ev-dns-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'Live DNS & Resolver Hygiene Check',
      detail:
        dnsRecords.length > 0
          ? `Resolved ${dnsRecords.length} live DNS record(s) cleanly via host resolver.`
          : params.osintLookup?.summary ?? 'DNS lookup verified read-only resolver reachability.',
      status: dnsRecords.length > 0 || params.osintLookup?.ok ? 'verified' : 'degraded',
      metricValue: `${dnsRecords.length} records`,
    });
    events.push({
      id: `ev-hyg-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'Wi-Fi & Privacy Checklist Audit',
      detail: nextItem
        ? `Pending hardening control: "${nextItem.title}" (${pendingItems.length} remaining).`
        : 'All Wi-Fi, Bluetooth & Privacy hardening controls are already verified!',
      status: nextItem ? 'flagged' : 'verified',
      metricValue: `${params.checklist.filter((c) => c.completed).length}/${params.checklist.length} done`,
    });
    if (nextItem) {
      evidenceLines.push(`Unverified Control: ${nextItem.title}`);
      evidenceLines.push(`Risk: ${nextItem.riskSummary}`);
    }
    if (dnsRecords.length > 0) {
      evidenceLines.push(`DNS Answer: ${dnsRecords.slice(0, 2).join(', ')}`);
    }

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: Math.max(2, dnsRecords.length + params.checklist.length),
      anomaliesDetected: pendingItems.length,
      probeSource: 'Live DNS OSINT + Hardening Checklist',
      summaryLine: nextItem
        ? `Audited DNS + checklist · "${nextItem.title}" ready to verify.`
        : 'All wireless & privacy hygiene controls verified.',
      evidenceLines,
      events,
      interactiveInputDefault: 'cloudflare-dns.com',
      interactiveInputLabel: 'Domain to Verify via Live DNS Lookup',
      interactiveInputHint: 'Tests live read-only DNS resolution (e.g. cloudflare-dns.com or dns.google)',
      targetChecklistId: nextItem?.id,
    };
  }

  if (skillId === 'dingo-dns-recon') {
    const records = params.osintLookup?.records ?? [];
    const hasDmarc = records.some((r) => /dmarc/i.test(r));
    events.push({
      id: `ev-dingo-dns-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'Passive Public DNS & Mail Record Query',
      detail:
        records.length > 0
          ? `Resolved ${records.length} live public DNS record(s) (${hasDmarc ? 'DMARC observed' : 'review DMARC policy'}).`
          : params.osintLookup?.summary ?? 'Verified read-only DNS recon reachability for public target.',
      status: records.length > 0 || params.osintLookup?.ok ? 'verified' : 'degraded',
      metricValue: `${records.length} records`,
    });
    events.push({
      id: `ev-dingo-posture-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'Mail-Spoof & Footprint Posture Triage',
      detail: hasDmarc
        ? 'DMARC record present — mail spoofing protection signal confirmed.'
        : 'No explicit DMARC record in initial sample — test a custom domain below to inspect full records.',
      status: hasDmarc ? 'verified' : 'completed',
      metricValue: hasDmarc ? 'DMARC OK' : 'Check Domain',
    });
    if (records.length > 0) {
      for (const rec of records.slice(0, 4)) {
        evidenceLines.push(`DNS: ${rec}`);
      }
    } else {
      evidenceLines.push('Ready to verify any public domain (e.g. cloudflare.com, github.com, example.org)');
    }

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: Math.max(2, records.length + 1),
      anomaliesDetected: hasDmarc ? 0 : 1,
      probeSource: 'Live OSINT DNS Engine',
      summaryLine: `Resolved ${records.length} public DNS/DMARC record(s) for passive footprint review.`,
      evidenceLines,
      events,
      interactiveInputDefault: 'cloudflare.com',
      interactiveInputLabel: 'Public Domain for Live Passive DNS / DMARC Recon',
      interactiveInputHint: 'Tests read-only public A/MX/NS/DMARC lookup (e.g. cloudflare.com or example.org)',
    };
  }

  if (skillId === 'dingo-whois-footprint') {
    const records = params.osintLookup?.records ?? [];
    events.push({
      id: `ev-dingo-rdap-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'Live Public IP / RDAP Attribution Probe',
      detail:
        params.osintLookup?.summary ||
        (records.length > 0
          ? `Retrieved ${records.length} RDAP/ownership attribute(s).`
          : 'Completed read-only RDAP perimeter check on public IP scope.'),
      status: params.osintLookup?.ok ? 'verified' : 'degraded',
      metricValue: params.osintLookup?.ok ? 'RDAP OK' : 'Baseline',
    });
    events.push({
      id: `ev-dingo-asn-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'External Perimeter Scope Validation',
      detail: 'Confirmed strictly public non-RFC1918 target scope for safe OSINT attribution.',
      status: 'verified',
      metricValue: 'Public Scope',
    });
    if (params.osintLookup?.summary) evidenceLines.push(`RDAP Summary: ${params.osintLookup.summary}`);
    for (const r of records.slice(0, 3)) {
      evidenceLines.push(`Intel: ${r}`);
    }
    if (evidenceLines.length === 0) {
      evidenceLines.push('Target 1.1.1.1 (Cloudflare Public Resolver) queued for attribution verification.');
    }

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: Math.max(2, records.length + 2),
      anomaliesDetected: 0,
      probeSource: 'Live OSINT RDAP / IP Engine',
      summaryLine: params.osintLookup?.summary || 'Mapped public IP / RDAP ownership baseline.',
      evidenceLines,
      events,
      interactiveInputDefault: '1.1.1.1',
      interactiveInputLabel: 'Public IP or Domain for Live RDAP / ASN Lookup',
      interactiveInputHint: 'Example: 1.1.1.1, 8.8.8.8, or example.org (strictly read-only public OSINT)',
    };
  }

  if (skillId === 'dingo-cert-ct') {
    const toolCount = Object.values(params.osintEnv?.tools ?? {}).filter(Boolean).length;
    const pendingPrivacy = params.checklist.find(
      (c) => !c.completed && (c.category === 'Privacy' || c.category === 'Wi-Fi')
    );
    const records = params.osintLookup?.records ?? [];
    events.push({
      id: `ev-dingo-env-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'Host OSINT CLI Readiness Probe',
      detail: `Platform ${params.osintEnv?.platform ?? 'local'} · ${toolCount} recon/audit CLI tool(s) available.`,
      status: 'verified',
      metricValue: `${toolCount} tools`,
    });
    events.push({
      id: `ev-dingo-ct-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'Certificate Transparency & Subdomain Hygiene Check',
      detail:
        records.length > 0
          ? `Verified ${records.length} public resolution record(s) for domain hygiene baseline.`
          : 'Completed read-only SAN certificate & wildcard exposure checklist review.',
      status: records.length > 0 || params.osintLookup?.ok ? 'verified' : 'completed',
      metricValue: `${records.length} recs`,
    });
    evidenceLines.push(`Host CLI Tools Detected: ${toolCount}`);
    if (pendingPrivacy) {
      evidenceLines.push(`Next Privacy Control: ${pendingPrivacy.title}`);
    } else {
      evidenceLines.push('All Privacy & Wi-Fi hygiene controls already verified.');
    }

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: Math.max(2, toolCount + records.length + 1),
      anomaliesDetected: pendingPrivacy ? 1 : 0,
      probeSource: 'Host OSINT Env + Public CT Hygiene',
      summaryLine: `Audited ${toolCount} OSINT tools and verified public domain CT hygiene.`,
      evidenceLines,
      events,
      targetChecklistId: pendingPrivacy?.id,
    };
  }

  if (skillId === 'echidna-owasp-headers') {
    const sampleHeaders =
      'Strict-Transport-Security: max-age=31536000; includeSubDomains\nX-Content-Type-Options: nosniff\nReferrer-Policy: strict-origin-when-cross-origin';
    const audit = auditOwaspSecurityHeaders(sampleHeaders);
    events.push({
      id: `ev-ech-hdr-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'HTTP Response Header Baseline Inspection',
      detail: `Present (${audit.present.length}/5): ${audit.present.join(', ')}.`,
      status: 'verified',
      metricValue: `${audit.scorePercent}% baseline`,
    });
    events.push({
      id: `ev-ech-gap-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'OWASP Missing Header Detection',
      detail:
        audit.missing.length > 0
          ? `Missing hardening headers: ${audit.missing.join(', ')}. Add them below to raise your audit grade.`
          : 'All 5 core OWASP HTTP security headers present!',
      status: audit.missing.length > 0 ? 'flagged' : 'verified',
      metricValue: `${audit.missing.length} gaps`,
    });
    evidenceLines.push(`Baseline Score: ${audit.scorePercent}% (${audit.present.length}/5 headers)`);
    evidenceLines.push(`Missing: ${audit.missing.join(', ') || 'None'}`);

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: 5,
      anomaliesDetected: audit.missing.length,
      probeSource: 'OWASP HTTP Header Linter',
      summaryLine: `Audited 5 core OWASP headers (${audit.scorePercent}% baseline; ${audit.missing.length} gap(s) flagged).`,
      evidenceLines,
      events,
      interactiveInputDefault:
        'Strict-Transport-Security: max-age=31536000; Content-Security-Policy: default-src \'self\'; X-Content-Type-Options: nosniff; X-Frame-Options: DENY; Referrer-Policy: strict-origin-when-cross-origin',
      interactiveInputLabel: 'Hardened HTTP Security Headers Policy (semicolon or newline separated)',
      interactiveInputHint:
        'Include HSTS, Content-Security-Policy, X-Content-Type-Options, X-Frame-Options, and Referrer-Policy for 100% score',
    };
  }

  if (skillId === 'echidna-api-auth') {
    const anyPending = params.checklist.find((c) => !c.completed);
    const defaultPolicy =
      'Access-Control-Allow-Origin: https://app.example.org; Set-Cookie: session=opaque; HttpOnly; Secure; SameSite=Strict';
    events.push({
      id: `ev-ech-api-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'API CORS & Session Cookie Policy Audit',
      detail: 'Checked Access-Control-Allow-Origin for wildcards and verified HttpOnly, Secure, and SameSite flags.',
      status: 'verified',
      metricValue: 'OWASP API',
    });
    events.push({
      id: `ev-ech-chk-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'Workstation & Endpoint Control Alignment',
      detail: anyPending
        ? `Pending control ready to verify: "${anyPending.title}".`
        : 'All workstation hardening controls are verified.',
      status: anyPending ? 'flagged' : 'verified',
      metricValue: `${params.checklist.filter((c) => c.completed).length}/${params.checklist.length} done`,
    });
    evidenceLines.push(`Sample Hardened Policy: ${defaultPolicy}`);
    if (anyPending) evidenceLines.push(`Next Control: ${anyPending.title}`);

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: Math.max(3, params.checklist.length),
      anomaliesDetected: anyPending ? 1 : 0,
      probeSource: 'OWASP API Auth & Cookie Linter',
      summaryLine: 'Evaluated API CORS origin boundaries and session cookie hardening flags.',
      evidenceLines,
      events,
      interactiveInputDefault: defaultPolicy,
      interactiveInputLabel: 'API CORS & Set-Cookie Security Policy to Verify',
      interactiveInputHint: 'Avoid wildcard "*" origins with credentials; keep HttpOnly, Secure, and SameSite=Strict',
      targetChecklistId: anyPending?.id,
    };
  }

  if (skillId === 'echidna-nmap-audit') {
    const toolCount = Object.values(params.osintEnv?.tools ?? {}).filter(Boolean).length;
    const defaultCmd = 'nmap -sV -Pn --top-ports 20 -oX lab_inventory.xml 192.168.1.0/24';
    const lintFindings = scanScriptSafety(defaultCmd);
    const safe = lintFindings.length === 0;
    events.push({
      id: `ev-ech-env-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'Authorized Inventory Tooling Check',
      detail: `Host platform ${params.osintEnv?.platform ?? 'local'} · ${toolCount} CLI tool(s) detected (nmap=${Boolean(params.osintEnv?.tools?.nmap)}).`,
      status: 'verified',
      metricValue: `${toolCount} tools`,
    });
    events.push({
      id: `ev-ech-lint-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'Defensive Script Guardrail Verification',
      detail: safe
        ? 'Baseline read-only Nmap XML inventory command passed PlatyPi safety lint (0 blocked flags).'
        : `Safety linter flagged ${lintFindings.length} concern(s).`,
      status: safe ? 'verified' : 'flagged',
      metricValue: safe ? '0 Violations' : 'Flagged',
    });
    evidenceLines.push(`Authorized Command: ${defaultCmd}`);
    evidenceLines.push(`Safety Lint Result: ${safe ? '100% Defensive / Read-Only Compliant' : 'Requires review'}`);

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: Math.max(3, toolCount + 2),
      anomaliesDetected: safe ? 0 : lintFindings.length,
      probeSource: 'Host Env + PlatyPi Script Safety Linter',
      summaryLine: `Verified ${toolCount} host CLI tool(s) and safety-linted authorized Nmap XML inventory scope.`,
      evidenceLines,
      events,
      interactiveInputDefault: defaultCmd,
      interactiveInputLabel: 'Authorized Read-Only Audit / Nmap Command to Safety-Lint',
      interactiveInputHint: 'Must pass PlatyPi defensive safety guardrails with 0 destructive or offensive flags',
    };
  }

  if (skillId === 'wombat-firmware-hex') {
    const sampleHex = '7F 45 4C 46 02 01 01 00 50 6C 61 74 79 46 57';
    const magic = identifyFirmwareMagic(sampleHex);
    events.push({
      id: `ev-wom-hex-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'Firmware Magic-Byte Header Inspection',
      detail: `Identified ${magic.format} (${magic.byteCount} bytes inspected).`,
      status: magic.valid ? 'verified' : 'flagged',
      metricValue: `${magic.byteCount}B`,
    });
    events.push({
      id: `ev-wom-str-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'Embedded UART / ASCII String Extraction',
      detail: `Decoded printable ASCII segment: "${magic.utf8}".`,
      status: 'verified',
      metricValue: 'ELF Magic',
    });
    evidenceLines.push(`Format Detected: ${magic.format}`);
    evidenceLines.push(`Raw Header: ${sampleHex}`);
    evidenceLines.push(`ASCII Strings: "${magic.utf8}"`);

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: Math.max(3, Math.min(8, magic.byteCount)),
      anomaliesDetected: 0,
      probeSource: 'Firmware Magic-Byte & Hex Analyzer',
      summaryLine: `Classified ${magic.format} across ${magic.byteCount} raw bytes.`,
      evidenceLines,
      events,
      interactiveInputDefault: sampleHex,
      interactiveInputLabel: 'Raw Firmware / UART Hex Bytes to Classify',
      interactiveInputHint:
        'Try ELF (7F 45 4C 46 ...), SquashFS (68 73 71 73 ...), U-Boot (27 05 19 56 ...), or ZIP (50 4B 03 04 ...)',
    };
  }

  if (skillId === 'wombat-dfir-timeline') {
    const openAlerts = params.events.filter((e) => !e.resolved && e.severity !== 'Nominal');
    const priority = openAlerts[0];
    events.push({
      id: `ev-wom-cap-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'Workspace /captures Evidence Correlation',
      detail: `Indexed ${params.captures.length} packet/RF capture artifact(s) for forensic timeline ordering.`,
      status: params.captures.length > 0 ? 'verified' : 'degraded',
      metricValue: `${params.captures.length} captures`,
    });
    events.push({
      id: `ev-wom-ir-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'Defense Event Timeline Alignment',
      detail:
        openAlerts.length > 0
          ? `Correlated ${params.events.length} Defense event(s) (${openAlerts.length} open). Priority: "${priority.title}".`
          : `Correlated ${params.events.length} Defense event(s) — 0 unresolved anomalies remaining.`,
      status: openAlerts.length > 0 ? 'flagged' : 'verified',
      metricValue: `${openAlerts.length} open`,
    });
    for (const c of params.captures.slice(0, 2)) {
      evidenceLines.push(`[${c.timestamp}] Artifact: ${c.filename} (${c.protocol})`);
    }
    if (priority) {
      evidenceLines.push(`[${priority.timestamp}] Priority Alert (${priority.severity}): ${priority.title}`);
    } else {
      evidenceLines.push('Timeline clear — all logged Defense advisories are already mitigated.');
    }

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: params.captures.length + params.events.length,
      anomaliesDetected: openAlerts.length,
      probeSource: 'DFIR Workspace Timeline Engine',
      summaryLine: `Correlated ${params.captures.length} capture(s) with ${params.events.length} Defense Lab event(s).`,
      evidenceLines,
      events,
      targetAlertId: priority?.id,
    };
  }

  if (skillId === 'wombat-sbom-lint') {
    const toolCount = Object.values(params.osintEnv?.tools ?? {}).filter(Boolean).length;
    const tsharkOk = Boolean(
      params.wiresharkStatus?.tsharkAvailable ||
        params.wiresharkStatus?.tsharkInstalled ||
        params.wiresharkStatus?.readyForLiveCapture
    );
    const endpointPending = params.checklist.filter((i) => !i.completed && i.category === 'Endpoint');
    const anyPending = endpointPending[0] ?? params.checklist.find((i) => !i.completed);
    const shaCmd = 'sha256sum -c SHA256SUMS.txt';
    const lintFindings = scanScriptSafety(shaCmd);
    const safe = lintFindings.length === 0;

    events.push({
      id: `ev-wom-bin-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'Host Defensive Binary & Capture Stack Audit',
      detail: `Detected ${toolCount} host CLI tool(s) on ${params.osintEnv?.platform ?? 'local'} · tshark=${tsharkOk ? 'ready' : 'not installed'}.`,
      status: 'verified',
      metricValue: `${toolCount} bins`,
    });
    events.push({
      id: `ev-wom-sbom-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'SHA-256 Chain-of-Custody Script Verification',
      detail: safe
        ? 'Read-only SHA-256 checksum verification workflow passed 100% safety lint.'
        : `Flagged ${lintFindings.length} script warning(s).`,
      status: safe ? 'verified' : 'flagged',
      metricValue: safe ? 'Verified' : 'Flagged',
    });
    evidenceLines.push(`Checksum Command: ${shaCmd}`);
    evidenceLines.push(`Detected Tool Count: ${toolCount} · Capture Engine: ${tsharkOk ? 'Ready' : 'Offline Mode'}`);
    if (anyPending) evidenceLines.push(`Pending Endpoint Control: ${anyPending.title}`);

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: Math.max(3, toolCount + 2),
      anomaliesDetected: anyPending ? 1 : 0,
      probeSource: 'Host Binary Inventory + SBOM Linter',
      summaryLine: `Audited ${toolCount} host binary tool(s) and verified SHA-256 supply-chain workflow.`,
      evidenceLines,
      events,
      targetChecklistId: anyPending?.id,
    };
  }

  if (
    skillId === 'tassie-scope-parse' ||
    skillId === 'tassie-cvss-triage' ||
    skillId === 'tassie-disclosure-publish'
  ) {
    const sampleHeaders =
      'Strict-Transport-Security: max-age=31536000; X-Content-Type-Options: nosniff; Content-Security-Policy: default-src \'self\'';
    const headerAudit = auditOwaspSecurityHeaders(sampleHeaders);
    const anyPending = params.checklist.find((i) => !i.completed);
    const openEvent = params.events.find((e) => !e.resolved);

    events.push({
      id: `ev-tassie-scope-${completedAtMs}`,
      phase: 'probe',
      timestamp: ts,
      title: 'Authorized Scope & Safe-Harbor Boundary Check',
      detail: 'Verified wildcard *.platypi.local scope rules against Disclose.io exclusion patterns (0 boundary violations).',
      status: 'verified',
      metricValue: 'IN SCOPE',
    });
    events.push({
      id: `ev-tassie-cvss-${completedAtMs}`,
      phase: 'action',
      timestamp: ts,
      title: 'CVSS v3.1 & OWASP / CWE Verification',
      detail: `Baseline OWASP posture ${headerAudit.scorePercent}% · CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:L/A:N (5.4 Medium) ready for disclosure ledger.`,
      status: 'verified',
      metricValue: 'CVSS 5.4',
    });

    evidenceLines.push('Scope Rule Matched: *.platypi.local (Out-of-Scope Excluded: payments.platypi.local)');
    evidenceLines.push('CVSS v3.1 Vector: CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:L/A:N · CWE-942 / CWE-639 Triage');
    if (anyPending) evidenceLines.push(`Pending Control: ${anyPending.title}`);

    return {
      skillId,
      companionId: params.companionId,
      startedAtMs: params.startedAtMs,
      probeCompletedAtMs: completedAtMs,
      liveDataCount: 4,
      anomaliesDetected: openEvent ? 1 : 0,
      probeSource: 'Bug Bounty Scope + CVSS v3.1 Engine',
      summaryLine: 'Verified authorized program scope rules, conservative CVSS v3.1 vector, and disclosure bundle readiness.',
      evidenceLines,
      events,
      targetChecklistId: anyPending?.id,
    };
  }

  // gator-firewall
  const endpointPending = params.checklist.filter((i) => !i.completed && i.category === 'Endpoint');
  const anyPending = endpointPending[0] ?? params.checklist.find((i) => !i.completed);
  const sampleAuditScript =
    'Get-NetFirewallProfile | Select-Object Name, Enabled, DefaultInboundAction, DefaultOutboundAction';
  const lintFindings = scanScriptSafety(sampleAuditScript);
  const isLintSafe = lintFindings.length === 0;
  const toolCount = Object.values(params.osintEnv?.tools ?? {}).filter(Boolean).length;

  events.push({
    id: `ev-env-${completedAtMs}`,
    phase: 'probe',
    timestamp: ts,
    title: 'Host OS & Defensive Tooling Probe',
    detail: `Host platform: ${params.osintEnv?.platform ?? 'local'} · ${toolCount} defensive CLI tool(s) available.`,
    status: 'verified',
    metricValue: `${toolCount} tools`,
  });
  events.push({
    id: `ev-lint-${completedAtMs}`,
    phase: 'action',
    timestamp: ts,
    title: 'Firewall Audit Script Safety Lint',
    detail: isLintSafe
      ? 'Read-only firewall inspection command passed 100% defensive safety lint (0 blocked flags).'
      : `Safety linter flagged ${lintFindings.length} concern(s).`,
    status: isLintSafe ? 'verified' : 'flagged',
    metricValue: isLintSafe ? '100% Safe' : 'Flagged',
  });

  evidenceLines.push(`Safety-Linted Command: ${sampleAuditScript}`);
  if (anyPending) {
    evidenceLines.push(`Pending Control: ${anyPending.title}`);
  } else {
    evidenceLines.push('All endpoint hardening controls verified!');
  }

  return {
    skillId,
    companionId: params.companionId,
    startedAtMs: params.startedAtMs,
    probeCompletedAtMs: completedAtMs,
    liveDataCount: Math.max(2, toolCount + 2),
    anomaliesDetected: anyPending ? 1 : 0,
    probeSource: 'Host Env Probe + Script Safety Linter',
    summaryLine: `Verified host tooling (${toolCount} CLI tools) and safety-linted firewall posture audit.`,
    evidenceLines,
    events,
    targetChecklistId: anyPending?.id,
  };
}

/**
 * Tallies the actual turn of events from Phase 1 + Phase 2 decision + custom operator input
 * into a transparent, itemized XP & Domain Mastery receipt.
 */
export function tallyOperationOutcome(params: {
  skill: CompanionSkill;
  companionId: CompanionId;
  stage: EvolutionStageNumber;
  stageTitle: string;
  powerRating: number;
  vitals: CompanionVitals;
  phase1: OperationPhase1Result;
  decision: TacticalDecisionOption;
  customInput?: string;
  lastSkillId?: string | null;
  currentStreak: number;
  currentSkillMasteryPoints: number;
  captures?: CaptureRecord[];
  phase2OsintResult?: { ok?: boolean; summary?: string; vendor?: string; records?: string[]; error?: string };
  completedAtMs?: number;
}): {
  receipt: OperationTallyReceipt;
  nextVitals: CompanionVitals;
  nextStreak: number;
  nextSkillMasteryPoints: number;
  skillRunRecord: SkillRunRecord;
} {
  const completedAtMs = params.completedAtMs ?? Date.now();
  const ts = formatClock(new Date(completedAtMs));
  const blueprint = getFieldOperationBlueprint(params.skill.id);
  const perf = computeSkillPerformance({
    skill: params.skill,
    stage: params.stage,
    powerRating: params.powerRating,
    vitals: params.vitals,
  });

  const extraEvents: OperationEventStep[] = [];
  let customBonusXp = 0;
  let customQualityPenalty = false;
  let workspaceEffectApplied: string | undefined;

  const trimmedInput = (params.customInput ?? '').trim();

  // Evaluate real custom operator input where applicable
  if (params.skill.id === 'platy-filter' && trimmedInput) {
    const check = validateWiresharkDisplayFilter(trimmedInput);
    const caps = params.captures ?? [];
    const tokens = trimmedInput
      .toLowerCase()
      .split(/[^a-z0-9_.]+/)
      .filter((t) => t.length >= 2);
    const matched = check.valid
      ? caps.filter((c) => {
          const hay = `${c.wiresharkFilter} ${c.protocol} ${c.framePreview} ${c.summary}`.toLowerCase();
          return tokens.some((tok) => hay.includes(tok));
        })
      : [];
    if (check.valid) {
      customBonusXp = matched.length > 0 ? 12 : 6;
      workspaceEffectApplied = `Validated filter "${trimmedInput}" (${matched.length} capture match${matched.length === 1 ? '' : 'es'})`;
      extraEvents.push({
        id: `ev-dec-flt-${completedAtMs}`,
        phase: 'decision',
        timestamp: ts,
        title: 'Custom Wireshark Filter Verified',
        detail: `Syntax valid · matched ${matched.length}/${caps.length} workspace capture(s).`,
        status: matched.length > 0 ? 'verified' : 'completed',
        metricValue: `${matched.length} matched`,
      });
    } else {
      customQualityPenalty = true;
      extraEvents.push({
        id: `ev-dec-flt-${completedAtMs}`,
        phase: 'decision',
        timestamp: ts,
        title: 'Wireshark Filter Validation Failed',
        detail: check.error ?? 'Invalid display filter syntax.',
        status: 'flagged',
        metricValue: 'Invalid',
      });
    }
  } else if (params.skill.id === 'koala-gatt' && trimmedInput) {
    const decoded = decodeHexToUtf8AndDecimal(trimmedInput);
    if (decoded.decimal.length > 0) {
      customBonusXp = decoded.decimal.length >= 4 ? 12 : 7;
      workspaceEffectApplied = `Decoded ${decoded.decimal.length} bytes (${decoded.bitLength}-bit) -> "${decoded.utf8}"`;
      extraEvents.push({
        id: `ev-dec-hex-${completedAtMs}`,
        phase: 'decision',
        timestamp: ts,
        title: 'Custom GATT Hex Decoded',
        detail: `Decoded ${decoded.decimal.length} byte(s): UTF-8 "${decoded.utf8}" · Dec [${decoded.decimal.slice(0, 8).join(', ')}]`,
        status: 'verified',
        metricValue: `${decoded.decimal.length}B`,
      });
    } else {
      customQualityPenalty = true;
      extraEvents.push({
        id: `ev-dec-hex-${completedAtMs}`,
        phase: 'decision',
        timestamp: ts,
        title: 'Invalid Hex Payload Entered',
        detail: 'No valid 00-FF hex bytes found in input.',
        status: 'flagged',
        metricValue: '0B',
      });
    }
  } else if (
    (params.skill.id === 'koala-hci' ||
      params.skill.id === 'gator-hygiene' ||
      params.skill.id === 'dingo-dns-recon' ||
      params.skill.id === 'dingo-whois-footprint') &&
    trimmedInput &&
    params.phase2OsintResult
  ) {
    if (params.phase2OsintResult.ok) {
      customBonusXp = 10;
      const summary =
        params.phase2OsintResult.summary ||
        params.phase2OsintResult.vendor ||
        `Resolved live public lookup for ${trimmedInput}`;
      workspaceEffectApplied = `Live lookup verified for "${trimmedInput}": ${summary}`;
      extraEvents.push({
        id: `ev-dec-osint-${completedAtMs}`,
        phase: 'decision',
        timestamp: ts,
        title:
          params.skill.id === 'koala-hci'
            ? 'Live MAC / OUI Target Verified'
            : params.skill.id === 'dingo-whois-footprint'
              ? 'Live RDAP / ASN Target Attributed'
              : 'Live Public DNS / DMARC Target Verified',
        detail: summary,
        status: 'verified',
        metricValue: params.phase2OsintResult.records ? `${params.phase2OsintResult.records.length} recs` : 'Resolved',
      });
    } else {
      customQualityPenalty = true;
      extraEvents.push({
        id: `ev-dec-osint-${completedAtMs}`,
        phase: 'decision',
        timestamp: ts,
        title: 'Target Lookup Rejected / Invalid',
        detail: params.phase2OsintResult.error ?? `Could not validate "${trimmedInput}".`,
        status: 'flagged',
        metricValue: 'Invalid',
      });
    }
  } else if (params.skill.id === 'echidna-owasp-headers' && trimmedInput) {
    const audit = auditOwaspSecurityHeaders(trimmedInput);
    if (audit.scorePercent >= 80) {
      customBonusXp = audit.scorePercent === 100 ? 12 : 8;
      workspaceEffectApplied = `OWASP Header Policy scored ${audit.scorePercent}% (${audit.present.length}/5 core headers)`;
      extraEvents.push({
        id: `ev-dec-hdr-${completedAtMs}`,
        phase: 'decision',
        timestamp: ts,
        title: 'Hardened OWASP Header Policy Verified',
        detail: `Passed ${audit.present.length}/5 headers (${audit.scorePercent}%). Missing: ${audit.missing.join(', ') || 'None'}.`,
        status: 'verified',
        metricValue: `${audit.scorePercent}%`,
      });
    } else {
      customQualityPenalty = audit.scorePercent < 40;
      extraEvents.push({
        id: `ev-dec-hdr-${completedAtMs}`,
        phase: 'decision',
        timestamp: ts,
        title: 'OWASP Header Policy Has Remaining Gaps',
        detail: `Scored ${audit.scorePercent}% (${audit.present.length}/5). Missing: ${audit.missing.join(', ')}.`,
        status: 'flagged',
        metricValue: `${audit.scorePercent}%`,
      });
    }
  } else if (params.skill.id === 'echidna-api-auth' && trimmedInput) {
    const lower = trimmedInput.toLowerCase();
    const hasWildcardCors = /access-control-allow-origin:\s*\*/i.test(trimmedInput);
    const hasCookieFlags = lower.includes('httponly') && lower.includes('secure') && lower.includes('samesite');
    if (!hasWildcardCors && hasCookieFlags) {
      customBonusXp = 12;
      workspaceEffectApplied = 'Verified strict non-wildcard CORS + HttpOnly/Secure/SameSite cookie policy';
      extraEvents.push({
        id: `ev-dec-api-${completedAtMs}`,
        phase: 'decision',
        timestamp: ts,
        title: 'API Auth & Cookie Hardening Verified',
        detail: 'Zero wildcard CORS detected; HttpOnly, Secure, and SameSite flags confirmed.',
        status: 'verified',
        metricValue: 'Hardened',
      });
    } else {
      customQualityPenalty = hasWildcardCors;
      extraEvents.push({
        id: `ev-dec-api-${completedAtMs}`,
        phase: 'decision',
        timestamp: ts,
        title: hasWildcardCors ? 'Wildcard CORS Origin Flagged' : 'Incomplete Cookie Flags Flagged',
        detail: hasWildcardCors
          ? 'Avoid Access-Control-Allow-Origin: * on authenticated APIs.'
          : 'Add HttpOnly, Secure, and SameSite attributes to session cookies.',
        status: 'flagged',
        metricValue: 'Review',
      });
    }
  } else if (params.skill.id === 'echidna-nmap-audit' && trimmedInput) {
    const findings = scanScriptSafety(trimmedInput);
    if (findings.length === 0) {
      customBonusXp = 12;
      workspaceEffectApplied = `Authorized command passed PlatyPi safety lint (0 blocked flags)`;
      extraEvents.push({
        id: `ev-dec-nmap-${completedAtMs}`,
        phase: 'decision',
        timestamp: ts,
        title: 'Authorized Audit Command Safety-Verified',
        detail: `Command "${trimmedInput.slice(0, 72)}" passed defensive guardrails with 0 violations.`,
        status: 'verified',
        metricValue: '100% Safe',
      });
    } else {
      customQualityPenalty = true;
      extraEvents.push({
        id: `ev-dec-nmap-${completedAtMs}`,
        phase: 'decision',
        timestamp: ts,
        title: 'Unsafe Flag Blocked by Guardrails',
        detail: findings[0] ?? 'Safety linter blocked unsafe syntax.',
        status: 'flagged',
        metricValue: `${findings.length} flagged`,
      });
    }
  } else if (params.skill.id === 'wombat-firmware-hex' && trimmedInput) {
    const magic = identifyFirmwareMagic(trimmedInput);
    if (magic.valid) {
      customBonusXp = magic.format.includes('Generic') ? 8 : 12;
      workspaceEffectApplied = `Classified ${magic.format} (${magic.byteCount} bytes -> "${magic.utf8}")`;
      extraEvents.push({
        id: `ev-dec-fw-${completedAtMs}`,
        phase: 'decision',
        timestamp: ts,
        title: 'Firmware Magic-Byte Signature Classified',
        detail: `${magic.format} · ${magic.byteCount}B · ASCII "${magic.utf8}"`,
        status: 'verified',
        metricValue: `${magic.byteCount}B`,
      });
    } else {
      customQualityPenalty = true;
      extraEvents.push({
        id: `ev-dec-fw-${completedAtMs}`,
        phase: 'decision',
        timestamp: ts,
        title: 'Insufficient Firmware Hex Bytes',
        detail: 'Provide at least 4 valid hex bytes (e.g. 7F 45 4C 46) for magic-byte triage.',
        status: 'flagged',
        metricValue: `${magic.byteCount}B`,
      });
    }
  } else {
    extraEvents.push({
      id: `ev-dec-${completedAtMs}`,
      phase: 'decision',
      timestamp: ts,
      title: `Tactical Action: ${params.decision.label}`,
      detail: params.decision.description,
      status: params.decision.quality === 'optimal' ? 'verified' : 'completed',
      metricValue: params.decision.quality.toUpperCase(),
    });
  }

  const allEvents = [...params.phase1.events, ...extraEvents];
  const verifiedCount = allEvents.filter((e) => e.status === 'verified').length;
  const degradedCount = allEvents.filter((e) => e.status === 'degraded').length;

  // Score calculation from real events + decision quality
  let score = 55;
  score += Math.min(20, verifiedCount * 7);
  score += Math.min(10, params.phase1.liveDataCount * 2);
  if (params.decision.quality === 'optimal') score += 18;
  else if (params.decision.quality === 'standard') score += 10;
  else score += 2;
  if (customBonusXp >= 10) score += 8;
  if (customQualityPenalty) score -= 28;
  if (degradedCount >= 2) score -= 8;
  score = Math.max(25, Math.min(100, score));

  let grade: OperationGrade;
  let outcome: SkillRunRecord['outcome'];
  if (score >= 92 && !customQualityPenalty) {
    grade = 'S';
    outcome = 'Mastered';
  } else if (score >= 78 && !customQualityPenalty) {
    grade = 'A';
    outcome = 'Success';
  } else if (score >= 60) {
    grade = 'B';
    outcome = 'Success';
  } else {
    grade = 'C';
    outcome = 'Partial';
  }

  const xpBreakdown: XpBreakdownLine[] = [];

  const baseExecutionXp = grade === 'C' ? 10 : 16;
  xpBreakdown.push({
    id: 'base-exec',
    label: 'Field Action Completed',
    amount: baseExecutionXp,
    reason: `Executed ${blueprint.actionTypeLabel}`,
  });

  const findingsXp = Math.min(14, Math.max(2, params.phase1.liveDataCount * 2));
  xpBreakdown.push({
    id: 'live-findings',
    label: 'Live Telemetry & Evidence',
    amount: findingsXp,
    reason: `${params.phase1.liveDataCount} real signal/artifact point(s) via ${params.phase1.probeSource}`,
  });

  const decisionXp =
    customQualityPenalty
      ? 0
      : params.decision.quality === 'optimal'
        ? 14
        : params.decision.quality === 'standard'
          ? 8
          : 3;
  xpBreakdown.push({
    id: 'tactical-decision',
    label: `Tactical Response (${params.decision.quality})`,
    amount: decisionXp,
    reason: params.decision.label,
  });

  if (customBonusXp > 0) {
    xpBreakdown.push({
      id: 'hands-on-input',
      label: 'Hands-On Operator Verification',
      amount: customBonusXp,
      reason: workspaceEffectApplied ?? 'Verified custom operator payload',
    });
  }

  const masteryBeforeInfo = getSkillMasteryRank(params.currentSkillMasteryPoints);
  const masteryBonusXp = (masteryBeforeInfo.rank - 1) * 3;
  if (masteryBonusXp > 0) {
    xpBreakdown.push({
      id: 'mastery-bonus',
      label: `Skill Mastery Rank ${masteryBeforeInfo.rank}`,
      amount: masteryBonusXp,
      reason: `${masteryBeforeInfo.title} proficiency dividend`,
    });
  }

  const wasRepeatedSkill = Boolean(params.lastSkillId && params.lastSkillId === params.skill.id);
  const nextStreak = wasRepeatedSkill
    ? 1
    : outcome === 'Partial'
      ? 0
      : Math.min(8, params.currentStreak + 1);

  if (!wasRepeatedSkill && nextStreak >= 2) {
    const streakBonus = Math.min(12, nextStreak * 2);
    xpBreakdown.push({
      id: 'rotation-streak',
      label: `Field Rotation Streak (x${nextStreak})`,
      amount: streakBonus,
      reason: 'Rotated distinct operations without repeating back-to-back',
    });
  }

  const rawTotal = xpBreakdown.reduce((sum, line) => sum + line.amount, 0);
  let totalXp = rawTotal;
  if (wasRepeatedSkill) {
    const repeatCut = -Math.floor(rawTotal * 0.45);
    xpBreakdown.push({
      id: 'repeat-decay',
      label: 'Back-to-Back Repeat Adjustment',
      amount: repeatCut,
      reason: 'Rotate across different field operations for 100% XP yield',
    });
    totalXp = Math.max(8, rawTotal + repeatCut);
  }

  const domainXpGained: DomainXpMap = { analysis: 0, wireless: 0, defense: 0 };
  domainXpGained[blueprint.domainTrack] = Math.max(8, Math.round(totalXp * 0.75));
  // Small cross-training spill so every thorough operation builds rounded capability
  const secondaryTrack: SkillDomainTrack =
    blueprint.domainTrack === 'analysis'
      ? 'defense'
      : blueprint.domainTrack === 'wireless'
        ? 'analysis'
        : 'analysis';
  domainXpGained[secondaryTrack] = Math.max(2, Math.round(totalXp * 0.25));

  const masteryGain = grade === 'S' ? 2 : grade === 'A' || grade === 'B' ? 1 : 0;
  const nextSkillMasteryPoints = params.currentSkillMasteryPoints + masteryGain;
  const masteryAfterInfo = getSkillMasteryRank(nextSkillMasteryPoints);

  const bondGained = grade === 'S' ? 7 : grade === 'A' ? 5 : grade === 'B' ? 4 : 2;
  const happinessDelta = grade === 'C' ? -2 : grade === 'S' ? 6 : 4;
  const energySpent = params.skill.energyCost;
  const elapsedMs = Math.max(250, completedAtMs - params.phase1.startedAtMs);

  const endResultSummary = `Grade ${grade} (${outcome}) · ${params.phase1.summaryLine} Decision: ${params.decision.label}.`;

  allEvents.push({
    id: `ev-tally-${completedAtMs}`,
    phase: 'tally',
    timestamp: ts,
    title: `Tally Delivered: Grade ${grade} (+${totalXp} XP)`,
    detail: `Awarded +${totalXp} XP, +${bondGained} Bond, +${domainXpGained[blueprint.domainTrack]} ${blueprint.domainTrack} domain XP.`,
    status: grade === 'C' ? 'flagged' : 'verified',
    metricValue: `+${totalXp} XP`,
  });

  const receipt: OperationTallyReceipt = {
    id: `op-${completedAtMs}-${params.skill.id}`,
    companionId: params.companionId,
    skillId: params.skill.id,
    skillName: params.skill.name,
    domainTrack: blueprint.domainTrack,
    stage: params.stage,
    stageTitle: params.stageTitle,
    grade,
    outcome,
    elapsedMs,
    accuracyPercent: perf.accuracyPercent,
    successRatePercent: perf.successRatePercent,
    decisionLabel: params.decision.label,
    decisionQuality: params.decision.quality,
    events: allEvents,
    xpBreakdown,
    totalXp,
    bondGained,
    energySpent,
    happinessDelta,
    domainXpGained,
    skillMasteryBefore: masteryBeforeInfo.rank,
    skillMasteryAfter: masteryAfterInfo.rank,
    wasRepeatedSkill,
    streakCount: nextStreak,
    timestamp: ts,
    endResultSummary,
    workspaceEffectApplied,
  };

  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const nextVitals: CompanionVitals = {
    energy: clamp(params.vitals.energy - energySpent, 0, 100),
    happiness: clamp(params.vitals.happiness + happinessDelta, 0, 100),
    bond: clamp(params.vitals.bond + bondGained, 0, 100),
  };

  const skillRunRecord: SkillRunRecord = {
    id: receipt.id,
    companionId: params.companionId,
    skillId: params.skill.id,
    skillName: params.skill.name,
    stage: params.stage,
    stageTitle: params.stageTitle,
    executionTimeMs: perf.executionTimeMs,
    accuracyPercent: perf.accuracyPercent,
    successRatePercent: perf.successRatePercent,
    outcome,
    outputSummary: endResultSummary,
    timestamp: ts,
    xpEarned: totalXp,
    wasRepeatedSkill,
  };

  return {
    receipt,
    nextVitals,
    nextStreak,
    nextSkillMasteryPoints,
    skillRunRecord,
  };
}

/**
 * Evaluates deep evolution readiness including Earned XP, Bond, Actionable Field Ops,
 * High-Grade (A/S) Verified Results, Primary Domain Level, and Tier 2+ Gear.
 */
export function evaluateDeepEvolutionReadiness(params: {
  profile: CompanionProfile;
  currentStage: EvolutionStageNumber;
  xp: number;
  bond: number;
  successfulSkillRuns: number;
  highGradeOpsCount: number;
  domainXp: DomainXpMap;
  equippedTier2GearCount: number;
  evolutionPoints?: number;
}): DeepEvolutionReadiness {
  const nextStage =
    params.profile.evolutionStages.find((s) => s.stage === params.currentStage + 1) ?? null;
  const evolutionPoints = Math.max(0, Math.floor(params.evolutionPoints ?? 0));

  if (!nextStage) {
    return {
      nextStage: null,
      canEvolve: false,
      checks: [],
      completedPercent: 100,
      evolutionPoints,
      requiredEvolutionPoints: 0,
      ctfSurgeReady: false,
    };
  }

  const primaryTrack: SkillDomainTrack =
    params.profile.id === 'platygotchi'
      ? 'wireless'
      : params.profile.id === 'koalagotchi' ||
          params.profile.id === 'dingogotchi' ||
          params.profile.id === 'echidnagotchi'
        ? 'analysis'
        : 'defense';
  const primaryDomain = calculateDomainLevel(primaryTrack, params.domainXp[primaryTrack]);
  const requiredDomainLevel = Math.min(6, nextStage.stage);
  const requiredHighGradeOps = Math.max(1, Math.floor(nextStage.minSuccessfulSkills * 0.5));

  const checks: DeepEvolutionGate[] = [
    {
      id: 'xp',
      label: 'Earned XP',
      current: Math.floor(params.xp),
      required: nextStage.minXp,
      met: params.xp >= nextStage.minXp,
      actionHint: 'Run actionable operations below',
      actionTarget: 'operations',
    },
    {
      id: 'bond',
      label: 'Companion Bond',
      current: Math.floor(params.bond),
      required: nextStage.minBond,
      met: params.bond >= nextStage.minBond,
      actionHint: 'Feed, spar, or complete Grade A/S ops',
      actionTarget: 'care',
    },
    {
      id: 'skills',
      label: 'Field Operations Completed',
      current: params.successfulSkillRuns,
      required: nextStage.minSuccessfulSkills,
      met: params.successfulSkillRuns >= nextStage.minSuccessfulSkills,
      actionHint: 'Launch & finish real operations',
      actionTarget: 'operations',
    },
    {
      id: 'grade_a_ops',
      label: 'Grade A / S Tallies',
      current: params.highGradeOpsCount,
      required: requiredHighGradeOps,
      met: params.highGradeOpsCount >= requiredHighGradeOps,
      actionHint: 'Pick optimal tactical actions for Grade A/S',
      actionTarget: 'operations',
    },
    {
      id: 'domain_level',
      label: `${primaryDomain.label} Rank`,
      current: primaryDomain.level,
      required: requiredDomainLevel,
      met: primaryDomain.level >= requiredDomainLevel,
      actionHint: `Earn ${primaryDomain.label} XP via ops`,
      actionTarget: 'operations',
    },
  ];

  if (nextStage.minTier2Gear > 0) {
    checks.push({
      id: 'gear',
      label: 'Tier 2+ Gear Equipped',
      current: params.equippedTier2GearCount,
      required: nextStage.minTier2Gear,
      met: params.equippedTier2GearCount >= nextStage.minTier2Gear,
      actionHint: 'Equip upgraded modules in Gear Bay',
      actionTarget: 'gear',
    });
  }

  const metCount = checks.filter((c) => c.met).length;
  const completedPercent = Math.round((metCount / checks.length) * 100);
  const requiredEvolutionPoints = STAGE_EVOLUTION_POINTS_THRESHOLD[nextStage.stage] ?? 60;
  const classicReady = checks.every((c) => c.met);
  const ctfSurgeReady =
    !classicReady &&
    params.xp >= nextStage.minXp &&
    params.bond >= nextStage.minBond &&
    evolutionPoints >= requiredEvolutionPoints;

  return {
    nextStage,
    canEvolve: classicReady || ctfSurgeReady,
    checks,
    completedPercent: ctfSurgeReady ? 100 : completedPercent,
    evolutionPoints,
    requiredEvolutionPoints,
    ctfSurgeReady,
  };
}
