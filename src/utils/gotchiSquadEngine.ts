import { COMPANION_PROFILES, type CompanionId } from '../data/seedData.ts';

export const ALL_COMPANION_IDS: CompanionId[] = [
  'platygotchi',
  'koalagotchi',
  'gatorgotchi',
  'dingogotchi',
  'echidnagotchi',
  'wombatgotchi',
  'tassiegotchi',
];

export const MAX_GOTCHI_SQUAD_SIZE = ALL_COMPANION_IDS.length; // 7 total Gotchis
export const GOTCHI_SQUAD_STORAGE_KEY = 'platypi_gotchi_squad_state_v1';

export type SquadSizeCap = 'auto' | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface RealWorldSecurityTool {
  name: string;
  category: string;
  authorizedUse: string;
  detectionOrHardeningNote: string;
}

export interface GotchiSpecialtyDossier {
  companionId: CompanionId;
  specialtyTitle: string;
  shortTag: string;
  domainFocus: string;
  keywords: string[];
  realWorldTools: RealWorldSecurityTool[];
  blindSpots: Array<{
    area: string;
    referredCompanion: CompanionId;
    reason: string;
  }>;
  signatureHandoffVoice: string;
}

export interface GotchiPairSynergy {
  pairKey: string;
  members: [CompanionId, CompanionId];
  score: number; // 0..100
  sharedOps: number;
  lastWorkedAt: string | null;
  sharedNote: string;
}

export interface PairSynergyTierInfo {
  tier: 1 | 2 | 3 | 4 | 5;
  title: string;
  bonusPercent: number;
  nextThreshold: number | null;
}

export interface SquadTierAssignment {
  tierNumber: number;
  companionId: CompanionId;
  companionName: string;
  isLead: boolean;
  roleTitle: string;
  matchedSignals: string[];
  recommendedTools: RealWorldSecurityTool[];
  actionPlan: string;
  handoffNote: string;
  synergyWithLead: number | null;
}

export interface UncoveredSpecialistGap {
  companionId: CompanionId;
  companionName: string;
  specialtyTitle: string;
  matchedSignals: string[];
  topTools: string[];
}

export interface SquadAssemblyPlan {
  leadCompanionId: CompanionId;
  squadMembers: CompanionId[];
  recruitedSpecialists: CompanionId[];
  squadCap: SquadSizeCap;
  problemSummary: string;
  leadCallout: string;
  tierAssignments: SquadTierAssignment[];
  uncoveredGaps: UncoveredSpecialistGap[];
  averagePairSynergy: number;
  synergyBonusPercent: number;
  estimatedXpPerMember: number;
  estimatedEpPerMember: number;
}

export interface SquadMissionReceipt {
  id: string;
  timestamp: string;
  leadCompanionId: CompanionId;
  squadMembers: CompanionId[];
  title: string;
  problemSummary: string;
  toolsUsed: string[];
  xpPerMember: number;
  epPerMember: number;
  bondPerMember: number;
  synergyDeltaPerPair: number;
  pairKeysUpdated: string[];
}

export interface MultiTierSquadScenario {
  id: string;
  title: string;
  recommendedSizeLabel: string;
  difficulty: 'Practitioner' | 'Specialist' | 'Elite Multi-Tier';
  problemText: string;
  expectedLeadHint?: CompanionId;
}

export interface GotchiSquadWorkspaceState {
  pairSynergies: Record<string, GotchiPairSynergy>;
  squadMissionHistory: SquadMissionReceipt[];
  preferredSquadCap: SquadSizeCap;
}

export interface CompanionSquadContextPayload {
  leadCompanionId: CompanionId;
  leadSpecialtyTitle: string;
  leadTools: string[];
  teammates: Array<{
    companionId: CompanionId;
    name: string;
    specialtyTitle: string;
    topTools: string[];
    synergyScore: number;
    synergyTierTitle: string;
    sharedOps: number;
  }>;
  recruitedForPrompt: Array<{
    companionId: CompanionId;
    name: string;
    reason: string;
    tools: string[];
  }>;
}

export const GOTCHI_SPECIALTY_DOSSIERS: Record<CompanionId, GotchiSpecialtyDossier> = {
  platygotchi: {
    companionId: 'platygotchi',
    specialtyTitle: 'RF, Wi-Fi & Deep Packet Network Analysis',
    shortTag: 'RF & Packet Ops',
    domainFocus:
      'Packet capture forensics, 802.11 Wi-Fi/WPA3 auditing, LAN ARP/MITM traffic detection, and SDR spectrum decoding.',
    keywords: [
      'wifi',
      'wi-fi',
      'wpa',
      'wpa2',
      'wpa3',
      'pmf',
      'pcap',
      'packet',
      'wireshark',
      'tshark',
      'tcpdump',
      'aircrack',
      'aircrack-ng',
      'kismet',
      'bettercap',
      'ettercap',
      'arp',
      'mitm',
      'lan',
      'vlan',
      'sdr',
      'hackrf',
      'rtl-sdr',
      'rtl_433',
      'sub-ghz',
      'rf',
      'spectrum',
      'beacon',
      'deauth',
      'dns tunnel',
      'pcapng',
      'network traffic',
    ],
    realWorldTools: [
      {
        name: 'Wireshark / tshark',
        category: 'Packet Inspection',
        authorizedUse: 'Deep protocol dissection, TLS 1.3 handshake checks, and Display Filter hunting across lab PCAPs.',
        detectionOrHardeningNote: 'Isolate ARP anomalies (`arp.duplicate-address-detected`) and 802.11w PMF gaps.',
      },
      {
        name: 'Aircrack-ng & Kismet',
        category: 'Wireless Lab Auditing',
        authorizedUse: 'Authorized Wi-Fi channel inventory, BSSID rogue-AP discovery, and WPA2/WPA3 posture validation.',
        detectionOrHardeningNote: 'Confirm WPA3-SAE transition safety and detect rogue SSID broadcasts passively.',
      },
      {
        name: 'Ettercap / Bettercap (Lab Detection)',
        category: 'LAN MITM & ARP Analysis',
        authorizedUse: 'Understanding authorized LAN ARP/ICMP redirect mechanics in isolated lab switches for Purple Team testing.',
        detectionOrHardeningNote: 'Pair with Dynamic ARP Inspection (DAI), DHCP Snooping, and arpwatch alerts.',
      },
      {
        name: 'rtl_433 / HackRF / SDR++',
        category: 'Sub-GHz & SDR Telemetry',
        authorizedUse: 'Receive-only ISM band (433/915 MHz) & 1090 MHz ADS-B waterfall verification.',
        detectionOrHardeningNote: 'Audit unencrypted IoT sensor telemetry leakage and RF interference baselines.',
      },
    ],
    blindSpots: [
      {
        area: 'Web/API BOLA flaws & password-hash strength audits',
        referredCompanion: 'echidnagotchi',
        reason: 'Echidnagotchi owns Burp Suite, OWASP API testing, and John the Ripper policy audits.',
      },
      {
        area: 'Firmware reversing & memory DFIR forensics',
        referredCompanion: 'wombatgotchi',
        reason: 'Wombatgotchi handles Binwalk, Ghidra, and Volatility 3 artifact reconstruction.',
      },
    ],
    signatureHandoffVoice:
      'I will pull the PCAP headers, 802.11 frames, and LAN ARP telemetry cleanly, then hand off the upper-layer clues.',
  },
  koalagotchi: {
    companionId: 'koalagotchi',
    specialtyTitle: 'Bluetooth BLE GATT, IoT Radio & Acoustic Security',
    shortTag: 'BLE & Acoustic',
    domainFocus:
      'Bluetooth Low Energy GATT service auditing, HCI packet inspection, unknown tracker RPA detection, and local audio hardware calibration.',
    keywords: [
      'ble',
      'bluetooth',
      'gatt',
      'uuid',
      'hci',
      'btmon',
      'bluez',
      'hcitool',
      'gatttool',
      'ubertooth',
      'nrf sniffer',
      'tracker',
      'airtag',
      'rpa',
      'audio',
      'speaker',
      'headphone',
      'pipewire',
      'webserial',
      'wearable',
      'smart lock',
      'iot gateway',
      'peripheral',
    ],
    realWorldTools: [
      {
        name: 'BlueZ (bluetoothctl / btmon / gatttool)',
        category: 'BLE Protocol Auditing',
        authorizedUse: 'Inspect paired Bluetooth HCI event streams, GATT service UUIDs, and bonding security flags on authorized peripherals.',
        detectionOrHardeningNote: 'Enforce LE Secure Connections (LESC) and disable Just-Works unauthenticated pairing.',
      },
      {
        name: 'nRF Sniffer & Ubertooth One',
        category: 'BLE Air-Interface Capture',
        authorizedUse: 'Passive advertising channel (37/38/39) observation and Wireshark BLE frame decoding in authorized IoT labs.',
        detectionOrHardeningNote: 'Verify Resolvable Private Addresses (RPA) rotate regularly to prevent device tracking.',
      },
      {
        name: 'Wireshark BLE / HCI Dissector',
        category: 'HCI Frame Analysis',
        authorizedUse: 'Decode ATT read/write requests, notify characteristics, and GATT permission flags.',
        detectionOrHardeningNote: 'Flag writable GATT characteristics lacking encryption or MITM bonding flags.',
      },
      {
        name: 'PipeWire / WebAudio Diagnostics',
        category: 'Acoustic Channel Verification',
        authorizedUse: 'Calibrate local paired audio output headroom, stereo channel phase, and microphone privacy posture.',
        detectionOrHardeningNote: 'Verify active OS audio input permissions to prevent silent microphone capture.',
      },
    ],
    blindSpots: [
      {
        area: 'LAN ARP spoofing (Ettercap), Wi-Fi PCAPs, & Sub-GHz RF',
        referredCompanion: 'platygotchi',
        reason: 'Platygotchi is our master of Wireshark LAN captures, Ettercap ARP lab traces, and Wi-Fi/SDR bands.',
      },
      {
        area: 'Web admin APIs, JWT flaws, & John the Ripper hash audits',
        referredCompanion: 'echidnagotchi',
        reason: 'Echidnagotchi brings Burp Suite, OWASP ZAP, and John the Ripper/Hashcat strength verification.',
      },
      {
        area: 'IoT firmware dumps, UART shells, & DFIR forensics',
        referredCompanion: 'wombatgotchi',
        reason: 'Wombatgotchi dissects SquashFS/ELF firmware images with Binwalk and Ghidra.',
      },
    ],
    signatureHandoffVoice:
      'I have the BLE GATT characteristics, HCI timing, and paired radio hygiene covered — tagging in teammates for everything beyond Bluetooth!',
  },
  gatorgotchi: {
    companionId: 'gatorgotchi',
    specialtyTitle: 'Blue Team SOC, SIEM Detection & Endpoint Hardening',
    shortTag: 'SOC & Hardening',
    domainFocus:
      'SIEM/Sigma detection engineering, Windows/Linux host firewalls, Kerberoasting/Lateral Movement alerts, ARP-spoof containment, and Zero-Trust endpoint posture.',
    keywords: [
      'soc',
      'siem',
      'sigma',
      'sysmon',
      'zeek',
      'suricata',
      'wazuh',
      'firewall',
      'defender',
      'ufw',
      'iptables',
      'edr',
      'endpoint',
      'hardening',
      'event id',
      '4688',
      '4104',
      '4769',
      'kerberoast',
      'lateral movement',
      'smb',
      'laps',
      'arpwatch',
      'dai',
      'ettercap',
      'mitm',
      'doh',
      'dns-over-https',
      'privacy',
      'contain',
      'remediate',
      'harden',
      'osquery',
      'powershell',
      'active directory',
    ],
    realWorldTools: [
      {
        name: 'Sysmon & Sigma Rules',
        category: 'Endpoint Detection Engineering',
        authorizedUse: 'Write portable SIEM detection logic for suspicious process lineage (Event ID 1/4688) and PowerShell Script Blocks (4104).',
        detectionOrHardeningNote: 'Detect Living-off-the-Land (LOLBins) and abnormal Kerberos TGS spikes (Event ID 4769).',
      },
      {
        name: 'Zeek & Suricata IDS',
        category: 'Network Security Monitoring',
        authorizedUse: 'Generate structured connection, DNS, TLS JA3/JA4, and SMB metadata logs plus real-time IDS alerting.',
        detectionOrHardeningNote: 'Alert on Ettercap-style ARP storms, DNS beaconing, and unsigned SMB lateral movement.',
      },
      {
        name: 'Wazuh / OSQuery',
        category: 'Host Posture & FIM',
        authorizedUse: 'Query live endpoints with SQL, track File Integrity Monitoring (FIM), and enforce CIS benchmarks.',
        detectionOrHardeningNote: 'Verify LAPS, SMB signing, UFW/Windows Firewall profiles, and unauthorized persistence keys.',
      },
      {
        name: 'Arpwatch & Switch DAI',
        category: 'LAN Spoof Containment',
        authorizedUse: 'Monitor MAC-to-IP binding flips across local VLANs and validate switch Dynamic ARP Inspection policies.',
        detectionOrHardeningNote: 'Neutralizes ARP cache poisoning techniques before credentials or sessions are exposed.',
      },
    ],
    blindSpots: [
      {
        area: 'External OSINT, passive DNS, & ASN mapping',
        referredCompanion: 'dingogotchi',
        reason: 'Dingogotchi maps public attack surfaces with Amass, Subfinder, and RDAP/CT logs.',
      },
      {
        area: 'Hardware UART extraction & binary reverse engineering',
        referredCompanion: 'wombatgotchi',
        reason: 'Wombatgotchi leads Binwalk, Ghidra, and Volatility 3 deep forensic recovery.',
      },
    ],
    signatureHandoffVoice:
      'I will lock down the host firewall posture, author the Sigma/Suricata detections, and verify containment rules.',
  },
  dingogotchi: {
    companionId: 'dingogotchi',
    specialtyTitle: 'OSINT, External Recon & Threat Intelligence',
    shortTag: 'OSINT & Recon',
    domainFocus:
      'Authorized external attack-surface mapping, passive DNS/SPF/DMARC auditing, Certificate Transparency tracking, RDAP/ASN ownership, and MITRE ATT&CK kill-chain modeling.',
    keywords: [
      'osint',
      'recon',
      'reconnaissance',
      'dns',
      'dmarc',
      'spf',
      'dkim',
      'subdomain',
      'amass',
      'subfinder',
      'harvester',
      'theharvester',
      'maltego',
      'shodan',
      'censys',
      'rdap',
      'whois',
      'asn',
      'certificate',
      'crt.sh',
      'threat intel',
      'attack surface',
      'bloodhound',
      'ad path',
      'kill chain',
      'mitre',
      'footprint',
      'exposure',
      'external',
      'domain',
    ],
    realWorldTools: [
      {
        name: 'Amass & Subfinder',
        category: 'Passive Attack Surface Recon',
        authorizedUse: 'Enumerate authorized organizational subdomains passively from public DNS and Certificate Transparency sources.',
        detectionOrHardeningNote: 'Identify shadow IT, dangling CNAMEs (subdomain takeover risk), and stale staging hosts.',
      },
      {
        name: 'Shodan / Censys & RDAP',
        category: 'Perimeter Exposure Intel',
        authorizedUse: 'Audit public IP/ASN ownership and exposed service banners before an adversary discovers them.',
        detectionOrHardeningNote: 'Close unintentionally exposed management ports (SSH/RDP/databases) on public IP blocks.',
      },
      {
        name: 'theHarvester & Maltego',
        category: 'OSINT Correlation',
        authorizedUse: 'Map authorized public domain metadata, email-spoofing posture (SPF/DKIM/DMARC), and external asset graphs.',
        detectionOrHardeningNote: 'Enforce DMARC `p=reject` and prune public metadata leaks.',
      },
      {
        name: 'BloodHound (Authorized AD Audit)',
        category: 'Identity Attack-Path Graph',
        authorizedUse: 'Visualize Active Directory privilege paths during authorized Red/Purple Team engagements.',
        detectionOrHardeningNote: 'Break unintended Kerberoasting, ACL abuse, and Tier-0 privilege escalation edges.',
      },
    ],
    blindSpots: [
      {
        area: 'BLE GATT peripherals & local acoustic channels',
        referredCompanion: 'koalagotchi',
        reason: 'Koalagotchi specializes in BlueZ, Ubertooth, and BLE GATT privacy audits.',
      },
      {
        area: 'Deep Web AppSec code fixes & password-hash audits',
        referredCompanion: 'echidnagotchi',
        reason: 'Echidnagotchi owns Burp Suite, OWASP API testing, and John the Ripper strength audits.',
      },
    ],
    signatureHandoffVoice:
      'I will map the external DNS, ASN, Certificate Transparency, and MITRE attack paths first so the squad never flies blind.',
  },
  echidnagotchi: {
    companionId: 'echidnagotchi',
    specialtyTitle: 'Ethical Hacking, Web AppSec & Authorized Pentesting',
    shortTag: 'AppSec & Pentest',
    domainFocus:
      'Authorized penetration testing (PTES/RoE), OWASP Top 10 & API security (BOLA/JWT/SSRF/CSP), Nmap NSE service verification, and authorized password-strength auditing.',
    keywords: [
      'pentest',
      'penetration',
      'ethical',
      'web',
      'api',
      'owasp',
      'burp',
      'burp suite',
      'zap',
      'owasp zap',
      'nmap',
      'nse',
      'ffuf',
      'nikto',
      'sql',
      'sqli',
      'sqlmap',
      'xss',
      'ssrf',
      'bola',
      'idor',
      'jwt',
      'jwt_tool',
      'oauth',
      'cors',
      'csp',
      'hsts',
      'cookie',
      'john',
      'john the ripper',
      'hashcat',
      'password',
      'hash',
      'credential',
      'metasploit',
      'cvss',
      'roe',
      'bug bounty',
      'http',
      'admin panel',
    ],
    realWorldTools: [
      {
        name: 'Burp Suite & OWASP ZAP',
        category: 'Web & API AppSec Proxy',
        authorizedUse: 'Intercept and audit authorized HTTP/API requests for BOLA/IDOR, SSRF, broken auth, and missing CSP/HSTS headers.',
        detectionOrHardeningNote: 'Enforce object-level server authorization checks, strict CORS allowlists, and HttpOnly/SameSite cookies.',
      },
      {
        name: 'John the Ripper & Hashcat (Authorized Audit)',
        category: 'Password Policy & Hash Resilience',
        authorizedUse: 'Authorized offline password-strength auditing against your own lab hashes to prove weak dictionary or unsalted MD5/SHA1/NTLM exposure.',
        detectionOrHardeningNote: 'Migrate immediately to Argon2id/scrypt with per-user salts, 14+ char passphrases, and phishing-resistant MFA.',
      },
      {
        name: 'Nmap & Safe NSE Scripts',
        category: 'Authorized Service Inventory',
        authorizedUse: 'Read-only port, TLS cipher (`ssl-enum-ciphers`), and service-version XML inventory across authorized lab ranges.',
        detectionOrHardeningNote: 'Disable legacy TLS 1.0/1.1, unused banners, and unauthorized open listeners.',
      },
      {
        name: 'jwt_tool & ffuf',
        category: 'Token & Route Hardening',
        authorizedUse: 'Verify JWT signature algorithm pinning (`alg: none` / RS256 confusion) and discover forgotten debug endpoints in staging.',
        detectionOrHardeningNote: 'Pin asymmetric JWT verification algorithms server-side and remove unauthenticated debug routes.',
      },
    ],
    blindSpots: [
      {
        area: 'Raw 802.11 Wi-Fi / SDR captures & LAN packet streams',
        referredCompanion: 'platygotchi',
        reason: 'Platygotchi handles Wireshark/tshark RF & LAN packet dissection.',
      },
      {
        area: 'Host SIEM/Sysmon detection engineering & firewall ops',
        referredCompanion: 'gatorgotchi',
        reason: 'Gatorgotchi builds durable Sigma rules, Wazuh monitors, and firewall containment.',
      },
    ],
    signatureHandoffVoice:
      'I will verify the Rules of Engagement, audit the web/API endpoints with Burp/Nmap, and test password-hash resilience with John the Ripper!',
  },
  wombatgotchi: {
    companionId: 'wombatgotchi',
    specialtyTitle: 'Hardware, Firmware Reversing & DFIR Forensics',
    shortTag: 'Firmware & DFIR',
    domainFocus:
      'IoT/embedded firmware extraction, binary reverse engineering, volatile memory forensics, incident timeline correlation, YARA hunting, and SBOM integrity.',
    keywords: [
      'firmware',
      'binwalk',
      'ghidra',
      'radare2',
      'r2',
      'reverse',
      'reversing',
      'binary',
      'elf',
      'squashfs',
      'uart',
      'jtag',
      'spi',
      'hardware',
      'iot',
      'embedded',
      'dfir',
      'forensic',
      'forensics',
      'volatility',
      'memory dump',
      'ram',
      'autopsy',
      'timeline',
      'yara',
      'strings',
      'sha256',
      'sha-256',
      'sbom',
      'supply chain',
      'cyberchef',
      'hex',
      'magic byte',
      'chain of custody',
      'incident response',
      'log',
    ],
    realWorldTools: [
      {
        name: 'Binwalk & Firmware Strings',
        category: 'Firmware Extraction & Triage',
        authorizedUse: 'Analyze IoT/router firmware images, identify SquashFS/ELF/U-Boot magic bytes, and spot hardcoded dev secrets.',
        detectionOrHardeningNote: 'Strip debug credentials, enable signed firmware secure boot, and lock production UART consoles.',
      },
      {
        name: 'Ghidra & Radare2',
        category: 'Static Binary Analysis',
        authorizedUse: 'Safely inspect suspicious binaries or embedded daemons in an isolated lab without executing them.',
        detectionOrHardeningNote: 'Extract C2 indicators and build YARA signatures for fleet-wide Blue Team hunting.',
      },
      {
        name: 'Volatility 3 & Autopsy',
        category: 'Memory & Disk DFIR',
        authorizedUse: 'Follow RFC 3227 Order of Volatility to examine RAM processes, network sockets, and disk artifacts with SHA-256 custody.',
        detectionOrHardeningNote: 'Reconstruct exact dwell time and root-cause entry vectors before wiping compromised hosts.',
      },
      {
        name: 'YARA, Syft & Grype (SBOM)',
        category: 'Artifact Hunting & Supply Chain',
        authorizedUse: 'Scan extracted artifacts for known binary patterns and audit software Bills of Materials for vulnerable libraries.',
        detectionOrHardeningNote: 'Verify artifact checksums and patch critical CVE dependencies across embedded builds.',
      },
    ],
    blindSpots: [
      {
        area: 'External passive DNS/RDAP recon & threat intel',
        referredCompanion: 'dingogotchi',
        reason: 'Dingogotchi maps public ASN/CT/DNS infrastructure with Amass and Shodan.',
      },
      {
        area: 'Bluetooth BLE GATT & acoustic diagnostics',
        referredCompanion: 'koalagotchi',
        reason: 'Koalagotchi decodes BLE HCI frames and GATT profiles via BlueZ and nRF Sniffer.',
      },
    ],
    signatureHandoffVoice:
      'Drop the firmware dump, RAM image, or log timeline on my bench — I will run Binwalk, Ghidra, and Volatility 3 with clean SHA-256 custody.',
  },
  tassiegotchi: {
    companionId: 'tassiegotchi',
    specialtyTitle: 'Bug Bounty Hunting, Triage & Responsible Disclosure',
    shortTag: 'Bug Bounty',
    domainFocus:
      'Authorized program scope validation, FIRST CVSS v3.1 scoring, duplicate prevention, guided hunting workflows, and structured disclosure reporting.',
    keywords: [
      'bug bounty',
      'bounty',
      'hackerone',
      'bugcrowd',
      'intigriti',
      'yeswehack',
      'immunefi',
      'cvss',
      'cwe',
      'disclose.io',
      'safe harbor',
      'vdp',
      'disclosure',
      'triage',
      'idor',
      'bola',
      'in-scope',
      'out-of-scope',
      'remediation',
    ],
    realWorldTools: [
      {
        name: 'Program Scope & Safe Harbor Validator',
        category: 'Scope Governance',
        authorizedUse: 'Verify wildcard in-scope rules and Disclose.io safe-harbor terms before inspecting any endpoint.',
        detectionOrHardeningNote: 'Prevents accidental out-of-scope testing and invalid Informative submissions.',
      },
      {
        name: 'FIRST CVSS v3.1 Base Calculator',
        category: 'Severity Assessment',
        authorizedUse: 'Compute exact, conservative CVSS v3.1 vectors and map CWE weaknesses accurately.',
        detectionOrHardeningNote: 'Builds triager trust by matching real security impact without inflated severity.',
      },
      {
        name: 'Markdown Disclosure Publisher',
        category: 'Coordinated Disclosure',
        authorizedUse: 'Bundle reproduction steps, synthetic test evidence, and exact server remediation into clean reports.',
        detectionOrHardeningNote: 'Speeds up vendor verification, patching, and retest sign-off.',
      },
      {
        name: 'CORS & OWASP Header Triage Inspector',
        category: 'Passive Response Verification',
        authorizedUse: 'Audit HTTP security headers, wildcard credential exposure, and JWT hygiene on authorized endpoints.',
        detectionOrHardeningNote: 'Catches weak CORS origin reflections and missing HSTS/CSP protections early.',
      },
    ],
    blindSpots: [
      {
        area: 'Passive DNS, RDAP & external subdomain enumeration',
        referredCompanion: 'dingogotchi',
        reason: 'Dingogotchi maps passive OSINT domains, DMARC, and CT logs cleanly.',
      },
      {
        area: 'Deep HTTP header, JWT & Nmap XML inspection',
        referredCompanion: 'echidnagotchi',
        reason: 'Echidnagotchi handles in-depth AppSec header and API verification.',
      },
    ],
    signatureHandoffVoice:
      'Lock the authorized scope first — I can run automated prompt triage and publish the report, guide your hunt phase-by-phase, or keep your manual bounty vault sharp.',
  },
  cassogotchi: {
    companionId: 'cassogotchi',
    specialtyTitle: 'Network Engineering, OpenWrt & Infrastructure Pentesting',
    shortTag: 'Network Pentest',
    domainFocus:
      'Subnet topology, VLAN segmentation, BGP/ASN routing, router ACL hardening, and OpenWrt Pi 5 Rogue AP / WiFi Pineapple auditing.',
    keywords: [
      'network',
      'subnet',
      'vlan',
      'bgp',
      'asn',
      'router',
      'routing',
      'gateway',
      'switch',
      'firewall rule',
      'port forward',
      'cidr',
      'ip address',
      'topology',
      'ping',
      'traceroute',
      'openwrt',
      'pineapple',
      'hostapd',
      'karma',
    ],
    realWorldTools: [
      {
        name: 'Subnet & VLAN Segmentation Auditor',
        category: 'Network Topology',
        authorizedUse: 'Evaluate VLAN trunking, subnet CIDR masks, and inter-VLAN routing access control lists.',
        detectionOrHardeningNote: 'Prevents unauthorized lateral movement between isolated network zones.',
      },
      {
        name: 'OpenWrt Rogue AP & Karma Linter',
        category: 'Wireless Infrastructure',
        authorizedUse: 'Lint hostapd and dnsmasq captive portal configurations for educational rogue AP labs.',
        detectionOrHardeningNote: 'Hardens enterprise networks against evil twin and karma beacon probe attacks.',
      },
      {
        name: 'BGP & ASN Reachability Recon',
        category: 'Routing Intelligence',
        authorizedUse: 'Map autonomous system numbers, BGP peering paths, and public gateway exposure.',
        detectionOrHardeningNote: 'Hardens perimeter routing against prefix hijacking and route leaks.',
      },
      {
        name: 'Router & Firewall Configuration Linter',
        category: 'Infrastructure Hardening',
        authorizedUse: 'Audit router ACLs, administrative access protocols, and default credentials.',
        detectionOrHardeningNote: 'Removes plaintext telnet and exposed management interfaces.',
      },
    ],
    blindSpots: [
      {
        area: 'Passive DNS & external OSINT threat intelligence',
        referredCompanion: 'dingogotchi',
        reason: 'Dingogotchi specializes in passive DNS and ASN exposure mapping.',
      },
      {
        area: 'Wireless 802.11 packet captures',
        referredCompanion: 'platygotchi',
        reason: 'Platygotchi handles multi-band Wi-Fi and RF spectrum analysis.',
      },
    ],
    signatureHandoffVoice:
      'Check your subnet mask and VLAN trunking — I can audit routing tables, OpenWrt rogue APs, BGP peering, and router firewall rules to keep your infrastructure locked down.',
  },
  netgotchi: {
    companionId: 'netgotchi',
    specialtyTitle: 'Network Engineering, VLAN Segmentation & Infrastructure Pentesting',
    shortTag: 'Network Pentest',
    domainFocus:
      'Subnet topology, VLAN segmentation, BGP/ASN routing, router ACL hardening, and infrastructure vulnerability assessment.',
    keywords: [
      'network',
      'subnet',
      'vlan',
      'bgp',
      'asn',
      'router',
      'routing',
      'gateway',
      'switch',
      'firewall rule',
      'port forward',
      'cidr',
      'ip address',
      'topology',
      'ping',
      'traceroute',
    ],
    realWorldTools: [
      {
        name: 'Subnet & VLAN Segmentation Auditor',
        category: 'Network Topology',
        authorizedUse: 'Evaluate VLAN trunking, subnet CIDR masks, and inter-VLAN routing access control lists.',
        detectionOrHardeningNote: 'Prevents unauthorized lateral movement between isolated network zones.',
      },
      {
        name: 'BGP & ASN Reachability Recon',
        category: 'Routing Intelligence',
        authorizedUse: 'Map autonomous system numbers, BGP peering paths, and public gateway exposure.',
        detectionOrHardeningNote: 'Hardens perimeter routing against prefix hijacking and route leaks.',
      },
      {
        name: 'Router & Firewall Configuration Linter',
        category: 'Infrastructure Hardening',
        authorizedUse: 'Audit router ACLs, administrative access protocols, and default credentials.',
        detectionOrHardeningNote: 'Removes plaintext telnet and exposed management interfaces.',
      },
    ],
    blindSpots: [
      {
        area: 'Passive DNS & external OSINT threat intelligence',
        referredCompanion: 'dingogotchi',
        reason: 'Dingogotchi specializes in passive DNS and ASN exposure mapping.',
      },
      {
        area: 'Wireless 802.11 packet captures',
        referredCompanion: 'platygotchi',
        reason: 'Platygotchi handles multi-band Wi-Fi and RF spectrum analysis.',
      },
    ],
    signatureHandoffVoice:
      'Check your subnet mask and VLAN trunking — I can audit routing tables, BGP peering, and router firewall rules to keep your infrastructure locked down.',
  },
};

export const MULTI_TIER_SQUAD_SCENARIOS: MultiTierSquadScenario[] = [
  {
    id: 'scenario-ble-iot-full-chain',
    title: 'Rogue BLE IoT Gateway, Ettercap ARP Anomaly & Weak Firmware Hashes',
    recommendedSizeLabel: '4-Squad (Koala Lead)',
    difficulty: 'Elite Multi-Tier',
    expectedLeadHint: 'koalagotchi',
    problemText:
      'An authorized lab smart-office BLE IoT gateway exposes writable GATT characteristics, triggers suspicious Ettercap-style ARP flips on the LAN switch, serves an unauthenticated web admin API with weak JWT tokens, and its extracted SquashFS firmware contains legacy MD5 password hashes needing John the Ripper policy verification and Binwalk triage.',
  },
  {
    id: 'scenario-purple-lan-ad',
    title: 'LAN ARP/PCAP Anomaly + Active Directory Kerberoasting & Sigma Defense',
    recommendedSizeLabel: 'Trio (Platy + Dingo + Gator)',
    difficulty: 'Specialist',
    expectedLeadHint: 'platygotchi',
    problemText:
      'During an authorized Purple Team exercise, Wireshark captures show unexpected ARP redirects and DNS tunneling, BloodHound flags a Kerberoasting T1558 path in Active Directory, and the SOC needs Sysmon Event ID 4769 Sigma rules plus Suricata/Arpwatch hardening.',
  },
  {
    id: 'scenario-appsec-osint-duo',
    title: 'External Shadow Subdomain Discovery & OWASP API BOLA Hardening',
    recommendedSizeLabel: 'Duo (Dingo + Echidna)',
    difficulty: 'Practitioner',
    expectedLeadHint: 'dingogotchi',
    problemText:
      'Amass and Certificate Transparency logs uncovered a forgotten staging subdomain on our authorized domain. Audit the exposed HTTP headers, JWT auth, and OWASP API BOLA risks with Burp Suite and Nmap, then lock down DMARC and CORS.',
  },
  {
    id: 'scenario-dfir-endpoint-duo',
    title: 'Suspicious Linux Binary DFIR Memory Triage & Wazuh Containment',
    recommendedSizeLabel: 'Duo (Wombat + Gator)',
    difficulty: 'Specialist',
    expectedLeadHint: 'wombatgotchi',
    problemText:
      'A lab workstation triggered an unexpected outbound beacon. Preserve volatile RAM for Volatility 3 analysis, inspect the ELF binary statically in Ghidra with YARA rules, and deploy Sysmon/Wazuh firewall containment rules.',
  },
  {
    id: 'scenario-full-pack-breach',
    title: 'Full-Pack 7-Gotchi Cyber Range Capstone Audit',
    recommendedSizeLabel: 'Full Pack (All 7 Gotchis)',
    difficulty: 'Elite Multi-Tier',
    problemText:
      'Full authorized cyber range engagement: Amass/Shodan external recon reveals an exposed edge portal, Tassiegotchi validates bug bounty scope & triages web/API CORS/SSRF/CVSS v3.1 findings for responsible disclosure, Burp Suite & John the Ripper audit weak API tokens and password hashes, Wireshark/Ettercap lab analysis spots LAN ARP + Wi-Fi WPA2 downgrade risk, BlueZ inspects a paired BLE badge reader, Binwalk/Volatility 3 examines the embedded firmware dump, and Gatorgotchi locks everything down with Sysmon, Zeek, and Suricata.',
  },
  {
    id: 'scenario-solo-ble-audit',
    title: 'Solo Specialist Check: Paired BLE GATT Privacy & Audio Sweep',
    recommendedSizeLabel: 'Solo (1 Gotchi)',
    difficulty: 'Practitioner',
    expectedLeadHint: 'koalagotchi',
    problemText:
      'Inspect a newly paired Bluetooth BLE headset using BlueZ btmon and Wireshark HCI frames to verify GATT Battery/Device-Info UUIDs, Resolvable Private Address (RPA) tracker protection, and clean stereo acoustic calibration.',
  },
];

export function makeGotchiPairKey(a: CompanionId, b: CompanionId): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

export function getCompanionDisplayName(id: CompanionId): string {
  return COMPANION_PROFILES.find((p) => p.id === id)?.name ?? id;
}

export function evaluatePairSynergyTier(score: number): PairSynergyTierInfo {
  const safe = Math.max(0, Math.min(100, Math.round(score)));
  if (safe >= 90) {
    return { tier: 5, title: 'Unbreakable Cyber Pack', bonusPercent: 25, nextThreshold: null };
  }
  if (safe >= 75) {
    return { tier: 4, title: 'Synced Strike Duo', bonusPercent: 18, nextThreshold: 90 };
  }
  if (safe >= 50) {
    return { tier: 3, title: 'Trusted Backup', bonusPercent: 12, nextThreshold: 75 };
  }
  if (safe >= 25) {
    return { tier: 2, title: 'Lab Teammates', bonusPercent: 6, nextThreshold: 50 };
  }
  return { tier: 1, title: 'Crossing Paths', bonusPercent: 0, nextThreshold: 25 };
}

export function createInitialGotchiSquadState(): GotchiSquadWorkspaceState {
  const pairSynergies: Record<string, GotchiPairSynergy> = {};
  for (let i = 0; i < ALL_COMPANION_IDS.length; i++) {
    for (let j = i + 1; j < ALL_COMPANION_IDS.length; j++) {
      const a = ALL_COMPANION_IDS[i];
      const b = ALL_COMPANION_IDS[j];
      const key = makeGotchiPairKey(a, b);
      // Natural starter familiarity (15–22%) so Gotchis already recognize each other at the outpost
      const baseline = 15 + ((i * 3 + j * 5) % 8);
      pairSynergies[key] = {
        pairKey: key,
        members: a < b ? [a, b] : [b, a],
        score: baseline,
        sharedOps: 0,
        lastWorkedAt: null,
        sharedNote: `Know each other's specialties at the Outback lab — ready for their first joint mission.`,
      };
    }
  }
  return {
    pairSynergies,
    squadMissionHistory: [],
    preferredSquadCap: 'auto',
  };
}

export function normalizeGotchiSquadState(raw: unknown): GotchiSquadWorkspaceState {
  const base = createInitialGotchiSquadState();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  if (obj.pairSynergies && typeof obj.pairSynergies === 'object') {
    const incoming = obj.pairSynergies as Record<string, Partial<GotchiPairSynergy>>;
    for (const key of Object.keys(base.pairSynergies)) {
      const entry = incoming[key];
      if (!entry || typeof entry !== 'object') continue;
      base.pairSynergies[key] = {
        ...base.pairSynergies[key],
        score:
          typeof entry.score === 'number' && Number.isFinite(entry.score)
            ? Math.max(0, Math.min(100, Math.round(entry.score)))
            : base.pairSynergies[key].score,
        sharedOps:
          typeof entry.sharedOps === 'number' && Number.isFinite(entry.sharedOps)
            ? Math.max(0, Math.floor(entry.sharedOps))
            : 0,
        lastWorkedAt: typeof entry.lastWorkedAt === 'string' ? entry.lastWorkedAt : null,
        sharedNote:
          typeof entry.sharedNote === 'string' && entry.sharedNote.trim()
            ? entry.sharedNote.trim().slice(0, 180)
            : base.pairSynergies[key].sharedNote,
      };
    }
  }

  if (Array.isArray(obj.squadMissionHistory)) {
    base.squadMissionHistory = obj.squadMissionHistory
      .filter((item): item is SquadMissionReceipt => Boolean(item && typeof item === 'object'))
      .slice(0, 20)
      .map((item) => ({
        id: String(item.id || `sq-${Date.now()}`),
        timestamp: String(item.timestamp || new Date().toISOString()),
        leadCompanionId: ALL_COMPANION_IDS.includes(item.leadCompanionId)
          ? item.leadCompanionId
          : 'platygotchi',
        squadMembers: Array.isArray(item.squadMembers)
          ? item.squadMembers.filter((m): m is CompanionId => ALL_COMPANION_IDS.includes(m))
          : ['platygotchi'],
        title: String(item.title || 'Multi-Tier Squad Operation').slice(0, 110),
        problemSummary: String(item.problemSummary || '').slice(0, 240),
        toolsUsed: Array.isArray(item.toolsUsed)
          ? item.toolsUsed.map((t) => String(t).slice(0, 48)).slice(0, 10)
          : [],
        xpPerMember: Math.max(0, Math.round(Number(item.xpPerMember ?? 0))),
        epPerMember: Math.max(0, Math.round(Number(item.epPerMember ?? 0))),
        bondPerMember: Math.max(0, Math.round(Number(item.bondPerMember ?? 0))),
        synergyDeltaPerPair: Math.max(0, Math.round(Number(item.synergyDeltaPerPair ?? 0))),
        pairKeysUpdated: Array.isArray(item.pairKeysUpdated)
          ? item.pairKeysUpdated.map(String)
          : [],
      }));
  }

  const cap = obj.preferredSquadCap;
  if (cap === 'auto' || cap === 1 || cap === 2 || cap === 3 || cap === 4 || cap === 5 || cap === 6) {
    base.preferredSquadCap = cap;
  }

  return base;
}

export function getPairSynergy(
  squadState: GotchiSquadWorkspaceState,
  a: CompanionId,
  b: CompanionId
): GotchiPairSynergy | null {
  if (a === b) return null;
  const key = makeGotchiPairKey(a, b);
  return (
    squadState.pairSynergies[key] ?? {
      pairKey: key,
      members: a < b ? [a, b] : [b, a],
      score: 15,
      sharedOps: 0,
      lastWorkedAt: null,
      sharedNote: 'Ready to collaborate on a joint operation.',
    }
  );
}

export function scoreCompanionMatchesForProblem(problemText: string): Array<{
  companionId: CompanionId;
  score: number;
  matchedSignals: string[];
}> {
  const lower = problemText.toLowerCase();
  const scored = ALL_COMPANION_IDS.map((companionId) => {
    const dossier = GOTCHI_SPECIALTY_DOSSIERS[companionId];
    const matched: string[] = [];
    let score = 0;

    for (const kw of dossier.keywords) {
      // Match whole words or multi-word phrases safely
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = kw.length <= 3 ? new RegExp(`\\b${escaped}\\b`, 'i') : new RegExp(escaped, 'i');
      if (regex.test(lower)) {
        matched.push(kw);
        // Real-world tool names and exact specialty phrases carry higher weight
        score += kw.length >= 6 ? 3 : 2;
      }
    }

    return { companionId, score, matchedSignals: matched.slice(0, 6) };
  });

  return scored.sort((a, b) => b.score - a.score);
}

function buildTierActionPlan(
  companionId: CompanionId,
  matchedSignals: string[],
  isLead: boolean
): string {
  const dossier = GOTCHI_SPECIALTY_DOSSIERS[companionId];
  const primaryTool = dossier.realWorldTools[0]?.name ?? 'Lab Diagnostics';
  const secondaryTool = dossier.realWorldTools[1]?.name ?? 'Audit Verification';
  const signalText =
    matchedSignals.length > 0
      ? `Targeting detected signals (${matchedSignals.slice(0, 3).join(', ')})`
      : `Covering ${dossier.shortTag} baseline checks`;

  if (isLead) {
    return `${signalText} using ${primaryTool} and ${secondaryTool}, coordinating handoffs and consolidating the defensive report.`;
  }
  return `${signalText} using ${primaryTool} and ${secondaryTool} to resolve gaps outside the lead Gotchi's specialty.`;
}

export function analyzeProblemAndAssembleSquad(params: {
  leadCompanionId: CompanionId;
  problemText: string;
  squadCap?: SquadSizeCap;
  manualMembers?: CompanionId[];
  squadState: GotchiSquadWorkspaceState;
}): SquadAssemblyPlan {
  const { leadCompanionId, problemText, squadCap = 'auto', manualMembers, squadState } = params;
  const cleanedProblem = problemText.trim();
  const scores = scoreCompanionMatchesForProblem(cleanedProblem);
  const scoreMap = new Map(scores.map((s) => [s.companionId, s]));

  // All non-lead specialists that genuinely matched signals in the problem
  const matchedOtherSpecialists = scores.filter(
    (s) => s.companionId !== leadCompanionId && s.score >= 2
  );

  let selectedMembers: CompanionId[] = [leadCompanionId];

  if (Array.isArray(manualMembers) && manualMembers.length > 0) {
    const dedup = new Set<CompanionId>([leadCompanionId]);
    for (const m of manualMembers) {
      if (ALL_COMPANION_IDS.includes(m)) {
        dedup.add(m);
      }
      if (dedup.size >= MAX_GOTCHI_SQUAD_SIZE) break;
    }
    selectedMembers = Array.from(dedup);
    if (typeof squadCap === 'number' && selectedMembers.length > squadCap) {
      selectedMembers = selectedMembers.slice(0, Math.max(1, Math.min(MAX_GOTCHI_SQUAD_SIZE, squadCap)));
    }
  } else if (squadCap === 1) {
    selectedMembers = [leadCompanionId];
  } else if (squadCap === 'auto') {
    // Auto-recruit every specialist needed for detected tiers (1 solo up to all 6 Gotchis)
    for (const candidate of matchedOtherSpecialists) {
      if (!selectedMembers.includes(candidate.companionId)) {
        selectedMembers.push(candidate.companionId);
      }
      if (selectedMembers.length >= MAX_GOTCHI_SQUAD_SIZE) break;
    }
  } else {
    // Explicit target size (2, 3, 4, 5, or 6): prioritize matched specialists, then highest-synergy complementary teammates
    const targetCount = Math.max(1, Math.min(MAX_GOTCHI_SQUAD_SIZE, squadCap));
    for (const candidate of matchedOtherSpecialists) {
      if (selectedMembers.length >= targetCount) break;
      if (!selectedMembers.includes(candidate.companionId)) {
        selectedMembers.push(candidate.companionId);
      }
    }
    if (selectedMembers.length < targetCount) {
      const remaining = ALL_COMPANION_IDS.filter((id) => !selectedMembers.includes(id)).sort(
        (a, b) => {
          const synA = getPairSynergy(squadState, leadCompanionId, a)?.score ?? 0;
          const synB = getPairSynergy(squadState, leadCompanionId, b)?.score ?? 0;
          return synB - synA;
        }
      );
      for (const id of remaining) {
        if (selectedMembers.length >= targetCount) break;
        selectedMembers.push(id);
      }
    }
  }

  const recruitedSpecialists = selectedMembers.filter((id) => id !== leadCompanionId);

  // Identify any genuine domain gaps that were NOT included because of a lower squadCap (e.g. Solo or Duo on a 4-tier op)
  const uncoveredGaps: UncoveredSpecialistGap[] = matchedOtherSpecialists
    .filter((s) => !selectedMembers.includes(s.companionId))
    .map((s) => {
      const dossier = GOTCHI_SPECIALTY_DOSSIERS[s.companionId];
      return {
        companionId: s.companionId,
        companionName: getCompanionDisplayName(s.companionId),
        specialtyTitle: dossier.specialtyTitle,
        matchedSignals: s.matchedSignals,
        topTools: dossier.realWorldTools.slice(0, 2).map((t) => t.name),
      };
    });

  // Compute pairwise average synergy across the assembled squad
  let pairCount = 0;
  let pairSum = 0;
  for (let i = 0; i < selectedMembers.length; i++) {
    for (let j = i + 1; j < selectedMembers.length; j++) {
      const pair = getPairSynergy(squadState, selectedMembers[i], selectedMembers[j]);
      if (pair) {
        pairSum += pair.score;
        pairCount += 1;
      }
    }
  }
  const averagePairSynergy = pairCount > 0 ? Math.round(pairSum / pairCount) : 0;
  const synergyBonusPercent =
    pairCount > 0 ? evaluatePairSynergyTier(averagePairSynergy).bonusPercent : 0;

  // Build ordered tier assignments
  const tierAssignments: SquadTierAssignment[] = selectedMembers.map((memberId, index) => {
    const dossier = GOTCHI_SPECIALTY_DOSSIERS[memberId];
    const matchInfo = scoreMap.get(memberId);
    const matchedSignals = matchInfo?.matchedSignals ?? [];
    const nextMember = selectedMembers[index + 1];
    const synergyWithLead =
      memberId === leadCompanionId
        ? null
        : getPairSynergy(squadState, leadCompanionId, memberId)?.score ?? 15;

    const handoffNote = nextMember
      ? `Hands verified artifacts & notes to ${getCompanionDisplayName(nextMember)} (${GOTCHI_SPECIALTY_DOSSIERS[nextMember].shortTag}).`
      : 'Finalizes joint Red/Blue remediation report and syncs shared squad memory.';

    return {
      tierNumber: index + 1,
      companionId: memberId,
      companionName: getCompanionDisplayName(memberId),
      isLead: memberId === leadCompanionId,
      roleTitle: dossier.specialtyTitle,
      matchedSignals,
      recommendedTools: dossier.realWorldTools.slice(0, 3),
      actionPlan: buildTierActionPlan(memberId, matchedSignals, memberId === leadCompanionId),
      handoffNote,
      synergyWithLead,
    };
  });

  // Craft natural in-character lead callout
  const leadName = getCompanionDisplayName(leadCompanionId);
  const leadDossier = GOTCHI_SPECIALTY_DOSSIERS[leadCompanionId];
  let leadCallout = '';

  if (recruitedSpecialists.length === 0) {
    if (uncoveredGaps.length > 0) {
      const gapNames = uncoveredGaps.map((g) => g.companionName).join(', ');
      leadCallout = `${leadName}: I can cover ${leadDossier.shortTag} solo, mate, but this problem crosses into domains outside my toolbox — recommend recruiting ${gapNames} so we don't miss critical layers!`;
    } else {
      leadCallout = `${leadName}: This sits squarely in my ${leadDossier.shortTag} wheelhouse (${leadDossier.realWorldTools[0].name}). I can handle this mission solo with full precision!`;
    }
  } else {
    const recruitSummary = recruitedSpecialists
      .map((id) => {
        const d = GOTCHI_SPECIALTY_DOSSIERS[id];
        return `${getCompanionDisplayName(id)} (${d.shortTag}: ${d.realWorldTools[0].name})`;
      })
      .join(' + ');
    leadCallout = `${leadName}: I've got the ${leadDossier.shortTag} layer covered, and for the tiers outside my specialty I'm calling in ${recruitSummary}. Let's run this as a ${selectedMembers.length}-Gotchi squad!`;
  }

  // Reward calculation scales with multi-tier complexity & pairwise synergy
  const baseXp = 28 + selectedMembers.length * 10;
  const baseEp = 10 + selectedMembers.length * 4;
  const estimatedXpPerMember = Math.round(baseXp * (1 + synergyBonusPercent / 100));
  const estimatedEpPerMember = Math.round(baseEp * (1 + synergyBonusPercent / 100));

  return {
    leadCompanionId,
    squadMembers: selectedMembers,
    recruitedSpecialists,
    squadCap,
    problemSummary: cleanedProblem || 'Authorized Multi-Tier Security Assessment',
    leadCallout,
    tierAssignments,
    uncoveredGaps,
    averagePairSynergy,
    synergyBonusPercent,
    estimatedXpPerMember,
    estimatedEpPerMember,
  };
}

export function recordSquadCollaboration(params: {
  squadState: GotchiSquadWorkspaceState;
  plan: SquadAssemblyPlan;
  missionTitle: string;
  nowIso?: string;
}): {
  nextState: GotchiSquadWorkspaceState;
  receipt: SquadMissionReceipt;
} {
  const { squadState, plan, missionTitle, nowIso = new Date().toISOString() } = params;
  const nextPairs: Record<string, GotchiPairSynergy> = { ...squadState.pairSynergies };
  const members = plan.squadMembers;
  const pairKeysUpdated: string[] = [];

  // Larger coordinated ops deepen chemistry faster (up to +14 per pair)
  const synergyDeltaPerPair = members.length <= 1 ? 0 : Math.min(14, 8 + members.length * 1.5);
  const roundedDelta = Math.round(synergyDeltaPerPair);

  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const a = members[i];
      const b = members[j];
      const key = makeGotchiPairKey(a, b);
      const current = nextPairs[key] ?? {
        pairKey: key,
        members: a < b ? [a, b] : [b, a],
        score: 15,
        sharedOps: 0,
        lastWorkedAt: null,
        sharedNote: '',
      };

      const nextScore = Math.min(100, current.score + roundedDelta);
      const cleanTitle = missionTitle.trim().slice(0, 72) || 'Multi-Tier Squad Op';
      nextPairs[key] = {
        ...current,
        score: nextScore,
        sharedOps: current.sharedOps + 1,
        lastWorkedAt: nowIso,
        sharedNote: `Collaborated on "${cleanTitle}" (${members.length}-Gotchi squad).`,
      };
      pairKeysUpdated.push(key);
    }
  }

  const toolsUsed = Array.from(
    new Set(
      plan.tierAssignments.flatMap((t) => t.recommendedTools.slice(0, 2).map((tool) => tool.name))
    )
  ).slice(0, 8);

  const bondPerMember = members.length <= 1 ? 3 : Math.min(7, 3 + members.length);

  const receipt: SquadMissionReceipt = {
    id: `squad-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: nowIso,
    leadCompanionId: plan.leadCompanionId,
    squadMembers: members,
    title: missionTitle.trim().slice(0, 110) || 'Multi-Tier Squad Operation',
    problemSummary: plan.problemSummary.slice(0, 240),
    toolsUsed,
    xpPerMember: plan.estimatedXpPerMember,
    epPerMember: plan.estimatedEpPerMember,
    bondPerMember,
    synergyDeltaPerPair: roundedDelta,
    pairKeysUpdated,
  };

  return {
    nextState: {
      ...squadState,
      pairSynergies: nextPairs,
      squadMissionHistory: [receipt, ...squadState.squadMissionHistory].slice(0, 20),
    },
    receipt,
  };
}

export function buildCompanionSquadContext(params: {
  leadCompanionId: CompanionId;
  promptText: string;
  squadState: GotchiSquadWorkspaceState;
}): CompanionSquadContextPayload {
  const { leadCompanionId, promptText, squadState } = params;
  const leadDossier = GOTCHI_SPECIALTY_DOSSIERS[leadCompanionId];
  const assembly = analyzeProblemAndAssembleSquad({
    leadCompanionId,
    problemText: promptText,
    squadCap: 'auto',
    squadState,
  });

  const teammates = ALL_COMPANION_IDS.filter((id) => id !== leadCompanionId).map((id) => {
    const d = GOTCHI_SPECIALTY_DOSSIERS[id];
    const pair = getPairSynergy(squadState, leadCompanionId, id);
    const score = pair?.score ?? 15;
    const tier = evaluatePairSynergyTier(score);
    return {
      companionId: id,
      name: getCompanionDisplayName(id),
      specialtyTitle: d.specialtyTitle,
      topTools: d.realWorldTools.slice(0, 3).map((t) => t.name),
      synergyScore: score,
      synergyTierTitle: tier.title,
      sharedOps: pair?.sharedOps ?? 0,
    };
  });

  const recruitedForPrompt = assembly.recruitedSpecialists.map((id) => {
    const tierRow = assembly.tierAssignments.find((t) => t.companionId === id);
    const d = GOTCHI_SPECIALTY_DOSSIERS[id];
    return {
      companionId: id,
      name: getCompanionDisplayName(id),
      reason:
        tierRow && tierRow.matchedSignals.length > 0
          ? `Covers ${d.shortTag} (${tierRow.matchedSignals.slice(0, 3).join(', ')})`
          : `Covers ${d.specialtyTitle}`,
      tools: d.realWorldTools.slice(0, 2).map((t) => t.name),
    };
  });

  return {
    leadCompanionId,
    leadSpecialtyTitle: leadDossier.specialtyTitle,
    leadTools: leadDossier.realWorldTools.map((t) => t.name),
    teammates,
    recruitedForPrompt,
  };
}

export function formatSquadAwarenessSystemAugment(
  squadCtx: Partial<CompanionSquadContextPayload> | undefined | null
): string {
  if (!squadCtx || typeof squadCtx !== 'object') return '';

  const lines: string[] = [
    '--- GOTCHI REAL-WORLD TOOLSET & INTER-GOTCHI SQUAD AWARENESS ---',
  ];

  if (typeof squadCtx.leadSpecialtyTitle === 'string' && squadCtx.leadSpecialtyTitle.trim()) {
    lines.push(`Your Core Specialty: ${squadCtx.leadSpecialtyTitle.trim().slice(0, 120)}`);
  }

  if (Array.isArray(squadCtx.leadTools) && squadCtx.leadTools.length > 0) {
    lines.push(
      `Your Real-World Cyber Toolset (for authorized lab verification & defense): ${squadCtx.leadTools
        .slice(0, 6)
        .join(', ')}.`
    );
  }

  if (Array.isArray(squadCtx.teammates) && squadCtx.teammates.length > 0) {
    const rosterLines = squadCtx.teammates
      .slice(0, 5)
      .map(
        (t) =>
          `- ${t.name}: ${t.specialtyTitle} [Tools: ${(t.topTools ?? []).slice(0, 3).join(', ')}] — Your chemistry: ${t.synergyScore}% (${t.synergyTierTitle}, ${t.sharedOps} joint ops)`
      );
    lines.push(`Your 5 Sibling Cyber-Pet Specialists (you know them and grow closer every mission):\n${rosterLines.join('\n')}`);
  }

  if (Array.isArray(squadCtx.recruitedForPrompt) && squadCtx.recruitedForPrompt.length > 0) {
    const calls = squadCtx.recruitedForPrompt
      .slice(0, 5)
      .map((r) => `${r.name} (${r.reason}; tools: ${(r.tools ?? []).join(', ')})`)
      .join(' | ');
    lines.push(
      `MULTI-TIERED PROBLEM DETECTED — SPECIALIST BACKUP RECRUITED: Parts of this request cross outside your core specialty! Naturally acknowledge what you handle yourself, and explicitly call in & collaborate with these recruited teammates by name in your answer: ${calls}. Mention their exact real-world tools and defensive handoff.`
    );
  } else {
    lines.push(
      'This question fits your core specialty — handle it confidently with your real-world tools, and mention a sibling Gotchi only if the user expands into their domain.'
    );
  }

  return lines.join('\n');
}
