import { COMPANION_PROFILES, type CompanionId, type CompanionProfile } from '../data/seedData.ts';
import type { CompanionVitals } from './tamagotchiEngine.ts';

export type CyberDiscipline = 'red-team' | 'blue-team' | 'ethical-hacker';
export type CyberHatLens = 'purple-mentor' | 'red-team' | 'blue-team' | 'ethical-hacker';
export type MemoryCategory = 'bond' | 'tactical' | 'milestone' | 'preference' | 'red-team' | 'blue-team' | 'ethical-hacker';
export const CYBER_BOND_STORAGE_KEY = 'platypi_cyber_bond_state_v1';
export type CyberDrillDifficulty = 'Foundational' | 'Practitioner' | 'Elite';
export type BondRitualId = 'favorite-treat' | 'purple-spar' | 'neural-checkin' | 'field-debrief';

export interface CyberIqProfile {
  red: number;
  blue: number;
  ethical: number;
}

export interface CompanionMemoryEntry {
  id: string;
  text: string;
  category: MemoryCategory;
  createdAt: string;
}

export interface BondRitualReceipt {
  id: string;
  ritualId: BondRitualId;
  ritualLabel: string;
  timestamp: string;
  bondDelta: number;
  xpDelta: number;
  iqSummary: string;
  companionReply: string;
}

export interface CompanionChatTurn {
  id?: string;
  role: 'operator' | 'companion';
  hatLens?: CyberHatLens;
  title?: string;
  text: string;
  code?: string;
  shellLabel?: string;
  engineLabel?: string;
  timestamp: string;
}

export interface CyberBondWorkspaceState {
  operatorCallsign: string;
  activeHatLens: Record<CompanionId, CyberHatLens>;
  cyberIq: Record<CompanionId, CyberIqProfile>;
  bondMemories: Record<CompanionId, CompanionMemoryEntry[]>;
  completedDrillIds: Record<CompanionId, string[]>;
  drillProgress: Record<string, number>; // key: `${companionId}:${drillId}` -> current stage index
  learnedCodex: Record<CompanionId, string[]>;
  bondStreaks: Record<CompanionId, number>;
  ritualLogs: Record<CompanionId, BondRitualReceipt[]>;
  conversationHistory: Record<CompanionId, CompanionChatTurn[]>;
}

export interface BondTierInfo {
  tier: 1 | 2 | 3 | 4 | 5;
  title: string;
  summary: string;
  minBond: number;
  iqBonusPercent: number;
  nextTierTitle: string | null;
  nextTierRequirement: string;
  progressPercent: number;
}

export interface CyberRankInfo {
  rank: 1 | 2 | 3 | 4 | 5;
  title: string;
  xp: number;
  nextRankXp: number | null;
  progressPercent: number;
}

export interface DrillStage {
  stageNumber: number;
  title: string;
  scenario: string;
  question: string;
  options: Array<{
    id: string;
    label: string;
  }>;
  correctOptionId: string;
}

export interface CyberIntelligenceDrill {
  id: string;
  discipline: CyberDiscipline;
  difficulty: CyberDrillDifficulty;
  mitreOrOwaspRef: string;
  title: string;
  scenario: string;
  telemetrySnippet: string;
  stages: DrillStage[];
  question: string;
  options: Array<{
    id: string;
    label: string;
  }>;
  correctOptionId: string;
  redTeamPerspective: string;
  blueTeamDefense: string;
  ethicalTakeaway: string;
  codexTitle: string;
  recommendedCompanions: CompanionId[];
  baseXp: number;
  baseIq: number;
  baseBond: number;
}

export interface BondRitualDefinition {
  id: BondRitualId;
  label: string;
  shortDesc: string;
  cooldownMs: number;
  energyDelta: number;
  minEnergyRequired: number;
  happinessDelta: number;
  bondDelta: number;
  xpDelta: number;
  iqGains: Partial<CyberIqProfile>;
}

export interface CompanionIntelligenceContextPayload {
  companionId: CompanionId;
  operatorCallsign: string;
  hatLens: CyberHatLens;
  bondScore: number;
  bondTier: number;
  bondTierTitle: string;
  overallIq: number;
  cyberIq: CyberIqProfile;
  learnedCodex: string[];
  memories: Array<{ category: MemoryCategory; text: string }>;
  recentTurns: Array<{ role: 'operator' | 'companion'; text: string }>;
  squadContext?: any;
}

export const HAT_LENS_META: Record<
  CyberHatLens,
  { label: string; shortLabel: string; badgeColor: string; description: string; starterPrompts: string[] }
> = {
  'purple-mentor': {
    label: 'Purple Mentor Lens',
    shortLabel: 'Purple',
    badgeColor: 'text-[#E879F9] bg-[#E879F9]/15 border-[#E879F9]/30',
    description: 'Unified Red Team offensive empathy paired with Blue Team defense and Ethical hardening.',
    starterPrompts: [
      'Explain how our active lab posture balances Red and Blue intelligence.',
      'Walk through a combined MITRE ATT&CK and defense hardening strategy.',
    ],
  },
  'red-team': {
    label: 'Red Team Adversary Lens',
    shortLabel: 'Red Team',
    badgeColor: 'text-[#F87171] bg-[#F87171]/15 border-[#F87171]/30',
    description: 'Authorized adversary emulation, MITRE ATT&CK TTPs, and payload bypass testing.',
    starterPrompts: [
      'What are key telemetry indicators for Kerberoasting (T1558)?',
      'Explain Living-off-the-Land (LOTL) detection lineage.',
    ],
  },
  'blue-team': {
    label: 'Blue Team SOC Lens',
    shortLabel: 'Blue Team',
    badgeColor: 'text-[#5EEAD4] bg-[#5EEAD4]/15 border-[#5EEAD4]/30',
    description: 'Detection engineering, Wireshark packet capture, Sigma rules, and DFIR incident triage.',
    starterPrompts: [
      'Give me a tshark display filter to hunt DNS tunneling.',
      'What is the RFC 3227 order of volatility for host forensics?',
    ],
  },
  'ethical-hacker': {
    label: 'Ethical Hacker Lens',
    shortLabel: 'Ethical Hacker',
    badgeColor: 'text-[#FBBF24] bg-[#FBBF24]/15 border-[#FBBF24]/30',
    description: 'Rules of Engagement (RoE), OWASP API Top 10, CVSS triage, and responsible disclosure.',
    starterPrompts: [
      'How do we verify BOLA/IDOR protection in API test endpoints?',
      'Explain SSRF egress filtering and IMDSv2 hardening.',
    ],
  },
};

export const BOND_RITUALS: BondRitualDefinition[] = [
  {
    id: 'favorite-treat',
    label: 'Send Companion Treat',
    shortDesc: 'Recharge tactical energy and boost bond trust with their favorite cybersecurity snack.',
    cooldownMs: 30_000,
    energyDelta: 16,
    minEnergyRequired: 0,
    happinessDelta: 12,
    bondDelta: 6,
    xpDelta: 12,
    iqGains: {},
  },
  {
    id: 'purple-spar',
    label: 'Purple Team Sparring Drill',
    shortDesc: 'Simulate a quick Red-vs-Blue tabletop scenario together to sharpen Cyber IQ.',
    cooldownMs: 60_000,
    energyDelta: -12,
    minEnergyRequired: 25,
    happinessDelta: 8,
    bondDelta: 7,
    xpDelta: 24,
    iqGains: { red: 8, blue: 8, ethical: 6 },
  },
  {
    id: 'neural-checkin',
    label: 'Neural Sync Check-In',
    shortDesc: 'Review saved operator memories and calibrate AI mentor personality tone.',
    cooldownMs: 45_000,
    energyDelta: 4,
    minEnergyRequired: 10,
    happinessDelta: 10,
    bondDelta: 5,
    xpDelta: 14,
    iqGains: { ethical: 8 },
  },
  {
    id: 'field-debrief',
    label: 'Co-Op After-Action Debrief',
    shortDesc: 'Review your active lens lessons together and lock key cyber patterns into memory.',
    cooldownMs: 45_000,
    energyDelta: -4,
    minEnergyRequired: 10,
    happinessDelta: 6,
    bondDelta: 8,
    xpDelta: 16,
    iqGains: { red: 10, blue: 10, ethical: 10 },
  },
];

const RAW_DRILLS: Omit<CyberIntelligenceDrill, 'stages'>[] = [
  // RED TEAM (Authorized Adversary Emulation & Purple-Team Modeling)
  {
    id: 'rt-kerberoast-t1558',
    discipline: 'red-team',
    difficulty: 'Practitioner',
    mitreOrOwaspRef: 'MITRE ATT&CK T1558.003',
    title: 'Kerberoasting TGS Anomaly & Purple-Team Validation',
    scenario:
      'During an authorized Purple Team lab exercise, the Red Team emulates T1558.003 (Kerberoasting) to test whether your SOC spots unusual Kerberos service ticket requests.',
    telemetrySnippet:
      'WinEvent 4769 | Account: lab_user04 | Service: MSSQLSvc/db01.lab.local | TicketEncryptionType: 0x17 (RC4-HMAC) | Burst: 19 SPNs in 4 seconds',
    question:
      'What single telemetry signature best differentiates Kerberoasting emulation from normal user ticket requests, and what is the strongest architectural fix?',
    options: [
      {
        id: 'a',
        label: 'A single non-admin workstation requesting many TGS tickets with RC4 (0x17) encryption; harden by migrating services to gMSAs with AES-256.',
      },
      {
        id: 'b',
        label: 'Any outbound TCP port 443 HTTPS traffic from a domain controller; harden by disabling TLS 1.3.',
      },
      {
        id: 'c',
        label: 'Normal ICMP echo replies on the local subnet; harden by blocking all ping packets.',
      },
    ],
    correctOptionId: 'a',
    redTeamPerspective:
      'Authorized Red Teams query Active Directory SPNs (a normal read-only LDAP operation) and request TGS tickets hoping service accounts still allow weak RC4 (0x17) encryption and human-chosen passwords.',
    blueTeamDefense:
      'Alert on Windows Event ID 4769 where TicketEncryptionType == 0x17 and ServiceName != "*$" with high unique-SPN velocity per user; eliminate weak service passwords via Group Managed Service Accounts (gMSAs) and enforce AES-256.',
    ethicalTakeaway:
      'Always limit AD emulation strictly to designated lab domains or written RoE test accounts—never touch production service tickets without explicit sign-off.',
    codexTitle: 'T1558.003 Kerberoasting Detection & gMSA Defense',
    recommendedCompanions: ['dingogotchi', 'echidnagotchi', 'gatorgotchi'],
    baseXp: 34,
    baseIq: 42,
    baseBond: 4,
  },
  {
    id: 'rt-lotl-t1059',
    discipline: 'red-team',
    difficulty: 'Foundational',
    mitreOrOwaspRef: 'MITRE ATT&CK T1059.001',
    title: 'Living-off-the-Land (LOTL) Command-Line Emulation',
    scenario:
      'Your cyber pet is helping design a safe Red Team atomic test to verify whether endpoint monitoring catches built-in administrative interpreter abuse rather than only known malware hashes.',
    telemetrySnippet:
      'Sysmon Event 1 | ParentImage: winword.exe | Image: powershell.exe | CommandLine: powershell.exe -NoProfile -WindowStyle Hidden -EncodedCommand ...',
    question:
      'Why do mature Red Teams test Living-off-the-Land (LOTL) behaviors, and how should Blue Teams validate visibility?',
    options: [
      {
        id: 'a',
        label: 'Built-in signed binaries bypass static file-hash allowlists; validate visibility with Sysmon Event ID 1 parent-child lineage + PowerShell Event ID 4104 Script Block Logging.',
      },
      {
        id: 'b',
        label: 'LOTL binaries never write to process memory, so antivirus logs are the only useful telemetry.',
      },
      {
        id: 'c',
        label: 'Deleting PowerShell completely from Windows Server without testing breaks nothing and removes all risk.',
      },
    ],
    correctOptionId: 'a',
    redTeamPerspective:
      'Because signed OS binaries (PowerShell, certutil, wmic, bash) already live on the host, adversary emulators test whether defenders detect suspicious parent-child process trees and obfuscated flags.',
    blueTeamDefense:
      'Enable PowerShell Script Block Logging (Event ID 4104), Command Line Process Auditing (4688), Sysmon Event ID 1, and Constrained Language Mode / WDAC policies.',
    ethicalTakeaway:
      'Use harmless canary strings (e.g., echoing a benign marker) during Purple Team LOTL tests so SOC alerts trigger cleanly with zero operational impact.',
    codexTitle: 'T1059 LOTL Process Lineage & Script Block Telemetry',
    recommendedCompanions: ['gatorgotchi', 'wombatgotchi', 'platygotchi'],
    baseXp: 30,
    baseIq: 38,
    baseBond: 4,
  },
  {
    id: 'rt-lateral-smb-t1021',
    discipline: 'red-team',
    difficulty: 'Elite',
    mitreOrOwaspRef: 'MITRE ATT&CK T1021.002',
    title: 'Lateral Movement Blast-Radius Audit (SMB / Admin Shares)',
    scenario:
      'In a tabletop Purple Team review, a single compromised developer laptop can reach TCP/445 on 40 peer workstations in the same flat subnet.',
    telemetrySnippet:
      'Firewall Audit: Workstation-Subnet (10.20.4.0/24) -> TCP/445 & TCP/3389 ALLOWED workstation-to-workstation | Local Admin Password: Shared static hash',
    question:
      'Which combination most effectively collapses lateral movement blast radius from an adversary-emulation perspective?',
    options: [
      {
        id: 'a',
        label: 'Enforce host-firewall blocking of peer-to-peer SMB/RDP (TCP 445/3389), deploy Windows LAPS for unique local admin passwords, and require SMB signing.',
      },
      {
        id: 'b',
        label: 'Rename the Administrator account on every workstation while keeping the same shared password and open TCP/445.',
      },
      {
        id: 'c',
        label: 'Hide SSID broadcasts on the office Wi-Fi router and leave workstation subnets unsegmented.',
      },
    ],
    correctOptionId: 'a',
    redTeamPerspective:
      'Flat workstation-to-workstation SMB access plus reused local administrator credentials turns one phishing foothold into rapid fleet-wide compromise.',
    blueTeamDefense:
      'Deploy Windows LAPS (unique rotating local admin credentials), block workstation-to-workstation TCP/445 & 3389 via host firewall, enforce SMB signing, and monitor Event ID 5140/4624 Type 3 anomalies.',
    ethicalTakeaway:
      'Measuring blast radius through architecture review and read-only firewall posture checks proves risk without ever touching peer machines.',
    codexTitle: 'T1021.002 Lateral Movement Containment & LAPS',
    recommendedCompanions: ['gatorgotchi', 'echidnagotchi', 'dingogotchi'],
    baseXp: 38,
    baseIq: 46,
    baseBond: 5,
  },
  {
    id: 'rt-wifi-pmf-audit',
    discipline: 'red-team',
    difficulty: 'Foundational',
    mitreOrOwaspRef: 'IEEE 802.11w / WPA3-SAE',
    title: 'Authorized Wireless Lab Audit: Management Frame Protection',
    scenario:
      'You are auditing your own lab Wi-Fi access point with Platygotchi using passive beacon inspection in Wireshark.',
    telemetrySnippet:
      'tshark -r lab_wifi.pcap -Y "wlan.fc.type_subtype == 0x08" -T fields -e wlan.ssid -e wlan.rsn.capabilities.mfpr -e wlan.rsn.akms.type\nOutbackLab | mfpr=0 | akm=2 (PSK)',
    question:
      'What does `mfpr=0` with `akm=2 (PSK)` tell a Red/Blue wireless auditor, and how should you harden the AP?',
    options: [
      {
        id: 'a',
        label: 'Protected Management Frames (802.11w) are not required and WPA2-PSK is in use; upgrade the AP to WPA3-SAE (AKM 8) with PMF Required (`mfpr=1`).',
      },
      {
        id: 'b',
        label: 'The access point is already using enterprise RADIUS mutual TLS and needs no changes.',
      },
      {
        id: 'c',
        label: 'MAC address filtering alone encrypts management frames and prevents spoofing.',
      },
    ],
    correctOptionId: 'a',
    redTeamPerspective:
      'Without 802.11w Management Frame Protection (`mfpr=1`), legacy WPA2 management frames are unauthenticated and susceptible to spoofed disconnect/downgrade interference in threat models.',
    blueTeamDefense:
      'Migrate personal and lab SSIDs to WPA3-Personal (SAE, AKM 8) which mandates 802.11w PMF, verify `wlan.rsn.capabilities.mfpr == 1` passively in Wireshark, and disable legacy TKIP/WEP.',
    ethicalTakeaway:
      'Passive beacon capture on your own lab AP gives 100% visibility into cryptographic posture without transmitting a single disruptive packet.',
    codexTitle: '802.11w PMF & WPA3-SAE Passive Wireless Auditing',
    recommendedCompanions: ['platygotchi', 'koalagotchi'],
    baseXp: 30,
    baseIq: 38,
    baseBond: 4,
  },

  // BLUE TEAM (SOC Detection, Wireshark, Sigma & DFIR)
  {
    id: 'bt-dns-tunnel-hunt',
    discipline: 'blue-team',
    difficulty: 'Practitioner',
    mitreOrOwaspRef: 'MITRE ATT&CK T1071.004',
    title: 'Wireshark & Sigma Hunting for DNS Tunneling',
    scenario:
      'Your lab DNS resolver shows a sudden spike in unique subdomain queries to an unfamiliar domain from a single internal host.',
    telemetrySnippet:
      'DNS Query (TXT): 7a9f3c1e8b4d20a1f6e3c9b2a4d8e1f0.4c2a9b1e.sync-cdn-lab.example | 420 unique labels / 60s | NXDOMAIN ratio: 4%',
    question:
      'Which Blue Team detection strategy catches DNS tunneling reliably without drowning analysts in false positives?',
    options: [
      {
        id: 'a',
        label: 'Track high Shannon entropy + long subdomain label length (>45 chars) + high unique-subdomain cardinality per base domain (especially TXT/NULL/CNAME), paired with `tshark` DNS field extraction.',
      },
      {
        id: 'b',
        label: 'Block UDP port 53 completely on the internal DNS forwarder for all hosts.',
      },
      {
        id: 'c',
        label: 'Alert on every single A-record lookup to any .com domain.',
      },
    ],
    correctOptionId: 'a',
    redTeamPerspective:
      'Covert C2 channels sometimes encode hex/base32 data inside DNS subdomain labels because DNS egress is often left unfiltered when HTTP/HTTPS proxies are strict.',
    blueTeamDefense:
      'Inspect with `tshark -r capture.pcap -Y "dns.qry.name.len > 50 || dns.qry.type == 16" -T fields -e ip.src -e dns.qry.name`, enforce internal recursive DNS-only egress (block direct client UDP/53 out), and deploy RPZ/DNS filtering.',
    ethicalTakeaway:
      'Always anonymize user hostnames when sharing lab DNS PCAPs for collaborative SOC training.',
    codexTitle: 'T1071.004 DNS Tunneling Entropy & tshark Hunting',
    recommendedCompanions: ['platygotchi', 'dingogotchi', 'gatorgotchi'],
    baseXp: 34,
    baseIq: 42,
    baseBond: 4,
  },
  {
    id: 'bt-sigma-encoded-ps',
    discipline: 'blue-team',
    difficulty: 'Foundational',
    mitreOrOwaspRef: 'Sigma / Detection Engineering',
    title: 'Resilient Sigma Rule Engineering (Pyramid of Pain)',
    scenario:
      'A junior analyst wrote a detection rule matching only a single SHA-256 hash of a test script. Changing one comment character broke the alert.',
    telemetrySnippet:
      'Pyramid of Pain: Hash Values (Trivial) -> IP Addresses -> Domain Names -> Network/Host Artifacts -> Tools -> TTPs (Tough)',
    question:
      'How should a Blue Team engineer upgrade a fragile hash-only alert into a durable Sigma behavioral rule?',
    options: [
      {
        id: 'a',
        label: 'Match invariant TTP telemetry: suspicious parent-child process lineage, obfuscated command flags, and unexpected network/script-block behaviors rather than static file hashes.',
      },
      {
        id: 'b',
        label: 'Add MD5 and SHA-1 hashes of the same file alongside SHA-256.',
      },
      {
        id: 'c',
        label: 'Raise the SIEM alert threshold so it only fires after 10,000 events.',
      },
    ],
    correctOptionId: 'a',
    redTeamPerspective:
      'Changing a file hash takes 1 second; changing core operational TTPs forces an adversary to rebuild entire workflows and exposes them to behavioral detections.',
    blueTeamDefense:
      'Author Sigma rules targeting MITRE ATT&CK TTPs (e.g., process creation lineage + suspicious CLI patterns + exclusion lists for known IT admin automation) and validate them regularly with Purple Team drills.',
    ethicalTakeaway:
      'Document false-positive tuning criteria inside every Sigma rule so SOC teams maintain high signal-to-noise trust.',
    codexTitle: 'Pyramid of Pain & Behavioral Sigma Rule Design',
    recommendedCompanions: ['gatorgotchi', 'wombatgotchi'],
    baseXp: 30,
    baseIq: 38,
    baseBond: 4,
  },
  {
    id: 'bt-dfir-order-volatility',
    discipline: 'blue-team',
    difficulty: 'Elite',
    mitreOrOwaspRef: 'RFC 3227 / DFIR Forensics',
    title: 'DFIR Order of Volatility & Chain of Custody',
    scenario:
      'Wombatgotchi flags a suspected in-memory anomaly on a Linux lab server. An excited teammate suggests immediately pulling the power cord to "stop it fast."',
    telemetrySnippet:
      'Host: lab-app-02 (Linux) | Active memory-only process + open ephemeral sockets | No disk binary present',
    question:
      'Following RFC 3227 DFIR best practices, what is the right sequence to preserve forensic evidence safely?',
    options: [
      {
        id: 'a',
        label: 'Isolate the host at the network layer first, capture volatile RAM and active network/process state before disk imaging, and record SHA-256 hashes with timestamps for chain of custody.',
      },
      {
        id: 'b',
        label: 'Pull the power cord immediately so RAM is wiped and then run a live antivirus scan on reboot.',
      },
      {
        id: 'c',
        label: 'Modify /etc/passwd and delete suspicious /tmp files directly on the live disk before taking any snapshot.',
      },
    ],
    correctOptionId: 'a',
    redTeamPerspective:
      'Memory-resident implants and ephemeral C2 sockets disappear the instant power is cut, blinding investigators to root cause and initial entry vector.',
    blueTeamDefense:
      'Contain via network isolation (EDR quarantine or switch VLAN), acquire volatile artifacts in order (registers/cache -> RAM -> network connections/running processes -> disk -> logs), and compute SHA-256 manifests.',
    ethicalTakeaway:
      'Preserving an unbroken SHA-256 chain of custody ensures findings stand up to engineering post-mortems and legal compliance.',
    codexTitle: 'RFC 3227 Order of Volatility & SHA-256 Chain of Custody',
    recommendedCompanions: ['wombatgotchi', 'gatorgotchi'],
    baseXp: 38,
    baseIq: 46,
    baseBond: 5,
  },
  {
    id: 'bt-ble-tracker-triage',
    discipline: 'blue-team',
    difficulty: 'Foundational',
    mitreOrOwaspRef: 'BLE Privacy / GATT Hygiene',
    title: 'BLE Advertising Privacy & Unknown Tracker Triage',
    scenario:
      'Koalagotchi inspects Bluetooth LE advertising captures from your personal lab desk and notices both rotating devices and one fixed public MAC advertising every 2 seconds.',
    telemetrySnippet:
      'BLE Adv | Device A: TxAdd=1 (Random RPA, rotates every 15m) | Device B: TxAdd=0 (Static Public MAC, CompanyID 0x004C, persistent across 3 locations)',
    question:
      'How do Blue Team privacy analysts distinguish normal BLE privacy hygiene from a persistent tracking beacon?',
    options: [
      {
        id: 'a',
        label: 'Modern BLE devices rotate Resolvable Private Addresses (RPAs) to resist tracking; a persistent static beacon following across distinct physical locations warrants safety verification via OS unknown-tracker alerts.',
      },
      {
        id: 'b',
        label: 'Every device with a Random Private Address (TxAdd=1) is malicious by definition.',
      },
      {
        id: 'c',
        label: 'Turning off Wi-Fi also disables Bluetooth Low Energy hardware radios automatically.',
      },
    ],
    correctOptionId: 'a',
    redTeamPerspective:
      'Static unrotated MAC addresses or predictable GATT manufacturer payloads allow passive correlation of device presence over time.',
    blueTeamDefense:
      'Verify OS unknown-tracker notifications (Android/iOS DULT standard), keep BLE privacy address rotation enabled, and audit paired GATT devices periodically.',
    ethicalTakeaway:
      'Only inspect BLE telemetry in your own workspace for personal privacy defense and protocol education.',
    codexTitle: 'BLE Resolvable Private Addresses & Tracker Triage',
    recommendedCompanions: ['koalagotchi', 'platygotchi', 'gatorgotchi'],
    baseXp: 30,
    baseIq: 38,
    baseBond: 4,
  },

  // ETHICAL HACKING (Authorized Recon, OWASP AppSec, CVSS & Responsible Disclosure)
  {
    id: 'eh-roe-scope-guard',
    discipline: 'ethical-hacker',
    difficulty: 'Foundational',
    mitreOrOwaspRef: 'PTES / Rules of Engagement',
    title: 'Rules of Engagement (RoE) & Scope Boundary Verification',
    scenario:
      'You are hired for an authorized web assessment of `staging.acme-lab.example` (203.0.113.20). During passive DNS review, you also notice a third-party SaaS subdomain hosted on a shared CDN.',
    telemetrySnippet:
      'Signed RoE Scope: staging.acme-lab.example (203.0.113.20 ONLY) | Out-of-Scope: *.thirdparty-saas.example, production DBs, DoS testing',
    question:
      'What is the mandatory ethical-hacker action when discovering an interesting host outside the written RoE scope?',
    options: [
      {
        id: 'a',
        label: 'Do NOT scan or probe the out-of-scope host; note the passive observation for the client contact and wait for explicit written scope amendment before touching it.',
      },
      {
        id: 'b',
        label: 'Run a quick port scan on the third-party SaaS host anyway to be thorough and surprise the client.',
      },
      {
        id: 'c',
        label: 'Post the subdomain details on social media to warn users immediately.',
      },
    ],
    correctOptionId: 'a',
    redTeamPerspective:
      'Staying inside legal authorization is what separates elite professional security engineers from unauthorized intruders.',
    blueTeamDefense:
      'Maintain an up-to-date asset inventory and clear VDP/bug-bounty `security.txt` policy so ethical researchers always know exact boundaries and reporting channels.',
    ethicalTakeaway:
      'Written authorization + strict scope allowlists + emergency stop contacts are non-negotiable foundations of ethical hacking.',
    codexTitle: 'PTES Rules of Engagement & Scope Discipline',
    recommendedCompanions: ['echidnagotchi', 'dingogotchi'],
    baseXp: 30,
    baseIq: 38,
    baseBond: 4,
  },
  {
    id: 'eh-owasp-bola-idor',
    discipline: 'ethical-hacker',
    difficulty: 'Practitioner',
    mitreOrOwaspRef: 'OWASP API1:2023 (BOLA / IDOR)',
    title: 'Auditing Broken Object Level Authorization (BOLA / IDOR)',
    scenario:
      'In your authorized staging app, `GET /api/v1/invoices/1042` checks that the caller has a valid JWT, but returns another test tenant\'s invoice when the numeric ID is incremented to `1043`.',
    telemetrySnippet:
      'GET /api/v1/invoices/1043 | Authorization: Bearer <TestUserA_JWT> -> HTTP 200 OK { "ownerId": "TestUserB", "amount": 420.00 }',
    question:
      'Why did JWT authentication fail to stop this bug, and what is the proper server-side remediation?',
    options: [
      {
        id: 'a',
        label: 'Authentication proves identity, not resource ownership; enforce server-side authorization (`WHERE id = $1 AND owner_id = req.user.id`) on every object query and prefer unguessable UUIDs as defense-in-depth.',
      },
      {
        id: 'b',
        label: 'Base64-encode the numeric invoice ID in the URL so users cannot read the number easily.',
      },
      {
        id: 'c',
        label: 'Hide the invoice button in the React frontend UI while keeping the same API endpoint unchanged.',
      },
    ],
    correctOptionId: 'a',
    redTeamPerspective:
      'BOLA/IDOR is the #1 API vulnerability because developers often validate login tokens at middleware level but forget object-level ownership checks in the database query.',
    blueTeamDefense:
      'Enforce centralized tenant/owner scoping in data-access layers, add automated authorization integration tests (User A requesting User B resource -> must return 403/404), and alert on sequential ID enumeration spikes.',
    ethicalTakeaway:
      'Always prove BOLA strictly between two test accounts you own—never read real customer records.',
    codexTitle: 'OWASP API1 BOLA/IDOR Verification & Tenant Isolation',
    recommendedCompanions: ['echidnagotchi', 'wombatgotchi'],
    baseXp: 34,
    baseIq: 42,
    baseBond: 4,
  },
  {
    id: 'eh-ssrf-cloud-meta',
    discipline: 'ethical-hacker',
    difficulty: 'Elite',
    mitreOrOwaspRef: 'OWASP A10:2021 (SSRF)',
    title: 'Server-Side Request Forgery (SSRF) & IMDSv2 Hardening',
    scenario:
      'During an authorized code review, you find a webhook preview endpoint that fetches any user-supplied URL from the backend server without validating resolved IP ranges.',
    telemetrySnippet:
      'POST /api/preview { "url": "http://169.254.169.254/latest/meta-data/" } -> Backend server fetches internal link-local cloud metadata service',
    question:
      'Which layered remediation permanently mitigates SSRF against internal services and cloud metadata endpoints?',
    options: [
      {
        id: 'a',
        label: 'Validate URL scheme (HTTPS only), resolve DNS and block private/loopback/link-local CIDRs (127.0.0.0/8, 10.0.0.0/8, 169.254.169.254) at the socket/egress proxy layer, disable unsafe redirects, and enforce IMDSv2.',
      },
      {
        id: 'b',
        label: 'Check only `if (url.includes("169.254"))` with a string filter on the client browser.',
      },
      {
        id: 'c',
        label: 'Allow all internal HTTP requests but strip HTML `<script>` tags from the response.',
      },
    ],
    correctOptionId: 'a',
    redTeamPerspective:
      'Naive string blocklists are trivially bypassed via DNS rebinding, IPv6/decimal IP encodings, or HTTP 302 redirects to internal link-local endpoints.',
    blueTeamDefense:
      'Enforce IMDSv2 (requires PUT session token header + hop limit 1), route server-side URL fetches through a hardened egress proxy that denies RFC1918/link-local IPs after DNS resolution, and apply strict allowlists.',
    ethicalTakeaway:
      'When reporting SSRF in an authorized test, prove reachability to a benign canary endpoint rather than exfiltrating live IAM credentials.',
    codexTitle: 'OWASP A10 SSRF Egress Filtering & IMDSv2 Defense',
    recommendedCompanions: ['echidnagotchi', 'dingogotchi', 'wombatgotchi'],
    baseXp: 38,
    baseIq: 46,
    baseBond: 5,
  },
  {
    id: 'eh-cvss-disclosure',
    discipline: 'ethical-hacker',
    difficulty: 'Practitioner',
    mitreOrOwaspRef: 'CVSS v3.1 / Responsible Disclosure',
    title: 'CVSS Triage & High-Signal Remediation Reporting',
    scenario:
      'You confirmed a missing Content-Security-Policy plus a reflected XSS sink on an authorized staging search page. Engineering needs a clear report to prioritize and fix it today.',
    telemetrySnippet:
      'Finding: Reflected XSS on /search?q= | Vector: AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N (CVSS 6.1 Medium) | Root Cause: Raw HTML injection',
    question:
      'What turns a raw ethical-hacking finding into a gold-standard disclosure report engineers love fixing?',
    options: [
      {
        id: 'a',
        label: 'Minimal harmless reproduction steps, exact affected endpoint/parameter, accurate CVSS rationale, root-cause explanation, and a concrete safe framework-encoding + strict CSP patch.',
      },
      {
        id: 'b',
        label: 'Inflate every minor finding to CVSS 10.0 Critical and paste a 40-page raw automated scanner dump.',
      },
      {
        id: 'c',
        label: 'Send only a screenshot with "hacked" and refuse to share remediation guidance.',
      },
    ],
    correctOptionId: 'a',
    redTeamPerspective:
      'Precision and reproducibility accelerate patch velocity; exaggerated severity scores erode engineering trust.',
    blueTeamDefense:
      'Eliminate raw HTML sinks with contextual framework auto-escaping, enforce strict nonce-based Content-Security-Policy, and add regression unit tests before closing the ticket.',
    ethicalTakeaway:
      'Great ethical hackers measure success by vulnerabilities cleanly fixed, not by dramatic screenshots.',
    codexTitle: 'CVSS v3.1 Triage & Actionable Disclosure Reporting',
    recommendedCompanions: ['echidnagotchi', 'dingogotchi', 'koalagotchi'],
    baseXp: 34,
    baseIq: 42,
    baseBond: 4,
  },
];

export const CYBER_INTELLIGENCE_DRILLS: CyberIntelligenceDrill[] = RAW_DRILLS.map((d) => ({
  ...d,
  stages: [
    {
      stageNumber: 1,
      title: 'Stage 1: Threat Identification & Telemetry',
      scenario: d.scenario,
      question: d.question,
      options: d.options,
      correctOptionId: d.correctOptionId,
    },
    {
      stageNumber: 2,
      title: 'Stage 2: Defensive Hardening & Mitigation',
      scenario: d.blueTeamDefense,
      question: 'Which operational control best hardens your architecture against this technique?',
      options: d.options,
      correctOptionId: d.correctOptionId,
    },
  ],
}));

const ALL_COMPANION_IDS: CompanionId[] = [
  'platygotchi',
  'koalagotchi',
  'gatorgotchi',
  'dingogotchi',
  'echidnagotchi',
  'wombatgotchi',
  'tassiegotchi',
  'cassogotchi',
  'netgotchi',
];

export function createInitialCyberBondState(): CyberBondWorkspaceState {
  return {
    operatorCallsign: 'Operator',
    activeHatLens: {
      platygotchi: 'purple-mentor',
      koalagotchi: 'blue-team',
      gatorgotchi: 'blue-team',
      dingogotchi: 'red-team',
      echidnagotchi: 'ethical-hacker',
      wombatgotchi: 'purple-mentor',
      tassiegotchi: 'ethical-hacker',
      cassogotchi: 'blue-team',
      netgotchi: 'blue-team',
    },
    cyberIq: {
      platygotchi: { red: 30, blue: 45, ethical: 35 },
      koalagotchi: { red: 20, blue: 50, ethical: 35 },
      gatorgotchi: { red: 25, blue: 60, ethical: 30 },
      dingogotchi: { red: 55, blue: 30, ethical: 45 },
      echidnagotchi: { red: 45, blue: 35, ethical: 60 },
      wombatgotchi: { red: 35, blue: 55, ethical: 40 },
      tassiegotchi: { red: 48, blue: 40, ethical: 65 },
      cassogotchi: { red: 50, blue: 60, ethical: 50 },
      netgotchi: { red: 50, blue: 60, ethical: 50 },
    },
    bondMemories: {
      platygotchi: [],
      koalagotchi: [],
      gatorgotchi: [],
      dingogotchi: [],
      echidnagotchi: [],
      wombatgotchi: [],
      tassiegotchi: [],
      cassogotchi: [],
      netgotchi: [],
    },
    completedDrillIds: {
      platygotchi: [],
      koalagotchi: [],
      gatorgotchi: [],
      dingogotchi: [],
      echidnagotchi: [],
      wombatgotchi: [],
      tassiegotchi: [],
      cassogotchi: [],
      netgotchi: [],
    },
    drillProgress: {},
    learnedCodex: {
      platygotchi: [],
      koalagotchi: [],
      gatorgotchi: [],
      dingogotchi: [],
      echidnagotchi: [],
      wombatgotchi: [],
      tassiegotchi: [],
      cassogotchi: [],
      netgotchi: [],
    },
    bondStreaks: {
      platygotchi: 0,
      koalagotchi: 0,
      gatorgotchi: 0,
      dingogotchi: 0,
      echidnagotchi: 0,
      wombatgotchi: 0,
      tassiegotchi: 0,
      cassogotchi: 0,
      netgotchi: 0,
    },
    ritualLogs: {
      platygotchi: [],
      koalagotchi: [],
      gatorgotchi: [],
      dingogotchi: [],
      echidnagotchi: [],
      wombatgotchi: [],
      tassiegotchi: [],
      cassogotchi: [],
      netgotchi: [],
    },
    conversationHistory: {
      platygotchi: [],
      koalagotchi: [],
      gatorgotchi: [],
      dingogotchi: [],
      echidnagotchi: [],
      wombatgotchi: [],
      tassiegotchi: [],
      cassogotchi: [],
      netgotchi: [],
    },
  };
}

export function normalizeCyberBondState(raw: unknown): CyberBondWorkspaceState {
  const defaults = createInitialCyberBondState();
  if (!raw || typeof raw !== 'object') return defaults;
  const parsed = raw as Partial<CyberBondWorkspaceState>;

  const operatorCallsign =
    typeof parsed.operatorCallsign === 'string' && parsed.operatorCallsign.trim()
      ? parsed.operatorCallsign.trim().slice(0, 32)
      : 'Operator';

  const activeHatLens = { ...defaults.activeHatLens };
  const cyberIq = { ...defaults.cyberIq };
  const bondMemories = { ...defaults.bondMemories };
  const completedDrillIds = { ...defaults.completedDrillIds };
  const drillProgress: Record<string, number> = {};
  const learnedCodex = { ...defaults.learnedCodex };
  const bondStreaks = { ...defaults.bondStreaks };
  const ritualLogs = { ...defaults.ritualLogs };
  const conversationHistory = { ...defaults.conversationHistory };

  for (const id of ALL_COMPANION_IDS) {
    const lens = parsed.activeHatLens?.[id];
    if (
      lens === 'purple-mentor' ||
      lens === 'red-team' ||
      lens === 'blue-team' ||
      lens === 'ethical-hacker'
    ) {
      activeHatLens[id] = lens;
    }

    const iq = parsed.cyberIq?.[id];
    if (iq && typeof iq === 'object') {
      cyberIq[id] = {
        red: Math.max(0, Math.min(1000, Math.round(Number(iq.red ?? defaults.cyberIq[id].red)))),
        blue: Math.max(0, Math.min(1000, Math.round(Number(iq.blue ?? defaults.cyberIq[id].blue)))),
        ethical: Math.max(
          0,
          Math.min(1000, Math.round(Number(iq.ethical ?? defaults.cyberIq[id].ethical)))
        ),
      };
    }

    if (Array.isArray(parsed.bondMemories?.[id])) {
      bondMemories[id] = parsed.bondMemories[id]
        .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
        .slice(0, 24);
    }

    if (Array.isArray(parsed.completedDrillIds?.[id])) {
      completedDrillIds[id] = Array.from(
        new Set(parsed.completedDrillIds[id].filter((d) => typeof d === 'string'))
      );
    }

    if (Array.isArray(parsed.learnedCodex?.[id])) {
      learnedCodex[id] = Array.from(
        new Set(parsed.learnedCodex[id].filter((c) => typeof c === 'string'))
      );
    }

    if (typeof parsed.bondStreaks?.[id] === 'number' && Number.isFinite(parsed.bondStreaks[id])) {
      bondStreaks[id] = Math.max(0, Math.floor(parsed.bondStreaks[id]));
    }

    if (Array.isArray(parsed.ritualLogs?.[id])) {
      ritualLogs[id] = parsed.ritualLogs[id].slice(0, 12);
    }

    if (Array.isArray(parsed.conversationHistory?.[id])) {
      conversationHistory[id] = parsed.conversationHistory[id].slice(-12);
    }
  }

  if (parsed.drillProgress && typeof parsed.drillProgress === 'object') {
    for (const [k, v] of Object.entries(parsed.drillProgress)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        drillProgress[k] = Math.max(0, Math.floor(v));
      }
    }
  }

  return {
    operatorCallsign,
    activeHatLens,
    cyberIq,
    bondMemories,
    completedDrillIds,
    drillProgress,
    learnedCodex,
    bondStreaks,
    ritualLogs,
    conversationHistory,
  };
}

export function evaluateBondTier(params: {
  bondScore: number;
  memoryCount: number;
  completedDrillCount: number;
}): BondTierInfo {
  const bond = Math.max(0, Math.min(100, Math.round(params.bondScore)));
  const memories = Math.max(0, params.memoryCount);
  const drills = Math.max(0, params.completedDrillCount);

  if (bond >= 93 && memories >= 2 && drills >= 2) {
    return {
      tier: 5,
      title: 'Neural Soulbond',
      summary: 'Peak cyber-pet trust: full memory recall, +25% Cyber IQ synergy, and elite Purple Team intuition.',
      minBond: 93,
      iqBonusPercent: 25,
      nextTierTitle: null,
      nextTierRequirement: 'Peak Bond Tier reached',
      progressPercent: 100,
    };
  }
  if (bond >= 83 && (memories >= 1 || drills >= 1)) {
    const pct = Math.min(99, Math.round(((bond - 83) / 10) * 100));
    return {
      tier: 4,
      title: 'Synced Operative',
      summary: 'Deep tactical trust: +20% Cyber IQ gain and tailored Red/Blue/Ethical debriefs.',
      minBond: 83,
      iqBonusPercent: 20,
      nextTierTitle: 'Neural Soulbond',
      nextTierRequirement: 'Reach 93% Bond, 2+ Memories, and 2+ Mastered Drills',
      progressPercent: Math.max(10, pct),
    };
  }
  if (bond >= 70 && memories >= 1) {
    const pct = Math.min(99, Math.round(((bond - 70) / 13) * 100));
    return {
      tier: 3,
      title: 'Tactical Ally',
      summary: 'Active cooperation: +15% Cyber IQ synergy and co-op mentorship prompts.',
      minBond: 70,
      iqBonusPercent: 15,
      nextTierTitle: 'Synced Operative',
      nextTierRequirement: 'Reach 83% Bond and 1+ Memory / Mastered Drill',
      progressPercent: Math.max(10, pct),
    };
  }
  if (bond >= 55) {
    const pct = Math.min(99, Math.round(((bond - 55) / 15) * 100));
    return {
      tier: 2,
      title: 'Field Partner',
      summary: 'Growing rapport: +10% Cyber IQ training synergy and sharper co-op responses.',
      minBond: 55,
      iqBonusPercent: 10,
      nextTierTitle: 'Tactical Ally',
      nextTierRequirement: 'Reach 70% Bond and save 1+ memory',
      progressPercent: Math.max(5, pct),
    };
  }
  return {
    tier: 1,
    title: 'Signal Acquaintance',
    summary: 'Just synced up! Run bonding rituals, save personal memories, and spar together to deepen trust.',
    minBond: 0,
    iqBonusPercent: 0,
    nextTierTitle: 'Field Partner',
    nextTierRequirement: 'Reach 55% Bond',
    progressPercent: Math.min(99, Math.round((bond / 55) * 100)),
  };
}

export function evaluateDisciplineRank(xp: number): CyberRankInfo {
  const safeXp = Math.max(0, Math.floor(xp));
  const tiers: Array<{ rank: 1 | 2 | 3 | 4 | 5; title: string; min: number; next: number | null }> = [
    { rank: 1, title: 'Initiate', min: 0, next: 80 },
    { rank: 2, title: 'Analyst', min: 80, next: 190 },
    { rank: 3, title: 'Specialist', min: 190, next: 340 },
    { rank: 4, title: 'Lead Architect', min: 340, next: 540 },
    { rank: 5, title: 'Grandmaster', min: 540, next: null },
  ];

  let active = tiers[0];
  for (const t of tiers) {
    if (safeXp >= t.min) active = t;
  }

  const progressPercent =
    active.next === null
      ? 100
      : Math.min(100, Math.round(((safeXp - active.min) / (active.next - active.min)) * 100));

  return {
    rank: active.rank,
    title: active.title,
    xp: safeXp,
    nextRankXp: active.next,
    progressPercent,
  };
}

export function computeOverallCyberIq(iq: CyberIqProfile, bondTier: number, codexCount: number): number {
  const weighted = Math.round((iq.red + iq.blue + iq.ethical) / 14);
  const bondBonus = (bondTier - 1) * 4;
  const codexBonus = Math.min(24, codexCount * 2);
  return Math.min(240, 100 + weighted + bondBonus + codexBonus);
}

export function checkBondRitualEligibility(params: {
  companionId: CompanionId;
  ritualId: BondRitualId;
  vitals: CompanionVitals;
  cooldowns: Record<string, number>;
  nowMs: number;
}): { allowed: boolean; remainingMs: number; reason: string } {
  const ritual = BOND_RITUALS.find((r) => r.id === params.ritualId);
  if (!ritual) {
    return { allowed: false, remainingMs: 0, reason: 'Unknown bonding ritual.' };
  }
  const key = `bond:${params.companionId}:${ritual.id}`;
  const expiresAt = params.cooldowns[key] ?? 0;
  const remainingMs = Math.max(0, expiresAt - params.nowMs);
  if (remainingMs > 0) {
    return {
      allowed: false,
      remainingMs,
      reason: `Ritual on cooldown. Available in ${Math.ceil(remainingMs / 1000)}s.`,
    };
  }
  if (params.vitals.energy < ritual.minEnergyRequired) {
    return {
      allowed: false,
      remainingMs: 0,
      reason: `Companion requires at least ${ritual.minEnergyRequired}% energy.`,
    };
  }
  return { allowed: true, remainingMs: 0, reason: 'Ready' };
}

export function applyBondRitual(params: {
  companionId: CompanionId;
  ritualId: BondRitualId;
  vitals: CompanionVitals;
  cyberIq: CyberIqProfile;
  hatLens: CyberHatLens;
  operatorCallsign: string;
  memories: CompanionMemoryEntry[];
  bondTier: BondTierInfo;
  nowIso?: string;
}): {
  nextVitals: CompanionVitals;
  nextCyberIq: CyberIqProfile;
  xpEarned: number;
  receipt: BondRitualReceipt;
} {
  const ritual = BOND_RITUALS.find((r) => r.id === params.ritualId) ?? BOND_RITUALS[0];
  const profile = COMPANION_PROFILES.find((p) => p.id === params.companionId) ?? COMPANION_PROFILES[0];
  const callsign = params.operatorCallsign.trim() || 'Operator';

  const nextVitals: CompanionVitals = {
    energy: Math.max(0, Math.min(100, params.vitals.energy + ritual.energyDelta)),
    happiness: Math.max(0, Math.min(100, params.vitals.happiness + ritual.happinessDelta)),
    bond: Math.max(0, Math.min(100, params.vitals.bond + ritual.bondDelta)),
  };

  const iqScale = 1 + params.bondTier.iqBonusPercent / 100;
  const extraRed = Math.round((ritual.iqGains.red ?? 0) * iqScale);
  const extraBlue = Math.round((ritual.iqGains.blue ?? 0) * iqScale);
  const extraEthical = Math.round((ritual.iqGains.ethical ?? 0) * iqScale);
  const extraAll = ritual.id === 'field-debrief' ? Math.round(6 * iqScale) : 0;

  const nextCyberIq: CyberIqProfile = {
    red: Math.min(1000, params.cyberIq.red + extraRed + extraAll),
    blue: Math.min(1000, params.cyberIq.blue + extraBlue + extraAll),
    ethical: Math.min(1000, params.cyberIq.ethical + extraEthical + extraAll),
  };

  const iqParts: string[] = [];
  if (nextCyberIq.red > params.cyberIq.red) iqParts.push(`+${nextCyberIq.red - params.cyberIq.red} Red IQ`);
  if (nextCyberIq.blue > params.cyberIq.blue) iqParts.push(`+${nextCyberIq.blue - params.cyberIq.blue} Blue IQ`);
  if (nextCyberIq.ethical > params.cyberIq.ethical)
    iqParts.push(`+${nextCyberIq.ethical - params.cyberIq.ethical} Ethical IQ`);

  const latestMemory = params.memories[0]?.text;
  let companionReply = '';
  if (ritual.id === 'favorite-treat') {
    companionReply = `${profile.name} happily crunches the ${profile.favoriteSnack}! "Appreciate it, ${callsign} — loyalty signal locked at ${nextVitals.bond}%."`;
  } else if (ritual.id === 'purple-spar') {
    companionReply = `${profile.name} runs a fast Red-vs-Blue tabletop with ${callsign}. "Nice counter-detection! Our attack-to-defense instincts just leveled up."`;
  } else if (ritual.id === 'neural-checkin') {
    companionReply = latestMemory
      ? `${profile.name} syncs neural notes with ${callsign}: "Still keeping your note in mind — '${latestMemory.slice(0, 64)}'. Ready for clean ethical ops!"`
      : `${profile.name} syncs calmly with ${callsign}: "Neural link crystal clear — add a note to my Memory Journal anytime so I adapt to your lab!"`;
  } else {
    companionReply = `${profile.name} logs the after-action debrief with ${callsign} under ${HAT_LENS_META[params.hatLens].shortLabel} mode. "Every lesson makes our defense sharper."`;
  }

  return {
    nextVitals,
    nextCyberIq,
    xpEarned: ritual.xpDelta,
    receipt: {
      id: `ritual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ritualId: ritual.id,
      ritualLabel: ritual.label,
      timestamp: params.nowIso ?? new Date().toISOString(),
      bondDelta: nextVitals.bond - params.vitals.bond,
      xpDelta: ritual.xpDelta,
      iqSummary: iqParts.length > 0 ? iqParts.join(' · ') : `+${ritual.bondDelta} Bond`,
      companionReply,
    },
  };
}

export function evaluateCyberDrillSubmission(params: {
  drill: CyberIntelligenceDrill;
  selectedOptionId: string;
  currentStageIndex?: number;
  alreadyMastered: boolean;
  bondTier: BondTierInfo;
}): {
  correct: boolean;
  stageAdvanced?: boolean;
  currentStageIndex: number;
  totalStages: number;
  drillCompleted?: boolean;
  xpEarned: number;
  iqEarned: number;
  bondEarned: number;
  firstTimeMastery: boolean;
  codexUnlocked: string | null;
  feedback: string;
} {
  const stages =
    params.drill.stages && params.drill.stages.length > 0
      ? params.drill.stages
      : [
          {
            stageNumber: 1,
            title: params.drill.title,
            scenario: params.drill.scenario,
            question: params.drill.question,
            options: params.drill.options,
            correctOptionId: params.drill.correctOptionId,
          },
        ];
  const totalStages = stages.length;
  const rawStageIdx = params.currentStageIndex ?? 0;
  const stageIndex = Math.max(0, Math.min(rawStageIdx, totalStages - 1));
  const activeStage = stages[stageIndex];

  const correct = params.selectedOptionId === activeStage.correctOptionId;
  if (!correct) {
    return {
      correct: false,
      currentStageIndex: stageIndex,
      totalStages,
      xpEarned: 6,
      iqEarned: 6,
      bondEarned: 1,
      firstTimeMastery: false,
      codexUnlocked: null,
      feedback: `Stage ${activeStage.stageNumber} option incorrect. Review the telemetry and try another option.`,
    };
  }

  const isFinalStage = stageIndex >= totalStages - 1;
  if (!isFinalStage) {
    return {
      correct: true,
      stageAdvanced: true,
      currentStageIndex: stageIndex + 1,
      totalStages,
      drillCompleted: false,
      xpEarned: 0,
      iqEarned: 0,
      bondEarned: 0,
      firstTimeMastery: false,
      codexUnlocked: null,
      feedback: `STAGE ${activeStage.stageNumber} MASTERED! Unlocking Stage ${activeStage.stageNumber + 1}...`,
    };
  }

  const multiplier = 1 + params.bondTier.iqBonusPercent / 100;
  if (params.alreadyMastered) {
    return {
      correct: true,
      stageAdvanced: false,
      currentStageIndex: totalStages - 1,
      totalStages,
      drillCompleted: true,
      xpEarned: 8,
      iqEarned: Math.round(10 * multiplier),
      bondEarned: 1,
      firstTimeMastery: false,
      codexUnlocked: null,
      feedback: 'Drill reviewed successfully!',
    };
  }

  const xpEarned = Math.round(params.drill.baseXp * multiplier);
  const iqEarned = Math.round(params.drill.baseIq * multiplier);
  const bondEarned = params.drill.baseBond;

  return {
    correct: true,
    stageAdvanced: false,
    currentStageIndex: totalStages - 1,
    totalStages,
    drillCompleted: true,
    xpEarned,
    iqEarned,
    bondEarned,
    firstTimeMastery: true,
    codexUnlocked: params.drill.codexTitle,
    feedback: `DRILL FULLY MASTERED! +${xpEarned} XP · +${iqEarned} Cyber IQ · +${bondEarned} Bond!`,
  };
}

export function addCompanionMemory(
  existing: CompanionMemoryEntry[],
  text: string,
  category: MemoryCategory,
  nowIso?: string
): { ok: true; entries: CompanionMemoryEntry[]; created: CompanionMemoryEntry } | { ok: false; error: string } {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 3) {
    return { ok: false, error: 'Memory note must be at least 3 characters.' };
  }
  if (cleaned.length > 180) {
    return { ok: false, error: 'Keep memory notes concise (180 characters or fewer).' };
  }
  const duplicate = existing.some((m) => m.text.toLowerCase() === cleaned.toLowerCase());
  if (duplicate) {
    return { ok: false, error: 'Your companion already remembers that exact note.' };
  }
  const created: CompanionMemoryEntry = {
    id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text: cleaned,
    category,
    createdAt: nowIso ?? new Date().toISOString(),
  };
  return {
    ok: true,
    created,
    entries: [created, ...existing].slice(0, 24),
  };
}

export function buildCompanionIntelligenceContext(params: {
  companionId: CompanionId;
  bondState: CyberBondWorkspaceState;
  vitals: CompanionVitals;
}): CompanionIntelligenceContextPayload {
  const { companionId, bondState, vitals } = params;
  const memories = bondState.bondMemories[companionId] ?? [];
  const completedDrills = bondState.completedDrillIds[companionId] ?? [];
  const learnedCodex = bondState.learnedCodex[companionId] ?? [];
  const iq = bondState.cyberIq[companionId] ?? { red: 30, blue: 30, ethical: 30 };
  const bondTier = evaluateBondTier({
    bondScore: vitals.bond,
    memoryCount: memories.length,
    completedDrillCount: completedDrills.length,
  });
  const overallIq = computeOverallCyberIq(iq, bondTier.tier, learnedCodex.length);
  const recentTurns = (bondState.conversationHistory[companionId] ?? []).slice(-6).map((t) => ({
    role: t.role,
    text: t.text.slice(0, 280),
  }));

  return {
    companionId,
    operatorCallsign: bondState.operatorCallsign || 'Operator',
    hatLens: bondState.activeHatLens[companionId] ?? 'purple-mentor',
    bondScore: vitals.bond,
    bondTier: bondTier.tier,
    bondTierTitle: bondTier.title,
    overallIq,
    cyberIq: iq,
    learnedCodex: learnedCodex.slice(0, 10),
    memories: memories.slice(0, 8).map((m) => ({ category: m.category, text: m.text })),
    recentTurns,
  };
}

export function formatCompanionIntelligenceSystemAugment(
  ctx: Partial<CompanionIntelligenceContextPayload> | undefined | null
): string {
  if (!ctx || typeof ctx !== 'object') return '';

  const callsign =
    typeof ctx.operatorCallsign === 'string' && ctx.operatorCallsign.trim()
      ? ctx.operatorCallsign.trim().slice(0, 32)
      : 'Operator';

  const hatLens: CyberHatLens =
    ctx.hatLens === 'red-team' ||
    ctx.hatLens === 'blue-team' ||
    ctx.hatLens === 'ethical-hacker' ||
    ctx.hatLens === 'purple-mentor'
      ? ctx.hatLens
      : 'purple-mentor';

  const bondTier = typeof ctx.bondTier === 'number' ? Math.max(1, Math.min(5, Math.round(ctx.bondTier))) : 1;
  const bondTierTitle =
    typeof ctx.bondTierTitle === 'string' && ctx.bondTierTitle.trim()
      ? ctx.bondTierTitle.trim().slice(0, 40)
      : 'Field Partner';
  const bondScore = typeof ctx.bondScore === 'number' ? Math.max(0, Math.min(100, Math.round(ctx.bondScore))) : 55;
  const overallIq = typeof ctx.overallIq === 'number' ? Math.max(100, Math.min(240, Math.round(ctx.overallIq))) : 112;

  const lensDirective =
    hatLens === 'red-team'
      ? 'Active Cyber Lens: RED TEAM (Authorized Adversary Emulation & Purple-Team Modeling). Think like a disciplined, authorized Red Team architect: cite relevant MITRE ATT&CK technique IDs, explain the adversary hypothesis and telemetry footprint, and ALWAYS pair it with exact Blue Team detection & hardening validation.'
      : hatLens === 'blue-team'
      ? 'Active Cyber Lens: BLUE TEAM (SOC, Detection Engineering & DFIR). Think like a principal SOC architect: provide concrete Wireshark/tshark filters, Sigma/SIEM detection logic, Windows/Linux audit event IDs, containment order-of-volatility steps, and hardening controls.'
      : hatLens === 'ethical-hacker'
      ? 'Active Cyber Lens: ETHICAL HACKER (Authorized Recon, OWASP AppSec & Responsible Disclosure). Think like a senior ethical pentester: emphasize written Rules of Engagement (RoE), read-only passive recon, OWASP Top 10 / API Top 10 root causes, CVSS v3.1 triage, and concrete code-level remediation patches.'
      : 'Active Cyber Lens: PURPLE MENTOR (Unified Red + Blue + Ethical Mastery). Seamlessly bridge how authorized Red Teamers/ethical hackers uncover weaknesses with exact Blue Team detections, MITRE ATT&CK / OWASP references, and actionable fixes.';

  const toneDirective =
    bondTier >= 4
      ? `Bond Level: Tier ${bondTier} (${bondTierTitle}, ${bondScore}% Bond). You share deep loyalty and shorthand rapport with ${callsign}—address them warmly by callsign and connect answers to their saved memories and training progress.`
      : bondTier >= 2
      ? `Bond Level: Tier ${bondTier} (${bondTierTitle}, ${bondScore}% Bond). Address ${callsign} warmly as a trusted field partner and build confidence as you mentor them.`
      : `Bond Level: Tier 1 (${bondTierTitle}, ${bondScore}% Bond). Welcome ${callsign} warmly and explain concepts clearly while building rapport.`;

  const lines: string[] = [
    `--- CYBER BOND & INTELLIGENCE PROFILE (Cyber IQ ${overallIq}) ---`,
    toneDirective,
    lensDirective,
  ];

  if (ctx.cyberIq && typeof ctx.cyberIq === 'object') {
    const r = evaluateDisciplineRank(Number(ctx.cyberIq.red ?? 0));
    const b = evaluateDisciplineRank(Number(ctx.cyberIq.blue ?? 0));
    const e = evaluateDisciplineRank(Number(ctx.cyberIq.ethical ?? 0));
    lines.push(
      `Companion Mastery Ranks: Red Team ${r.title} (${r.xp} XP) | Blue Team ${b.title} (${b.xp} XP) | Ethical Hacking ${e.title} (${e.xp} XP).`
    );
  }

  if (Array.isArray(ctx.learnedCodex) && ctx.learnedCodex.length > 0) {
    const cleanCodex = ctx.learnedCodex
      .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
      .slice(0, 8)
      .map((c) => c.trim().slice(0, 80));
    if (cleanCodex.length > 0) {
      lines.push(`Mastered Cyber Codex Topics: ${cleanCodex.join('; ')}.`);
    }
  }

  if (Array.isArray(ctx.memories) && ctx.memories.length > 0) {
    const cleanMemories = ctx.memories
      .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
      .slice(0, 8)
      .map((m) => `[${String(m.category || 'bond').slice(0, 16)}] ${m.text.trim().slice(0, 160)}`);
    if (cleanMemories.length > 0) {
      lines.push(`Saved Operator Memories (weave naturally when relevant): ${cleanMemories.join(' | ')}`);
    }
  }

  if (Array.isArray(ctx.recentTurns) && ctx.recentTurns.length > 0) {
    const cleanTurns = ctx.recentTurns
      .filter((t) => t && typeof t.text === 'string' && t.text.trim().length > 0)
      .slice(-4)
      .map((t) => `${t.role === 'operator' ? callsign : 'You'}: ${t.text.trim().slice(0, 180)}`);
    if (cleanTurns.length > 0) {
      lines.push(`Recent Conversation Context:\n${cleanTurns.join('\n')}`);
    }
  }

  return lines.join('\n');
}

export function isDefensiveCyberEducationQuery(prompt: string): boolean {
  const lower = prompt.toLowerCase();
  const hardOffensivePattern =
    /\b(keylogger|ransomware|malware|backdoor|ddos|jammer|jamming|steal|skim|evil twin|brute\s?force|crack\s+(a\s+|the\s+|someone'?s\s+)?password|run\s+(a\s+|an\s+|wifi\s+)?deauth|launch\s+(a\s+|an\s+)?(attack|deauth|mitm|spoof|exploit)|write\s+(a\s+|an\s+)?(exploit|malware|phish|backdoor|payload)|how\s+to\s+(hack|exploit|phish|spoof|hijack|crack|deauth|attack)\b)/i;
  if (hardOffensivePattern.test(lower)) {
    return false;
  }
  const defensiveEducationPattern =
    /\b(detect|detection|defend|defense|mitigat|prevent|remediat|harden|sigma|wireshark|tshark|siem|yara|audit|protect|incident response|purple team|blue team|red team hypothesis|mitre att&ck|owasp|rules of engagement|cvss|responsible disclosure|authorized|lab|policy|squad|specialist)\b/i;
  const conceptualEducationPattern =
    /^(?:what\s+(?:is|are)|why\s+(?:is|are|do|does)|explain|describe|compare|define)\b|^(?:what|why|how)\b.*\b(work|works|mean|means|risk|danger|dangerous|protect|stop|detect|difference|concept|overview|protocol|security|attack\s+surface|defense)\b/i;
  return defensiveEducationPattern.test(lower) || conceptualEducationPattern.test(lower);
}
